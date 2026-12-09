"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Ban,
  MoreHorizontal,
  Shield,
  ShieldCheck,
  ShieldMinus,
  ShieldPlus,
  Trash2,
  UserRound,
} from "lucide-react";
import { updateUserRole } from "@/actions/user-management";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";

const BanUserDialog = dynamic(() => import("@/components/user-management/ban-user-dialog"));
const DeleteUserDialog = dynamic(() => import("@/components/user-management/delete-user-dialog"));

const ROLE_OPTIONS: {
  value: "admin" | "superadmin" | "resident";
  label: string;
  icon: typeof ShieldCheck;
}[] = [
  { value: "admin", label: "Set as Admin", icon: ShieldCheck },
  { value: "superadmin", label: "Set as Super Admin", icon: ShieldPlus },
  { value: "resident", label: "Set as Resident", icon: ShieldMinus },
];

const ROLE_LABEL: Record<(typeof ROLE_OPTIONS)[number]["value"], string> = {
  admin: "an Admin",
  superadmin: "a Super Admin",
  resident: "a Resident",
};

interface UserActionsMenuProps {
  userId: string;
  userName: string;
  role: string;
  isBanned: boolean;
  showViewProfile?: boolean;
}

function UserActionsMenu({
  userId,
  userName,
  role,
  isBanned,
  showViewProfile = true,
}: UserActionsMenuProps) {
  const [banDialogOpen, setBanDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user } = useUser();

  const { mutate: changeRole, isPending: isChangingRole } = useMutation({
    mutationFn: (newRole: (typeof ROLE_OPTIONS)[number]["value"]) =>
      updateUserRole(userId, newRole === "resident" ? null : newRole),
    onSuccess: (_data, newRole) => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["resident-profile", userId] });
      router.refresh();
      toast.success(`${userName} is now ${ROLE_LABEL[newRole]}.`);
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Something went wrong. Please try again.",
      );
    },
  });

  const actorRole = user?.publicMetadata?.role as string | undefined;
  const actorIsSuperAdmin = isSuperAdminRole(actorRole);
  const isSelf = user?.id === userId;
  const canChangeRole = actorIsSuperAdmin && !isSelf;
  const canBan = !isSelf && (actorIsSuperAdmin || !isAdminRole(role));
  const canDelete = !isSelf && actorIsSuperAdmin;

  if (!showViewProfile && !canChangeRole && !canBan && !canDelete) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm">
            <MoreHorizontal />
            <span className="sr-only">Open actions menu</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {showViewProfile && (
            <DropdownMenuItem asChild>
              <Link href={`/portal/profile/${userId}`}>
                <UserRound />
                View Profile
              </Link>
            </DropdownMenuItem>
          )}

          {canChangeRole && (
            <>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Shield />
                  Role
                </DropdownMenuSubTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuSubContent>
                    {ROLE_OPTIONS.map(({ value, label, icon: Icon }) => (
                      <DropdownMenuItem
                        key={value}
                        disabled={role === value || isChangingRole}
                        onSelect={() => changeRole(value)}
                      >
                        <Icon />
                        {label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuPortal>
              </DropdownMenuSub>
              {(canBan || canDelete) && <DropdownMenuSeparator />}
            </>
          )}

          {canBan && (
            <DropdownMenuItem
              variant="destructive"
              onSelect={(e) => {
                e.preventDefault();
                setBanDialogOpen(true);
              }}
            >
              <Ban />
              {isBanned ? "Unban User" : "Ban User"}
            </DropdownMenuItem>
          )}
          {canDelete && (
            <DropdownMenuItem
              variant="destructive"
              onSelect={(e) => {
                e.preventDefault();
                setDeleteDialogOpen(true);
              }}
            >
              <Trash2 />
              Delete User
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {banDialogOpen && (
        <BanUserDialog
          userId={userId}
          userName={userName}
          isBanned={isBanned}
          open={banDialogOpen}
          onOpenChange={setBanDialogOpen}
        />
      )}
      {deleteDialogOpen && (
        <DeleteUserDialog
          userId={userId}
          userName={userName}
          open={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
        />
      )}
    </>
  );
}

export default UserActionsMenu;
