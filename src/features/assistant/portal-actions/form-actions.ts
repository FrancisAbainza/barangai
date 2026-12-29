import type { PortalActionName } from "@/features/assistant/portal-actions/catalog";
import type { PortalDialogTargetId } from "@/features/assistant/portal-dialogs";

// The forms with an action that does the same thing. The form's prefill fields have the action's input
// names, and `input` is what the form itself stands for.
export const FORM_ACTIONS: Partial<
  Record<PortalDialogTargetId, { name: PortalActionName; input?: Record<string, unknown> }>
> = {
  "clearance-request": { name: "submitDocumentRequest", input: { documentType: "Barangay Clearance" } },
  "residency-request": { name: "submitDocumentRequest", input: { documentType: "Certificate of Residency" } },
  "no-objection-request": { name: "submitDocumentRequest", input: { documentType: "Certificate of No Objection" } },
  "indigency-request": { name: "submitDocumentRequest", input: { documentType: "Certificate of Indigency" } },
  "solo-parent-request": { name: "submitDocumentRequest", input: { documentType: "Solo Parent Certification" } },
  "create-news": { name: "postNews" },
  "create-ayuda-program": { name: "createAyudaProgram" },
};
