import { PgBoss } from "pg-boss";

export const SCAN_QUEUE = "scan";

export type ScanJob = { searchId: number };

const g = globalThis as unknown as { __bbBoss?: Promise<PgBoss> };

export function getBoss(): Promise<PgBoss> {
  if (!g.__bbBoss) {
    g.__bbBoss = (async () => {
      const connectionString = process.env.DATABASE_URL;
      if (!connectionString) throw new Error("DATABASE_URL não configurada");
      const boss = new PgBoss({ connectionString, max: 3 });
      boss.on("error", (err) => console.error("[pg-boss]", err));
      await boss.start();
      await boss.createQueue(SCAN_QUEUE).catch(() => {});
      return boss;
    })().catch((err) => {
      g.__bbBoss = undefined;
      throw err;
    });
  }
  return g.__bbBoss;
}

export async function enqueueScan(searchId: number) {
  const boss = await getBoss();
  // Varreduras podem levar dezenas de minutos: aumenta o prazo de expiração.
  return boss.send(SCAN_QUEUE, { searchId } satisfies ScanJob, {
    expireInSeconds: 60 * 60 * 2,
    retryLimit: 0,
  });
}
