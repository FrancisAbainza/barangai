"use client";

import { useState } from "react";
import ResidentProfileForm from "@/components/verification/resident-profile-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ResidentProfileFormValues } from "@/schemas/resident-profile-schema";
import type { MediaItem } from "@/components/file-uploader";
import { deleteRemovedFiles, uploadAddedFiles } from "@/lib/storage";
import {
  checkResidentCredentialsInRBIM,
  saveResidentProfile,
} from "@/actions/resident-profile";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface ResidentProfileSectionProps {
  userId: string;
  defaultValues?: Partial<ResidentProfileFormValues>;
}

type VerificationFailure = { title: string; description: string };

const RBIM_FAILURES: Record<"email_not_found" | "name_mismatch", VerificationFailure> = {
  email_not_found: {
    title: "Your primary email was not found in the RBIM.",
    description:
      "Click your avatar, select Manage account, and change your primary email to an email listed in the RBIM. Contact the barangay if you think this is a mistake.",
  },
  name_mismatch: {
    title: "Your credentials do not match the RBIM record.",
    description:
      "The first and last names you provided do not match the record for your primary email. Review your credentials and contact the barangay if you think this is a mistake.",
  },
};

// The alert is above the form, so it can be off screen when the resident submits on a phone.
function scrollToAlert(alert: HTMLDivElement | null) {
  alert?.scrollIntoView({ behavior: "smooth", block: "center" });
}

export default function ResidentProfileSection({
  userId,
  defaultValues,
}: ResidentProfileSectionProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [verificationFailure, setVerificationFailure] = useState<VerificationFailure | null>(null);

  const { mutateAsync: submitProfile } = useMutation({
    mutationFn: async (data: ResidentProfileFormValues) => {
      setVerificationFailure(null);
      const verification = await checkResidentCredentialsInRBIM({
        firstName: data.firstName,
        lastName: data.lastName,
      });
      if (verification.status !== "verified") return verification;

      const validIdFront = await uploadAddedFiles(data.validIdFront, "profile/valid-id");
      const validIdBack = await uploadAddedFiles(data.validIdBack ?? [], "profile/valid-id");
      const result = await saveResidentProfile({ ...data, validIdFront, validIdBack });

      // Keep only the photos that the profile uses: the new ones once saved, otherwise the old ones.
      const savedPhotos = [...(defaultValues?.validIdFront ?? []), ...(defaultValues?.validIdBack ?? [])];
      const submittedPhotos: MediaItem[] = [...validIdFront, ...validIdBack];
      if (result.status === "verified") await deleteRemovedFiles(savedPhotos, submittedPhotos);
      else await deleteRemovedFiles(submittedPhotos, savedPhotos);

      return result;
    },
    onSuccess: (result) => {
      if (result.status === "id_rejected") {
        setVerificationFailure({
          title: "Your valid ID was not accepted.",
          description: `${result.message} If this keeps happening, contact the barangay.`,
        });
        return;
      }
      if (result.status !== "verified") {
        setVerificationFailure(RBIM_FAILURES[result.status]);
        return;
      }

      toast.success("Your resident identity was verified.");
      router.replace("/portal");
      queryClient.invalidateQueries({ queryKey: ["resident-profile", userId] });
    },
    onError: () => {
      toast.error("Failed to update profile. Please try again.");
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Resident Credentials</CardTitle>
        <CardDescription>
          Submit these details for verification. Portal access is available after your credentials are verified.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {verificationFailure && (
          <div
            ref={scrollToAlert}
            role="alert"
            className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          >
            <p className="font-semibold">{verificationFailure.title}</p>
            <p className="mt-1 leading-relaxed">{verificationFailure.description}</p>
          </div>
        )}
        <ResidentProfileForm onSubmit={submitProfile} defaultValues={defaultValues} />
      </CardContent>
    </Card>
  );
}
