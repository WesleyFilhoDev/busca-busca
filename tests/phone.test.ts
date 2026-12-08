import { describe, expect, it } from "vitest";
import { formatPhoneBR, normalizePhone, phoneFromWhatsappLink } from "@/lib/leads/phone";

describe("normalizePhone", () => {
  it("celular com máscara", () => {
    expect(normalizePhone("(19) 99876-5432")).toEqual({
      e164: "+5519998765432",
      national: "19998765432",
      isMobile: true,
      whatsappUrl: "https://wa.me/5519998765432",
    });
  });
  it("fixo não gera link de WhatsApp", () => {
    const p = normalizePhone("(11) 3456-7890");
    expect(p?.e164).toBe("+551134567890");
    expect(p?.isMobile).toBe(false);
    expect(p?.whatsappUrl).toBeNull();
  });
  it("já em formato internacional", () => {
    expect(normalizePhone("+55 21 98765-4321")?.e164).toBe("+5521987654321");
  });
  it("com prefixo de operadora", () => {
    expect(normalizePhone("0 21 19 99876-5432")?.e164).toBe("+5519998765432");
  });
  it("inválido", () => {
    expect(normalizePhone("1234")).toBeNull();
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("0800 123 4567")).toBeNull();
  });
  it("formata", () => {
    expect(formatPhoneBR("+5519998765432")).toBe("(19) 99876-5432");
    expect(formatPhoneBR("+551134567890")).toBe("(11) 3456-7890");
  });
  it("extrai número de link do WhatsApp", () => {
    expect(phoneFromWhatsappLink("https://wa.me/5519998765432?text=oi")).toBe("5519998765432");
    expect(phoneFromWhatsappLink("https://api.whatsapp.com/send?phone=5519998765432")).toBe("5519998765432");
  });
});
