import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { leads } from "@/lib/db/schema";
import { CRM_STATUSES, type CrmStatus } from "@/lib/leads/filters";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "id inválido" }, { status: 400 });
  const body = (await req.json().catch(() => null)) as { crmStatus?: string; notes?: string | null } | null;

  const set: { crmStatus?: CrmStatus; notes?: string | null } = {};
  if (body?.crmStatus !== undefined) {
    if (!(CRM_STATUSES as readonly string[]).includes(body.crmStatus))
      return NextResponse.json({ error: "status inválido" }, { status: 400 });
    set.crmStatus = body.crmStatus as CrmStatus;
  }
  if (body?.notes !== undefined) set.notes = body.notes?.slice(0, 2000) || null;
  if (!Object.keys(set).length) return NextResponse.json({ error: "nada para atualizar" }, { status: 400 });

  const [row] = await getDb()
    .update(leads)
    .set({ ...set, updatedAt: sql`now()` })
    .where(eq(leads.id, id))
    .returning();
  if (!row) return NextResponse.json({ error: "não encontrado" }, { status: 404 });
  return NextResponse.json(row);
}
