import ExcelJS from "exceljs";
import type { Lead } from "@/lib/db/schema";
import { CRM_LABEL, POTENTIAL_LABEL, WEBSITE_LABEL } from "@/lib/constants";
import { formatPhoneBR } from "./phone";

export const EXPORT_COLUMNS: { header: string; width: number; value: (l: Lead) => string | number | null }[] = [
  { header: "Nome", width: 36, value: (l) => l.name },
  { header: "Potencial", width: 10, value: (l) => POTENTIAL_LABEL[l.potential] },
  { header: "Score", width: 7, value: (l) => l.score },
  { header: "Nota", width: 6, value: (l) => l.rating },
  { header: "Avaliações", width: 10, value: (l) => l.reviewsCount },
  { header: "Telefone", width: 17, value: (l) => formatPhoneBR(l.phoneE164) || l.phoneRaw },
  { header: "Telefone (E.164)", width: 16, value: (l) => l.phoneE164 },
  { header: "WhatsApp", width: 28, value: (l) => l.whatsappUrl },
  { header: "Instagram", width: 34, value: (l) => l.instagramUrl },
  { header: "Possui Site", width: 10, value: (l) => (l.hasOwnSite ? "Sim" : "Não") },
  { header: "Tipo de Site", width: 13, value: (l) => WEBSITE_LABEL[l.websiteType] },
  { header: "Website", width: 34, value: (l) => l.websiteUrl },
  { header: "Endereço", width: 50, value: (l) => l.address },
  { header: "Cidade", width: 18, value: (l) => l.city },
  { header: "UF", width: 4, value: (l) => l.uf },
  { header: "Segmento", width: 20, value: (l) => l.segment },
  { header: "Status", width: 14, value: (l) => CRM_LABEL[l.crmStatus] },
  { header: "Observações", width: 30, value: (l) => l.notes },
  { header: "Google Maps", width: 40, value: (l) => l.mapsUrl },
  { header: "Motivos do Score", width: 60, value: (l) => l.scoreReasons.join("; ") },
];

function csvCell(v: string | number | null): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "number" ? v.toLocaleString("pt-BR") : String(v);
  // evita injeção de fórmulas ao abrir no Excel
  const safe = typeof v !== "number" && /^([=@\t\r]|[+-](?!\d))/.test(s) ? `'${s}` : s;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV com BOM e ";" para abrir corretamente no Excel em pt-BR. */
export function leadsToCsv(rows: Lead[]): string {
  const lines = [EXPORT_COLUMNS.map((c) => csvCell(c.header)).join(";")];
  for (const r of rows) lines.push(EXPORT_COLUMNS.map((c) => csvCell(c.value(r))).join(";"));
  return "﻿" + lines.join("\r\n");
}

export async function leadsToXlsx(rows: Lead[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Busca Busca";
  const ws = wb.addWorksheet("Leads", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = EXPORT_COLUMNS.map((c) => ({ header: c.header, width: c.width }));
  for (const r of rows) ws.addRow(EXPORT_COLUMNS.map((c) => c.value(r)));
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: EXPORT_COLUMNS.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
