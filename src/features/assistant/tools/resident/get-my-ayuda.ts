import { tool } from "ai";
import z from "zod";
import { getSubmissionDialogHref } from "@/features/assistant/portal-dialogs";
import type { AssistantToolContext } from "@/features/assistant/tools";
import { markdownLink } from "@/features/assistant/tools/shared/links";
import { getAyudaOfUser } from "@/lib/ayuda";
import { formatDay, formatSchedule, formatStubNumber } from "@/lib/pages/ayuda";
import { formatPhilippineDate } from "@/lib/utils";

const MAX_PROGRAMS = 5;

// `userId` comes from the signed-in session, never from the model, so it only ever returns the
// programs the user is listed in.
export function buildGetMyAyudaTool({ userId }: AssistantToolContext) {
  return tool({
    description:
      "List the ayuda (assistance) programs the user is a beneficiary of, by themselves or through their household or family, with their stub number, schedule, venue, " +
      'claim deadline and whether they claimed it. Use it for questions like "kasama ba ako sa ayuda?", "kailan ang ' +
      'ayuda ko?", "saan kukunin ang ayuda?" or "ano ang stub number ko?". It has only the user\'s own, so don\'t use ' +
      "it to check whether someone else is listed.",
    inputSchema: z.object({}),
    execute: async () => {
      const programs = await getAyudaOfUser(userId);

      return {
        today: formatPhilippineDate(new Date()),
        programs: programs.slice(0, MAX_PROGRAMS).map((program) => ({
          name: program.name,
          assistance: program.assistance,
          givenTo: `each ${program.givenTo.toLowerCase()}`,
          whoCanClaim: program.claimants,
          programStatus: program.programStatus,
          claimStatus: program.claimStatus,
          stubNumber: program.stubNumber && formatStubNumber(program.id, program.stubNumber),
          schedule: formatSchedule(program),
          venue: program.venue,
          hasMapAndDirections: program.programStatus !== "Cancelled" && !!program.location,
          claimDeadline: program.claimDeadline && formatDay(program.claimDeadline),
          claimedAt: program.claimedAt && formatPhilippineDate(program.claimedAt, true),
          claimedByMember: program.claimedByMember,
          claimedByRepresentative: program.representativeName,
          cancellationReason: program.cancellationReason,
          link: markdownLink(`View ${program.name}`, getSubmissionDialogHref("ayuda-distribution", program.id)),
        })),
        instruction:
          programs.length === 0
            ? "The user isn't on any published ayuda list right now. The barangay chooses beneficiaries from its records, so there's no application in the portal. If they think they should be listed, they can ask at the Barangay Hall. Don't guess why they aren't listed."
            : "Answer only from these programs. Only one that is Scheduled and Unclaimed can still be claimed. If it's given to each household or family, there is one stub for all of them, and anyone in whoCanClaim can claim it once. Tell the user to bring the stub and a valid ID, and give the program's link. If hasMapAndDirections is true, the page it opens shows the venue on a map with a Directions button.",
      };
    },
  });
}
