import { tool } from "ai";
import { PORTAL_ACTION_DEFINITIONS } from "@/features/assistant/portal-actions";
import { ADMIN_ACTIONS } from "@/features/assistant/portal-actions/admin";
import type { PortalActionName, PortalActionOutput } from "@/features/assistant/portal-actions/catalog";
import { RESIDENT_ACTIONS } from "@/features/assistant/portal-actions/resident";

// What the model is told once the user answers the card.
function describeOutcome({ outcome, message }: PortalActionOutput) {
  switch (outcome) {
    case "done":
      return `Done, the user confirmed it and it's saved. ${message} Tell them so in a sentence or two, and don't call this tool again for the same thing. If they asked for more, continue with the next one.`;
    case "cancelled":
      return `The user didn't confirm it, so nothing was changed. ${message} Don't propose it again unless they ask.`;
    case "failed":
      return `It didn't go through. ${message} If you can fix it from what the user already said, call the tool again with the fix. Otherwise tell the user the problem and what they can do.`;
  }
}

// Like getUserLocation, these have no `execute`: the browser answers the call with a card the user
// confirms or cancels (../../ui/portal-action-card.tsx).
function buildActionTool(name: PortalActionName) {
  const { description, inputSchema } = PORTAL_ACTION_DEFINITIONS[name];
  return tool({
    description: `${description} It shows the user a card to check and confirm, so nothing changes until they tap it.`,
    inputSchema,
    toModelOutput: ({ output }) => ({ type: "text", value: describeOutcome(output as PortalActionOutput) }),
  });
}

type ActionTools<Actions> = { [Name in keyof Actions]: ReturnType<typeof buildActionTool> };

function buildActionTools<Actions extends object>(actions: Actions) {
  return Object.fromEntries(
    Object.keys(actions).map((name) => [name, buildActionTool(name as PortalActionName)]),
  ) as ActionTools<Actions>;
}

export function buildResidentActionTools() {
  return buildActionTools(RESIDENT_ACTIONS);
}

export function buildAdminActionTools() {
  return buildActionTools(ADMIN_ACTIONS);
}
