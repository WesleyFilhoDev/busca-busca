import type { WebsiteType } from "./url-classifier";

export type Potential = "alto" | "medio" | "baixo";

export type ScoringInput = {
  websiteType: WebsiteType;
  siteResponsive?: boolean | null;
  siteOutdated?: boolean | null;
  rating?: number | null;
  reviewsCount?: number | null;
  hasInstagram: boolean;
  hasWhatsapp: boolean;
  hasPhone: boolean;
};

export type ScoringResult = { score: number; potential: Potential; reasons: string[] };

export const POTENTIAL_THRESHOLDS = { alto: 70, medio: 40 } as const;

export const WEIGHTS = {
  noSite: 45,
  socialOrAggregator: 35,
  weakOwnSite: 20,
  rating40: 15,
  rating45: 20,
  reviews20: 10,
  reviews50: 15,
  reviews150: 20,
  instagram: 10,
  whatsapp: 10,
  lowActivity: -25,
  noPhone: -10,
} as const;

export function potentialFromScore(score: number): Potential {
  if (score >= POTENTIAL_THRESHOLDS.alto) return "alto";
  if (score >= POTENTIAL_THRESHOLDS.medio) return "medio";
  return "baixo";
}

const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** RF03 – índice de Potencial de Contratação (0 a 100). */
export function scoreLead(input: ScoringInput): ScoringResult {
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, reason: string) => {
    score += points;
    reasons.push(`${reason} (${points > 0 ? "+" : ""}${points})`);
  };

  switch (input.websiteType) {
    case "none":
      add(WEIGHTS.noSite, "Sem site cadastrado");
      break;
    case "social":
      add(WEIGHTS.socialOrAggregator, "Rede social no lugar do site");
      break;
    case "aggregator":
      add(WEIGHTS.socialOrAggregator, "Agregador de links no lugar do site");
      break;
    case "own":
      if (input.siteResponsive === false || input.siteOutdated === true) {
        const why = [
          input.siteResponsive === false ? "não responsivo" : null,
          input.siteOutdated === true ? "desatualizado" : null,
        ]
          .filter(Boolean)
          .join(" e ");
        add(WEIGHTS.weakOwnSite, `Site próprio ${why}`);
      } else {
        reasons.push("Já possui domínio próprio (+0)");
      }
      break;
  }

  const rating = input.rating ?? 0;
  if (rating >= 4.5) add(WEIGHTS.rating45, `Nota ${fmt(rating)}`);
  else if (rating >= 4.0) add(WEIGHTS.rating40, `Nota ${fmt(rating)}`);

  const reviews = input.reviewsCount ?? 0;
  if (reviews >= 150) add(WEIGHTS.reviews150, `${reviews} avaliações`);
  else if (reviews >= 50) add(WEIGHTS.reviews50, `${reviews} avaliações`);
  else if (reviews >= 20) add(WEIGHTS.reviews20, `${reviews} avaliações`);
  else if (reviews < 5) add(WEIGHTS.lowActivity, `Baixa atividade (${reviews} avaliações)`);

  if (input.hasInstagram) add(WEIGHTS.instagram, "Instagram ativo");
  if (input.hasWhatsapp) add(WEIGHTS.whatsapp, "WhatsApp disponível");
  if (!input.hasPhone) add(WEIGHTS.noPhone, "Sem telefone");

  // Tetos que garantem as faixas descritas na especificação (RF03).
  let cap = 100;
  if (input.websiteType === "own" && input.siteResponsive !== false && input.siteOutdated !== true) {
    cap = Math.min(cap, POTENTIAL_THRESHOLDS.medio - 1);
    reasons.push("Domínio próprio estruturado: potencial limitado a Baixo");
  } else if (input.websiteType === "own") {
    cap = Math.min(cap, POTENTIAL_THRESHOLDS.alto - 1);
  }
  if (input.websiteType === "social" || input.websiteType === "aggregator") {
    cap = Math.min(cap, POTENTIAL_THRESHOLDS.alto - 1);
  }
  // "Alto" exige: sem site, boa reputação (nota ≥ 4,0 e volume relevante) e presença ativa (Instagram/WhatsApp).
  const meetsAlto = rating >= 4.0 && reviews >= 20 && (input.hasInstagram || input.hasWhatsapp);
  if (!meetsAlto && cap > POTENTIAL_THRESHOLDS.alto - 1) {
    cap = POTENTIAL_THRESHOLDS.alto - 1;
  }
  if (reviews < 5) {
    cap = Math.min(cap, POTENTIAL_THRESHOLDS.medio - 1);
  }

  score = Math.max(0, Math.min(cap, score));
  return { score, potential: potentialFromScore(score), reasons };
}
