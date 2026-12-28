import { tool } from "ai";
import z from "zod";
import {
  describePortalPage,
  PORTAL_NAVIGATION_TARGETS,
  type PortalAudience,
  type PortalNavigationTargetId,
} from "@/features/assistant/portal-navigation";
import { markdownLink } from "@/features/assistant/tools/shared/links";

const PAGE_IDS = [
  "document-request",
  "complaint",
  "court-reservation",
  "community-hub",
  "news",
  "transparency",
  "how-to",
  "about-us",
  "my-profile",
  "notifications",
  "analytics",
  "user-management",
  "barangay-settings",
  "audit-logs",
] as const satisfies readonly PortalNavigationTargetId[];

export function buildGetPortalPageLinkTool(audience: PortalAudience, userId: string) {
  const pageList = PAGE_IDS
    .map((id) => describePortalPage(id, audience) && `${id}: ${PORTAL_NAVIGATION_TARGETS[id].label}`)
    .filter(Boolean)
    .join(", ");

  return tool({
    description:
      `Return the exact link to a portal page. Use for explicit navigation or browsing requests, or when no matching form exists. ` +
      `If the user's requested task has a matching form, use getFormLink instead and do not return this page link as a substitute. ` +
      `Available pages: ${pageList}. Do not use for opening a specific form.`,
    inputSchema: z.object({ page: z.enum(PAGE_IDS) }),
    execute: async ({ page }) => {
      if (!describePortalPage(page, audience)) {
        return { error: "This account cannot access that page. Do not provide a link to it." };
      }
      const { label, href } = PORTAL_NAVIGATION_TARGETS[page];
      const pageHref = page === "my-profile" ? `${href}/${encodeURIComponent(userId)}` : href;
      return { page: label, href: pageHref, link: markdownLink(label, pageHref) };
    },
  });
}
