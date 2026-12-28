"use client";

import { useState } from "react";
import { MessageSquareWarning } from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import EmptyState from "@/components/empty-state";
import LoadMoreTrigger from "@/components/load-more-trigger";
import ComplaintActionsMenu from "@/components/complaint/complaint-actions-menu";
import ViewComplaintDialog from "@/components/complaint/dialogs/view-complaint-dialog";
import { getComplaintsByUser } from "@/actions/complaints";
import { statusBadgeVariant, priorityBadgeVariant, formatDate, formatReferenceNumber } from "@/lib/pages/complaints";

export default function UserComplaintsTable({ userId }: { userId: string }) {
  const [viewId, setViewId] = useState<number | null>(null);

  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["complaints", "user", userId],
    queryFn: ({ pageParam }) => getComplaintsByUser(userId, { offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  });

  const complaints = data?.pages.flatMap((page) => page.items) ?? [];
  const viewed = complaints.find(({ id }) => id === viewId);

  if (!isLoading && complaints.length === 0) {
    return (
      <EmptyState
        icon={MessageSquareWarning}
        title="No complaints found"
        description="Your complaints will appear here once submitted."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm [&_thead]:bg-muted/50 [&_th]:text-muted-foreground">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Reference No.</TableHead>
            <TableHead>Subject</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Priority</TableHead>
            <TableHead>Submission Date</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={7}>
                <Skeleton className="h-5 w-full" />
              </TableCell>
            </TableRow>
          ) : (
            <>
              {complaints.map((complaint) => (
                <TableRow key={complaint.id} className="cursor-pointer" onClick={() => setViewId(complaint.id)}>
                  <TableCell className="font-medium">{formatReferenceNumber(complaint.id)}</TableCell>
                  <TableCell className="font-medium">{complaint.subject}</TableCell>
                  <TableCell className="text-muted-foreground">{complaint.category}</TableCell>
                  <TableCell>
                    <Badge variant={priorityBadgeVariant(complaint.priority)}>{complaint.priority}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(complaint.createdAt)}</TableCell>
                  <TableCell>
                    <Badge variant={statusBadgeVariant(complaint.status)}>{complaint.status}</Badge>
                  </TableCell>
                  {/* Clicks in the menu (and its portaled dialogs) bubble to the row, which would open its dialog too. */}
                  <TableCell className="text-right" onClick={(event) => event.stopPropagation()}>
                    <ComplaintActionsMenu complaint={complaint} />
                  </TableCell>
                </TableRow>
              ))}
              {hasNextPage && (
                <LoadMoreTrigger colSpan={7} onIntersect={fetchNextPage} disabled={isFetchingNextPage} />
              )}
              {isFetchingNextPage && (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              )}
            </>
          )}
        </TableBody>
      </Table>

      {viewed && <ViewComplaintDialog complaint={viewed} open onOpenChange={(open) => !open && setViewId(null)} />}
    </div>
  );
}
