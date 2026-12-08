"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Card, formatDate } from "@/components/ui";
import { WorkerBadge } from "@/components/WorkerStatus";
import { SEGMENT_SUGGESTIONS, UFS } from "@/lib/constants";
import type { SearchDTO } from "@/lib/client-types";

const cityCache = new Map<string, string[]>();

async function fetchCities(uf: string): Promise<string[]> {
  if (cityCache.has(uf)) return cityCache.get(uf)!;
  const res = await fetch(
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`,
  );
  if (!res.ok) throw new Error("IBGE indisponível");
  const data = (await res.json()) as { nome: string }[];
  const names = data.map((c) => c.nome);
  cityCache.set(uf, names);
  return names;
}

export function SearchForm() {
  const router = useRouter();
  const [segment, setSegment] = useState("");
  const [uf, setUf] = useState("SP");
  const [city, setCity] = useState("");
  const [maxResults, setMaxResults] = useState(60);
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<SearchDTO | null>(null);

  useEffect(() => {
    let active = true;
    fetchCities(uf)
      .then((list) => active && setCities(list))
      .catch(() => active && setCities([]));
    return () => {
      active = false;
    };
  }, [uf]);

  async function submit(force = false) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/searches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ segment, uf, city, maxResults, force }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setDuplicate(data.search);
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "Erro ao iniciar a varredura");
      router.push(`/varreduras/${data.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const cityValid =
    !cities.length ||
    cities.some((c) => c.toLowerCase() === city.trim().toLowerCase());

  return (
    <Card className="p-5 sm:p-6">
      <form
        className="grid gap-4 sm:grid-cols-12"
        onSubmit={(e) => {
          e.preventDefault();
          setDuplicate(null);
          submit(false);
        }}
      >
        <label className="sm:col-span-5">
          <span className="mb-1 block text-sm font-medium text-slate-700">
            Segmento / nicho
          </span>
          <input
            required
            minLength={3}
            list="segments"
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
            placeholder="ex.: clínicas odontológicas"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          <datalist id="segments">
            {SEGMENT_SUGGESTIONS.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>

        <label className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium text-slate-700">
            Estado (UF)
          </span>
          <select
            value={uf}
            onChange={(e) => {
              setUf(e.target.value);
              setCity("");
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            {UFS.map(([code, name]) => (
              <option key={code} value={code}>
                {code} · {name}
              </option>
            ))}
          </select>
        </label>

        <label className="sm:col-span-3">
          <span className="mb-1 block text-sm font-medium text-slate-700">
            Cidade
          </span>
          <input
            required
            list="cities"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder={
              cities.length ? `${cities.length} municípios` : "Digite a cidade"
            }
            className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 ${
              city && !cityValid
                ? "border-amber-400 focus:ring-amber-100"
                : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-100"
            }`}
          />
          <datalist id="cities">
            {cities.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {city && !cityValid && (
            <span className="mt-1 block text-xs text-amber-600">
              Cidade não encontrada no IBGE para {uf}.
            </span>
          )}
        </label>

        <label className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium text-slate-700">
            Máx. resultados
          </span>
          <input
            type="number"
            min={5}
            max={120}
            step={5}
            value={maxResults}
            onChange={(e) => setMaxResults(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </label>

        <div className="flex flex-col gap-3 sm:col-span-12 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            O robô roda em segundo plano, num ritmo humano (alguns segundos por
            empresa). Você pode sair da página.
          </p>
          <div className="flex items-center justify-end gap-3">
            <WorkerBadge />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {loading ? "Enviando…" : "Iniciar Varredura"}
            </button>
          </div>
        </div>
      </form>

      {error && (
        <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      )}

      {duplicate && (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p>
            {duplicate.status === "done" ? (
              <>
                Esse nicho e essa região já foram varridos em{" "}
                <strong>{formatDate(duplicate.createdAt)}</strong>.
              </>
            ) : (
              <>Já existe uma varredura igual em andamento.</>
            )}
          </p>
          <div className="flex gap-2">
            <Link
              href={`/varreduras/${duplicate.id}`}
              className="rounded-md bg-white px-3 py-1.5 font-medium text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
            >
              Ver resultados
            </Link>
            {duplicate.status === "done" && (
              <button
                onClick={() => submit(true)}
                disabled={loading}
                className="rounded-md bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700"
              >
                Forçar nova varredura
              </button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
