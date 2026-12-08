import "dotenv/config";
import { eq, sql } from "drizzle-orm";
import { getDb, getPool } from "@/lib/db/client";
import { searches } from "@/lib/db/schema";
import { buildLead } from "@/lib/leads/build";
import { upsertLeadForSearch } from "@/lib/leads/repository";
import { classifyWebsite } from "@/lib/leads/url-classifier";
import { getBoss, SCAN_QUEUE, type ScanJob } from "@/lib/queue";
import { analyzeWebsite } from "@/scraper/enrich";
import { scrapeGoogleMaps } from "@/scraper/maps";
import { BlockedError } from "@/scraper/stealth";
import { BrowserLaunchError, browserSetupHint } from "@/scraper/browser";

const LIST_PHASE = 20; // % da barra reservada para a listagem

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

  const log = (msg: string) => console.log(`[scan ${searchId}] ${msg}`);
  await updateSearch(searchId, { status: "running", startedAt: new Date(), progress: 1, error: null });

  try {
    await scrapeGoogleMaps(
      { segment: search.segment, city: search.city, uf: search.uf, maxResults: search.maxResults },
      {
        log,
        onListProgress: (found) =>
          updateSearch(searchId, {
            foundCount: found,
            progress: Math.max(1, Math.round((found / search.maxResults) * LIST_PHASE)),
          }),
        onListComplete: (total) => updateSearch(searchId, { foundCount: total, progress: LIST_PHASE }),
        onPlace: async (place, index, total) => {
          const { type } = classifyWebsite(place.website);
          const site = type === "own" && place.website ? await analyzeWebsite(place.website) : null;
          const lead = buildLead(place, { segment: search.segment, city: search.city, uf: search.uf }, site);
          await upsertLeadForSearch(searchId, lead);
          await db
            .update(searches)
            .set({
              processedCount: sql`${searches.processedCount} + 1`,
              progress: LIST_PHASE + Math.round(((index + 1) / total) * (100 - LIST_PHASE - 1)),
            })
            .where(eq(searches.id, searchId));
          log(`${index + 1}/${total} ${lead.name} → ${lead.potential} (${lead.score})`);
        },
        onPlaceError: async (_url, _err, index, total) => {
          await db
            .update(searches)
            .set({
              failedCount: sql`${searches.failedCount} + 1`,
              progress: LIST_PHASE + Math.round(((index + 1) / total) * (100 - LIST_PHASE - 1)),
            })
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
  }
}

async function main() {
  const boss = await getBoss();
  console.log(`[worker] aguardando jobs na fila "${SCAN_QUEUE}"`);
  // Uma varredura por vez: um único navegador e ritmo previsível (RNF02).
  await boss.work<ScanJob>(SCAN_QUEUE, { batchSize: 1, pollingIntervalSeconds: 2 }, async ([job]) => {
    await runScan(job.data.searchId);
  });

  const shutdown = async () => {
    console.log("[worker] encerrando…");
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
