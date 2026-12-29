import { tool } from "ai";
import z from "zod";
import { getMyNotifications, getUnreadNotificationCount } from "@/actions/notifications";
import { PORTAL_NAVIGATION_TARGETS } from "@/features/assistant/portal-navigation";
import { markdownLink } from "@/features/assistant/tools/shared/links";
import { getNotificationHref, NOTIFICATION_TYPE_CONFIG } from "@/lib/pages/notifications";
import { formatPhilippineDate } from "@/lib/utils";

const MAX_NOTIFICATIONS = 10;

export const getMyNotificationsTool = tool({
  description:
    'List the user\'s latest notifications and how many are unread. Use it for "may bago ba?", "ano ang mga notification ko?" ' +
    "or what changed recently. For the status of a submission, use getMySubmissions.",
  inputSchema: z.object({}),
  execute: async () => {
    const [{ items, nextOffset }, unreadCount] = await Promise.all([getMyNotifications(), getUnreadNotificationCount()]);
    const { label, href } = PORTAL_NAVIGATION_TARGETS.notifications;

    return {
      today: formatPhilippineDate(new Date()),
      unreadCount,
      notifications: items.slice(0, MAX_NOTIFICATIONS).map((notification) => ({
        about: NOTIFICATION_TYPE_CONFIG[notification.type].label,
        status: notification.status,
        message: notification.message,
        received: formatPhilippineDate(notification.createdAt, true),
        isRead: notification.readAt !== null,
        link: markdownLink(`View ${NOTIFICATION_TYPE_CONFIG[notification.type].label}`, getNotificationHref(notification)),
      })),
      allNotificationsLink: markdownLink(label, href),
      instruction:
        "Summarize the unread ones first, and use unreadCount for how many are unread. Give the links of up to 3 they'd act on, or " +
        "allNotificationsLink for the whole list. These are updates from when they were sent, so for the current status call getMySubmissions." +
        (items.length > MAX_NOTIFICATIONS || nextOffset !== null ? ` Only the latest ${MAX_NOTIFICATIONS} are here.` : ""),
    };
  },
});
