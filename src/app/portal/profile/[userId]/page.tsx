import { clerkClient } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import AdminProfileView from "@/components/profile/admin-profile-view";
import ResidentProfileView from "@/components/profile/resident-profile-view";
import { getResidentProfile } from "@/actions/resident-profile";
import { getAuthRole } from "@/lib/auth";
import { isAdminRole } from "@/lib/roles";

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId: profileUserId } = await params;
  const { userId, isAdmin, isSuperAdmin } = await getAuthRole();

  if (!userId || (userId !== profileUserId && !isAdmin)) {
    redirect("/portal");
  }

  const client = await clerkClient();
  // The profile owner may have since been deleted from Clerk (e.g. via user-management),
  // so look up by list instead of `getUser`, which throws on a miss.
  const { data: matches } = await client.users.getUserList({ userId: [profileUserId] });
  const profileUser = matches[0] ?? null;
  const residentProfile = await getResidentProfile(profileUserId);

  const isProfileAdmin = isAdminRole(profileUser?.publicMetadata?.role as string | undefined);

  if (isProfileAdmin && profileUser) {
    return (
      <AdminProfileView
        profileUser={profileUser}
        currentUserId={userId}
        isSuperAdmin={isSuperAdmin}
      />
    );
  }

  return (
    <ResidentProfileView
      profileUser={profileUser}
      currentUserId={userId}
      profileUserId={profileUserId}
      residentProfile={residentProfile}
    />
  );
}
