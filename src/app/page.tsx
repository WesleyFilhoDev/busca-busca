import { SearchForm } from "@/components/SearchForm";
import { SearchHistory } from "@/components/SearchHistory";

export default function Home() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Nova varredura</h1>
        <p className="mt-1 text-sm text-slate-600">
          Encontre empresas no Google Maps e descubra quem mais precisa de um site.
        </p>
      </div>
      <SearchForm />
      <SearchHistory limit={8} />
    </div>
  );
}
