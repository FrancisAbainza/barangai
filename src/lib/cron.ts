// Server-only — never import in Client Components.
import { NextResponse } from "next/server";

// Vercel sends CRON_SECRET with each cron job's request. Returns the response for a request without
// it, or null if the job can run.
export function getCronAuthError(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error("CRON_SECRET is not configured.");
    return NextResponse.json({ error: "Cron is not configured." }, { status: 500 });
  }

  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  return null;
}
