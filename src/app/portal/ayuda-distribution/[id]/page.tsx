import { notFound } from "next/navigation";
import AyudaProgramDetail from "@/components/ayuda-distribution/ayuda-program-detail";

// Admins only (src/proxy.ts). Residents see their own stubs on the page above this one.
export default async function AyudaProgramPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();

  return (
    <div className="mx-auto w-full max-w-7xl">
      <AyudaProgramDetail programId={id} />
    </div>
  );
}
