"use client";

import { useUser } from "@clerk/nextjs";
import { LoadingScreen } from "@/components/loading-screen";

// The sidebar and pages pick what to show from the user's role, so without a user an admin briefly
// sees the resident version. This covers the portal until Clerk has loaded the user, and again
// while signing out.
export function PortalLoadingOverlay() {
  const { user } = useUser();
  return user ? null : <LoadingScreen />;
}
