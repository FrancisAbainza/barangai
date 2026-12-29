import { tool } from "ai";
import z from "zod";
import { PORTAL_NAVIGATION_TARGETS } from "@/features/assistant/portal-navigation";
import { markdownLink } from "@/features/assistant/tools/shared/links";
import {
  AYUDA_NOTES,
  AYUDA_REQUIREMENTS,
  AYUDA_STEPS,
  BPO_STEPS,
  DOCUMENT_GUIDES,
  SERVICE_GUIDES,
  SOLO_PARENT_REQUIREMENTS,
  SOLO_PARENT_STEPS,
  VAWC_REPORT_STEPS,
  VAWC_REQUIREMENTS,
  VAWC_WHO_CAN_FILE,
} from "@/lib/pages/how-to";

type HallGuide = { title: string } & Record<string, unknown>;

// The How-To Guide page's own content, so the assistant and the page can't disagree.
const GUIDES: HallGuide[] = [
  ...[...DOCUMENT_GUIDES, ...SERVICE_GUIDES].map(({ title, description, fee, time, requirements, steps }) => ({
    title,
    description,
    feeAtTheHall: fee,
    time,
    requirements,
    steps,
  })),
  { title: "Solo Parent ID Renewal", requirements: SOLO_PARENT_REQUIREMENTS, steps: SOLO_PARENT_STEPS },
  { title: "Ayuda Distribution", requirements: AYUDA_REQUIREMENTS, steps: AYUDA_STEPS, notes: AYUDA_NOTES },
  {
    title: "VAWC Report",
    description: "Reporting violence against women and their children.",
    whoCanFile: VAWC_WHO_CAN_FILE,
    requirements: VAWC_REQUIREMENTS,
    steps: VAWC_REPORT_STEPS,
  },
  { title: "Barangay Protection Order (BPO)", steps: BPO_STEPS },
];
const TITLES = GUIDES.map(({ title }) => title) as [string, ...string[]];

export const getHowToGuideTool = tool({
  description:
    "Get what to bring, the fee, how long it takes and the steps for a service done in person at the Barangay Hall, from the " +
    "How-To Guide. Use it for walk-in requirements and steps, and for services the portal has no form for, such as borrowing " +
    "equipment, a building permit clearance, a first-time jobseeker certificate, a dispute with a neighbor, or reporting " +
    "abuse (VAWC). For requesting a document or filing a complaint through the portal, use getFormLink. Never use it for how " +
    "something is done in the portal, such as an admin's work, refunds or accounts.",
  inputSchema: z.object({ service: z.enum(TITLES) }),
  execute: async ({ service }) => {
    const { label, href } = PORTAL_NAVIGATION_TARGETS["how-to"];
    return {
      ...GUIDES.find(({ title }) => title === service),
      link: markdownLink(label, href),
      instruction:
        "Give every requirement, the fee, the time and every step here, as steps at the Barangay Hall, and don't add any that aren't here. The fee is for walk-ins: " +
        "fees for requests made in the portal come from getBarangaySettings. End with the guide's link." +
        (service === "VAWC Report" || service.startsWith("Barangay Protection")
          ? " Be gentle, put the person's safety first, and if someone is in danger now, tell them to call 911 or the police right away."
          : ""),
    };
  },
});
