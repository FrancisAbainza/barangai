import type { Complaint } from "@/db/schema";
import type { PUBLIC_SAFETY_RISK_LEVELS } from "@/schemas/complaint-schema";
import { createReferenceNumbers } from "@/lib/reference-numbers";

export function statusBadgeVariant(status: Complaint["status"]) {
  if (status === "Pending") return "warning";
  if (status === "In Progress") return "info";
  if (status === "Resolved") return "success";
  if (status === "Dismissed") return "expired";
  return "outline";
}

export function handlerLabel(status: Complaint["status"]) {
  if (status === "Resolved") return "Resolved by";
  if (status === "Dismissed") return "Dismissed by";
  return "Being handled by";
}

// e.g. 123 → "CP-123"
export const { formatReferenceNumber, referenceNumberSearchPattern } = createReferenceNumbers("CP");

// For a complaint's followers, e.g. "Also reported by 2 other residents".
export function otherResidentsLabel(count: number) {
  return `${count} other resident${count === 1 ? "" : "s"}`;
}

export function priorityBadgeVariant(priority: Complaint["priority"]) {
  if (priority === "Urgent") return "destructive";
  if (priority === "High") return "default";
  return "outline";
}

export function publicSafetyRiskBadgeVariant(risk: (typeof PUBLIC_SAFETY_RISK_LEVELS)[number]) {
  if (risk === "High") return "destructive";
  if (risk === "Medium") return "default";
  return "outline";
}

export function formatDate(date: Date | string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// e.g. "Broken street light" (High priority), submitted December 27, 2026
export function nextComplaintLabel({
  subject,
  priority,
  createdAt,
}: Pick<Complaint, "subject" | "priority" | "createdAt">) {
  return `"${subject}" (${priority} priority), submitted ${formatDate(createdAt)}`;
}
