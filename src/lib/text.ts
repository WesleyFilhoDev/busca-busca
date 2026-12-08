export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function buildQueryKey(segment: string, uf: string, city: string): string {
  return [normalizeText(segment), uf.toUpperCase().trim(), normalizeText(city)].join("|");
}
