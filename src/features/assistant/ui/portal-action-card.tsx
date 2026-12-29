"use client";

import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CircleCheckIcon, CircleSlashIcon, CircleXIcon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { previewPortalAction } from "@/features/assistant/actions/portal-actions";
import type { PortalActionOutput, PortalActionPreview } from "@/features/assistant/portal-actions/catalog";

// The card for one tool call, loaded once: it's what the user sees and confirms, even if the record
// changes while the card is open.
export function portalActionPreviewQuery(toolCallId: string, name: string, input: unknown) {
  return {
    queryKey: ["assistant-action-preview", toolCallId],
    queryFn: () => previewPortalAction(name, input),
    staleTime: Infinity,
    gcTime: Infinity,
  };
}

export type ConfirmPortalAction = (details: { fields: Record<string, string>; updatedAt?: Date }) => void;

const OUTCOMES = {
  done: { icon: CircleCheckIcon, label: "Done", className: "text-green-700 dark:text-green-400" },
  cancelled: { icon: CircleSlashIcon, label: "Not confirmed. Nothing was changed.", className: "text-muted-foreground" },
  failed: { icon: CircleXIcon, label: "Not completed. See the reply below.", className: "text-destructive" },
} as const;

function ActionForm({
  preview,
  isConfirming,
  onConfirm,
  onCancel,
}: {
  preview: PortalActionPreview;
  isConfirming: boolean;
  onConfirm: ConfirmPortalAction;
  onCancel: () => void;
}) {
  const id = useId();
  const { fields = [], note, warning, confirmLabel, destructive, updatedAt } = preview;
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(({ name, value }) => [name, value])));
  const isIncomplete = fields.some(({ name }) => !values[name].trim());

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isConfirming && !isIncomplete) onConfirm({ fields: values, updatedAt });
      }}
    >
      {fields.map(({ name, label, multiline }) => {
        const Field = multiline ? Textarea : Input;
        return (
          <div className="flex flex-col gap-1.5" key={name}>
            <Label htmlFor={`${id}-${name}`}>{label}</Label>
            <Field
              className={multiline ? "max-h-48" : undefined}
              disabled={isConfirming}
              id={`${id}-${name}`}
              onChange={(event) => setValues({ ...values, [name]: event.target.value })}
              value={values[name]}
            />
          </div>
        );
      })}
      {warning && (
        <p className="flex gap-2 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          {warning}
        </p>
      )}
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={isConfirming} onClick={onCancel} size="sm" type="button" variant="outline">
          Not Now
        </Button>
        <Button
          disabled={isConfirming || isIncomplete}
          size="sm"
          type="submit"
          variant={destructive ? "destructive" : "default"}
        >
          {isConfirming && <Spinner />}
          {confirmLabel}
        </Button>
      </div>
    </form>
  );
}

// What the assistant is about to do, for the user to confirm, and how it went once they have. Nothing
// shows if it was refused before there was a card, since the assistant's reply says why.
export function PortalActionCard({
  toolCallId,
  name,
  input,
  output,
  isConfirming,
  onConfirm,
  onCancel,
}: {
  toolCallId: string;
  name: string;
  input: unknown;
  output?: PortalActionOutput;
  isConfirming: boolean;
  onConfirm: ConfirmPortalAction;
  onCancel: () => void;
}) {
  // The chat widget loads it when the call arrives, so this only reads it.
  const { data } = useQuery({ ...portalActionPreviewQuery(toolCallId, name, input), enabled: false });
  if (!data || "error" in data) return null;

  const { preview } = data;
  const outcome = output && OUTCOMES[output.outcome];

  return (
    <section aria-label={preview.title} className="flex w-full flex-col gap-3 rounded-lg border bg-card p-4 text-card-foreground">
      <h3 className="text-sm font-semibold">{preview.title}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {preview.details.map(({ label, value }) => (
          <div className="contents" key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 wrap-break-word">{value}</dd>
          </div>
        ))}
      </dl>
      {outcome ? (
        <p className={`flex items-center gap-2 text-sm font-medium ${outcome.className}`} role="status">
          <outcome.icon className="size-4 shrink-0" />
          {outcome.label}
        </p>
      ) : (
        <ActionForm isConfirming={isConfirming} onCancel={onCancel} onConfirm={onConfirm} preview={preview} />
      )}
    </section>
  );
}
