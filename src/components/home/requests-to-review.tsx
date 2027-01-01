"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileText, MessageSquareWarning, SportShoe, Store } from "lucide-react";
import StatCard, { statLinkClassName } from "@/components/stat-card";
import { getAdminReviewCounts } from "@/actions/home";

export default function RequestsToReview() {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-review-counts"],
    queryFn: getAdminReviewCounts,
  });

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">Requests to Review</h2>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Link href="/portal/document-request" className={statLinkClassName}>
          <StatCard
            label="Document Requests"
            value={data?.documentRequests ?? 0}
            description="To review"
            icon={FileText}
            isLoading={isLoading}
          />
        </Link>
        <Link href="/portal/community-hub" className={statLinkClassName}>
          <StatCard
            label="Community Hub"
            value={data?.communityHub ?? 0}
            description="To review"
            icon={Store}
            isLoading={isLoading}
          />
        </Link>
        <Link href="/portal/court-reservation" className={statLinkClassName}>
          <StatCard
            label="Court Reservations"
            value={data?.courtReservations ?? 0}
            description="To review"
            icon={SportShoe}
            isLoading={isLoading}
          />
        </Link>
        <Link href="/portal/complaint" className={statLinkClassName}>
          <StatCard
            label="Complaints"
            value={data?.complaints ?? 0}
            description="To review"
            icon={MessageSquareWarning}
            isLoading={isLoading}
          />
        </Link>
      </div>
    </div>
  );
}
