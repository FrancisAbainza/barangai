// Server-only — never import in Client Components.
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db/config";

const DIVISION_BY_ZERO = "22012";

// Put before the writes in a `db.batch`, to undo all of it unless `condition` is true. A batch runs as one
// transaction but can't stop on a condition, so a false one divides by zero. Check the error with
// isGuardError.
export function requireInBatch(condition: SQL) {
  return db.execute(sql`select 1 / (case when ${condition} then 1 else 0 end)`);
}

export function isGuardError(error: unknown): boolean {
  const { code, cause } = error as { code?: string; cause?: { code?: string } };
  return code === DIVISION_BY_ZERO || cause?.code === DIVISION_BY_ZERO;
}
