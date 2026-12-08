import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { searches } from "@/lib/db/schema";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "id inválido" }, { status: 400 });
  const [row] = await getDb().select().from(searches).where(eq(searches.id, id));
  if (!row) return NextResponse.json({ error: "não encontrada" }, { status: 404 });
  return NextResponse.json(row);
}
