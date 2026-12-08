import type { Lead, Search } from "@/lib/db/schema";

type Jsonify<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };

export type LeadDTO = Jsonify<Lead>;
export type SearchDTO = Jsonify<Search> & { leadCount?: number; altoCount?: number };
