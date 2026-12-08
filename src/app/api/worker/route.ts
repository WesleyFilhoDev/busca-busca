import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { workerHeartbeats } from "@/lib/db/schema";
import { HEARTBEAT_ONLINE_MS } from "@/lib/constants";


export async function GET() {
  try {
    const [last] = await getDb().select().from(workerHeartbeats).orderBy(desc(workerHeartbeats.lastSeen)).limit(1);
    const online = Boolean(last && Date.now() - new Date(last.lastSeen).getTime() < HEARTBEAT_ONLINE_MS);
    return NextResponse.json({ online, lastSeen: last?.lastSeen ?? null, currentSearchId: online ? last?.currentSearchId ?? null : null });
  } catch {
    // tabela ainda não criada (db:push pendente) => não sabemos; não alarmar
    return NextResponse.json({ online: null, lastSeen: null, currentSearchId: null });
  }
}
