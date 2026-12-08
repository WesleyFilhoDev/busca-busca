export type WebsiteType = "own" | "social" | "aggregator" | "none";

const SOCIAL_HOSTS = [
  "instagram.com",
  "instagr.am",
  "facebook.com",
  "fb.com",
  "fb.me",
  "m.facebook.com",
  "wa.me",
  "whatsapp.com",
  "api.whatsapp.com",
  "tiktok.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "linkedin.com",
];

const AGGREGATOR_HOSTS = [
  "linktr.ee",
  "linktree.com",
  "beacons.ai",
  "bio.link",
  "bio.site",
  "campsite.bio",
  "taplink.cc",
  "linkbio.co",
  "msha.ke",
  "sites.google.com",
  "business.site",
  "goo.gl",
  "ifood.com.br",
  "wixsite.com",
  "negocio.site",
  "doctoralia.com.br",
  "booksy.com",
  "anota.ai",
  "goomer.app",
];

function hostMatches(host: string, list: string[]): boolean {
  return list.some((d) => host === d || host.endsWith(`.${d}`));
}

export function parseUrl(raw: string | null | undefined): URL | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

/**
 * RN02 – links de redes sociais, WhatsApp ou agregadores cadastrados no campo "Website"
 * do Google Maps são reclassificados como "Sem Site Próprio".
 */
export function classifyWebsite(raw: string | null | undefined): { type: WebsiteType; hasOwnSite: boolean } {
  const url = parseUrl(raw);
  if (!url) return { type: "none", hasOwnSite: false };
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (hostMatches(host, SOCIAL_HOSTS)) return { type: "social", hasOwnSite: false };
  if (hostMatches(host, AGGREGATOR_HOSTS)) return { type: "aggregator", hasOwnSite: false };
  return { type: "own", hasOwnSite: true };
}

export function isInstagramUrl(raw: string | null | undefined): boolean {
  const url = parseUrl(raw);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  return host === "instagram.com" || host.endsWith(".instagram.com") || host === "instagr.am";
}

export function isWhatsappUrl(raw: string | null | undefined): boolean {
  const url = parseUrl(raw);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  return host === "wa.me" || host.endsWith("whatsapp.com");
}

/** Normaliza um perfil do Instagram para https://www.instagram.com/<usuario>/ (ignora posts, reels etc.). */
export function normalizeInstagram(raw: string | null | undefined): string | null {
  const url = parseUrl(raw);
  if (!url || !isInstagramUrl(url.href)) return null;
  const user = url.pathname.split("/").filter(Boolean)[0];
  if (!user || ["p", "reel", "reels", "explore", "stories", "tv", "accounts"].includes(user.toLowerCase())) return null;
  return `https://www.instagram.com/${user}/`;
}
