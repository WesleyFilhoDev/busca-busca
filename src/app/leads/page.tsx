import { LeadsTable } from "@/components/LeadsTable";

export default function LeadsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
        <p className="mt-1 text-sm text-slate-600">Todas as empresas mineradas, ordenadas por potencial de contratação.</p>
      </div>
      <LeadsTable />
    </div>
  );
}
