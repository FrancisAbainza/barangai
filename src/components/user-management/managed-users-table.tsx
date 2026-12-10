"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { getUsers } from "@/actions/user-management";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import UserActionsMenu from "@/components/user-management/user-actions-menu";
import { roleLabel } from "@/lib/roles";

const ROLE_FILTERS = [
  { value: "all", label: "All Roles" },
  { value: "resident", label: "Resident" },
  { value: "admin", label: "Admin" },
  { value: "superadmin", label: "Super Admin" },
];

const RESIDENT_PROFILE_STATUS_FILTERS = [
  { value: "all", label: "All Profile Statuses" },
  { value: "Verified", label: "Verified" },
  { value: "Unverified", label: "Unverified" },
] as const;

function useDebouncedValue<T>(value: T, delayMs: number) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timeout);
  }, [value, delayMs]);

  return debounced;
}

function roleBadgeVariant(role: string) {
  if (role === "superadmin") return "default";
  if (role === "admin") return "secondary";
  return "outline";
}

function residentProfileStatusBadgeVariant(
  status: "Verified" | "Unverified" | "Deleted"
): "success" | "warning" | "destructive" {
  if (status === "Verified") return "success";
  if (status === "Deleted") return "destructive";
  return "warning";
}

function formatLastSignIn(timestamp: number | null) {
  if (!timestamp) return "Never";

  const diffMs = Date.now() - timestamp;
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(timestamp).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function UserRowSkeleton() {
  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3 w-40" />
          </div>
        </div>
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-16 rounded-full" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-24 rounded-full" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-20" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-20" />
      </TableCell>
      <TableCell className="text-right">
        <Skeleton className="h-8 w-8 rounded-md ml-auto" />
      </TableCell>
    </TableRow>
  );
}

function LoadMoreTrigger({
  onIntersect,
  disabled,
}: {
  onIntersect: () => void;
  disabled: boolean;
}) {
  const ref = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    if (disabled) return;
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) onIntersect();
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onIntersect, disabled]);

  return (
    <TableRow ref={ref}>
      <TableCell colSpan={6} className="h-1 p-0" />
    </TableRow>
  );
}

export function ManagedUsersTable({ banned }: { banned: boolean }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [residentProfileStatus, setResidentProfileStatus] = useState<
    (typeof RESIDENT_PROFILE_STATUS_FILTERS)[number]["value"]
  >("all");
  const debouncedSearch = useDebouncedValue(search, 300);

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ["users", { search: debouncedSearch, role, residentProfileStatus, banned }],
      queryFn: ({ pageParam }) =>
        getUsers({
          offset: pageParam,
          search: debouncedSearch,
          role,
          residentProfileStatus,
          banned,
        }),
      initialPageParam: 0,
      getNextPageParam: (lastPage) => lastPage.nextOffset,
    });

  const users = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email…"
            className="pl-8"
          />
        </div>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ROLE_FILTERS.map((filter) => (
              <SelectItem key={filter.value} value={filter.value}>
                {filter.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={residentProfileStatus}
          onValueChange={(value) => {
            const filter = RESIDENT_PROFILE_STATUS_FILTERS.find(
              (option) => option.value === value
            );
            if (filter) setResidentProfileStatus(filter.value);
          }}
        >
          <SelectTrigger className="w-full sm:w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RESIDENT_PROFILE_STATUS_FILTERS.map((filter) => (
              <SelectItem key={filter.value} value={filter.value}>
                {filter.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm [&_thead]:bg-muted/50 [&_th]:text-muted-foreground">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Resident Profile Status</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Last Sign In</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <>
                <UserRowSkeleton />
                <UserRowSkeleton />
                <UserRowSkeleton />
              </>
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                  No {banned ? "banned" : "active"} users found.
                </TableCell>
              </TableRow>
            ) : (
              <>
                {users.map((user) => (
                  <TableRow
                    key={user.id}
                    className="cursor-pointer"
                    onClick={() => router.push(`/portal/profile/${user.id}`)}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Image
                          src={user.imageUrl}
                          alt={user.fullName}
                          width={36}
                          height={36}
                          className="size-9 shrink-0 rounded-full object-cover"
                        />
                        <div className="min-w-0">
                          <p className="font-medium truncate">{user.fullName}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {user.email}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={roleBadgeVariant(user.role)} className="capitalize">
                        {roleLabel(user.role)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {user.role === "resident" && user.residentProfileStatus ? (
                        <Badge
                          variant={residentProfileStatusBadgeVariant(user.residentProfileStatus)}
                        >
                          {user.residentProfileStatus}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(user.createdAt).toLocaleDateString("en-PH", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </TableCell>
                    <TableCell
                      className="text-muted-foreground"
                      title={
                        user.lastSignInAt
                          ? new Date(user.lastSignInAt).toLocaleString("en-PH")
                          : undefined
                      }
                    >
                      {formatLastSignIn(user.lastSignInAt)}
                    </TableCell>
                    {/* Clicks in the menu (and its portaled dialogs) bubble to the row, which would open the profile too. */}
                    <TableCell className="text-right" onClick={(event) => event.stopPropagation()}>
                      <UserActionsMenu
                        userId={user.id}
                        userName={user.fullName}
                        role={user.role}
                        isBanned={user.banned}
                      />
                    </TableCell>
                  </TableRow>
                ))}
                {hasNextPage && (
                  <LoadMoreTrigger onIntersect={fetchNextPage} disabled={isFetchingNextPage} />
                )}
                {isFetchingNextPage && <UserRowSkeleton />}
              </>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
