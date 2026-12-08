import { describe, expect, it } from "vitest";
import { analyzeHtml } from "@/scraper/enrich";
import { buildLead } from "@/lib/leads/build";

const now = new Date("2026-12-08");

describe("analyzeHtml", () => {
  it("site moderno com Instagram e WhatsApp", () => {
    const html = `<html><head><meta name="viewport" content="width=device-width"></head>
      <body><a href="https://www.instagram.com/clinica.x/?hl=pt">IG</a>
      <a href="https://api.whatsapp.com/send?phone=5519998887766&amp;text=oi">WA</a>
      <footer>© 2025 Clínica X</footer></body></html>`;
    const r = analyzeHtml(html, "https://clinicax.com.br/", now);
    expect(r.responsive).toBe(true);
    expect(r.outdated).toBe(false);
    expect(r.instagramUrl).toBe("https://www.instagram.com/clinica.x/");
    expect(r.whatsappNumber).toBe("5519998887766");
  });

  it("site antigo e não responsivo", () => {
    const html = `<html><body><table><font face="arial">Bem-vindo</font></table>Copyright 2014</body></html>`;
    const r = analyzeHtml(html, "http://antigo.com.br/", now);
    expect(r.responsive).toBe(false);
    expect(r.outdated).toBe(true);
    expect(r.outdatedReasons).toEqual(expect.arrayContaining(["sem HTTPS", "copyright de 2014", "tecnologia obsoleta"]));
  });
});

describe("buildLead", () => {
  const ctx = { segment: "Pizzarias", city: "Campinas", uf: "SP" };
  it("Instagram no campo de site vira 'sem site próprio' e gera link do WhatsApp", () => {
    const lead = buildLead(
      {
        name: "Bella Napoli",
        category: null,
        address: "Rua X",
        phone: "19998765432",
        website: "https://www.instagram.com/bellanapolicps/",
        rating: 4.7,
        reviewsCount: 1284,
        mapsUrl: "https://maps/x",
        placeKey: "k1",
      },
      ctx,
      null,
    );
    expect(lead.hasOwnSite).toBe(false);
    expect(lead.websiteType).toBe("social");
    expect(lead.instagramUrl).toBe("https://www.instagram.com/bellanapolicps/");
    expect(lead.phoneE164).toBe("+5519998765432");
    expect(lead.whatsappUrl).toBe("https://wa.me/5519998765432");
    expect(lead.potential).toBe("medio");
  });

  it("fixo no Maps + wa.me no site usa o WhatsApp do site", () => {
    const lead = buildLead(
      { name: "X", category: null, address: null, phone: "(19) 3232-1111", website: "https://x.com.br", rating: 4.5, reviewsCount: 50, mapsUrl: "u", placeKey: "k2" },
      ctx,
      { reachable: true, finalUrl: "https://x.com.br", responsive: false, outdated: false, instagramUrl: null, whatsappNumber: "5519998887766", outdatedReasons: [] },
    );
    expect(lead.phoneE164).toBe("+551932321111");
    expect(lead.whatsappUrl).toBe("https://wa.me/5519998887766");
    expect(lead.siteResponsive).toBe(false);
    expect(lead.potential).toBe("medio");
  });
});
