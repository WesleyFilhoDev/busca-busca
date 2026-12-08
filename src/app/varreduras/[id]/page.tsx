import { notFound } from "next/navigation";
import { SearchProgress } from "@/components/SearchProgress";

export default async function VarreduraPage({ params }: PageProps<"/varreduras/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <SearchProgress id={id} />;
}
