import { CircleCheck, TriangleAlert } from "lucide-react";

interface ReceiptCheckResultProps {
  // Null if the receipt wasn't checked.
  issues: string[] | null;
}

// What the AI found on a submission's payment receipt. For admins only.
export default function ReceiptCheckResult({ issues }: ReceiptCheckResultProps) {
  if (issues?.length) {
    return (
      <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <TriangleAlert className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          Check this payment
        </p>
        <ul className="list-disc space-y-1 pl-6">
          {issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          The AI can misread a receipt, so compare it with GCash&apos;s transaction history before you decide.
        </p>
      </div>
    );
  }

  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      {issues && <CircleCheck className="size-4 shrink-0" />}
      {issues
        ? "The AI found no problems on this receipt. Only GCash's transaction history can confirm the payment."
        : "The AI didn't check this receipt."}
    </p>
  );
}
