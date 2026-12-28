"use client";

import { ArrowRight, Loader2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface SubmissionQueueBannerProps {
  icon: LucideIcon;
  // e.g. "5 requests to review"
  title: string;
  // Describes the submission the button opens. Without one, the queue is empty and has no button.
  next?: string;
  isLoading: boolean;
  onReviewNext: () => void;
  isOpening: boolean;
}

// The top of an admin submissions page: how many are waiting, and a button to go through them in
// order. Brand blue, with white focus rings, since the usual blue ones wouldn't show.
export default function SubmissionQueueBanner({
  icon: Icon,
  title,
  next,
  isLoading,
  onReviewNext,
  isOpening,
}: SubmissionQueueBannerProps) {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl bg-nameplate p-6 text-primary-foreground shadow-sm [--ring:white] sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/15">
          <Icon aria-hidden className="size-6" />
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-6 w-48 bg-white/20" />
            <Skeleton className="h-4 w-56 bg-white/20" />
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <p className="text-xl font-bold tracking-tight">{title}</p>
            {next && <p className="max-w-xl text-sm text-balance">Next: {next}</p>}
          </div>
        )}
      </div>

      {!isLoading && next && (
        <Button
          onClick={onReviewNext}
          disabled={isOpening}
          className="bg-white text-primary-deep hover:bg-white/90"
        >
          Review next
          {isOpening ? <Loader2 className="animate-spin" /> : <ArrowRight />}
        </Button>
      )}
    </div>
  );
}
