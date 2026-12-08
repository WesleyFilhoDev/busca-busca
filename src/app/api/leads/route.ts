import { NextResponse } from "next/server";
import { count, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { leads } from "@/lib/db/schema";
import { buildLeadOrder, buildLeadWhere, parseLeadFilters } from "@/lib/leads/filters";

export async function GET(req: Request) {
  const filters = parseLeadFilters(new URL(req.url).searchParams);
  const where = buildLeadWhere(filters);
  const db = getDb();
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 50;

  const [items, [stats]] = await Promise.all([
    db
      .select()
      .from(leads)
      .where(where)
      .orderBy(...buildLeadOrder(filters))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({
        total: count(),
        alto: sql<number>`count(*) filter (where ${leads.potential} = 'alto')::int`,
        medio: sql<number>`count(*) filter (where ${leads.potential} = 'medio')::int`,
        baixo: sql<number>`count(*) filter (where ${leads.potential} = 'baixo')::int`,
        semSite: sql<number>`count(*) filter (where ${leads.hasOwnSite} = false)::int`,
        whatsapp: sql<number>`count(*) filter (where ${leads.whatsappUrl} is not null)::int`,
      })
      .from(leads)
      .where(where),
  ]);

  return NextResponse.json({ items, total: stats.total, stats, page, pageSize });
}
