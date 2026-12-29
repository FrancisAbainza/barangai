"use client";

import { Landmark, Phone, ReceiptText, SportShoe, Target, Users } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import ContactInformationForm from "@/components/barangay-settings/forms/contact-information-form";
import CourtFeesForm from "@/components/barangay-settings/forms/court-fees-form";
import DocumentPricingForm from "@/components/barangay-settings/forms/document-pricing-form";
import GoalMissionVisionForm from "@/components/barangay-settings/forms/goal-mission-vision-form";
import KnowledgeBaseManager from "@/components/barangay-settings/knowledge-base-manager";
import OfficialsList from "@/components/barangay-settings/officials-list";
import RBIManager from "@/components/barangay-settings/rbim-manager";
import { getBarangaySettings, updateBarangaySettings, type BarangaySettingsValues } from "@/actions/settings";

function FormSkeleton({ fields }: { fields: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: fields }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

export default function BarangaySettings() {
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ["barangay-settings"],
    queryFn: () => getBarangaySettings(),
  });

  const { mutateAsync: saveSettings } = useMutation({
    mutationFn: (data: Partial<BarangaySettingsValues>) => updateBarangaySettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["barangay-settings"] });
      toast.success("Settings updated.");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to update settings. Please try again.");
    },
  });

  // Each form is keyed on only the fields it owns, so saving one section (which refetches
  // the shared settings row) doesn't reset unsaved edits in the other.
  const pricing = settings && {
    gcashNumber: settings.gcashNumber,
    gcashAccountName: settings.gcashAccountName,
    clearancePurposeFees: settings.clearancePurposeFees,
    additionalTransactionsPurposeFees: settings.additionalTransactionsPurposeFees,
  };
  const courtFees = settings && {
    courtDayRate: settings.courtDayRate,
    courtNightRate: settings.courtNightRate,
  };
  const goalMissionVision = settings && {
    goal: settings.goal,
    mission: settings.mission,
    vision: settings.vision,
  };
  const contactInformation = settings && {
    hotline1: settings.hotline1,
    hotline2: settings.hotline2,
    email: settings.email,
    address: settings.address,
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex-row items-center gap-3 space-y-0">
          <div className="rounded-lg bg-primary/10 p-2 text-primary [&_svg]:size-5">
            <ReceiptText />
          </div>
          <div>
            <CardTitle className="text-lg">Document Pricing</CardTitle>
            <CardDescription>
              The clearance and additional transaction fees shown to residents on request forms,
              and the GCash account used for document and court reservation payments.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading || !pricing ? (
            <FormSkeleton fields={8} />
          ) : (
            <DocumentPricingForm
              key={JSON.stringify(pricing)}
              defaultValues={pricing}
              onSubmit={async (data) => {
                await saveSettings(data);
              }}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center gap-3 space-y-0">
          <div className="rounded-lg bg-primary/10 p-2 text-primary [&_svg]:size-5">
            <SportShoe />
          </div>
          <div>
            <CardTitle className="text-lg">Court Reservation Fees</CardTitle>
            <CardDescription>The hourly rates shown to residents when reserving the court.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading || !courtFees ? (
            <FormSkeleton fields={2} />
          ) : (
            <CourtFeesForm
              key={JSON.stringify(courtFees)}
              defaultValues={courtFees}
              onSubmit={async (data) => {
                await saveSettings(data);
              }}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center gap-3 space-y-0">
          <div className="rounded-lg bg-primary/10 p-2 text-primary [&_svg]:size-5">
            <Target />
          </div>
          <div>
            <CardTitle className="text-lg">Goal, Mission & Vision</CardTitle>
            <CardDescription>The barangay&apos;s goal, mission, and vision shown on the About Us page.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading || !goalMissionVision ? (
            <FormSkeleton fields={3} />
          ) : (
            <GoalMissionVisionForm
              key={JSON.stringify(goalMissionVision)}
              defaultValues={goalMissionVision}
              onSubmit={async (data) => {
                await saveSettings(data);
              }}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center gap-3 space-y-0">
          <div className="rounded-lg bg-primary/10 p-2 text-primary [&_svg]:size-5">
            <Phone />
          </div>
          <div>
            <CardTitle className="text-lg">Contact Information</CardTitle>
            <CardDescription>
              The hotlines and email shown at the top of the public pages, and the address shown in the
              landing page footer with them.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading || !contactInformation ? (
            <FormSkeleton fields={3} />
          ) : (
            <ContactInformationForm
              key={JSON.stringify(contactInformation)}
              defaultValues={contactInformation}
              onSubmit={async (data) => {
                await saveSettings(data);
              }}
            />
          )}
        </CardContent>
      </Card>

      <OfficialsList title="Barangay Officials" icon={<Landmark />} addLabel="Add Official" section="barangay" />

      <OfficialsList title="Sangguniang Kabataan" icon={<Users />} addLabel="Add SK" section="sk" />

      <RBIManager />

      <KnowledgeBaseManager />
    </div>
  );
}
