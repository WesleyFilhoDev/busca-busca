import { NextResponse } from "next/server";
import { and, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { leads, searches, searchLeads } from "@/lib/db/schema";
import { DEDUP_WINDOW_DAYS, UF_CODES } from "@/lib/constants";
import { enqueueScan } from "@/lib/queue";
import { buildQueryKey } from "@/lib/text";

export async function GET() {
  const db = getDb();
  const rows = await db
    .select({
      search: searches,
      // "searches"."id" explícito: dentro da subconsulta um "id" sem qualificação seria resolvido para leads.id.
      leadCount: sql<number>`(select count(*)::int from ${searchLeads} sl where sl.search_id = "searches"."id")`,
      altoCount: sql<number>`(select count(*)::int from ${searchLeads} sl join ${leads} l on l.id = sl.lead_id where sl.search_id = "searches"."id" and l.potential = 'alto')`,
    })
    .from(searches)
    .orderBy(desc(searches.createdAt))
    .limit(100);
  return NextResponse.json(rows.map((r) => ({ ...r.search, leadCount: r.leadCount, altoCount: r.altoCount })));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { segment?: string; uf?: string; city?: string; maxResults?: number; force?: boolean }
    | null;
  const segment = body?.segment?.trim() ?? "";
  const uf = body?.uf?.trim().toUpperCase() ?? "";
  const city = body?.city?.trim() ?? "";
  const maxDefault = Number(process.env.SCRAPER_MAX_RESULTS) || 60;
  const maxResults = Math.min(120, Math.max(5, Math.round(Number(body?.maxResults) || maxDefault)));

  if (segment.length < 3) return NextResponse.json({ error: "Informe o segmento/nicho (mín. 3 caracteres)." }, { status: 400 });
  if (!UF_CODES.includes(uf)) return NextResponse.json({ error: "UF inválida." }, { status: 400 });
  if (city.length < 2) return NextResponse.json({ error: "Informe a cidade." }, { status: 400 });

  const db = getDb();
  const queryKey = buildQueryKey(segment, uf, city);

  if (!body?.force) {
    const since = new Date(Date.now() - DEDUP_WINDOW_DAYS * 86_400_000);
    const [existing] = await db
      .select()
      .from(searches)
      .where(
        and(
          eq(searches.queryKey, queryKey),
          or(inArray(searches.status, ["queued", "running"]), and(eq(searches.status, "done"), gte(searches.createdAt, since))),
        ),
      )
      .orderBy(desc(searches.createdAt))
      .limit(1);
    if (existing) {
      return NextResponse.json(
        { error: "duplicate", message: "Já existe uma varredura para este nicho e região.", search: existing },
        { status: 409 },
      );
    }
  }

  const [created] = await db.insert(searches).values({ segment, uf, city, queryKey, maxResults }).returning();
  try {
    await enqueueScan(created.id);
  } catch (err) {
    await db
      .update(searches)
      .set({ status: "failed", error: `Não foi possível enfileirar: ${(err as Error).message}`, finishedAt: new Date() })
      .where(eq(searches.id, created.id));
    return NextResponse.json({ error: "Falha ao enfileirar a varredura." }, { status: 500 });
  }
  return NextResponse.json(created, { status: 201 });
}
