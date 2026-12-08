/** Executado via tsx (mesmo carregador do worker) pelo teste evaluate-tsx.test.ts. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { newStealthContext } from "@/scraper/maps";
import { extractPlaceSnapshot } from "@/scraper/parse";

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: process.platform === "linux" ? ["--no-sandbox"] : [],
  });
  try {
    const context = await newStealthContext(browser);
    const page = await context.newPage();
    await page.goto("about:blank");
    await page.setContent(readFileSync(path.join(process.cwd(), "tests/fixtures/place.html"), "utf8"));
    const snap = await page.evaluate(extractPlaceSnapshot);
    process.stdout.write(JSON.stringify(snap));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  process.stderr.write(String(err?.message ?? err));
  process.exit(1);
});
