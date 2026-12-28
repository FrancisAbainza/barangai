// The submissions an admin goes through with Review next, plus the numbers on the stat cards.
export type ReviewQueue<T> = {
  total: number;
  pending: number;
  // The submissions in the admin's queue, and how many of them they haven't seen this round.
  open: number;
  left: number;
  // The start of the queue, and the next one this round. Null if there are none.
  first: T | null;
  next: T | null;
};

// `rows` is the admin's queue, in order. The ones the admin already saw this round (`seenIds`)
// aren't next again, since one that was just set to Processing would otherwise come right back.
export async function buildReviewQueue<T>({
  total,
  rows,
  seenIds,
  getById,
}: {
  total: number;
  rows: { id: number; status: string }[];
  seenIds: number[];
  getById: (id: number) => Promise<T | null>;
}): Promise<ReviewQueue<T>> {
  const left = rows.filter(({ id }) => !seenIds.includes(id));
  const [first, next] = await Promise.all(
    [rows[0], left[0]].map(async (row) => (row ? await getById(row.id) : null))
  );

  return {
    total,
    pending: rows.filter(({ status }) => status === "Pending").length,
    open: rows.length,
    left: left.length,
    first,
    next,
  };
}

// The error for an admin whose submission was changed by someone else while they had it open.
// `seenUpdatedAt` is the `updatedAt` they were looking at. Compared here instead of in the query,
// because the database keeps microseconds and a Date doesn't.
export function getChangedSinceSeenError(
  noun: string,
  existing: { status: string; updatedAt: Date },
  seenUpdatedAt?: Date
): string | null {
  if (!seenUpdatedAt || existing.updatedAt.getTime() === seenUpdatedAt.getTime()) return null;
  return existing.status === "Pending"
    ? `This ${noun} was edited while you had it open. Check it again before setting its status.`
    : `This ${noun} was already set to ${existing.status}, so your change wasn't saved.`;
}

// For a change that someone else beat by a moment, after the check above.
export const CHANGED_WHILE_SAVING_ERROR =
  "Someone else changed this at the same time, so your change wasn't saved. Check it again.";
