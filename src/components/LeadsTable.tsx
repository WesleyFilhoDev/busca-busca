"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { CRM_STYLE, Card, PotentialBadge, Stars } from "@/components/ui";
import { CRM_LABEL, WEBSITE_LABEL } from "@/lib/constants";
import type { LeadDTO } from "@/lib/client-types";
import { formatPhoneBR } from "@/lib/format";
import { DEFAULT_TEMPLATE, loadTemplate, renderTemplate, saveTemplate, whatsappLink } from "@/lib/whatsapp-template";

type Stats = { total: number; alto: number; medio: number; baixo: number; semSite: number; whatsapp: number };
type Response = { items: LeadDTO[]; total: number; stats: Stats; page: number; pageSize: number };

type Chip = "noSite" | "alto" | "medio" | "baixo" | "whatsapp" | "instagram";
const CHIPS: { key: Chip; label: string }[] = [
  { key: "noSite", label: "Sem Site" },
  { key: "alto", label: "Potencial Alto" },
  { key: "medio", label: "Potencial Médio" },
  { key: "baixo", label: "Potencial Baixo" },
  { key: "whatsapp", label: "Com WhatsApp" },
  { key: "instagram", label: "Com Instagram" },
];

const SORTS = [
  { value: "score", label: "Maior potencial" },
  { value: "reviews", label: "Mais avaliações" },
  { value: "rating", label: "Melhor nota" },
  { value: "name", label: "Nome (A–Z)" },
  { value: "created", label: "Mais recentes" },
];

