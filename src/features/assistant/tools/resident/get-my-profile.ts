import { tool } from "ai";
import z from "zod";
import { getResidentProfile } from "@/actions/resident-profile";
import { PORTAL_NAVIGATION_TARGETS } from "@/features/assistant/portal-navigation";
import type { AssistantToolContext } from "@/features/assistant/tools";
import { markdownLink } from "@/features/assistant/tools/shared/links";

// Only what residents ask about. The rest, such as their birth date, income and health, isn't sent
// to OpenAI: they can see it on My Profile.
export function buildGetMyProfileTool({ userId }: AssistantToolContext) {
  return tool({
    description:
      "Get the user's own Resident Credentials: verification status, submitted ID type, registered address, household and family " +
      "numbers and sector. Use it for \"verified na ba ako?\", \"ano ang household number ko?\" or \"anong address ko sa records?\".",
    inputSchema: z.object({}),
    execute: async () => {
      const { label, href } = PORTAL_NAVIGATION_TARGETS["my-profile"];
      const link = markdownLink(label, `${href}/${encodeURIComponent(userId)}`);
      const profile = await getResidentProfile(userId);
      if (!profile) return { error: "The user has no Resident Credentials saved yet.", link };

      return {
        verificationStatus: profile.status,
        validIdType: profile.validIdType,
        address: [profile.houseNumber, profile.streetName, profile.subdivisionOrPurok].filter(Boolean).join(", ") || null,
        householdNumber: profile.householdNumber,
        familyNumber: profile.familyNumber,
        sector: profile.sectorCode,
        link,
        instruction:
          "Answer only what they asked. These details come from the barangay's resident registry (RBIM), so if one is wrong or missing, " +
          "tell them to ask at the Barangay Hall to have it corrected. Give the link for the rest of their profile.",
      };
    },
  });
}
