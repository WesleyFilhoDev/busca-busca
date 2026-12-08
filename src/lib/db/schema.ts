import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const searchStatus = pgEnum("search_status", ["queued", "running", "done", "failed", "blocked"]);
export const websiteType = pgEnum("website_type", ["own", "social", "aggregator", "none"]);
export const potentialLevel = pgEnum("potential_level", ["alto", "medio", "baixo"]);
export const crmStatus = pgEnum("crm_status", ["novo", "contatado", "negociando", "descartado"]);

export const searches = pgTable(
  "searches",
  {
    id: serial("id").primaryKey(),
    segment: text("segment").notNull(),
    uf: text("uf").notNull(),
    city: text("city").notNull(),
    queryKey: text("query_key").notNull(),
    maxResults: integer("max_results").notNull().default(60),
    status: searchStatus("status").notNull().default("queued"),
    progress: integer("progress").notNull().default(0),
    foundCount: integer("found_count").notNull().default(0),
    processedCount: integer("processed_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("searches_query_key_idx").on(t.queryKey)],
);

export const leads = pgTable(
  "leads",
  {
    id: serial("id").primaryKey(),
    placeKey: text("place_key").notNull().unique(),
    name: text("name").notNull(),
    segment: text("segment"),
    city: text("city"),
    uf: text("uf"),
    address: text("address"),
    phoneRaw: text("phone_raw"),
    phoneE164: text("phone_e164"),
    isMobile: boolean("is_mobile").notNull().default(false),
    whatsappUrl: text("whatsapp_url"),
    rating: real("rating"),
    reviewsCount: integer("reviews_count").notNull().default(0),
    websiteUrl: text("website_url"),
    websiteType: websiteType("website_type").notNull().default("none"),
    hasOwnSite: boolean("has_own_site").notNull().default(false),
    instagramUrl: text("instagram_url"),
    mapsUrl: text("maps_url"),
    siteResponsive: boolean("site_responsive"),
    siteOutdated: boolean("site_outdated"),
    score: integer("score").notNull().default(0),
    potential: potentialLevel("potential").notNull().default("baixo"),
    scoreReasons: text("score_reasons").array().notNull().default([]),
    crmStatus: crmStatus("crm_status").notNull().default("novo"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("leads_score_idx").on(t.score), index("leads_potential_idx").on(t.potential)],
);

export const searchLeads = pgTable(
  "search_leads",
  {
    searchId: integer("search_id")
      .notNull()
      .references(() => searches.id, { onDelete: "cascade" }),
    leadId: integer("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.searchId, t.leadId] })],
);

export const placeStatus = pgEnum("place_status", ["pending", "done", "failed"]);

/** Fichas listadas em cada varredura: permite retomar de onde parou se o worker for interrompido. */
export const searchPlaces = pgTable(
  "search_places",
  {
    searchId: integer("search_id")
      .notNull()
      .references(() => searches.id, { onDelete: "cascade" }),
    idx: integer("idx").notNull(),
    url: text("url").notNull(),
    status: placeStatus("status").notNull().default("pending"),
  },
  (t) => [primaryKey({ columns: [t.searchId, t.idx] })],
);

/** Sinal de vida do worker (para a interface avisar quando o robô está desligado). */
export const workerHeartbeats = pgTable("worker_heartbeats", {
  id: text("id").primaryKey(),
  lastSeen: timestamp("last_seen", { withTimezone: true }).notNull().defaultNow(),
  currentSearchId: integer("current_search_id"),
});

export type Search = typeof searches.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
