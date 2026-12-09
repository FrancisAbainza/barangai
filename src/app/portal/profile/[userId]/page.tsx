import { redirect } from "next/navigation";
import AdminProfileView from "@/components/profile/admin-profile-view";
import ProfileHeader from "@/components/profile/profile-header";
import ResidentProfileView from "@/components/profile/resident-profile-view";
import { getResidentProfile } from "@/actions/resident-profile";
import { getAuthRole } from "@/lib/auth";
import { getProfileHeaderUser } from "@/lib/pages/profile";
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

  const profileHeaderUser = await getProfileHeaderUser(profileUserId);
  const profileUser =
    profileHeaderUser.kind === "clerk" ? profileHeaderUser.user : null;
  const residentProfile = await getResidentProfile(profileUserId);

  const isProfileAdmin = isAdminRole(profileUser?.publicMetadata?.role as string | undefined);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <ProfileHeader
        user={profileHeaderUser}
        residentProfileStatus={residentProfile?.status ?? null}
      />
      {isProfileAdmin && profileUser ? (
        <AdminProfileView
          profileUser={profileUser}
          currentUserId={userId}
          isSuperAdmin={isSuperAdmin}
        />
      ) : (
        <ResidentProfileView
          currentUserId={userId}
          profileUserId={profileUserId}
          residentProfile={residentProfile}
        />
      )}
    </div>
  );
}
