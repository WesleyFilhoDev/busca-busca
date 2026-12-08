import { describe, expect, it } from "vitest";
import { scoreLead } from "@/lib/leads/scoring";

describe("scoreLead", () => {
  it("sem site, boa reputação e redes ativas => Alto", () => {
    const r = scoreLead({ websiteType: "none", rating: 4.6, reviewsCount: 80, hasInstagram: true, hasWhatsapp: true, hasPhone: true });
    expect(r.score).toBe(100);
    expect(r.potential).toBe("alto");
  });

  it("Linktree com reputação razoável => Médio", () => {
    const r = scoreLead({ websiteType: "aggregator", rating: 4.2, reviewsCount: 30, hasInstagram: false, hasWhatsapp: false, hasPhone: true });
    expect(r.score).toBe(60);
    expect(r.potential).toBe("medio");
  });

  it("perfil social muito forte continua Médio (RF03)", () => {
    const r = scoreLead({ websiteType: "social", rating: 4.9, reviewsCount: 400, hasInstagram: true, hasWhatsapp: true, hasPhone: true });
    expect(r.potential).toBe("medio");
  });

  it("domínio próprio estruturado => Baixo", () => {
    const r = scoreLead({ websiteType: "own", siteResponsive: true, siteOutdated: false, rating: 4.9, reviewsCount: 500, hasInstagram: true, hasWhatsapp: true, hasPhone: true });
    expect(r.potential).toBe("baixo");
  });

  it("site próprio não responsivo => Médio", () => {
    const r = scoreLead({ websiteType: "own", siteResponsive: false, rating: 4.5, reviewsCount: 60, hasInstagram: true, hasWhatsapp: false, hasPhone: true });
    expect(r.potential).toBe("medio");
  });

  it("baixíssima atividade => Baixo", () => {
    const r = scoreLead({ websiteType: "none", rating: 5, reviewsCount: 2, hasInstagram: true, hasWhatsapp: true, hasPhone: true });
    expect(r.potential).toBe("baixo");
  });

  it("sem site mas reputação fraca => Médio", () => {
    const r = scoreLead({ websiteType: "none", rating: 3.6, reviewsCount: 12, hasInstagram: true, hasWhatsapp: true, hasPhone: true });
    expect(r.potential).toBe("medio");
  });
});

describe("requisitos do Potencial Alto", () => {
  it("sem presença em Instagram/WhatsApp não chega a Alto", () => {
    const r = scoreLead({ websiteType: "none", rating: 4.1, reviewsCount: 200, hasInstagram: false, hasWhatsapp: false, hasPhone: true });
    expect(r.potential).toBe("medio");
  });
  it("nota abaixo de 4,0 não chega a Alto", () => {
    const r = scoreLead({ websiteType: "none", rating: 3.8, reviewsCount: 300, hasInstagram: true, hasWhatsapp: true, hasPhone: true });
    expect(r.potential).toBe("medio");
  });
  it("volume de avaliações irrelevante não chega a Alto", () => {
    const r = scoreLead({ websiteType: "none", rating: 4.9, reviewsCount: 12, hasInstagram: true, hasWhatsapp: true, hasPhone: true });
    expect(r.potential).toBe("medio");
  });
});
