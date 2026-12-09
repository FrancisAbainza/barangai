import type { User } from "@clerk/nextjs/server";
import AdminProfileSection from "@/components/profile/admin-profile-section";
import ProfileTabs from "@/components/profile/profile-tabs";

interface AdminProfileViewProps {
  profileUser: User;
  currentUserId: string;
  isSuperAdmin: boolean;
}

export default function AdminProfileView({
  profileUser,
  currentUserId,
  isSuperAdmin,
}: AdminProfileViewProps) {
  const isOwnProfile = currentUserId === profileUser.id;

  return (
    <>
      {isOwnProfile && (
        <AdminProfileSection
          firstName={profileUser.firstName ?? ""}
          lastName={profileUser.lastName ?? ""}
        />
      )}
      <ProfileTabs
        userId={profileUser.id}
        isAdmin
        showAuditLogs={isOwnProfile || isSuperAdmin}
      />
    </>
  );
}
