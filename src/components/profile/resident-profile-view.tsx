import { UserX } from "lucide-react";
import type { User } from "@clerk/nextjs/server";
import ProfileHeader from "@/components/profile/profile-header";
import ProfileTabs from "@/components/profile/profile-tabs";
import ResidentCredentialsMissing from "@/components/profile/resident-credentials-missing";
import ResidentCredentialsView from "@/components/profile/resident-credentials-view";
import type { ResidentProfile } from "@/db/schema";

interface ResidentProfileViewProps {
  profileUser: User | null;
  currentUserId: string;
  residentProfile: ResidentProfile | null;
  profileUserId: string;
}

export default function ResidentProfileView({
  profileUser,
  currentUserId,
  residentProfile,
  profileUserId,
}: ResidentProfileViewProps) {
  const isOwnProfile = currentUserId === profileUserId;
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      {profileUser ? (
        <ProfileHeader profileUser={profileUser} showActions={!isOwnProfile} />
      ) : (
        <div className="flex items-center gap-4 border-b border-border pb-6">
          <div className="flex size-20 shrink-0 items-center justify-center rounded-full bg-muted ring-4 ring-border">
            <UserX className="size-8 text-muted-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-muted-foreground sm:text-3xl">
              Deleted User
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              This account has been deleted. Their records are still shown below.
            </p>
          </div>
        </div>
      )}
      {residentProfile ? (
        <ResidentCredentialsView profile={residentProfile} />
      ) : (
        <ResidentCredentialsMissing />
      )}
      <ProfileTabs userId={profileUserId} />
    </div>
  );
}
