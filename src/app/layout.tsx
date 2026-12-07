import type { Metadata } from "next";
import { ClerkProvider, Show } from '@clerk/nextjs'
import { Geist, Geist_Mono, Roboto } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { QueryProvider } from "@/components/query-provider";
import LandingHotlineBar from "@/components/landing-hotline-bar";
import LandingPageHeader from "@/components/landing-page-header";
import { ThemeProvider } from "@/components/theme-provider";
import { GoogleTranslate } from "@/components/google-translate";

const roboto = Roboto({ subsets: ['latin'], variable: '--font-sans' });

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Barangay Maduya Website",
  description: "The official Barangay Maduya citizen and staff portal for accessing barangay services and managing the barangay.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      // next-themes sets the theme class on <html> before hydration.
      suppressHydrationWarning
      className={cn("h-full", "antialiased", geistSans.variable, geistMono.variable, "font-sans", roboto.variable)}
    >
      <body className="flex flex-col">
        <ClerkProvider
          // Modal sign-in/up otherwise returns to the current page. A fallback (not force)
          // still lets a redirect_url from auth.protect() send deep links back where they started.
          signInFallbackRedirectUrl="/portal"
          signUpFallbackRedirectUrl="/verification"
          appearance={{
            // Footer links on Clerk's components. The sign-up consent checkbox's links are set in the Clerk Dashboard.
            options: {
              termsPageUrl: "/terms",
              privacyPageUrl: "/privacy",
            },
            elements: {
              userButtonPopoverRootBox: {
                pointerEvents: "auto",
              },
              organizationSwitcherPopoverRootBox: {
                pointerEvents: "auto",
              },
            },
          }}
        >
          <ThemeProvider>
            <TooltipProvider>
              <QueryProvider>
                {/* Show is a server component, so the hotline bar's settings query only runs when signed out. */}
                <Show when="signed-out">
                  <LandingHotlineBar />
                  <LandingPageHeader />
                </Show>
                {children}
                <Toaster />
                <GoogleTranslate />
              </QueryProvider>
            </TooltipProvider>
          </ThemeProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
