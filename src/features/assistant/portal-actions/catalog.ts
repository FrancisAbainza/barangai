// The changes the assistant can make for the user. Client-safe: the chat widget uses it to tell an
// action's tool call from the other tools' and to know which lists to load again.
//
// An action's tool has no `execute`, like getUserLocation. The stream ends at the call, the chat shows
// a card with what will change, and only the user's tap on it runs the action. So the model can't
// change anything by itself, whatever a message, a post or a document tells it to do.
//
// What each one does is in resident.ts and admin.ts.
export const PORTAL_ACTIONS = {
  submitDocumentRequest: { audience: "resident", queryKeys: ["document-requests"] },
  deleteSubmission: {
    audience: "resident",
    queryKeys: ["document-requests", "complaints", "court-reservations", "court-reservation-taken-ranges", "businesses"],
  },
  unfollowComplaint: { audience: "resident", queryKeys: ["complaints", "notifications"] },
  markNotificationsRead: { audience: "resident", queryKeys: ["notifications"] },
  setSubmissionStatus: {
    audience: "admin",
    queryKeys: ["document-requests", "complaints", "court-reservations", "court-reservation-taken-ranges", "businesses"],
  },
  postNews: { audience: "admin", queryKeys: ["news"] },
  reserveCourt: { audience: "admin", queryKeys: ["court-reservations", "court-reservation-taken-ranges"] },
  createAyudaProgram: { audience: "admin", queryKeys: ["ayuda"] },
  addAyudaBeneficiaries: { audience: "admin", queryKeys: ["ayuda"] },
  updateAyudaProgramStatus: { audience: "admin", queryKeys: ["ayuda"] },
} as const satisfies Record<string, { audience: "resident" | "admin"; queryKeys: string[] }>;

export type PortalActionName = keyof typeof PORTAL_ACTIONS;
export type PortalActionAudience = (typeof PORTAL_ACTIONS)[PortalActionName]["audience"];

export function isPortalActionName(name: string): name is PortalActionName {
  return Object.hasOwn(PORTAL_ACTIONS, name);
}

// An input the user can change on the card. `name` is the action's input it replaces.
export type PortalActionField = { name: string; label: string; value: string; multiline?: boolean };

// What the card shows. The details come from the database rather than from the model, so the user
// confirms the real record even if the model described the wrong one.
export type PortalActionPreview = {
  title: string;
  details: { label: string; value: string }[];
  fields?: PortalActionField[];
  // What else happens, or can't be undone.
  note?: string;
  // Something to check first, e.g. a problem on the payment receipt.
  warning?: string;
  confirmLabel: string;
  destructive?: boolean;
  // When the record was last changed, so a change made while the card was open isn't overwritten.
  updatedAt?: Date;
};

// What the tool call gets back once the user answers the card, or if it couldn't be shown.
export type PortalActionOutput = {
  outcome: "done" | "cancelled" | "failed";
  // For the user and the model: what was saved, or why it wasn't.
  message: string;
};
