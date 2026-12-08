"use client";

import { useEffect, useState } from "react";

export type WorkerState = { online: boolean | null; lastSeen: string | null };

/** Consulta /api/worker periodicamente. online=null => desconhecido (ex.: tabela ainda não criada). */
export function useWorkerStatus(intervalMs = 5000): WorkerState | null {
  const [state, setState] = useState<WorkerState | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/worker", { cache: "no-store" });
        if (res.ok && alive) setState(await res.json());
      } catch {
        /* ignora */
      }
    };
    const first = setTimeout(load, 0);
    const t = setInterval(load, intervalMs);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(t);
    };
  }, [intervalMs]);
  return state;
}

export function WorkerBadge() {
  const s = useWorkerStatus(10_000);
  if (!s || s.online === null) return null;
  return (
    <span
      title={s.online ? "O robô (npm run worker) está rodando" : "Rode `npm run worker` em outro terminal"}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
        s.online ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.online ? "bg-emerald-500" : "bg-rose-500"}`} />
      Robô {s.online ? "online" : "offline"}
    </span>
  );
}

export function WorkerOfflineNotice() {
  return (
    <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
      O robô (worker) não está rodando. Abra outro terminal na pasta do projeto e rode <code className="font-semibold">npm run worker</code>.
      A varredura começa sozinha assim que ele ligar.
    </p>
  );
}
