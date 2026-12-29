// Server-only — never import in Client Components.
import { auth } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/config";
import { residentProfilesTable } from "@/db/schema";
import { getPrimaryEmail } from "@/lib/clerk-users";
import { verifyResidentIdentityAgainstRBIM } from "@/lib/rbim-identity";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";

export async function getAuthRole() {
  const { userId, sessionClaims } = await auth();
  const role = sessionClaims?.metadata?.role;
  return { userId, isAdmin: isAdminRole(role), isSuperAdmin: isSuperAdminRole(role) };
}

export async function requireAdmin() {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  if (!isAdmin) throw new Error("Forbidden");
  return userId;
}

export async function requireSuperAdmin() {
  const { userId, isSuperAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  if (!isSuperAdmin) throw new Error("Forbidden");
  return userId;
}

// For what a resident can do once their profile is Verified, such as commenting. It doesn't recheck the
// RBIM like requireSubmitter does.
export async function requireVerified() {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  if (!isAdmin) {
    const [profile] = await db
      .select({ status: residentProfilesTable.status })
      .from(residentProfilesTable)
      .where(eq(residentProfilesTable.userId, userId));
    if (profile?.status !== "Verified") throw new Error("Forbidden");
  }
  return { userId, isAdmin };
}

// For actions that submit a request. Residents need saved Resident Credentials, which the service
// pages also require before showing their forms. Admins have none and are let through.
export async function requireSubmitter() {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  if (!isAdmin) {
    const [profile] = await db
      .select({
        firstName: residentProfilesTable.firstName,
        lastName: residentProfilesTable.lastName,
      })
      .from(residentProfilesTable)
      .where(eq(residentProfilesTable.userId, userId));
    if (!profile) throw new Error("Resident Credentials required");

    const email = await getPrimaryEmail(userId);
    const verification = await verifyResidentIdentityAgainstRBIM({
      email,
      firstName: profile.firstName ?? "",
      lastName: profile.lastName ?? "",
    });

    if (verification.status === "email_not_found") {
      throw new Error("Your primary email was not found in the RBIM.");
    }
    if (verification.status === "name_mismatch") {
      throw new Error("Your credentials do not match the RBIM record.");
    }
  }
  return { userId, isAdmin };
}
