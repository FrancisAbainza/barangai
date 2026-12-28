"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ReviewQueue } from "@/lib/review-queue";

// Runs an admin page's queue banner: Review next opens submissions one after another in the page's
// `?view=<id>` dialog, and saving the status of one asks whether to go on (NextSubmissionDialog).
export function useReviewQueue<T extends { id: number }>({
  domain,
  loadQueue,
  viewId,
  setViewId,
}: {
  // The start of the page's query keys, e.g. "complaints". The dialog's query key has to be
  // [domain, "admin", "view", id].
  domain: string;
  loadQueue: (seenIds: number[]) => Promise<ReviewQueue<T>>;
  viewId: number | null;
  setViewId: (id: number | null) => void;
}) {
  const queryClient = useQueryClient();
  // The submissions skipped or saved this round, which lasts until the admin stops. Review next in
  // the banner always starts a new one, from the beginning of the queue.
  const seenIds = useRef<number[]>([]);
  const { data: queue, dataUpdatedAt, refetch } = useQuery({
    queryKey: [domain, "admin", "queue"],
    queryFn: () => loadQueue(seenIds.current),
    refetchInterval: 60_000,
  });

  // The submission opened from the queue. Saving its status asks whether to go on with the next one.
  const [queuedId, setQueuedId] = useState<number | null>(null);
  const [isOpening, setIsOpening] = useState(false);
  // When that status was saved, while the admin is being asked. The queue still has the submission
  // until it's loaded again.
  const [savedAt, setSavedAt] = useState<number | null>(null);

  async function reviewNext() {
    setIsOpening(true);
    // Loaded again so that it's still the next one, in case another admin has handled it.
    const { data: latestQueue, isError } = await refetch();
    setIsOpening(false);
    if (isError) {
      toast.error("Failed to load the next one. Please try again.");
      return;
    }
    const next = latestQueue?.next;
    if (!next) {
      toast.info("There's nothing else to review.");
      return;
    }

    queryClient.setQueryData([domain, "admin", "view", next.id], next);
    setSavedAt(null);
    setQueuedId(next.id);
    setViewId(next.id);
  }

  const isQueued = viewId !== null && viewId === queuedId;

  return {
    queue,
    // For SubmissionQueueBanner.
    bannerProps: {
      queue,
      isOpening,
      onReviewNext: () => {
        seenIds.current = [];
        reviewNext();
      },
      // For the NextSubmissionDialog it opens.
      prompt: {
        open: savedAt !== null,
        onOpenChange: (open: boolean) => {
          if (!open) setSavedAt(null);
        },
        isLoading: savedAt !== null && dataUpdatedAt < savedAt,
        onReviewNext: reviewNext,
        isOpening,
      },
    },
    // For the dialog of the submission being viewed.
    dialogProps: {
      onOpenChange: (open: boolean) => {
        if (open) return;
        setViewId(null);
        setQueuedId(null);
      },
      onStatusSaved: () => {
        if (!isQueued) return;
        seenIds.current.push(viewId);
        setSavedAt(Date.now());
        refetch();
      },
      onSkip:
        isQueued && queue && queue.left > 1
          ? () => {
              seenIds.current.push(viewId);
              reviewNext();
            }
          : undefined,
      isSkipping: isOpening,
    },
  };
}

// A clicked row is already loaded, so its dialog opens without waiting for the one fetched by id. The
// fetched one replaces it if the submission has changed since the table was loaded.
export function latestCopy<T extends { updatedAt: Date }>(row: T | undefined, fetched: T | null | undefined) {
  if (row && fetched) return fetched.updatedAt > row.updatedAt ? fetched : row;
  return row ?? fetched;
}
