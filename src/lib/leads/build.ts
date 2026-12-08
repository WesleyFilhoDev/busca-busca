import type { NewLead } from "@/lib/db/schema";
import type { RawPlace, SiteAnalysis } from "@/scraper/types";
import { normalizePhone } from "./phone";
import { scoreLead } from "./scoring";
import { classifyWebsite, isInstagramUrl, normalizeInstagram } from "./url-classifier";

export type LeadContext = { segment: string; city: string; uf: string };

/** Junta dados do Maps + análise do site e aplica RN01, RN02 e RF03. */
export function buildLead(place: RawPlace, ctx: LeadContext, site: SiteAnalysis | null): NewLead {
  const { type: websiteType, hasOwnSite } = classifyWebsite(place.website);

  let phone = normalizePhone(place.phone);
  // Se o telefone do Maps for fixo mas o site traz um wa.me, usa o WhatsApp do site.
  const sitePhone = site?.whatsappNumber ? normalizePhone(`+${site.whatsappNumber.replace(/^\+/, "")}`) : null;
  const whatsappUrl = phone?.whatsappUrl ?? (sitePhone ? `https://wa.me/${sitePhone.e164.slice(1)}` : null);
  if (!phone && sitePhone) phone = sitePhone;

  const instagramUrl =
    (isInstagramUrl(place.website) ? normalizeInstagram(place.website) : null) ?? site?.instagramUrl ?? null;

  const siteResponsive = websiteType === "own" ? (site?.responsive ?? null) : null;
  const siteOutdated = websiteType === "own" ? (site?.outdated ?? null) : null;

  const { score, potential, reasons } = scoreLead({
    websiteType,
    siteResponsive,
    siteOutdated,
    rating: place.rating,
    reviewsCount: place.reviewsCount,
    hasInstagram: Boolean(instagramUrl),
    hasWhatsapp: Boolean(whatsappUrl),
    hasPhone: Boolean(phone),
  });

  if (websiteType === "own" && site?.outdatedReasons.length) {
    reasons.push(`Diagnóstico do site: ${site.outdatedReasons.join(", ")}`);
  }

  return {
    placeKey: place.placeKey,
    name: place.name,
    segment: ctx.segment,
    city: ctx.city,
    uf: ctx.uf,
    address: place.address,
    phoneRaw: place.phone,
    phoneE164: phone?.e164 ?? null,
    isMobile: phone?.isMobile ?? false,
    whatsappUrl,
    rating: place.rating,
    reviewsCount: place.reviewsCount,
    websiteUrl: place.website,
    websiteType,
    hasOwnSite,
    instagramUrl,
    mapsUrl: place.mapsUrl,
    siteResponsive,
    siteOutdated,
    score,
    potential,
    scoreReasons: reasons,
  };
}
