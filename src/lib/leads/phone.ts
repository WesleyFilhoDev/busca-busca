import { parsePhoneNumberFromString } from "libphonenumber-js";

export { formatPhoneBR } from "@/lib/format";

export type NormalizedPhone = {
  e164: string; // +55DDDNNNNNNNN
  national: string; // DDD + número, só dígitos
  isMobile: boolean;
  whatsappUrl: string | null; // https://wa.me/55DDDNNNNNNNNN (somente celulares)
};

/**
 * RN01 – padroniza telefones brasileiros no formato internacional (+55 + DDD + número)
 * e indica se o número é elegível a WhatsApp (celular com 9 dígitos começando em 9).
 */
export function normalizePhone(raw: string | null | undefined): NormalizedPhone | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d+]/g, "");
  if (cleaned.replace(/\D/g, "").length < 10) return null;

  // Números não geográficos (0800, 0300, 4004…) não têm DDD e não recebem WhatsApp.
  const onlyDigits = cleaned.replace(/\D/g, "");
  if (/^0[3589]00/.test(onlyDigits) || /^[34]00[0-9]/.test(onlyDigits)) return null;

  // Remove prefixos de operadora/discagem (0 + código de operadora) ex.: 0 21 19 99999-9999
  let candidate = cleaned;
  const digits = cleaned.replace(/\D/g, "");
  if (!cleaned.startsWith("+") && digits.startsWith("0") && (digits.length === 13 || digits.length === 14)) {
    candidate = digits.slice(3);
  }

  const parsed = parsePhoneNumberFromString(candidate, "BR");
  if (!parsed || parsed.country !== "BR" || !parsed.isPossible()) return null;

  const national = String(parsed.nationalNumber);
  if (national.length !== 10 && national.length !== 11) return null;

  const isMobile = national.length === 11 && national[2] === "9";
  return {
    e164: `+55${national}`,
    national,
    isMobile,
    whatsappUrl: isMobile ? `https://wa.me/55${national}` : null,
  };
}

/** Extrai o número de um link wa.me / api.whatsapp.com, se houver. */
export function phoneFromWhatsappLink(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("wa.me")) return u.pathname.replace(/\D/g, "") || null;
    if (u.hostname.includes("whatsapp.com")) return u.searchParams.get("phone")?.replace(/\D/g, "") || null;
  } catch {
    /* ignore */
  }
  return null;
}
