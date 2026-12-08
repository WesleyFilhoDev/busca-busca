import { normalizeInstagram, parseUrl } from "@/lib/leads/url-classifier";
import { phoneFromWhatsappLink } from "@/lib/leads/phone";
import { randomUserAgent } from "./stealth";
import type { SiteAnalysis } from "./types";

const OUTDATED_YEARS = 3;

/** Analisa o HTML do site do lead (função pura, testável). */
export function analyzeHtml(html: string, finalUrl: string, now = new Date()): SiteAnalysis {
  const reasons: string[] = [];
  const responsive = /<meta[^>]+name=["']?viewport["']?[^>]*>/i.test(html);
  if (!responsive) reasons.push("sem meta viewport (não responsivo)");

  if (finalUrl.startsWith("http://")) reasons.push("sem HTTPS");

  const years = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi)].map((m) => Number(m[1]));
  const lastYear = years.length ? Math.max(...years) : null;
  if (lastYear && lastYear < now.getFullYear() - OUTDATED_YEARS) reasons.push(`copyright de ${lastYear}`);

  if (/<frameset|<marquee|\.swf["']|<font\s/i.test(html)) reasons.push("tecnologia obsoleta");

  const hrefs = [...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
  let instagramUrl: string | null = null;
  let whatsappNumber: string | null = null;
  for (const href of hrefs) {
    if (!instagramUrl && /instagram\.com|instagr\.am/i.test(href)) instagramUrl = normalizeInstagram(href);
    if (!whatsappNumber && /wa\.me|whatsapp\.com/i.test(href)) whatsappNumber = phoneFromWhatsappLink(href);
    if (instagramUrl && whatsappNumber) break;
  }

  return {
    reachable: true,
    finalUrl,
    responsive,
    outdated: reasons.some((r) => r !== "sem meta viewport (não responsivo)"),
    instagramUrl,
    whatsappNumber,
    outdatedReasons: reasons,
  };
}

/** Faz uma leitura leve (sem navegador) do site do lead. Nunca lança erro. */
export async function analyzeWebsite(rawUrl: string, timeoutMs = 8000): Promise<SiteAnalysis> {
  const url = parseUrl(rawUrl);
  const failed: SiteAnalysis = {
    reachable: false,
    finalUrl: url?.href ?? null,
    responsive: null,
    outdated: true,
    instagramUrl: null,
    whatsappNumber: null,
    outdatedReasons: ["site fora do ar ou inacessível"],
  };
  if (!url) return failed;

  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "user-agent": randomUserAgent(), "accept-language": "pt-BR,pt;q=0.9" },
    });
    if (!res.ok) return { ...failed, outdatedReasons: [`site respondeu HTTP ${res.status}`] };
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("html")) return { ...failed, reachable: true, outdated: null, outdatedReasons: [] };
    const html = (await res.text()).slice(0, 1_500_000);
    return analyzeHtml(html, res.url || url.href);
  } catch {
    return failed;
  }
}
