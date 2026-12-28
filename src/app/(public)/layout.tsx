import LandingHotlineBar from "@/components/landing-hotline-bar";
import LandingPageHeader from "@/components/landing-page-header";

// Keeps these pages rendered per request, rather than built with the settings of that moment.
export const dynamic = "force-dynamic";

// The header belongs here and not in the root layout. Next.js doesn't render the root layout again
// when moving between pages, so there the header would stay above the portal after signing in, and
// be missing after signing out. src/proxy.ts sends signed-in users away from these pages.
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <LandingHotlineBar />
      <LandingPageHeader />
      {children}
    </>
  );
}
