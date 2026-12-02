import type { UserLocation } from "@/features/assistant/tools/shared/get-user-location";
import { buildAdminTools } from "@/features/assistant/tools/admin";
import { buildResidentTools } from "@/features/assistant/tools/resident";

export type AssistantToolContext = {
  userId: string;
  isSuperAdmin: boolean;
  userLocation: UserLocation | null;
};

export function buildAssistantTools(context: AssistantToolContext, isAdmin: boolean) {
  return isAdmin ? buildAdminTools(context) : buildResidentTools(context);
}
