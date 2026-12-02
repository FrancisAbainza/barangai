import type { AssistantToolContext } from "@/features/assistant/tools";
import { buildFindAuditLogsTool } from "@/features/assistant/tools/admin/find-audit-logs";
import { buildGetAnalyticsTool } from "@/features/assistant/tools/admin/get-analytics";
import { buildGetHandledSubmissionsTool } from "@/features/assistant/tools/admin/get-handled-submissions";
import { getSubmissionOverviewTool } from "@/features/assistant/tools/admin/get-submission-overview";
import { buildSharedTools } from "@/features/assistant/tools/shared";

// The admin tool registry. Keep admin-only operations here and shared capabilities in both role
// registries.
export function buildAdminTools(context: AssistantToolContext) {
  const audience = context.isSuperAdmin ? "superAdmin" : "admin";
  return {
    ...buildSharedTools(context, audience),
    getHandledSubmissions: buildGetHandledSubmissionsTool(context),
    getSubmissionOverview: getSubmissionOverviewTool,
    getAnalytics: buildGetAnalyticsTool(),
    findAuditLogs: buildFindAuditLogsTool(context),
  };
}
