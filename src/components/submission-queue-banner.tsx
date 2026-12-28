"use client";

import { ArrowRight, Loader2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import NextSubmissionDialog, { type NextSubmissionPrompt } from "@/components/next-submission-dialog";
import type { ReviewQueue } from "@/lib/review-queue";

interface SubmissionQueueBannerProps<T> {
  icon: LucideIcon;
  // e.g. "request" and "requests"
  singular: string;
  plural: string;
  // Describes a submission in the queue, e.g. "Barangay Clearance for Juan Dela Cruz, submitted …"
  describe: (submission: T) => string;
  // Undefined while it loads.
  queue: ReviewQueue<T> | undefined;
  onReviewNext: () => void;
  isOpening: boolean;
  prompt: NextSubmissionPrompt;
}

// The top of an admin submissions page: how many are waiting, and a button to go through them in
// order. Brand blue, with white focus rings, since the usual blue ones wouldn't show. Its props come
// from `useReviewQueue`, and it also has the prompt that asks whether to go on after each one.
export default function SubmissionQueueBanner<T>({
  icon: Icon,
  singular,
  plural,
  describe,
  queue,
  onReviewNext,
  isOpening,
  prompt,
}: SubmissionQueueBannerProps<T>) {
  const count = (n: number) => (n === 0 ? `No ${plural}` : `${n} ${n === 1 ? singular : plural}`);

  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl bg-nameplate p-6 text-primary-foreground shadow-sm [--ring:white] sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/15">
          <Icon aria-hidden className="size-6" />
        </div>

        {!queue ? (
          <div className="space-y-2">
            <Skeleton className="h-6 w-48 bg-white/20" />
            <Skeleton className="h-4 w-56 bg-white/20" />
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <p className="text-xl font-bold tracking-tight">{count(queue.open)} to review</p>
            {queue.first && (
              <p className="max-w-xl text-sm text-balance">Next: {describe(queue.first)}</p>
            )}
          </div>
        )}
      </div>

      {queue?.first && (
        <Button
          onClick={onReviewNext}
          disabled={isOpening}
          className="bg-white text-primary-deep hover:bg-white/90"
        >
          Review next
          {isOpening ? <Loader2 className="animate-spin" /> : <ArrowRight />}
        </Button>
      )}

      <NextSubmissionDialog
        {...prompt}
        title={`${count(queue?.left ?? 0)} left to review`}
        next={queue?.next ? describe(queue.next) : undefined}
        lastDescription={
          queue?.open
            ? `Unfinished ${plural} (${queue.open}) will come up again the next time you click Review next.`
            : "That was the last one."
        }
      />
    </div>
  );
}
