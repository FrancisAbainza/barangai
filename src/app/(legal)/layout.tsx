import { Show } from "@clerk/nextjs";
import LandingHotlineBar from "@/components/landing-hotline-bar";
import LandingPageHeader from "@/components/landing-page-header";

// Unlike the (public) pages, signed-in users can open these too, and the header's log in buttons
// aren't for them.
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Show when="signed-out">
        <LandingHotlineBar />
        <LandingPageHeader />
      </Show>
      {children}
    </>
  );
}
