"use client";

import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import BusinessSubmissionsTable from "@/components/community-hub/business-submissions-table";
import ViewSubmissionDialog from "@/components/community-hub/dialogs/view-submission-dialog";
import { getBusinessesByUser } from "@/actions/business";

export default function UserBusinessesTable({ userId }: { userId: string }) {
  const [viewId, setViewId] = useState<number | null>(null);

  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["businesses", "user", userId],
    queryFn: ({ pageParam }) => getBusinessesByUser(userId, { offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  });

  const businesses = data?.pages.flatMap((page) => page.items) ?? [];
  const viewed = businesses.find(({ id }) => id === viewId);

  return (
    <>
      <BusinessSubmissionsTable
        businesses={businesses}
        isLoading={isLoading}
        hasNextPage={hasNextPage}
        fetchNextPage={fetchNextPage}
        isFetchingNextPage={isFetchingNextPage}
        onRowClick={(business) => setViewId(business.id)}
      />
      {viewed && <ViewSubmissionDialog business={viewed} open onOpenChange={(open) => !open && setViewId(null)} />}
    </>
  );
}
