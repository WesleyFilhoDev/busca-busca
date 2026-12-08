import "dotenv/config";
import { and, asc, eq, gt, ne, sql } from "drizzle-orm";
import { getDb, getPool } from "@/lib/db/client";
import { searchPlaces, searches, workerHeartbeats } from "@/lib/db/schema";
import { hostname } from "node:os";
import { buildLead } from "@/lib/leads/build";
import { upsertLeadForSearch } from "@/lib/leads/repository";
import { classifyWebsite } from "@/lib/leads/url-classifier";
import { enqueueScan, getBoss, SCAN_QUEUE, type ScanJob } from "@/lib/queue";
import { HEARTBEAT_ONLINE_MS } from "@/lib/constants";
import { analyzeWebsite } from "@/scraper/enrich";
import { scrapeGoogleMaps } from "@/scraper/maps";
import { BlockedError } from "@/scraper/stealth";
import { BrowserLaunchError, browserSetupHint } from "@/scraper/browser";

const LIST_PHASE = 20; // % da barra reservada para a listagem
const WORKER_ID = `${hostname()}:${process.pid}`;
let currentSearchId: number | null = null;

async function heartbeat() {
  await getDb()
    .insert(workerHeartbeats)
    .values({ id: WORKER_ID, lastSeen: new Date(), currentSearchId })
    .onConflictDoUpdate({ target: workerHeartbeats.id, set: { lastSeen: new Date(), currentSearchId } })
    .catch((err) => console.error("[worker] falha no heartbeat:", (err as Error).message));
}

