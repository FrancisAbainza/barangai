import { Spinner } from "@/components/ui/spinner";

// Shown inside the portal layout, so the sidebar stays while the next page loads.
export default function PortalPageLoading() {
  return (
    <div className="flex min-h-[60svh] items-center justify-center">
      <Spinner className="size-8 text-primary" />
    </div>
  );
}
