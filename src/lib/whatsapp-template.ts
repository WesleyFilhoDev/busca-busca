export const TEMPLATE_STORAGE_KEY = "bb:wa-template";

export const DEFAULT_TEMPLATE =
  "Olá, tudo bem? Encontrei a {nome} no Google Maps e vi que vocês têm ótimas avaliações{nota}! " +
  "Trabalho com criação de sites profissionais para empresas de {cidade} e notei que vocês ainda não têm um site próprio. " +
  "Posso te mostrar em 5 minutos como um site pode trazer mais clientes para vocês?";

export function loadTemplate(): string {
  if (typeof window === "undefined") return DEFAULT_TEMPLATE;
  return window.localStorage.getItem(TEMPLATE_STORAGE_KEY) || DEFAULT_TEMPLATE;
}

export function saveTemplate(value: string) {
  window.localStorage.setItem(TEMPLATE_STORAGE_KEY, value);
}

export function renderTemplate(
  template: string,
  lead: { name: string; city: string | null; segment: string | null; rating: number | null },
): string {
  return template
    .replaceAll("{nome}", lead.name)
    .replaceAll("{cidade}", lead.city ?? "sua cidade")
    .replaceAll("{segmento}", lead.segment ?? "")
    .replaceAll("{nota}", lead.rating ? ` (${lead.rating.toLocaleString("pt-BR")}★)` : "");
}

export function whatsappLink(waUrl: string, message: string): string {
  const base = waUrl.replace(/\?.*$/, "");
  return `${base}?text=${encodeURIComponent(message)}`;
}
