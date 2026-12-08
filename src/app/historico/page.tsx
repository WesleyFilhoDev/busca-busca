import { SearchHistory } from "@/components/SearchHistory";

export default function HistoricoPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Histórico de varreduras</h1>
      <SearchHistory />
    </div>
  );
}
