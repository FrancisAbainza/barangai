import type { PortalAudience } from "@/features/assistant/portal-navigation";
import { buildFindBusinessesTool } from "@/features/assistant/tools/shared/find-businesses";
import { buildCalculateCourtFeeTool } from "@/features/assistant/tools/shared/calculate-court-fee";
import { buildCheckCourtAvailabilityTool } from "@/features/assistant/tools/shared/check-court-availability";
import { buildGetFormLinkTool } from "@/features/assistant/tools/shared/get-form-link";
import { getBarangaySettingsTool } from "@/features/assistant/tools/shared/get-barangay-settings";
import { getHowToGuideTool } from "@/features/assistant/tools/shared/get-how-to-guide";
import { getOfficialsTool } from "@/features/assistant/tools/shared/get-officials";
import { buildGetPortalPageLinkTool } from "@/features/assistant/tools/shared/get-portal-page-link";
import { getUserLocationTool } from "@/features/assistant/tools/shared/get-user-location";
import { findNewsTool } from "@/features/assistant/tools/shared/find-news";
import { findTransparencyProjectsTool } from "@/features/assistant/tools/shared/find-transparency-projects";
import type { AssistantToolContext } from "@/features/assistant/tools";

export function buildSharedTools(context: AssistantToolContext, audience: PortalAudience) {
  return {
    getFormLink: buildGetFormLinkTool(audience === "resident" ? "resident" : "admin"),
    getPortalPageLink: buildGetPortalPageLinkTool(audience, context.userId),
    getBarangaySettings: getBarangaySettingsTool,
    getOfficials: getOfficialsTool,
    getHowToGuide: getHowToGuideTool,
    calculateCourtFee: buildCalculateCourtFeeTool(),
    checkCourtAvailability: buildCheckCourtAvailabilityTool(audience !== "resident"),
    findBusinesses: buildFindBusinessesTool(context),
    findNews: findNewsTool,
    findTransparencyProjects: findTransparencyProjectsTool,
    getUserLocation: getUserLocationTool,
  };
}
