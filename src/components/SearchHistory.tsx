"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, ProgressBar, SearchStatusBadge, formatDate } from "@/components/ui";
import type { SearchDTO } from "@/lib/client-types";

export function SearchHistory({ limit }: { limit?: number }) {
  const [rows, setRows] = useState<SearchDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/searches", { cache: "no-store" });
        if (!res.ok) throw new Error("Não foi possível carregar o histórico");
        const data = (await res.json()) as SearchDTO[];
        if (!active) return;
        setRows(data);
        setError(null);
        if (data.some((s) => s.status === "queued" || s.status === "running")) timer = setTimeout(load, 3000);
      } catch (err) {
        if (active) setError((err as Error).message);
      }
    };
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  const list = limit ? rows?.slice(0, limit) : rows;

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
        <h2 className="font-semibold">Varreduras {limit ? "recentes" : ""}</h2>
        {limit && rows && rows.length > limit && (
          <Link href="/historico" className="text-sm font-medium text-indigo-600 hover:underline">
            Ver todas
          </Link>
        )}
      </div>
      {error && <p className="px-5 py-4 text-sm text-rose-600">{error}</p>}
      {!rows && !error && <p className="px-5 py-4 text-sm text-slate-500">Carregando…</p>}
      {list && list.length === 0 && <p className="px-5 py-8 text-center text-sm text-slate-500">Nenhuma varredura ainda. Comece acima!</p>}
      {list && list.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {list.map((s) => (
            <li key={s.id}>
              <Link href={`/varreduras/${s.id}`} className="flex flex-col gap-2 px-5 py-3 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-6">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{s.segment}</p>
                  <p className="text-sm text-slate-500">
                    {s.city} · {s.uf} · {formatDate(s.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-sm text-slate-600">
                  {(s.status === "running" || s.status === "queued") && (
                    <div className="w-28">
                      <ProgressBar value={s.progress} />
                    </div>
                  )}
                  <span className="whitespace-nowrap">
                    <strong>{s.leadCount ?? 0}</strong> leads
                  </span>
                  <span className="whitespace-nowrap text-emerald-700">
                    <strong>{s.altoCount ?? 0}</strong> alto
                  </span>
                  <SearchStatusBadge status={s.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
