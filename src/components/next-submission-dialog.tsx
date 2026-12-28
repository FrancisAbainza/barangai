"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Its state, which `useReviewQueue` keeps.
export interface NextSubmissionPrompt {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isLoading: boolean;
  onReviewNext: () => void;
  isOpening: boolean;
}

interface NextSubmissionDialogProps extends NextSubmissionPrompt {
  // e.g. "4 requests left to review"
  title: string;
  // Describes the submission the button opens. Without one, that was the last one.
  next?: string;
  // Shown when that was the last one.
  lastDescription: string;
}

// Asks an admin who just finished a submission opened from the queue banner whether to go on.
export default function NextSubmissionDialog({
  open,
  onOpenChange,
  isLoading,
  title,
  next,
  lastDescription,
  onReviewNext,
  isOpening,
}: NextSubmissionDialogProps) {
  const isLast = !isLoading && !next;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isLoading ? "Saved" : title}</DialogTitle>
          <DialogDescription>
            {isLoading ? "Looking for the next one…" : isLast ? lastDescription : `Next: ${next}`}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {isLast ? "Close" : "Done for now"}
          </Button>
          {!isLast && (
            <Button onClick={onReviewNext} disabled={isLoading || isOpening}>
              {isOpening && <Loader2 className="animate-spin" />}
              Review next
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
