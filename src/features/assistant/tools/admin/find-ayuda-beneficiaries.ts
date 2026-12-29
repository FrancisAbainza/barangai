import { tool } from "ai";
import z from "zod";
import { getAyudaBeneficiaries } from "@/actions/ayuda";
import { findAyudaProgram, PROGRAM_DESCRIPTION } from "@/features/assistant/portal-actions/ayuda-programs";
import { PORTAL_NAVIGATION_TARGETS } from "@/features/assistant/portal-navigation";
import { markdownLink } from "@/features/assistant/tools/shared/links";
import { formatBeneficiaryName, formatRecipientName, formatStubNumber } from "@/lib/pages/ayuda";
import { formatPhilippineDate } from "@/lib/utils";
import { AYUDA_BENEFICIARY_STATUSES } from "@/schemas/ayuda-schema";

const MAX_BENEFICIARIES = 10;

export const findAyudaBeneficiariesTool = tool({
  description:
    "Look up a person, household or family on one ayuda program's masterlist by name or stub number, to see if they're listed, their " +
    'stub number and whether they claimed. For how many claimed, use findAyudaPrograms.',
  inputSchema: z.object({
    program: z.string().describe(PROGRAM_DESCRIPTION),
    search: z.string().describe('A name, or a stub number such as "AYD-3-12". Empty to list the first few.'),
    status: z.enum(AYUDA_BENEFICIARY_STATUSES).optional().describe('Only when they ask for a list of one status, e.g. "sino ang hindi pa naka-claim?". Leave it out when looking someone up.'),
  }),
  execute: async ({ program: nameOrId, search, status }) => {
    const program = await findAyudaProgram(nameOrId);
    if ("error" in program) return program;
    const programId = program.id;
    // Asked whether someone claimed, the model looks only among the claimed ones, and then says an
    // unclaimed person isn't listed at all.
    const { items } = await getAyudaBeneficiaries({ programId, search, status: search.trim() ? undefined : status });
    const { href } = PORTAL_NAVIGATION_TARGETS["ayuda-distribution"];

    return {
      program: program.name,
      beneficiaries: items.slice(0, MAX_BENEFICIARIES).map((row) => ({
        name: formatRecipientName(program.givenTo, row),
        listedUnder: program.givenTo === "Person" ? undefined : formatBeneficiaryName(row),
        members: row.members.length > 0 ? row.members.map((member) => member.name) : undefined,
        stubNumber: row.stubNumber && formatStubNumber(programId, row.stubNumber),
        status: row.status,
        claimedAt: row.claimedAt ? formatPhilippineDate(row.claimedAt, true) : undefined,
        releasedBy: row.releasedByName ?? undefined,
        removalReason: row.removalReason ?? undefined,
      })),
      link: markdownLink(`View ${program.name}`, `${href}/${programId}`),
      instruction:
        items.length === 0
          ? "No one on this masterlist matches. Say they aren't found on it, and that they may be spelled differently or were removed. Don't guess why."
          : `Answer only from these and give the link.${items.length > MAX_BENEFICIARIES ? ` Only the first ${MAX_BENEFICIARIES} are here, so say there are more on the program's page.` : ""}`,
    };
  },
});
