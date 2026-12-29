import { tool } from "ai";
import z from "zod";
import { getAyudaPrograms, type AyudaProgramWithCounts } from "@/actions/ayuda";
import { PORTAL_NAVIGATION_TARGETS } from "@/features/assistant/portal-navigation";
import { markdownLink } from "@/features/assistant/tools/shared/links";
import { normalizeName } from "@/lib/normalization";
import { formatDay, formatRecipientCount, formatSchedule, getScheduleError } from "@/lib/pages/ayuda";
import { formatPhilippineDate, getPhilippineTime } from "@/lib/utils";

const MAX_PROGRAMS = 10;

// What still has to be done before a draft can be published, or about a scheduled one.
function getNextStep(program: AyudaProgramWithCounts, today: string) {
  const isPastDeadline = !!program.claimDeadline && program.claimDeadline < today;
  if (program.status === "Draft") {
    const missing = [
      program.listed === 0 && "Add beneficiaries to its masterlist.",
      getScheduleError(program),
      isPastDeadline && "Its claim deadline has passed, so change it.",
    ].filter(Boolean);
    return missing.length > 0 ? `Before publishing: ${missing.join(" ")}` : "Ready to publish.";
  }
  if (program.status === "Scheduled" && isPastDeadline) {
    return "Its claim deadline has passed: complete it, or edit it to extend the deadline.";
  }
  return undefined;
}

export const findAyudaProgramsTool = tool({
  description:
    "List the barangay's ayuda (assistance) programs with each one's status, schedule, venue, deadline, how many are on the " +
    "masterlist, how many claimed, and what's left to do. Use it for any question about ayuda programs or how many " +
    "claimed. The other ayuda tools take the program's name, so they don't need this first.",
  inputSchema: z.object({
    name: z.string().optional().describe("Words from the program's name. Leave it empty to list them all."),
  }),
  execute: async ({ name = "" }) => {
    const { date: today } = getPhilippineTime();
    const words = normalizeName(name).split(" ").filter(Boolean);
    const allPrograms = await getAyudaPrograms();
    const matches = allPrograms.filter((program) => words.every((word) => normalizeName(program.name).includes(word)));
    // The model translates or paraphrases names, e.g. "senior rice" for "Bigas para sa Senior".
    const isUnmatched = matches.length === 0 && allPrograms.length > 0;
    const programs = isUnmatched ? allPrograms : matches;
    const { label, href } = PORTAL_NAVIGATION_TARGETS["ayuda-distribution"];

    return {
      today: formatPhilippineDate(new Date()),
      total: programs.length,
      programs: programs.slice(0, MAX_PROGRAMS).map((program) => ({
        name: program.name,
        status: program.status,
        assistance: program.assistance,
        givenTo: `each ${program.givenTo.toLowerCase()}`,
        schedule: formatSchedule(program),
        venue: program.venue,
        claimDeadline: program.claimDeadline && formatDay(program.claimDeadline),
        onMasterlist: formatRecipientCount(program.givenTo, program.listed),
        claimed: program.claimed,
        unclaimed: program.listed - program.claimed,
        claimRate: program.listed > 0 ? `${Math.round((program.claimed / program.listed) * 100)}%` : undefined,
        nextStep: getNextStep(program, today),
        link: markdownLink(`View ${program.name}`, `${href}/${program.id}`),
      })),
      pageLink: markdownLink(label, href),
      instruction:
        programs.length === 0
          ? "There are no ayuda programs yet. Say so, and offer to create one if that fits the request."
          : (isUnmatched
              ? `No program's name has "${name}", so these are all of them. Use the one the user clearly means, or say it isn't here. `
              : "") +
            "Answer only from these, and give the links of up to 3 your answer names. " +
            "Editing a program, printing, removing a beneficiary and releasing ayuda to a claimant are done on the program's page.",
    };
  },
});
