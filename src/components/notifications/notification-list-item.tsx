"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, FileText, HandHeart, MessageSquareWarning, SportShoe, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { markNotificationRead } from "@/actions/notifications";
import {
  DELETED_NOTIFICATION_STATUS,
  formatRelativeTime,
  getNotificationHref,
  NOTIFICATION_TYPE_CONFIG,
} from "@/lib/pages/notifications";
import { statusBadgeVariant as documentRequestBadgeVariant } from "@/lib/pages/document-requests";
import { statusBadgeVariant as businessBadgeVariant } from "@/lib/pages/business";
import { statusBadgeVariant as courtReservationBadgeVariant } from "@/lib/pages/court-reservations";
import { statusBadgeVariant as complaintBadgeVariant } from "@/lib/pages/complaints";
import { ayudaNotificationBadgeVariant } from "@/lib/pages/ayuda";
import { cn } from "@/lib/utils";
import type { Business, Complaint, CourtReservation, DocumentRequest, Notification } from "@/db/schema";

const TYPE_ICONS = {
  "document-request": FileText,
  "community-hub": Store,
  "court-reservation": SportShoe,
  complaint: MessageSquareWarning,
  ayuda: HandHeart,
} as const satisfies Record<Notification["type"], unknown>;

// `status` is stored as text, but it always holds a value of the matching domain's status enum,
// or "Deleted". Ayuda notifications have a few of their own.
function statusBadgeVariant({ type, status }: Notification) {
  if (status === DELETED_NOTIFICATION_STATUS) return "destructive";
  switch (type) {
    case "document-request":
      return documentRequestBadgeVariant(status as DocumentRequest["status"]);
    case "community-hub":
      return businessBadgeVariant(status as Business["status"]);
    case "court-reservation":
      return courtReservationBadgeVariant(status as CourtReservation["status"]);
    case "complaint":
      return complaintBadgeVariant(status as Complaint["status"]);
    case "ayuda":
      return ayudaNotificationBadgeVariant(status);
  }
}

export default function NotificationListItem({ notification }: { notification: Notification }) {
  const queryClient = useQueryClient();
  const Icon = TYPE_ICONS[notification.type];
  const isUnread = notification.readAt === null;

  const { mutate: markRead } = useMutation({
    mutationFn: () => markNotificationRead(notification.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  return (
    <Link
      href={getNotificationHref(notification)}
      onClick={() => isUnread && markRead()}
      className={cn(
        "group flex items-center gap-3 rounded-lg border border-border bg-card p-3 shadow-sm outline-none transition-colors hover:border-primary/40 hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50",
        isUnread && "border-primary/40 bg-primary/5"
      )}
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-2">
          <p className={cn("truncate text-sm", isUnread ? "font-semibold" : "font-medium")}>
            {NOTIFICATION_TYPE_CONFIG[notification.type].label}
          </p>
          <Badge variant={statusBadgeVariant(notification)} className="shrink-0">
            {notification.status}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">{notification.message}</p>
        <p className="text-xs text-muted-foreground">{formatRelativeTime(notification.createdAt)}</p>
      </div>
      {isUnread && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
    </Link>
  );
}
