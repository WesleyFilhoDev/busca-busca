import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser } from "playwright";
import {
  extractPlaceSnapshot,
  extractResultLinks,
  isEndOfList,
  looksBlocked,
  parseRating,
  parseReviewsCount,
  placeKeyFromUrl,
  snapshotToPlace,
  unwrapGoogleRedirect,
} from "@/scraper/parse";
import { buildSearchUrl } from "@/scraper/maps";

const fixture = (name: string) => readFileSync(path.join(__dirname, "fixtures", name), "utf8");

describe("parsers puros", () => {
  it("nota", () => {
    expect(parseRating("4,7")).toBe(4.7);
    expect(parseRating("5,0 estrelas")).toBe(5);
    expect(parseRating("")).toBeNull();
  });
  it("quantidade de avaliações", () => {
    expect(parseReviewsCount("(1.284)")).toBe(1284);
    expect(parseReviewsCount("1.284 avaliações")).toBe(1284);
    expect(parseReviewsCount("2,3 mil avaliações")).toBe(2300);
    expect(parseReviewsCount(null)).toBe(0);
  });
  it("chave da ficha", () => {
    expect(placeKeyFromUrl("https://www.google.com/maps/place/X/data=!4m7!3m6!1s0x94C8:0x1A2B!8m2", "fb")).toBe("0x94c8:0x1a2b");
    expect(placeKeyFromUrl("https://maps.google.com/?cid=123", "fb")).toBe("cid:123");
    expect(placeKeyFromUrl("https://www.google.com/maps/place/X", "nome|tel")).toBe("fb:nome|tel");
  });
  it("desembrulha redirect do Google", () => {
    expect(unwrapGoogleRedirect("https://www.google.com/url?q=https://site.com.br/&sa=U")).toBe("https://site.com.br/");
    expect(unwrapGoogleRedirect("https://site.com.br/")).toBe("https://site.com.br/");
  });
  it("detecta bloqueio", () => {
    expect(looksBlocked("https://www.google.com/sorry/index?continue=x", "")).toBe(true);
    expect(looksBlocked("https://www.google.com/maps", "<div>Nosso sistema detectou tráfego incomum</div>")).toBe(true);
    expect(looksBlocked("https://www.google.com/maps", "<div>ok</div>")).toBe(false);
  });
  it("URL de busca", () => {
    expect(buildSearchUrl({ segment: "clínicas odontológicas", city: "São Paulo", uf: "SP" })).toBe(
      "https://www.google.com/maps/search/cl%C3%ADnicas+odontol%C3%B3gicas+em+S%C3%A3o+Paulo+-+SP?hl=pt-BR",
    );
  });
});

describe("extração no navegador (fixtures)", () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  });
  afterAll(async () => {
    await browser?.close();
  });

  it("ficha completa", async () => {
    const page = await browser.newPage();
    await page.setContent(fixture("place.html"));
    const snap = await page.evaluate(extractPlaceSnapshot);
    const place = snapshotToPlace({ ...snap, url: "https://www.google.com/maps/place/Bella/data=!3m6!1s0xabc:0xdef!8m2" });
    expect(place).toEqual({
      name: "Pizzaria Bella Napoli",
      category: "Pizzaria",
      address: "R. José Paulino, 1500 - Centro, Campinas - SP, 13013-001",
      phone: "19998765432",
      website: "https://www.instagram.com/bellanapolicps/",
      rating: 4.7,
      reviewsCount: 1284,
      mapsUrl: "https://www.google.com/maps/place/Bella/data=!3m6!1s0xabc:0xdef!8m2",
      placeKey: "0xabc:0xdef",
    });
    await page.close();
  });

  it("ficha mínima (sem nota nem site)", async () => {
    const page = await browser.newPage();
    await page.setContent(fixture("place-minimal.html"));
    const place = snapshotToPlace({ ...(await page.evaluate(extractPlaceSnapshot)), url: "https://www.google.com/maps/place/x" });
    expect(place?.name).toBe("Escritório Silva & Souza Advogados");
    expect(place?.rating).toBeNull();
    expect(place?.reviewsCount).toBe(0);
    expect(place?.website).toBeNull();
    expect(place?.phone).toBe("1132345678");
    await page.close();
  });

  it("lista de resultados", async () => {
    const page = await browser.newPage();
    await page.setContent(fixture("results.html"));
    const links = await page.evaluate(extractResultLinks);
    expect(links).toHaveLength(2);
    expect(await page.evaluate(isEndOfList)).toBe(true);
    await page.close();
  });
});
