import Image from "next/image";
import { UserX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import UserActionsMenu from "@/components/user-management/user-actions-menu";
import type { ResidentProfile } from "@/db/schema";
import type { ProfileHeaderUser } from "@/lib/pages/profile";
import { roleLabel } from "@/lib/roles";

interface ProfileHeaderProps {
  user: ProfileHeaderUser;
  residentProfileStatus: ResidentProfile["status"] | null;
}

function getRoleBadgeVariant(role: string): "default" | "secondary" {
  if (role === "admin") return "default";
  return "secondary";
}

function ResidentProfileStatusBadge({
  status,
}: {
  status: ResidentProfile["status"] | null;
}) {
  const profileStatus = status ?? "Unverified";
  const variant =
    profileStatus === "Verified"
      ? "success"
      : profileStatus === "Deleted"
        ? "destructive"
        : "warning";

  return <Badge variant={variant}>{profileStatus}</Badge>;
}

export default function ProfileHeader({
  user,
  residentProfileStatus,
}: ProfileHeaderProps) {
  if (user.kind === "clerk") {
    const profileUser = user.user;
    const fullName =
      [profileUser.firstName, profileUser.lastName].filter(Boolean).join(" ") ||
      profileUser.username ||
      "Unknown";
    const profileRole =
      (profileUser.publicMetadata?.role as string | undefined) ?? "resident";

    return (
      <div className="flex items-center gap-4 border-b border-border pb-6">
        <Image
          src={profileUser.imageUrl}
          alt={fullName}
          width={80}
          height={80}
          className="size-20 shrink-0 rounded-full object-cover ring-4 ring-primary/15"
        />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{fullName}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {profileUser.emailAddresses[0]?.emailAddress}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge
              variant={getRoleBadgeVariant(profileRole)}
              className="capitalize"
            >
              {roleLabel(profileRole)}
            </Badge>
            {profileRole === "resident" && (
              <ResidentProfileStatusBadge status={residentProfileStatus} />
            )}
            {profileUser.banned && <Badge variant="destructive">Banned</Badge>}
          </div>
        </div>
        <div className="ml-auto self-start">
          <UserActionsMenu
            userId={profileUser.id}
            userName={fullName}
            role={profileRole}
            isBanned={profileUser.banned}
            showViewProfile={false}
          />
        </div>
      </div>
    );
  } else if (user.kind === "snapshot") {
    const profileRole = user.user.role ?? "resident";

    return (
      <div className="flex items-center gap-4 border-b border-border pb-6">
        <div className="flex size-20 shrink-0 items-center justify-center rounded-full bg-muted ring-4 ring-border">
          <UserX className="size-8 text-muted-foreground" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-muted-foreground sm:text-3xl">
            {user.user.fullName} (Deleted)
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{user.user.email}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge
              variant={getRoleBadgeVariant(profileRole)}
              className="capitalize"
            >
              {roleLabel(profileRole)}
            </Badge>
            {profileRole === "resident" && (
              <ResidentProfileStatusBadge status={residentProfileStatus} />
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            This account has been deleted. Their records are still shown below.
          </p>
        </div>
      </div>
    );
  } else {
    return (
      <div className="flex items-center gap-4 border-b border-border pb-6">
        <div className="flex size-20 shrink-0 items-center justify-center rounded-full bg-muted ring-4 ring-border">
          <UserX className="size-8 text-muted-foreground" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-muted-foreground sm:text-3xl">
            User Not Found
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            No Clerk account or user snapshot could be found.
          </p>
        </div>
      </div>
    );
  }
}
