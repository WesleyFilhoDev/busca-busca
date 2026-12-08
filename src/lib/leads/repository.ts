import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { leads, searchLeads, type NewLead } from "@/lib/db/schema";

/**
 * Upsert por place_key: atualiza os dados coletados, preservando status de CRM e anotações,
 * e vincula o lead à varredura.
 */
export async function upsertLeadForSearch(searchId: number, lead: NewLead): Promise<number> {
  const db = getDb();
  const { placeKey, ...data } = lead;
  const [row] = await db
    .insert(leads)
    .values(lead)
    .onConflictDoUpdate({
      target: leads.placeKey,
      set: { ...data, updatedAt: sql`now()` },
    })
    .returning({ id: leads.id });
  void placeKey;
  await db.insert(searchLeads).values({ searchId, leadId: row.id }).onConflictDoNothing();
  return row.id;
}
