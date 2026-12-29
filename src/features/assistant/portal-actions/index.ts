// Server-only: the definitions behind PORTAL_ACTIONS.
import { ADMIN_ACTIONS } from "@/features/assistant/portal-actions/admin";
import type { PortalActionName } from "@/features/assistant/portal-actions/catalog";
import type { PortalActionDefinition } from "@/features/assistant/portal-actions/define";
import { RESIDENT_ACTIONS } from "@/features/assistant/portal-actions/resident";

export const PORTAL_ACTION_DEFINITIONS: Record<PortalActionName, PortalActionDefinition> = {
  ...RESIDENT_ACTIONS,
  ...ADMIN_ACTIONS,
};
