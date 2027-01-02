import { tool } from "ai";
import z from "zod";
import { PORTAL_DIALOG_TARGETS, type PortalDialogTargetId } from "@/features/assistant/portal-dialogs";
import { PORTAL_ACTION_DEFINITIONS } from "@/features/assistant/portal-actions";
import type { PortalActionName } from "@/features/assistant/portal-actions/catalog";
import { FORM_ACTIONS } from "@/features/assistant/portal-actions/form-actions";
import { ONLINE_SOFT_COPY_DELIVERY_METHOD } from "@/lib/pages/document-requests";
import { filledFormLink, withoutFormHref } from "@/features/assistant/tools/shared/links";

const FORM_IDS = Object.keys(PORTAL_DIALOG_TARGETS) as PortalDialogTargetId[];

// A form's line in the tool description, with the fields its `prefill` schema accepts,
// e.g. `name, category (one of: ["Food & Beverage","Retail"])`.
function describeForm(id: PortalDialogTargetId): string {
  const { label, description, prefill } = PORTAL_DIALOG_TARGETS[id];
  const fields: Record<string, z.ZodType> = prefill.shape;
  const prefillFields = Object.entries(fields)
    .map(([field, schema]) => {
      if (schema instanceof z.ZodEnum) return `${field} (one of: ${JSON.stringify(schema.options)})`;
      return schema.description ? `${field} (${schema.description})` : field;
    })
    .join(", ");
  return `- ${id}: ${label} — ${description} Prefill fields: ${prefillFields}.`;
}

// Whether the form's action would accept these details as they are.
async function canRun(name: PortalActionName, input: Record<string, unknown>) {
  const { inputSchema, prepare } = PORTAL_ACTION_DEFINITIONS[name];
  const parsed = inputSchema.safeParse(input);
  return parsed.success && !("error" in (await prepare(parsed.data)));
}

// Each role gets the forms its view of the page has (PORTAL_DIALOG_TARGETS' `audience`). The other
// role's forms are named in the description: left out unnamed, a request for one got the closest
// form that was listed (an admin asking for a Certificate of Indigency got "Submit a Business").
const ROLES = {
  resident: {
    otherRole: "admin",
    actions: "submitDocumentRequest",
    otherForms: (forms: string) =>
      `These forms are only for barangay admins: ${forms}. If the user asks for one, don't call this tool or pick ` +
      "a different form: tell them in a sentence that only barangay admins can do this.",
    prefillExample: '"I need a clearance for my new job" gives the purpose "Clearance for Local Employment"',
  },
  admin: {
    otherRole: "resident",
    actions: "postNews or createAyudaProgram",
    otherForms: (forms: string) =>
      `These forms are only for residents: ${forms}. If the user asks for one, don't call this tool or pick a ` +
      "different form: in a sentence or two, tell them that residents submit it from their own accounts, so admin " +
      "accounts can't, and that they review residents' ones on its page. The exception is a request for a resident " +
      "who is at the barangay hall: that's what the encode-walk-in forms above are for.",
    prefillExample: '"add Juan dela Cruz as a kagawad" gives the name "Juan dela Cruz" and the position "Kagawad"',
  },
} as const;