const PAGE_SIZE = 50;

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function LeadsTable({ searchId, live = false }: { searchId?: number; live?: boolean }) {
  const [chips, setChips] = useState<Set<Chip>>(new Set());
  const [crm, setCrm] = useState<string>("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("score");
  const [pageState, setPageState] = useState<{ key: string; page: number }>({ key: "", page: 1 });
  const [data, setData] = useState<(Response & { key: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [template, setTemplate] = useState(() => (typeof window === "undefined" ? DEFAULT_TEMPLATE : loadTemplate()));
  const [editingTemplate, setEditingTemplate] = useState(false);
  const [toast, setToast] = useState<{ lead: LeadDTO } | null>(null);
  const debouncedQ = useDebounced(q, 350);

  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (searchId) p.set("searchId", String(searchId));
    const potential = (["alto", "medio", "baixo"] as const).filter((k) => chips.has(k));
    if (potential.length) p.set("potential", potential.join(","));
    if (chips.has("noSite")) p.set("noSite", "1");
    if (chips.has("whatsapp")) p.set("whatsapp", "1");
    if (chips.has("instagram")) p.set("instagram", "1");
    if (crm) p.set("crm", crm);
    if (debouncedQ) p.set("q", debouncedQ);
    p.set("sort", sort);
    p.set("dir", sort === "name" ? "asc" : "desc");
    return p;
  }, [searchId, chips, crm, debouncedQ, sort]);

  // Ao mudar qualquer filtro a paginação volta para a página 1.
  const paramsKey = params.toString();
  const page = pageState.key === paramsKey ? pageState.page : 1;
  const setPage = (fn: (p: number) => number) => setPageState({ key: paramsKey, page: fn(page) });
  const requestKey = `${paramsKey}&page=${page}`;
  const loading = data !== null && data.key !== requestKey;

  const load = useCallback(async () => {
    try {
      const p = new URLSearchParams(params);
      p.set("page", String(page));
      p.set("pageSize", String(PAGE_SIZE));
      const res = await fetch(`/api/leads?${p}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Não foi possível carregar os leads");
      const body = (await res.json()) as Response;
      setData({ ...body, key: `${params.toString()}&page=${page}` });
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [params, page]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = live ? setInterval(load, 4000) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load, live]);

  const toggleChip = (c: Chip) =>
    setChips((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });

  async function patchLead(id: number, body: { crmStatus?: string; notes?: string }) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return;
    const updated = (await res.json()) as LeadDTO;
    setData((d) => (d ? { ...d, items: d.items.map((l) => (l.id === id ? updated : l)) } : d));
  }

  function openWhatsapp(lead: LeadDTO) {
    if (!lead.whatsappUrl) return;
    window.open(whatsappLink(lead.whatsappUrl, renderTemplate(template, lead)), "_blank", "noopener");
    if (lead.crmStatus === "novo") setToast({ lead });
  }

  const exportUrl = (format: "csv" | "xlsx") => `/api/leads/export?${params}&format=${format}`;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-4">
      {data && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3">
          <Stat label="Leads" value={data.stats.total} />
          <Stat label="Potencial alto" value={data.stats.alto} tone="text-emerald-600" />
          <Stat label="Potencial médio" value={data.stats.medio} tone="text-amber-600" />
          <Stat label="Sem site próprio" value={data.stats.semSite} />
          <Stat label="Com WhatsApp" value={data.stats.whatsapp} />
        </div>
      )}

      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {CHIPS.map((c) => {
              const on = chips.has(c.key);
              return (
                <button
                  key={c.key}
                  onClick={() => toggleChip(c.key)}
                  aria-pressed={on}
                  className={`rounded-full border px-3 py-1 text-sm font-medium transition ${
                    on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar nome, endereço…"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-indigo-500 sm:w-52"
            />
            <select value={crm} onChange={(e) => setCrm(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              <option value="">Todos os status</option>
              {Object.entries(CRM_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm">
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-sm">
          <span className="text-slate-500">Exportar base filtrada:</span>
          <a href={exportUrl("csv")} className="rounded-md border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-50">
            CSV
          </a>
          <a href={exportUrl("xlsx")} className="rounded-md border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-50">
            XLSX
          </a>
          <button onClick={() => setEditingTemplate(true)} className="ml-auto rounded-md px-2.5 py-1 font-medium text-indigo-600 hover:bg-indigo-50">
            ✎ Mensagem do WhatsApp
          </button>
        </div>
      </Card>

      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      <Card className="overflow-hidden">
        {!data && <p className="px-5 py-8 text-center text-sm text-slate-500">Carregando leads…</p>}
        {data && data.items.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            {live ? "Os leads aparecerão aqui conforme o robô avança…" : "Nenhum lead com esses filtros."}
          </p>
        )}
        {data && data.items.length > 0 && (
          <>
            {/* Desktop */}
            <div className={`hidden overflow-x-auto md:block ${loading ? "opacity-60" : ""}`}>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Empresa</th>
                    <th className="px-3 py-2.5 font-medium">Potencial</th>
                    <th className="px-3 py-2.5 font-medium">Avaliação</th>
                    <th className="px-3 py-2.5 font-medium">Telefone</th>
                    <th className="px-3 py-2.5 font-medium">Site</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((lead) => (
                    <Fragment key={lead.id}>
                      <tr className="align-top hover:bg-slate-50/60">
                        <td className="max-w-xs px-4 py-3">
                          <button onClick={() => setExpanded(expanded === lead.id ? null : lead.id)} className="text-left font-medium hover:text-indigo-700">
                            {lead.name}
                          </button>
                          <p className="truncate text-xs text-slate-500" title={lead.address ?? ""}>
                            {lead.address}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <span title={lead.scoreReasons.join("\n")} className="cursor-help">
                            <PotentialBadge potential={lead.potential} score={lead.score} />
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <Stars rating={lead.rating} reviews={lead.reviewsCount} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                          {formatPhoneBR(lead.phoneE164) || lead.phoneRaw || <span className="text-slate-400">—</span>}
                        </td>
                        <td className="px-3 py-3">
                          <SiteCell lead={lead} />
                        </td>
                        <td className="px-3 py-3">
                          <CrmSelect lead={lead} onChange={(v) => patchLead(lead.id, { crmStatus: v })} />
                        </td>
                        <td className="px-4 py-3">
                          <Actions lead={lead} onWhatsapp={() => openWhatsapp(lead)} />
                        </td>
                      </tr>
                      {expanded === lead.id && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={7} className="px-4 py-3">
                            <LeadDetails lead={lead} onSaveNotes={(notes) => patchLead(lead.id, { notes })} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {data.items.map((lead) => (
                <li key={lead.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <button onClick={() => setExpanded(expanded === lead.id ? null : lead.id)} className="text-left font-medium">
                      {lead.name}
                    </button>
                    <PotentialBadge potential={lead.potential} score={lead.score} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                    <Stars rating={lead.rating} reviews={lead.reviewsCount} />
                    <span>{formatPhoneBR(lead.phoneE164) || lead.phoneRaw}</span>
                    <SiteCell lead={lead} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <CrmSelect lead={lead} onChange={(v) => patchLead(lead.id, { crmStatus: v })} />
                    <Actions lead={lead} onWhatsapp={() => openWhatsapp(lead)} />
                  </div>
                  {expanded === lead.id && <LeadDetails lead={lead} onSaveNotes={(notes) => patchLead(lead.id, { notes })} />}
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
              <span>
                {data.total.toLocaleString("pt-BR")} leads · página {page} de {totalPages}
              </span>
              <div className="flex gap-2">
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-md border border-slate-300 px-3 py-1 disabled:opacity-40">
                  Anterior
                </button>
                <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-md border border-slate-300 px-3 py-1 disabled:opacity-40">
                  Próxima
                </button>
              </div>
            </div>
          </>
        )}
      </Card>

      {editingTemplate && (
        <TemplateModal
          value={template}
          onClose={() => setEditingTemplate(false)}
          onSave={(v) => {
            setTemplate(v);
            saveTemplate(v);
            setEditingTemplate(false);
          }}
        />
      )}

      {toast && (
        <div className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
          <span className="flex-1">Marcar <strong>{toast.lead.name}</strong> como contatado?</span>
          <button
            onClick={() => {
              patchLead(toast.lead.id, { crmStatus: "contatado" });
              setToast(null);
            }}
            className="rounded-md bg-indigo-500 px-3 py-1 font-medium hover:bg-indigo-400"
          >
            Marcar
          </button>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-white" aria-label="Fechar">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone = "text-slate-900" }: { label: string; value: number; tone?: string }) {
  return (
    <Card className="px-3 py-2 sm:px-4 sm:py-3">
      <p className="truncate text-xs font-medium text-slate-500">{label}</p>
      <p className={`text-xl font-bold tabular-nums sm:text-2xl ${tone}`}>{value.toLocaleString("pt-BR")}</p>
    </Card>
  );
}

function SiteCell({ lead }: { lead: LeadDTO }) {
  const style = lead.hasOwnSite ? "text-slate-600" : "text-emerald-700 font-medium";
  const flags = [lead.siteResponsive === false ? "não responsivo" : null, lead.siteOutdated ? "desatualizado" : null].filter(Boolean);
  return (
    <span className="text-xs">
      {lead.websiteUrl ? (
        <a href={lead.websiteUrl} target="_blank" rel="noopener noreferrer" className={`${style} hover:underline`}>
          {WEBSITE_LABEL[lead.websiteType]} ↗
        </a>
      ) : (
        <span className={style}>Sem site</span>
      )}
      {flags.length > 0 && <span className="block text-amber-600">{flags.join(", ")}</span>}
    </span>
  );
}

function CrmSelect({ lead, onChange }: { lead: LeadDTO; onChange: (v: string) => void }) {
  return (
    <select
      value={lead.crmStatus}
      onChange={(e) => onChange(e.target.value)}
      className={`rounded-md border px-2 py-1 text-xs font-medium ${CRM_STYLE[lead.crmStatus]}`}
    >
      {Object.entries(CRM_LABEL).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}

function Actions({ lead, onWhatsapp }: { lead: LeadDTO; onWhatsapp: () => void }) {
  const base = "inline-flex h-8 items-center rounded-md px-2.5 text-xs font-semibold transition";
  return (
    <div className="flex justify-end gap-1.5">
      <button
        onClick={onWhatsapp}
        disabled={!lead.whatsappUrl}
        title={lead.whatsappUrl ? "Abrir conversa no WhatsApp" : "Sem celular/WhatsApp identificado"}
        className={`${base} bg-emerald-500 text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400`}
      >
        WhatsApp
      </button>
      {lead.instagramUrl ? (
        <a href={lead.instagramUrl} target="_blank" rel="noopener noreferrer" className={`${base} bg-pink-50 text-pink-700 hover:bg-pink-100`}>
          Instagram
        </a>
      ) : (
        <span className={`${base} cursor-not-allowed bg-slate-100 text-slate-400`} title="Instagram não identificado">
          Instagram
        </span>
      )}
      {lead.mapsUrl && (
        <a href={lead.mapsUrl} target="_blank" rel="noopener noreferrer" className={`${base} bg-sky-50 text-sky-700 hover:bg-sky-100`}>
          Maps
        </a>
      )}
    </div>
  );
}

function LeadDetails({ lead, onSaveNotes }: { lead: LeadDTO; onSaveNotes: (notes: string) => void }) {
  const [notes, setNotes] = useState(lead.notes ?? "");
  return (
    <div className="grid gap-4 text-sm md:grid-cols-2">
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Por que esse potencial?</p>
        <ul className="list-disc space-y-0.5 pl-5 text-slate-700">
          {lead.scoreReasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          {lead.phoneE164 && <>Telefone padronizado: {lead.phoneE164} · </>}
          {lead.segment} · {lead.city}/{lead.uf}
        </p>
      </div>
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Anotações</p>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="ex.: falar com a recepção, retornar na sexta"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
        />
        <button
          onClick={() => onSaveNotes(notes)}
          disabled={notes === (lead.notes ?? "")}
          className="mt-1 rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white disabled:opacity-40"
        >
          Salvar anotação
        </button>
      </div>
    </div>
  );
}

function TemplateModal({ value, onClose, onSave }: { value: string; onClose: () => void; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const preview = renderTemplate(draft, { name: "Clínica Sorriso", city: "Campinas", segment: "Clínicas odontológicas", rating: 4.8 });
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold">Mensagem de abordagem</h3>
        <p className="mt-1 text-sm text-slate-500">
          Variáveis: <code>{"{nome}"}</code>, <code>{"{cidade}"}</code>, <code>{"{segmento}"}</code>, <code>{"{nota}"}</code>
        </p>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={6} className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Prévia</p>
        <p className="mt-1 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{preview}</p>
        <div className="mt-4 flex justify-between gap-2">
          <button onClick={() => setDraft(DEFAULT_TEMPLATE)} className="text-sm text-slate-500 hover:text-slate-700">
            Restaurar padrão
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">
              Cancelar
            </button>
            <button onClick={() => onSave(draft)} className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white">
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
