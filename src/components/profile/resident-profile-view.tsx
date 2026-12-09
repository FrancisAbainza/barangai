import ProfileTabs from "@/components/profile/profile-tabs";
import ResidentCredentialsMissing from "@/components/profile/resident-credentials-missing";
import ResidentCredentialsView from "@/components/profile/resident-credentials-view";
import type { ResidentProfile } from "@/db/schema";

interface ResidentProfileViewProps {
  currentUserId: string;
  residentProfile: ResidentProfile | null;
  profileUserId: string;
}

export default function ResidentProfileView({
  currentUserId,
  residentProfile,
  profileUserId,
}: ResidentProfileViewProps) {
  const isOwnProfile = currentUserId === profileUserId;
  return (
    <>
      {residentProfile ? (
        <ResidentCredentialsView
          profile={residentProfile}
          isOwnProfile={isOwnProfile}
        />
      ) : (
        <ResidentCredentialsMissing />
      )}
      <ProfileTabs userId={profileUserId} />
    </>
  );
}
