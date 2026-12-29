import type { AssistantToolContext } from "@/features/assistant/tools";
import { buildFindAuditLogsTool } from "@/features/assistant/tools/admin/find-audit-logs";
import { findAyudaBeneficiariesTool } from "@/features/assistant/tools/admin/find-ayuda-beneficiaries";
import { findAyudaProgramsTool } from "@/features/assistant/tools/admin/find-ayuda-programs";
import { findSubmissionsTool } from "@/features/assistant/tools/admin/find-submissions";
import { findUsersTool } from "@/features/assistant/tools/admin/find-users";
import { buildGetAnalyticsTool } from "@/features/assistant/tools/admin/get-analytics";
import { buildGetHandledSubmissionsTool } from "@/features/assistant/tools/admin/get-handled-submissions";
import { getRbimStatsTool } from "@/features/assistant/tools/admin/get-rbim-stats";
import { getSubmissionOverviewTool } from "@/features/assistant/tools/admin/get-submission-overview";
import { buildSharedTools } from "@/features/assistant/tools/shared";
import { buildAdminActionTools } from "@/features/assistant/tools/shared/portal-actions";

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
    findSubmissions: findSubmissionsTool,
    findAyudaPrograms: findAyudaProgramsTool,
    findAyudaBeneficiaries: findAyudaBeneficiariesTool,
    getRbimStats: getRbimStatsTool,
    findUsers: findUsersTool,
    ...buildAdminActionTools(),
  };
}
