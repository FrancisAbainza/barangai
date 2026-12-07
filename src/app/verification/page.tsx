import { clerkClient } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Image from "next/image";
import { AlertCircle, BadgeCheck, ShieldCheck } from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import ResidentProfileSection from "@/components/profile/resident-profile-section";
import PageHeader from "@/components/page-header";
import { barangayCity, barangayLogoSrc, barangayName } from "@/lib/barangay-data";
import type { MediaItem } from "@/components/file-uploader";
import { getResidentProfile } from "@/actions/resident-profile";
import { getAuthRole } from "@/lib/auth";
import { VALID_ID_TYPES } from "@/schemas/resident-profile-schema";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function VerificationPage() {
  const { userId, isAdmin } = await getAuthRole();

  if (!userId) redirect("/");
  if (isAdmin) redirect("/portal");

  const client = await clerkClient();
  const [profileUser, residentProfile] = await Promise.all([
    client.users.getUser(userId),
    getResidentProfile(userId),
  ]);

  if (residentProfile?.status === "Verified") {
    redirect(`/portal/profile/${userId}`);
  }

  const hasExistingProfile = !!residentProfile;

  return (
    <div className="min-h-svh bg-muted/30">
      <header className="fixed inset-x-0 top-0 z-50 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src={barangayLogoSrc}
              alt={`${barangayName} logo`}
              width={48}
              height={48}
              className="size-11 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <p className="text-[0.65rem] font-medium uppercase tracking-wider text-muted-foreground">
                {barangayCity}
              </p>
              <p className="truncate font-semibold">{barangayName}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <LanguageToggle />
            <UserButton />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pb-8 pt-24 sm:px-6 sm:pb-12 sm:pt-28">
        <PageHeader
          icon={ShieldCheck}
          title="Verify your resident identity"
          description="We need to confirm your details before enabling access to the resident portal."
          className="border-0 pb-0"
        />

        <section
          aria-labelledby="verification-reason"
          className="flex gap-4 rounded-xl border bg-card p-5 shadow-sm sm:p-6"
        >
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            {hasExistingProfile ? (
              <AlertCircle className="size-5" />
            ) : (
              <BadgeCheck className="size-5" />
            )}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Why you&apos;re here
            </p>
            <h2 id="verification-reason" className="text-lg font-semibold tracking-tight">
              {hasExistingProfile
                ? "Your resident profile needs to be verified"
                : "First, we need to verify your identity"}
            </h2>
            <p className="text-sm leading-6 text-muted-foreground">
              {hasExistingProfile
                ? "Your resident profile is unverified. Barangay administrators may have marked it invalid, or its current details may no longer match your record in the Registry of Barangay Inhabitants and Migrants (RBIM). Review and update your details below. If you believe this is a mistake, please contact the barangay."
                : "You don't have a resident profile yet. The barangay needs to verify your identity against the Registry of Barangay Inhabitants and Migrants (RBIM) before your resident account can be verified. Please provide accurate details and a valid ID below. If your account is intended for an admin, kindly wait for a super admin to promote your account."}
            </p>
          </div>
        </section>

        <ResidentProfileSection
          userId={userId}
          defaultValues={{
            firstName: residentProfile?.firstName ?? profileUser.firstName ?? "",
            lastName: residentProfile?.lastName ?? profileUser.lastName ?? "",
            middleName: residentProfile?.middleName ?? "",
            birthdate: residentProfile?.birthdate ?? "",
            sex: residentProfile?.sex ?? "Male",
            civilStatus: residentProfile?.civilStatus ?? "Single",
            contactNumber: residentProfile?.contactNumber ?? "",
            address: residentProfile?.address ?? "",
            validIdType: residentProfile?.validIdType ?? VALID_ID_TYPES[0],
            validIdFront: (residentProfile?.validIdFront as MediaItem[]) ?? [],
            validIdBack: (residentProfile?.validIdBack as MediaItem[]) ?? [],
          }}
        />
      </main>
    </div>
  );
}
