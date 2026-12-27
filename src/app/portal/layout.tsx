import { Suspense } from "react";
import { hasPortalAccess } from "@/actions/resident-profile";
import { AiAssistantWidget } from "@/features/assistant/ui/assistant-widget";
import { PortalAccessGuard } from "@/components/portal-access-guard";
import PortalHeader from "@/components/portal-header";
import PortalSidebar from "@/components/portal-sidebar";
import { PushSubscriptionSync } from "@/components/push-subscription-sync";
import { ThemePreferenceSync } from "@/components/theme-preference-sync";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { redirect } from "next/navigation";

// Raised for the AI assistant's knowledge base upload — parsing, chunking, and
// embedding a full PDF (src/actions/knowledge-base.ts) can exceed the default limit.
export const maxDuration = 60;

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  if (!(await hasPortalAccess())) redirect("/verification");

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
      <PortalAccessGuard />
      <ThemePreferenceSync />
      <PushSubscriptionSync />
    </SidebarProvider>
  );
}
