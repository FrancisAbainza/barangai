import { tool } from "ai";
import z from "zod";
import { getUsers, getUserStats } from "@/actions/user-management";
import { PORTAL_NAVIGATION_TARGETS } from "@/features/assistant/portal-navigation";
import { markdownLink } from "@/features/assistant/tools/shared/links";
import { formatPhilippineDate } from "@/lib/utils";

const MAX_USERS = 10;

// Emails are left out: a name is enough to tell which account it is, and the link opens the rest.
export const findUsersTool = tool({
  description:
    "Look up portal accounts by name, with each one's role, verification status and whether it's banned, or get how many resident and " +
    "admin accounts there are. It can't change an account: roles, bans and deletions are done on the User Management page.",
  inputSchema: z.object({
    search: z.string().optional().describe("The person's name. Leave it empty for only the totals."),
  }),
  execute: async ({ search }) => {
    const { label, href } = PORTAL_NAVIGATION_TARGETS["user-management"];
    const pageLink = markdownLink(label, href);
    if (!search?.trim()) return { totals: await getUserStats(), pageLink };

    const { items, nextOffset } = await getUsers({ search: search.trim() });
    return {
      users: items.slice(0, MAX_USERS).map((user) => ({
        name: user.fullName,
        role: user.role,
        verificationStatus: user.residentProfileStatus ?? undefined,
        isBanned: user.banned,
        joined: formatPhilippineDate(new Date(user.createdAt)),
        lastSignIn: user.lastSignInAt ? formatPhilippineDate(new Date(user.lastSignInAt)) : "Never",
        profileLink: markdownLink(`View ${user.fullName}`, `${PORTAL_NAVIGATION_TARGETS["my-profile"].href}/${user.id}`),
      })),
      pageLink,
      instruction:
        items.length === 0
          ? "No account matches. The person may be in the RBIM without having signed up."
          : `Answer only from these. Give profileLink for up to 3, or pageLink to manage the account.${items.length > MAX_USERS || nextOffset !== null ? " There are more matches than these, so say so." : ""}`,
    };
  },
});
