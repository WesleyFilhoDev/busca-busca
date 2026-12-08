import { describe, expect, it } from "vitest";
import { classifyWebsite, normalizeInstagram } from "@/lib/leads/url-classifier";

describe("classifyWebsite (RN02)", () => {
  it.each([
    ["https://www.instagram.com/clinica.sorriso/", "social"],
    ["facebook.com/pizzariadojoao", "social"],
    ["https://wa.me/5519999999999", "social"],
    ["https://linktr.ee/advocacia", "aggregator"],
    ["https://minha-loja.business.site/", "aggregator"],
  ])("%s => %s (sem site próprio)", (url, type) => {
    expect(classifyWebsite(url)).toEqual({ type, hasOwnSite: false });
  });

  it("domínio próprio", () => {
    expect(classifyWebsite("https://www.clinicasorriso.com.br/")).toEqual({ type: "own", hasOwnSite: true });
  });

  it("vazio", () => {
    expect(classifyWebsite(null)).toEqual({ type: "none", hasOwnSite: false });
    expect(classifyWebsite("  ")).toEqual({ type: "none", hasOwnSite: false });
  });
});

describe("normalizeInstagram", () => {
  it("normaliza perfil", () => {
    expect(normalizeInstagram("instagram.com/Clinica.Sorriso?igsh=abc")).toBe("https://www.instagram.com/Clinica.Sorriso/");
  });
  it("ignora posts", () => {
    expect(normalizeInstagram("https://www.instagram.com/p/Cxyz/")).toBeNull();
  });
});
