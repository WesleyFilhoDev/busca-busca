import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { searches } from "@/lib/db/schema";
import { enqueueScan } from "@/lib/queue";

/** Continua uma varredura que falhou ou foi bloqueada, a partir das fichas que faltaram. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "id inválido" }, { status: 400 });

  const [row] = await getDb()
    .update(searches)
    .set({ status: "queued", error: null, finishedAt: null })
    .where(and(eq(searches.id, id), inArray(searches.status, ["failed", "blocked"])))
    .returning();
  if (!row) return NextResponse.json({ error: "Só é possível continuar varreduras que falharam ou foram bloqueadas." }, { status: 409 });

  try {
    await enqueueScan(id);
  } catch (err) {
    await getDb()
      .update(searches)
      .set({ status: "failed", error: `Não foi possível enfileirar: ${(err as Error).message}`, finishedAt: new Date() })
      .where(eq(searches.id, id));
    return NextResponse.json({ error: "Falha ao enfileirar." }, { status: 500 });
  }
  return NextResponse.json(row);
}
