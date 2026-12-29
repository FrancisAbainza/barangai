import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAyudaPrintList, getAyudaProgram } from "@/actions/ayuda";
import PrintButton from "@/components/ayuda-distribution/print-button";
import {
  DOCUMENT_TITLES,
  MasterlistSheet,
  PrintPages,
  Stubs,
  type PrintDocument,
} from "@/components/ayuda-distribution/print-documents";
import { formatRecipientCount } from "@/lib/pages/ayuda";

export const metadata: Metadata = { title: "Print Ayuda Distribution" };

// Admins only (src/proxy.ts, and the actions). It's outside /portal because the portal layout has a
// fixed height, which cuts off everything after the first printed page. Always black on white.
export default async function AyudaPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ document?: string }>;
}) {
  const id = Number((await params).id);
  const { document: requested = "logbook" } = await searchParams;
  if (!Number.isInteger(id) || id < 1 || !(requested in DOCUMENT_TITLES)) notFound();
  const document = requested as PrintDocument;

  const program = await getAyudaProgram(id);
  if (!program || program.status === "Draft") notFound();
  // Claimed stubs were already handed over.
  const beneficiaries = await getAyudaPrintList(id, document !== "logbook");

  return (
    <main className="light min-h-screen bg-white p-6 text-black print:p-0">
      <div className="mx-auto mb-6 flex max-w-4xl items-center justify-between gap-4 border-b pb-4 print:hidden">
        <p className="text-sm">
          {DOCUMENT_TITLES[document]} · {formatRecipientCount(program.givenTo, beneficiaries.length)}
        </p>
        <PrintButton />
      </div>
      <div className="mx-auto max-w-4xl">
        <PrintPages>
          {document === "stubs" ? (
            <Stubs program={program} beneficiaries={beneficiaries} />
          ) : (
            <MasterlistSheet program={program} beneficiaries={beneficiaries} document={document} />
          )}
        </PrintPages>
      </div>
    </main>
  );
}
