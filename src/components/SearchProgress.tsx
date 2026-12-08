"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LeadsTable } from "@/components/LeadsTable";
import { Card, ProgressBar, SearchStatusBadge, formatDate } from "@/components/ui";
import type { SearchDTO } from "@/lib/client-types";
import { WorkerOfflineNotice, useWorkerStatus } from "@/components/WorkerStatus";

export function SearchProgress({ id }: { id: number }) {
  const [search, setSearch] = useState<SearchDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const active = search?.status === "queued" || search?.status === "running";
  const worker = useWorkerStatus();
  const [resuming, setResuming] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  async function resume() {
    setResuming(true);
    try {
      const res = await fetch(`/api/searches/${id}/resume`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Não foi possível continuar");
      setSearch(data);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setResuming(false);
    }
  }

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/searches/${id}`, { cache: "no-store" });
        if (res.status === 404) throw new Error("Varredura não encontrada");
        if (!res.ok) throw new Error("Erro ao carregar a varredura");
        const data = (await res.json()) as SearchDTO;
        if (!alive) return;
        setSearch(data);
        if (data.status === "queued" || data.status === "running") timer = setTimeout(load, 2000);
      } catch (err) {
        if (alive) setError((err as Error).message);
      }
    };
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, reloadKey]);

  if (error) return <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>;
  if (!search) return <p className="text-sm text-slate-500">Carregando…</p>;

  const tone = search.status === "failed" ? "rose" : search.status === "blocked" ? "orange" : search.status === "done" ? "emerald" : "indigo";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link href="/historico" className="text-sm text-slate-500 hover:text-slate-700">
            ← Histórico
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">{search.segment}</h1>
          <p className="text-sm text-slate-600">
            {search.city} · {search.uf} · iniciada em {formatDate(search.createdAt)}
          </p>
        </div>
        <SearchStatusBadge status={search.status} />
      </div>

      <Card className="space-y-3 p-5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">
            {search.status === "queued" && "Aguardando o robô na fila…"}
            {search.status === "running" &&
              (search.processedCount + search.failedCount === 0
                ? `Listando empresas no Google Maps… ${search.foundCount} encontradas`
                : `Lendo fichas: ${search.processedCount + search.failedCount} de ${search.foundCount}`)}
            {search.status === "done" && `Concluída: ${search.processedCount} empresas coletadas`}
            {search.status === "failed" && "A varredura falhou"}
            {search.status === "blocked" && "O Google pediu verificação (CAPTCHA). Varredura interrompida."}
          </span>
          <span className="tabular-nums text-slate-500">{search.progress}%</span>
        </div>
        <ProgressBar value={search.progress} tone={tone} />
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
          <span>Encontradas: {search.foundCount}</span>
          <span>Coletadas: {search.processedCount}</span>
          {search.failedCount > 0 && <span>Falharam: {search.failedCount}</span>}
          <span>Limite: {search.maxResults}</span>
        </div>
        {search.status === "queued" && worker?.online === false && <WorkerOfflineNotice />}
        {search.error && (
          <p className={`rounded-lg px-3 py-2 text-sm ${search.status === "blocked" ? "bg-orange-50 text-orange-800" : "bg-rose-50 text-rose-700"}`}>
            {search.error}
            {search.status === "blocked" && " Os leads coletados até aqui foram mantidos. Aguarde alguns minutos ou troque de rede antes de tentar de novo."}
          </p>
        )}
        {(search.status === "failed" || search.status === "blocked") && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={resume}
              disabled={resuming}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {resuming ? "Enviando…" : "Continuar varredura"}
            </button>
            <span className="text-xs text-slate-500">Retoma das fichas que faltaram; as já coletadas não são repetidas.</span>
          </div>
        )}
      </Card>

      <LeadsTable searchId={id} live={active} />
    </div>
  );
}
