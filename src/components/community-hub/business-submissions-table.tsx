"use client";

import { Store } from "lucide-react";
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
import { WalkInBadge } from "@/components/walk-in/walk-in-details";
import BusinessActionsMenu from "@/components/community-hub/business-actions-menu";
import { businessCategoryLabel, statusBadgeVariant, formatDate, formatReferenceNumber } from "@/lib/pages/business";
import type { BusinessWithOwner } from "@/actions/business";

const COLUMN_COUNT = 7;

function SubmissionRowSkeleton() {
  return (
    <TableRow>
      <TableCell>
        <Skeleton className="h-4 w-20" />
      </TableCell>
      <TableCell>
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3 w-40" />
        </div>
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-24" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-24" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-20" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-20 rounded-full" />
      </TableCell>
      <TableCell className="text-right">
        <Skeleton className="h-8 w-8 rounded-md ml-auto" />
      </TableCell>
    </TableRow>
  );
}

interface BusinessSubmissionsTableProps {
  businesses: BusinessWithOwner[];
  isLoading: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  isFetchingNextPage: boolean;
  // Opens the business's Submission Info dialog.
  onRowClick: (business: BusinessWithOwner) => void;
}

export default function BusinessSubmissionsTable({
  businesses,
  isLoading,
  hasNextPage,
  fetchNextPage,
  isFetchingNextPage,
  onRowClick,
}: BusinessSubmissionsTableProps) {
  if (!isLoading && businesses.length === 0) {
    return (
      <EmptyState
        icon={Store}
        title="No submissions found"
        description="Business submissions that match your search and filters will appear here."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm [&_thead]:bg-muted/50 [&_th]:text-muted-foreground">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Reference No.</TableHead>
            <TableHead>Business</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Submitted</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <>
              <SubmissionRowSkeleton />
              <SubmissionRowSkeleton />
              <SubmissionRowSkeleton />
            </>
          ) : (
            <>
              {businesses.map((business) => (
                <TableRow
                  key={business.id}
                  className="cursor-pointer"
                  onClick={() => onRowClick(business)}
                >
                  <TableCell className="font-medium">{formatReferenceNumber(business.id)}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <p className="font-medium truncate">{business.name}</p>
                      <WalkInBadge encodedBy={business.encodedBy} />
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{business.ownerName}</p>
                  </TableCell>
                  <TableCell>{businessCategoryLabel(business.category, business.customCategory)}</TableCell>
                  <TableCell className="text-muted-foreground">{business.contactNumber}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(business.createdAt)}</TableCell>
                  <TableCell>
                    <Badge variant={statusBadgeVariant(business.status)}>{business.status}</Badge>
                  </TableCell>
                  {/* Clicks in the menu (and its portaled dialogs) bubble to the row, which would open its dialog too. */}
                  <TableCell className="text-right" onClick={(event) => event.stopPropagation()}>
                    <BusinessActionsMenu business={business} />
                  </TableCell>
                </TableRow>
              ))}
              {hasNextPage && (
                <LoadMoreTrigger
                  colSpan={COLUMN_COUNT}
                  onIntersect={fetchNextPage}
                  disabled={isFetchingNextPage}
                />
              )}
              {isFetchingNextPage && <SubmissionRowSkeleton />}
            </>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
