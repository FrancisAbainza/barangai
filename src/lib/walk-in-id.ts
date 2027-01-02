// The author of a submission encoded for a walk-in resident without an account. It goes in the same column
// as a Clerk user id, which starts with "user_" instead (see src/lib/walk-ins.ts).
export const WALK_IN_ID_PREFIX = "walkin_";

export function isWalkInId(id: string): boolean {
  return id.startsWith(WALK_IN_ID_PREFIX);
}
