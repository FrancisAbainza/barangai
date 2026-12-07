import type { User } from "@clerk/nextjs/server";
import ProfileHeader from "@/components/profile/profile-header";
import AdminProfileSection from "@/components/profile/admin-profile-section";
import ResidentProfileView from "@/components/profile/resident-profile-view";
import ResidentCredentialsMissing from "@/components/profile/resident-credentials-missing";
import ProfileTabs from "@/components/profile/profile-tabs";
import type { ResidentProfile } from "@/db/schema";

interface OwnProfileViewProps {
  profileUser: User;
  residentProfile: ResidentProfile | null;
  isAdmin: boolean;
}

export default function OwnProfileView({
  profileUser,
  residentProfile,
  isAdmin,
}: OwnProfileViewProps) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <ProfileHeader profileUser={profileUser} />
      {isAdmin ? (
        <AdminProfileSection
          firstName={profileUser.firstName ?? ""}
          lastName={profileUser.lastName ?? ""}
        />
      ) : residentProfile ? (
        <ResidentProfileView profile={residentProfile} />
      ) : (
        <ResidentCredentialsMissing />
      )}
      <ProfileTabs userId={profileUser.id} isAdmin={isAdmin} showAuditLogs={isAdmin} />
    </div>
  );
}
