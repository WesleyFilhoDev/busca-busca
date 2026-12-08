import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

type Db = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __bbPool?: Pool; __bbDb?: Db };

export function getPool(): Pool {
  if (!globalForDb.__bbPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL não configurada");
    globalForDb.__bbPool = new Pool({ connectionString, max: 5 });
  }
  return globalForDb.__bbPool;
}

export function getDb(): Db {
  if (!globalForDb.__bbDb) globalForDb.__bbDb = drizzle(getPool(), { schema });
  return globalForDb.__bbDb;
}
