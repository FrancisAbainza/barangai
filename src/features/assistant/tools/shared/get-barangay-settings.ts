import { tool } from "ai";
import z from "zod";
import { getBarangaySettings } from "@/actions/settings";
import { FREE_CLEARANCE_PURPOSES } from "@/schemas/clearance-document-request-schema";

export const getBarangaySettingsTool = tool({
  description:
    "Retrieve current public Barangay Settings when the user asks about contact details, payment information, document fees, court rates, or the barangay goal, mission, or vision. Request only the relevant section.",
  inputSchema: z.object({
    section: z.enum(["contact", "payment", "documentFees", "courtRates", "goalMissionVision"]),
  }),
  execute: async ({ section }) => {
    const settings = await getBarangaySettings();
    switch (section) {
      case "contact":
        return {
          hotlines: [settings.hotline1, settings.hotline2].filter(Boolean),
          email: settings.email,
          address: settings.address,
        };
      case "payment":
        return { gcashNumber: settings.gcashNumber, gcashAccountName: settings.gcashAccountName };
      case "documentFees":
        return {
          clearancePurposeFees: settings.clearancePurposeFees,
          additionalTransactionsPurposeFees: settings.additionalTransactionsPurposeFees,
          free: [
            "Certificate of Residency",
            "Certificate of No Objection",
            "Certificate of Indigency",
            "Solo Parent Certification",
            "Medical / Lab Assistance",
            ...FREE_CLEARANCE_PURPOSES.map((purpose) => `Barangay Clearance for ${purpose}`),
          ],
        };
      case "courtRates":
        return { courtDayRate: settings.courtDayRate, courtNightRate: settings.courtNightRate };
      case "goalMissionVision":
        return { goal: settings.goal, mission: settings.mission, vision: settings.vision };
    }
  },
});
