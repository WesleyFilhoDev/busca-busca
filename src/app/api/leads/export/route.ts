import { getDb } from "@/lib/db/client";
import { leads } from "@/lib/db/schema";
import { leadsToCsv, leadsToXlsx } from "@/lib/leads/export";
import { buildLeadOrder, buildLeadWhere, parseLeadFilters } from "@/lib/leads/filters";

const MAX_EXPORT = 20_000;

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const filters = parseLeadFilters(params);
  const rows = await getDb()
    .select()
    .from(leads)
    .where(buildLeadWhere(filters))
    .orderBy(...buildLeadOrder(filters))
    .limit(MAX_EXPORT);

  const stamp = new Date().toISOString().slice(0, 10);
  if (params.get("format") === "xlsx") {
    const buf = await leadsToXlsx(rows);
    return new Response(new Uint8Array(buf), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="leads-${stamp}.xlsx"`,
      },
    });
  }
  return new Response(leadsToCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="leads-${stamp}.csv"`,
    },
  });
}