/** Primeira linha da mensagem, sem códigos ANSI nem "Call log" do Playwright. */
function cleanError(err: unknown): string {
  if (err instanceof BrowserLaunchError) {
    const first = err.failures[0];
    const reason = first?.browserLog.at(-1) ?? first?.error ?? "motivo desconhecido";
    return `Não foi possível abrir o navegador do robô (${reason.slice(0, 160)}). ${browserSetupHint(process.platform, err.failures)}`;
  }
  const raw = err instanceof Error ? err.message : String(err);
  const line = raw.replace(/\u001b\[[0-9;]*m/g, "").split("\n")[0].trim();
  if (/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_PROXY/.test(line)) {
    return `Sem acesso ao Google Maps a partir do worker (${line.match(/net::\w+/)?.[0] ?? "erro de rede"}).`;
  }
  if (/browserType\.launch|Executable doesn't exist|Target page, context or browser has been closed/i.test(line)) {
    return `O navegador do robô fechou inesperadamente (${line.slice(0, 160)}). ${browserSetupHint(process.platform, [{ error: line, browserLog: [] }])}`;
  }
  return line.slice(0, 500);
}

async function updateSearch(id: number, values: Partial<typeof searches.$inferInsert>) {
  await getDb().update(searches).set(values).where(eq(searches.id, id));
}

export async function runScan(searchId: number) {
  const db = getDb();
  const [search] = await db.select().from(searches).where(eq(searches.id, searchId));
  if (!search) throw new Error(`Varredura ${searchId} não encontrada`);
  if (search.status === "done") return;

  const log = (msg: string) => console.log(`[scan ${searchId}] ${msg}`);
  currentSearchId = searchId;
  await heartbeat();

  // Retomada: se a lista de fichas já foi salva, pula a listagem e as fichas já processadas.
  const saved = await db.select().from(searchPlaces).where(eq(searchPlaces.searchId, searchId)).orderBy(asc(searchPlaces.idx));
  const resumeLinks = saved.map((p) => p.url);
  const skipIndexes = new Set(saved.filter((p) => p.status !== "pending").map((p) => p.idx));
  const resuming = saved.length > 0;

  await updateSearch(searchId, {
    status: "running",
    startedAt: search.startedAt ?? new Date(),
    finishedAt: null,
    progress: resuming ? Math.max(search.progress, LIST_PHASE) : 1,
    error: null,
  });

  const placeProgress = (done: number, total: number) => LIST_PHASE + Math.round((done / total) * (100 - LIST_PHASE - 1));
  let handled = skipIndexes.size;
  const markPlace = (idx: number, status: "done" | "failed") =>
    db
      .update(searchPlaces)
      .set({ status })
      .where(and(eq(searchPlaces.searchId, searchId), eq(searchPlaces.idx, idx)));

  try {
    await scrapeGoogleMaps(
      { segment: search.segment, city: search.city, uf: search.uf, maxResults: search.maxResults },
      {
        log,
        resumeLinks: resuming ? resumeLinks : undefined,
        skipIndexes,
        onListProgress: (found) =>
          updateSearch(searchId, {
            foundCount: found,
            progress: Math.max(1, Math.round((found / search.maxResults) * LIST_PHASE)),
          }),
        onListComplete: async (total, links) => {
          if (links.length) {
            await db
              .insert(searchPlaces)
              .values(links.map((url, idx) => ({ searchId, idx, url })))
              .onConflictDoNothing();
          }
          await updateSearch(searchId, { foundCount: total, progress: LIST_PHASE });
        },
        onPlace: async (place, index, total) => {
          const { type } = classifyWebsite(place.website);
          const site = type === "own" && place.website ? await analyzeWebsite(place.website) : null;
          const lead = buildLead(place, { segment: search.segment, city: search.city, uf: search.uf }, site);
          await upsertLeadForSearch(searchId, lead);
          await markPlace(index, "done");
          handled++;
          await db
            .update(searches)
            .set({ processedCount: sql`${searches.processedCount} + 1`, progress: placeProgress(handled, total) })
            .where(eq(searches.id, searchId));
          log(`${index + 1}/${total} ${lead.name} → ${lead.potential} (${lead.score})`);
        },
        onPlaceError: async (_url, _err, index, total) => {
          await markPlace(index, "failed");
          handled++;
          await db
            .update(searches)
            .set({ failedCount: sql`${searches.failedCount} + 1`, progress: placeProgress(handled, total) })
            .where(eq(searches.id, searchId));
        },
      },
    );
    await updateSearch(searchId, { status: "done", progress: 100, finishedAt: new Date() });
    log("concluída");
  } catch (err) {
    const blocked = err instanceof BlockedError;
    await updateSearch(searchId, {
      status: blocked ? "blocked" : "failed",
      error: cleanError(err),
      finishedAt: new Date(),
    });
    log(`${blocked ? "bloqueada" : "falhou"}: ${(err as Error).message}`);
  } finally {
    currentSearchId = null;
    await heartbeat();
  }
}

/**
 * Varreduras que ficaram "Em andamento" porque o worker foi fechado no meio
 * (Ctrl+C, computador suspenso…) voltam para a fila e continuam de onde pararam.
 */
async function recoverInterrupted() {
  const db = getDb();
  const stuck = await db.select({ id: searches.id }).from(searches).where(eq(searches.status, "running"));
  if (!stuck.length) return;
  const since = new Date(Date.now() - HEARTBEAT_ONLINE_MS);
  const alive = await db
    .select({ id: workerHeartbeats.id, searchId: workerHeartbeats.currentSearchId })
    .from(workerHeartbeats)
    .where(and(gt(workerHeartbeats.lastSeen, since), ne(workerHeartbeats.id, WORKER_ID)));
  const busy = new Set(alive.map((w) => w.searchId).filter((v): v is number => v !== null));
  for (const { id } of stuck) {
    if (busy.has(id)) continue;
    await updateSearch(id, { status: "queued" });
    await enqueueScan(id);
    console.log(`[worker] varredura ${id} interrompida anteriormente: retomando`);
  }
}

async function main() {
  const boss = await getBoss();
  await heartbeat();
  const beat = setInterval(heartbeat, 10_000);
  await recoverInterrupted().catch((err) => console.error("[worker] falha ao retomar varreduras:", err));
  console.log(`[worker] aguardando jobs na fila "${SCAN_QUEUE}"`);
  // Uma varredura por vez: um único navegador e ritmo previsível (RNF02).
  await boss.work<ScanJob>(SCAN_QUEUE, { batchSize: 1, pollingIntervalSeconds: 2 }, async ([job]) => {
    await runScan(job.data.searchId);
  });

  const shutdown = async () => {
    console.log("[worker] encerrando…");
    clearInterval(beat);
    await getDb().delete(workerHeartbeats).where(eq(workerHeartbeats.id, WORKER_ID)).catch(() => {});
    await boss.stop({ graceful: true, timeout: 30_000 }).catch(() => {});
    await getPool().end().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
