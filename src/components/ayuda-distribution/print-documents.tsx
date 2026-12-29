import type { ReactNode } from "react";
import type { AyudaBeneficiary, AyudaProgram } from "@/db/schema";
import { barangayName } from "@/lib/barangay-data";
import { formatAllMembers, formatDay, formatRecipientName, formatSchedule, formatStubNumber, getGroupNoun } from "@/lib/pages/ayuda";
import { formatPhilippineDate } from "@/lib/utils";

// The printouts of a program (src/app/ayuda-print/[id]/page.tsx).
export const DOCUMENT_TITLES = {
  stubs: "Stubs",
  logbook: "Distribution Logbook",
  unclaimed: "Unclaimed Stubs",
};

export type PrintDocument = keyof typeof DOCUMENT_TITLES;

// Browsers print the page's title, address and date in the margins, and leave them out when the
// margins are zero. The empty header and footer rows repeat on every page to stand in for them.
export function PrintPages({ children }: { children: ReactNode }) {
  return (
    <>
      <style>{"@page { margin: 0; }"}</style>
      <table role="presentation" className="w-full">
        <thead aria-hidden className="hidden print:table-header-group">
          <tr>
            <td className="h-[12mm] p-0" />
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="p-0 print:px-[12mm]">{children}</td>
          </tr>
        </tbody>
        <tfoot aria-hidden className="hidden print:table-footer-group">
          <tr>
            <td className="h-[12mm] p-0" />
          </tr>
        </tfoot>
      </table>
    </>
  );
}

type SheetProps = { program: AyudaProgram; beneficiaries: AyudaBeneficiary[] };

function toStub({ id }: AyudaProgram, { stubNumber }: AyudaBeneficiary) {
  return stubNumber === null ? "" : formatStubNumber(id, stubNumber);
}

function Members({ program, beneficiary }: { program: AyudaProgram; beneficiary: AyudaBeneficiary }) {
  return program.givenTo !== "Person" && <p>Members: {formatAllMembers(beneficiary)}</p>;
}

export function Stubs({ program, beneficiaries }: SheetProps) {
  const groupNoun = getGroupNoun(program.givenTo);

  return (
    <div className="grid grid-cols-2">
      {beneficiaries.map((beneficiary) => (
        <div
          key={beneficiary.id}
          className="flex break-inside-avoid flex-col gap-2 border border-dashed border-neutral-500 p-4 text-xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold uppercase">{barangayName}</p>
              <p>{program.name}</p>
            </div>
            <p className="shrink-0 text-lg leading-none font-bold tabular-nums">{toStub(program, beneficiary)}</p>
          </div>
          <div>
            <p className="text-sm font-bold">{formatRecipientName(program.givenTo, beneficiary)}</p>
            <Members program={program} beneficiary={beneficiary} />
          </div>
          <div>
            <p>{program.assistance}</p>
            <p>{formatSchedule(program)}</p>
            <p>{program.venue}</p>
            <p>Claim until {formatDay(program.claimDeadline!)}</p>
          </div>
          <p className="mt-auto border-t border-neutral-300 pt-2">
            {beneficiary.members.length > 0
              ? `Any ${groupNoun} member named above can claim with this stub and their valid ID. One claim per ${groupNoun}.`
              : "Bring this stub and a valid ID. Not transferable."}
          </p>
        </div>
      ))}
    </div>
  );
}

export function MasterlistSheet({ program, beneficiaries, document }: SheetProps & { document: PrintDocument }) {
  const isLogbook = document === "logbook";
  const isGrouped = program.givenTo !== "Person";
  const headings = isLogbook
    ? ["Stub No.", isGrouped ? program.givenTo : "Name", "Address", ...(isGrouped ? ["Claimed By"] : []), "ID Shown", "Signature", "Date"]
    : ["Stub No.", isGrouped ? program.givenTo : "Name", "Address", "Mobile No.", "Remarks"];

  return (
    <>
      <header className="mb-4 text-center">
        <p className="font-semibold uppercase">{barangayName}</p>
        <h1 className="text-lg font-bold">{DOCUMENT_TITLES[document]}</h1>
        <p className="text-sm">
          {program.name} · {program.assistance}
        </p>
        <p className="text-sm">
          {formatSchedule(program)} · {program.venue}
        </p>
        {!isLogbook && (
          <p className="text-sm">
            {beneficiaries.length} unclaimed as of {formatPhilippineDate(new Date(), true)}
          </p>
        )}
      </header>
      <table className="w-full border-collapse text-xs [&_td]:border [&_td]:border-black [&_td]:p-1.5 [&_th]:border [&_th]:border-black [&_th]:p-1.5 [&_th]:text-left">
        <thead>
          <tr>
            {headings.map((heading) => (
              <th key={heading}>{heading}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {beneficiaries.map((beneficiary) => (
            <tr key={beneficiary.id} className="h-10 break-inside-avoid">
              <td className="whitespace-nowrap tabular-nums">{toStub(program, beneficiary)}</td>
              <td>
                <p className="font-medium">{formatRecipientName(program.givenTo, beneficiary)}</p>
                <Members program={program} beneficiary={beneficiary} />
              </td>
              <td className="max-w-48">{beneficiary.address}</td>
              {isLogbook ? (
                <>
                  {isGrouped && <td className="w-28" />}
                  <td className={isGrouped ? "w-20" : "w-24"} />
                  <td className={isGrouped ? "w-32" : "w-40"} />
                  <td className="w-20" />
                </>
              ) : (
                <>
                  <td className="whitespace-nowrap">{beneficiary.mobileNumber}</td>
                  <td className="w-40" />
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {isLogbook && (
        <div className="mt-12 grid break-inside-avoid grid-cols-2 gap-12 text-xs">
          {["Prepared by", "Approved by"].map((label) => (
            <div key={label}>
              <p>{label}:</p>
              <p className="mt-10 border-t border-black pt-1">Name, signature and date</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
