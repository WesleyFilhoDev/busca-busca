/**
 * Diagnóstico do robô: abre o navegador com a mesma lógica do worker e tenta carregar o Google Maps.
 * Uso: npm run scraper:check
 */
import "dotenv/config";
import { createRequire } from "node:module";
import { BrowserLaunchError, buildLaunchAttempts, launchBrowser } from "@/scraper/browser";
import { newStealthContext } from "@/scraper/maps";
import { looksBlocked } from "@/scraper/parse";

const require = createRequire(import.meta.url);

async function main() {
  const pw = (require("playwright/package.json") as { version: string }).version;
  console.log(`Plataforma: ${process.platform} ${process.arch} · Node ${process.version} · Playwright ${pw}`);
  console.log(`Tentativas: ${buildLaunchAttempts(process.platform, process.env).map((a) => a.label).join(" → ")}\n`);

  let browser;
  try {
    const opened = await launchBrowser((m) => console.log(`  ${m}`));
    browser = opened.browser;
    console.log(`\n✔ Navegador aberto: ${opened.label}`);
  } catch (err) {
    if (err instanceof BrowserLaunchError) {
      console.error("\n✖ Nenhum navegador abriu:");
      for (const f of err.failures) console.error(`  - ${f.label}: ${f.error}`);
      console.error(
        "\nO que fazer:\n" +
          "  1. npm run setup:browser   (baixa o Chromium do Playwright)\n" +
          "  2. No Windows, use o Edge: SCRAPER_BROWSER_CHANNEL=msedge no .env\n" +
          "  3. Se o antivírus bloquear, libere a pasta %USERPROFILE%\\AppData\\Local\\ms-playwright",
      );
      process.exit(1);
    }
    throw err;
  }

  try {
    const context = await newStealthContext(browser);
    const page = await context.newPage();
    await page.goto("about:blank");
    console.log("✔ Página em branco carregada");
    try {
      await page.goto("https://www.google.com/maps?hl=pt-BR", { waitUntil: "domcontentloaded", timeout: 30_000 });
      const blocked = looksBlocked(page.url(), await page.content());
      if (blocked) console.log("⚠ O Google respondeu com CAPTCHA/bloqueio. Aguarde ou troque de rede antes de varrer.");
      else console.log(`✔ Google Maps acessível (${page.url().slice(0, 60)}…)`);
    } catch (err) {
      console.log(`⚠ Sem acesso ao Google Maps: ${(err as Error).message.split("\n")[0]}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