// The link opens the form's page with the form open (`?dialog=<id>`), and with what the user already
// said filled in (`&prefill=<json>`, which the page checks against the form's `prefill` schema).
export function buildGetFormLinkTool(role: keyof typeof ROLES) {
  const { otherRole, otherForms, prefillExample, actions } = ROLES[role];
  const formIds = FORM_IDS.filter(
    (id) => PORTAL_DIALOG_TARGETS[id].audience !== otherRole && id !== "court-reservation",
  ) as [
    PortalDialogTargetId,
    ...PortalDialogTargetId[],
  ];
  const otherFormLabels = FORM_IDS.filter((id) => PORTAL_DIALOG_TARGETS[id].audience === otherRole)
    .map((id) => PORTAL_DIALOG_TARGETS[id].label)
    .join(", ");

  return tool({
    description:
      "Get the direct link that opens one of these forms, so the user can fill it in themselves. This takes priority " +
      "over a link to the page containing the form. Call it whenever the user's requested task has a matching form, " +
      "whether they want to do it now or ask how to do it, even when they haven't given any details, and once for " +
      "each matching form when they ask for several. Only for a form that matches what they asked for, never the " +
      "closest one. Do not return the containing page link as a substitute for a matching form link. " +
      `Two exceptions: when they asked you to do it and gave the details ${actions} needs, call that instead, even if you already gave this link, and ` +
      "when they asked you to write or draft something, write it in your reply first. Don't ask " +
      "for a form's details in the chat: they fill them in on the form, which also has fields you can't fill (uploads, " +
      "map locations, most dates). Court reservation links are returned by checkCourtAvailability only after all " +
      "reservation checks pass. Other forms, with the fields you can prefill:\n" +
      formIds.map(describeForm).join("\n") +
      `\n${otherForms(otherFormLabels)}`,
    inputSchema: z.object({
      form: z.enum(formIds),
      wantsForm: z
        .boolean()
        .describe(
          'True if the user mentioned anything to attach or upload, such as a file, photo, plan or payment receipt ("may ' +
            'ia-attach ako"), even when they also want it done for them, since only the form takes files. Also true if ' +
            'they asked for the form or its link, or how to do it. Otherwise false, e.g. "gusto kong mag-request ng...".',
        ),
      // A list rather than an object keyed by field: the AI SDK sends every object to OpenAI with
      // `additionalProperties: false`, which would tell the model a record can't have keys.
      prefill: z
        .array(
          z.object({
            field: z.string().describe("One of the chosen form's prefill fields."),
            value: z.union([z.string(), z.number()]),
          }),
        )
        .optional()
        .describe(
          "Details the user has already stated in this conversation, in their own words without translating. Most " +
            "requests only name the form: send none then, and don't choose any option for them. Include a field only " +
            `when the user's own words give its value, e.g. ${prefillExample}. For a field with options, only when ` +
            "what they said clearly fits one. Never guess, fill in defaults or send empty values. The exceptions are " +
            "fields you draft, as their descriptions say: always send situationDescription once they said what the document is " +
            "for, and a complaint's subject and description once they said what the problem is.",
        ),
    }),
    execute: async ({ form, wantsForm, prefill = [] }) => {
      const { label } = PORTAL_DIALOG_TARGETS[form];
      const values = Object.fromEntries(
        prefill.filter(({ value }) => value !== "").map(({ field, value }) => [field, value]),
      );
      // The same default as submitDocumentRequest's.
      if ("receiveVia" in PORTAL_DIALOG_TARGETS[form].prefill.shape) values.receiveVia ??= ONLINE_SOFT_COPY_DELIVERY_METHOD;
      // The model said it had opened the form, and claimed fields were filled in when it had sent
      // none, so the instruction spells out both.
      const action = FORM_ACTIONS[form];
      // No link here: given one, the model often replied with it instead of calling the action.
      if (action && !wantsForm && (await canRun(action.name, { ...action.input, ...values }))) {
        return {
          instruction: `The user doesn't need the form, since they already gave everything ${action.name} needs. Call ${action.name} now with the same details, without writing a reply first.`,
        };
      }

      const filledIn = Object.entries(values).map(([field, value]) => `${field}: ${value}`);
      return {
        ...filledFormLink(label, form, values),
        instruction:
          "Put this link in your reply exactly as it is. The form opens when the user taps it, so don't say you've opened it. " +
          (filledIn.length > 0
            ? `It opens with these filled in for them to review: ${filledIn.join(", ")}.`
            : "Nothing will be filled in, so don't say it will be.") +
          (action ? ` If their next message gives you the details instead, do it for them with ${action.name}, rather than this link again.` : ""),
      };
    },
    toModelOutput: ({ output }) => withoutFormHref(output),
  });
}
