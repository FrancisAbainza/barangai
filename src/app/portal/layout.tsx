import { Suspense } from "react";
import { AiAssistantWidget } from "@/features/assistant/ui/assistant-widget";
import PortalHeader from "@/components/portal-header";
import PortalSidebar from "@/components/portal-sidebar";
import { PushSubscriptionSync } from "@/components/push-subscription-sync";
import { ThemePreferenceSync } from "@/components/theme-preference-sync";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getAuthRole } from "@/lib/auth";
import { db } from "@/db/config";
import { residentProfilesTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

// Raised for the AI assistant's knowledge base upload — parsing, chunking, and
// embedding a full PDF (src/actions/knowledge-base.ts) can exceed the default limit.
export const maxDuration = 60;

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { userId, isAdmin } = await getAuthRole();

  if (userId && !isAdmin) {
    const [profile] = await db
      .select({ status: residentProfilesTable.status })
      .from(residentProfilesTable)
      .where(eq(residentProfilesTable.userId, userId))
      .limit(1);

    if (!profile || profile.status !== "Verified") redirect("/verification");
  }

  return (
    <SidebarProvider defaultOpen className="h-svh overflow-hidden">
      <PortalSidebar />
      <SidebarInset className="flex flex-1 flex-col overflow-y-auto">
        <PortalHeader />
        <main className="px-6 py-20 md:py-6 md:pb-30">
          {/* Form dialogs keep their open state in the URL (useDialogParam reads
              useSearchParams), which statically prerendered pages need a Suspense boundary for. */}
          <Suspense>{children}</Suspense>
        </main>
      </SidebarInset>
      <AiAssistantWidget />
      <ThemePreferenceSync />
      <PushSubscriptionSync />
    </SidebarProvider>
  );
}
