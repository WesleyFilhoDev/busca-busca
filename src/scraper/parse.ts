/**
 * Funções puras de interpretação do conteúdo extraído do Google Maps.
 * A leitura do DOM em si acontece em `extractPlaceSnapshot` (executada no navegador)
 * e o resultado é normalizado aqui, o que permite testar sem acesso ao Google.
 */
import type { RawPlace } from "./types";

export type PlaceSnapshot = {
  url: string;
  name: string | null;
  category: string | null;
  addressLabel: string | null;
  phoneItemId: string | null;
  phoneLabel: string | null;
  website: string | null;
  ratingText: string | null;
  reviewsLabel: string | null;
  reviewsText: string | null;
};

/** "4,6" | "4.6" => 4.6 */
export function parseRating(text: string | null | undefined): number | null {
  if (!text) return null;
  const m = text.match(/([0-5](?:[.,]\d)?)/);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : null;
}

/** "(1.234)" | "1.234 avaliações" | "1,234 reviews" | "2 mil avaliações" => número */
export function parseReviewsCount(text: string | null | undefined): number {
  if (!text) return 0;
  const mil = text.match(/(\d+(?:[.,]\d+)?)\s*mil/i);
  if (mil) return Math.round(Number(mil[1].replace(",", ".")) * 1000);
  const m = text.match(/\d[\d.,\s]*/);
  if (!m) return 0;
  const n = Number(m[0].replace(/[.,\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Remove prefixos como "Endereço: " / "Telefone: " de aria-labels. */
export function stripLabel(text: string | null | undefined): string | null {
  if (!text) return null;
  const cleaned = text.replace(/^\s*(endereço|address|telefone|phone|site|website)\s*:\s*/i, "").trim();
  return cleaned || null;
}

export function phoneFromSnapshot(s: Pick<PlaceSnapshot, "phoneItemId" | "phoneLabel">): string | null {
  if (s.phoneItemId?.startsWith("phone:tel:")) {
    const v = s.phoneItemId.slice("phone:tel:".length).trim();
    if (v) return v;
  }
  return stripLabel(s.phoneLabel);
}

/** Identificador estável da ficha: feature id (0x..:0x..), place id (ChIJ...) ou fallback. */
export function placeKeyFromUrl(url: string, fallback: string): string {
  const decoded = decodeURIComponent(url);
  const feature = decoded.match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i);
  if (feature) return feature[1].toLowerCase();
  const placeId = decoded.match(/!19s(ChIJ[\w-]+)/);
  if (placeId) return placeId[1];
  const cid = decoded.match(/[?&]cid=(\d+)/);
  if (cid) return `cid:${cid[1]}`;
  return `fb:${fallback}`;
}

/** Remove parâmetros de rastreio do link do Google ("/url?q=...") e devolve a URL real. */
export function unwrapGoogleRedirect(href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    const u = new URL(href, "https://www.google.com");
    if (u.hostname.includes("google.") && u.pathname === "/url") {
      return u.searchParams.get("q") || u.searchParams.get("url");
    }
    return u.href;
  } catch {
    return href;
  }
}

export function snapshotToPlace(s: PlaceSnapshot): RawPlace | null {
  const name = s.name?.trim();
  if (!name) return null;
  const phone = phoneFromSnapshot(s);
  const reviewsCount = parseReviewsCount(s.reviewsLabel ?? s.reviewsText);
  return {
    name,
    category: s.category?.trim() || null,
    address: stripLabel(s.addressLabel),
    phone,
    website: unwrapGoogleRedirect(s.website),
    rating: parseRating(s.ratingText),
    reviewsCount,
    mapsUrl: s.url,
    placeKey: placeKeyFromUrl(s.url, `${name.toLowerCase()}|${(phone ?? "").replace(/\D/g, "")}`),
  };
}

/*
 * ATENÇÃO – funções "executadas no navegador" (passadas a page.evaluate):
 * o worker roda via tsx/esbuild com keepNames, que embrulha funções NOMEADAS internas
 * em um helper `__name(...)` inexistente no navegador. Por isso essas funções não declaram
 * funções auxiliares nomeadas (nada de `const q = (sel) => ...`). O contexto do navegador
 * também injeta um shim de `__name` (ver newStealthContext), como segunda proteção.
 */

/** Executada DENTRO do navegador. Múltiplos seletores para resistir a mudanças de layout. */
export function extractPlaceSnapshot(): PlaceSnapshot {
  const main = document.querySelector('div[role="main"]') ?? document;
  const name = main.querySelector("h1")?.textContent?.trim() || null;

  const ratingBlock = document.querySelector("div.F7nice");
  const ratingText =
    ratingBlock?.querySelector('span[aria-hidden="true"]')?.textContent?.trim() ||
    document.querySelector('span[role="img"][aria-label*="estrela"]')?.getAttribute("aria-label") ||
    document.querySelector('span[role="img"][aria-label*="star"]')?.getAttribute("aria-label") ||
    null;
  const reviewsEl =
    ratingBlock?.querySelector('span[aria-label*="avalia"], span[aria-label*="review"]') ??
    document.querySelector('button[aria-label*="avaliações"], button[aria-label*="reviews"]');

  const phoneBtn = document.querySelector('[data-item-id^="phone:tel:"]');
  const addressBtn = document.querySelector('[data-item-id="address"]');
  const websiteEl =
    document.querySelector('a[data-item-id="authority"]') ??
    document.querySelector('a[aria-label^="Site:"]') ??
    document.querySelector('a[aria-label^="Website:"]');

  return {
    url: location.href,
    name,
    category:
      document.querySelector("button.DkEaL")?.textContent?.trim() ||
      document.querySelector('button[jsaction*="category"]')?.textContent?.trim() ||
      null,
    addressLabel: addressBtn?.getAttribute("aria-label") || addressBtn?.textContent?.trim() || null,
    phoneItemId: phoneBtn?.getAttribute("data-item-id") || null,
    phoneLabel: phoneBtn?.getAttribute("aria-label") || phoneBtn?.textContent?.trim() || null,
    website: websiteEl?.getAttribute("href") || null,
    ratingText,
    reviewsLabel: reviewsEl?.getAttribute("aria-label") || null,
    reviewsText: reviewsEl?.textContent?.trim() || null,
  };
}

/** Executada no navegador: links das fichas listadas no feed de resultados. */
export function extractResultLinks(): string[] {
  const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/maps/place/"]'));
  return Array.from(new Set(anchors.map((a) => a.href)));
}

/** Executada no navegador: o feed chegou ao fim da lista? */
export function isEndOfList(): boolean {
  const t = document.querySelector('div[role="feed"]')?.textContent ?? "";
  return /chegou ao final da lista|reached the end of the list/i.test(t);
}

const BLOCK_PATTERNS = [/unusual traffic/i, /tráfego incomum/i, /g-recaptcha/i, /recaptcha\/api/i, /não sou um robô/i];

export function looksBlocked(url: string, html: string): boolean {
  if (/\/sorry\//.test(url)) return true;
  return BLOCK_PATTERNS.some((re) => re.test(html));
}
