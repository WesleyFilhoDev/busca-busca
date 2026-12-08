import type { ReactNode } from "react";
import { CRM_LABEL, POTENTIAL_LABEL, SEARCH_STATUS_LABEL } from "@/lib/constants";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</section>;
}

const POTENTIAL_STYLE = {
  alto: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  medio: "bg-amber-50 text-amber-700 ring-amber-600/20",
  baixo: "bg-slate-100 text-slate-600 ring-slate-500/20",
} as const;

export function PotentialBadge({ potential, score }: { potential: keyof typeof POTENTIAL_LABEL; score?: number }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${POTENTIAL_STYLE[potential]}`}>
      {POTENTIAL_LABEL[potential]}
      {score !== undefined && <span className="font-normal opacity-75">{score}</span>}
    </span>
  );
}

const STATUS_STYLE = {
  queued: "bg-slate-100 text-slate-700",
  running: "bg-indigo-50 text-indigo-700",
  done: "bg-emerald-50 text-emerald-700",
  failed: "bg-rose-50 text-rose-700",
  blocked: "bg-orange-50 text-orange-700",
} as const;

export function SearchStatusBadge({ status }: { status: keyof typeof SEARCH_STATUS_LABEL }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>
      {status === "running" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500" />}
      {SEARCH_STATUS_LABEL[status]}
    </span>
  );
}

export const CRM_STYLE: Record<keyof typeof CRM_LABEL, string> = {
  novo: "text-sky-700 bg-sky-50 border-sky-200",
  contatado: "text-indigo-700 bg-indigo-50 border-indigo-200",
  negociando: "text-emerald-700 bg-emerald-50 border-emerald-200",
  descartado: "text-slate-500 bg-slate-50 border-slate-200",
};

export function ProgressBar({ value, tone = "indigo" }: { value: number; tone?: "indigo" | "emerald" | "rose" | "orange" }) {
  const color = { indigo: "bg-indigo-600", emerald: "bg-emerald-500", rose: "bg-rose-500", orange: "bg-orange-500" }[tone];
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function Stars({ rating, reviews }: { rating: number | null; reviews: number }) {
  if (rating === null) return <span className="text-xs text-slate-400">sem nota</span>;
  return (
    <span className="whitespace-nowrap text-sm">
      <span className="text-amber-500">★</span> <span className="font-medium">{rating.toLocaleString("pt-BR", { minimumFractionDigits: 1 })}</span>
      <span className="text-slate-400"> ({reviews.toLocaleString("pt-BR")})</span>
    </span>
  );
}

export function formatDate(value: string | Date | null) {
  if (!value) return "";
  return new Date(value).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}
