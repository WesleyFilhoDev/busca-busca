import { and, asc, desc, eq, exists, ilike, inArray, isNotNull, or, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { leads, searchLeads } from "@/lib/db/schema";

export const POTENTIALS = ["alto", "medio", "baixo"] as const;
export const CRM_STATUSES = ["novo", "contatado", "negociando", "descartado"] as const;
export type CrmStatus = (typeof CRM_STATUSES)[number];

export type LeadFilters = {
  q?: string;
  potential?: (typeof POTENTIALS)[number][];
  crm?: CrmStatus[];
  noSite?: boolean;
  whatsapp?: boolean;
  instagram?: boolean;
  searchId?: number;
  city?: string;
  segment?: string;
  sort?: "score" | "rating" | "reviews" | "name" | "created";
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
};

const csv = (v: string | null) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);
const bool = (v: string | null) => v === "1" || v === "true";

export function parseLeadFilters(params: URLSearchParams): LeadFilters {
  const potential = csv(params.get("potential")).filter((p): p is (typeof POTENTIALS)[number] =>
    (POTENTIALS as readonly string[]).includes(p),
  );
  const crm = csv(params.get("crm")).filter((p): p is CrmStatus => (CRM_STATUSES as readonly string[]).includes(p));
  const searchId = Number(params.get("searchId"));
  const sort = params.get("sort");
  return {
    q: params.get("q")?.trim() || undefined,
    potential: potential.length ? potential : undefined,
    crm: crm.length ? crm : undefined,
    noSite: bool(params.get("noSite")),
    whatsapp: bool(params.get("whatsapp")),
    instagram: bool(params.get("instagram")),
    searchId: Number.isInteger(searchId) && searchId > 0 ? searchId : undefined,
    city: params.get("city")?.trim() || undefined,
    segment: params.get("segment")?.trim() || undefined,
    sort: (["score", "rating", "reviews", "name", "created"] as const).find((s) => s === sort) ?? "score",
    dir: params.get("dir") === "asc" ? "asc" : "desc",
    page: Math.max(1, Number(params.get("page")) || 1),
    pageSize: Math.min(200, Math.max(10, Number(params.get("pageSize")) || 50)),
  };
}

export function buildLeadWhere(f: LeadFilters): SQL | undefined {
  const conds: (SQL | undefined)[] = [];
  if (f.q) {
    const like = `%${f.q.replace(/[%_]/g, "\\$&")}%`;
    conds.push(or(ilike(leads.name, like), ilike(leads.address, like), ilike(leads.phoneE164, like)));
  }
  if (f.potential?.length) conds.push(inArray(leads.potential, f.potential));
  if (f.crm?.length) conds.push(inArray(leads.crmStatus, f.crm));
  if (f.noSite) conds.push(eq(leads.hasOwnSite, false));
  if (f.whatsapp) conds.push(isNotNull(leads.whatsappUrl));
  if (f.instagram) conds.push(isNotNull(leads.instagramUrl));
  if (f.city) conds.push(ilike(leads.city, f.city));
  if (f.segment) conds.push(ilike(leads.segment, f.segment));
  if (f.searchId) {
    conds.push(
      exists(
        // subconsulta correlacionada: o lead pertence à varredura escolhida
        getSearchLeadSubquery(f.searchId),
      ),
    );
  }
  const filtered = conds.filter(Boolean) as SQL[];
  return filtered.length ? and(...filtered) : undefined;
}

function getSearchLeadSubquery(searchId: number) {
  return getDb()
    .select({ one: searchLeads.leadId })
    .from(searchLeads)
    .where(and(eq(searchLeads.leadId, leads.id), eq(searchLeads.searchId, searchId)));
}

export function buildLeadOrder(f: LeadFilters) {
  const col = {
    score: leads.score,
    rating: leads.rating,
    reviews: leads.reviewsCount,
    name: leads.name,
    created: leads.createdAt,
  }[f.sort ?? "score"];
  const primary = f.dir === "asc" ? asc(col) : desc(col);
  return [primary, desc(leads.reviewsCount), asc(leads.id)];
}
