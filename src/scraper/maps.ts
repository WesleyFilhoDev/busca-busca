import type { Browser, BrowserContext, Page } from "playwright";
import { launchBrowser } from "./browser";
import { extractPlaceSnapshot, extractResultLinks, isEndOfList, looksBlocked, snapshotToPlace } from "./parse";
import { BlockedError, humanPause, placePause, randomBetween, randomUserAgent, randomViewport, sleep, withRetry } from "./stealth";
import type { RawPlace } from "./types";

export type ScrapeParams = { segment: string; city: string; uf: string; maxResults: number };

export type ScrapeHooks = {
  onListProgress?: (found: number) => Promise<void> | void;
  onListComplete?: (total: number, links: string[]) => Promise<void> | void;
  onPlace: (place: RawPlace, index: number, total: number) => Promise<void>;
  onPlaceError?: (url: string, err: unknown, index: number, total: number) => Promise<void> | void;
  log?: (msg: string) => void;
  /** Retomada: lista já coletada numa execução anterior (pula a listagem no Maps). */
  resumeLinks?: string[];
  /** Retomada: índices de fichas já processadas, que serão pulados. */
  skipIndexes?: Set<number>;
};

const CONTEXT_ROTATION = 25;
const NAV_TIMEOUT = 45_000;

export function buildSearchUrl({ segment, city, uf }: Pick<ScrapeParams, "segment" | "city" | "uf">): string {
  const q = `${segment} em ${city} - ${uf}`;
  return `https://www.google.com/maps/search/${encodeURIComponent(q).replace(/%20/g, "+")}?hl=pt-BR`;
}

export async function newStealthContext(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext({
    userAgent: randomUserAgent(),
    viewport: randomViewport(),
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    extraHTTPHeaders: { "accept-language": "pt-BR,pt;q=0.9,en;q=0.6" },
  });
  // Strings (não funções) para que o esbuild/tsx não injete `__name` nelas.
  // O shim de `__name` protege qualquer função passada a page.evaluate quando o worker roda via tsx.
  await context.addInitScript({ content: "globalThis.__name = globalThis.__name || ((fn) => fn);" });
  await context.addInitScript({ content: 'Object.defineProperty(navigator, "webdriver", { get: () => undefined });' });
  // Economiza banda e reduz a pegada: não baixa imagens, fontes e mídia.
  await context.route("**/*", (route) => {
    const t = route.request().resourceType();
    return t === "image" || t === "media" || t === "font" ? route.abort() : route.continue();
  });
  return context;
}

async function assertNotBlocked(page: Page) {
  const html = await page.content().catch(() => "");
  if (looksBlocked(page.url(), html)) throw new BlockedError();
}

/** Aceita/recusa a tela de consentimento de cookies do Google, se aparecer. */
async function handleConsent(page: Page) {
  if (!page.url().includes("consent.google")) return;
  const btn = page.locator('button:has-text("Rejeitar tudo"), button:has-text("Reject all"), button:has-text("Aceitar tudo"), button:has-text("Accept all")').first();
  if (await btn.count()) {
    await btn.click();
    await page.waitForURL(/google\.[^/]+\/maps/, { timeout: NAV_TIMEOUT }).catch(() => {});
  }
}

async function collectResultLinks(page: Page, maxResults: number, hooks: ScrapeHooks): Promise<string[]> {
  // Busca com resultado único abre direto a ficha.
  if (page.url().includes("/maps/place/")) return [page.url()];

  const feed = page.locator('div[role="feed"]');
  await feed.waitFor({ timeout: NAV_TIMEOUT });

  let links: string[] = [];
  let stagnant = 0;
  while (links.length < maxResults && stagnant < 6) {
    await feed.evaluate((el) => el.scrollBy(0, el.scrollHeight));
    await sleep(randomBetween(1200, 2600));
    await assertNotBlocked(page);

    const current = await page.evaluate(extractResultLinks);
    if (current.length > links.length) {
      links = current;
      stagnant = 0;
      await hooks.onListProgress?.(Math.min(links.length, maxResults));
    } else {
      stagnant++;
    }
    if (await page.evaluate(isEndOfList)) break;
  }
  return links.slice(0, maxResults);
}

async function scrapePlace(context: BrowserContext, url: string): Promise<RawPlace> {
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT });
    await assertNotBlocked(page);
    await page.locator('div[role="main"] h1').first().waitFor({ timeout: 20_000 });
    // dá tempo para o painel de informações (endereço, telefone, site) renderizar
    await page.locator('[data-item-id="address"], [data-item-id^="phone:tel:"], a[data-item-id="authority"]').first().waitFor({ timeout: 8_000 }).catch(() => {});
    const snapshot = await page.evaluate(extractPlaceSnapshot);
    const place = snapshotToPlace({ ...snapshot, url: snapshot.url || url });
    if (!place) throw new Error("Ficha sem nome: layout não reconhecido");
    return place;
  } finally {
    await page.close().catch(() => {});
  }
}

/**
 * RF02 – percorre o Google Maps para segmento + cidade/UF e entrega cada ficha via `hooks.onPlace`.
 * Lança BlockedError se o Google exibir CAPTCHA/bloqueio (não tentamos contorná-lo).
 */
export async function scrapeGoogleMaps(params: ScrapeParams, hooks: ScrapeHooks): Promise<{ total: number }> {
  const log = hooks.log ?? (() => {});
  const { browser } = await launchBrowser(log);
  try {
    let context = await newStealthContext(browser);
    let links: string[];

    if (hooks.resumeLinks?.length) {
      links = hooks.resumeLinks;
      log(`Retomando: ${links.length} fichas já listadas, ${hooks.skipIndexes?.size ?? 0} já processadas`);
    } else {
      const page = await context.newPage();
      const searchUrl = buildSearchUrl(params);
      log(`Abrindo ${searchUrl}`);
      await withRetry(() => page.goto(searchUrl, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT }));
      await handleConsent(page);
      await assertNotBlocked(page);
      await humanPause();

      links = await collectResultLinks(page, params.maxResults, hooks);
      await page.close();
      log(`${links.length} fichas encontradas`);
      await hooks.onListComplete?.(links.length, links);
    }

    let opened = 0;
    for (let i = 0; i < links.length; i++) {
      if (hooks.skipIndexes?.has(i)) continue;
      if (opened > 0 && opened % CONTEXT_ROTATION === 0) {
        await context.close().catch(() => {});
        context = await newStealthContext(browser);
        log("Contexto do navegador rotacionado (novo User-Agent)");
      }
      opened++;
      try {
        const place = await withRetry(() => scrapePlace(context, links[i]));
        await hooks.onPlace(place, i, links.length);
      } catch (err) {
        if (err instanceof BlockedError) throw err;
        log(`Falha na ficha ${i + 1}: ${(err as Error).message}`);
        await hooks.onPlaceError?.(links[i], err, i, links.length);
      }
      if (i < links.length - 1) await placePause();
    }
    await context.close().catch(() => {});
    return { total: links.length };
  } finally {
    await browser.close().catch(() => {});
  }
}
