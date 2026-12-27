"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { hasPortalAccess } from "@/actions/resident-profile";

// The portal layout checks this too, but Next.js doesn't render it again when moving between its
// pages. This repeats the check on each page change, so a resident who becomes Unverified while the
// portal is open is sent to verify again.
export function PortalAccessGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const checkedPathname = useRef(pathname);

  useEffect(() => {
    // The layout has just checked the first page.
    if (checkedPathname.current === pathname) return;
    checkedPathname.current = pathname;

    hasPortalAccess()
      .then((hasAccess) => {
        if (!hasAccess) router.replace("/verification");
      })
      .catch((error) => console.error("Failed to check portal access:", error));
  }, [pathname, router]);

  return null;
}
