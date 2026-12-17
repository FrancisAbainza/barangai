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
import { uploadFile, deleteFile } from "@/lib/storage";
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

export default function ResidentProfileSection({
  userId,
  defaultValues,
}: ResidentProfileSectionProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [verificationFailure, setVerificationFailure] = useState<
    "email_not_found" | "name_mismatch" | null
  >(null);

  const syncMedia = async (items: MediaItem[], original: MediaItem[]) => {
    const uploaded: MediaItem[] = await Promise.all(
      items.map(async (item) => {
        if (!item.file) return item;
        const key = await uploadFile(item.file, "profile/valid-id");
        return { ...item, key, file: undefined };
      })
    );

    const originalKeys = original.map((item) => item.key).filter(Boolean);
    const finalKeys = new Set(uploaded.map((item) => item.key).filter(Boolean));
    const removedKeys = originalKeys.filter((key) => !finalKeys.has(key));
    await Promise.all(removedKeys.map((key) => deleteFile(key!)));

    return uploaded;
  };

  const { mutateAsync: submitProfile } = useMutation({
    mutationFn: async (data: ResidentProfileFormValues) => {
      setVerificationFailure(null);
      const verification = await checkResidentCredentialsInRBIM({
        firstName: data.firstName,
        lastName: data.lastName,
      });
      if (verification.status !== "verified") return verification;

      const uploadedValidIdFront = await syncMedia(
        data.validIdFront,
        (defaultValues?.validIdFront as MediaItem[]) ?? []
      );
      const uploadedValidIdBack = await syncMedia(
        data.validIdBack ?? [],
        (defaultValues?.validIdBack as MediaItem[]) ?? []
      );

      return saveResidentProfile({
        ...data,
        validIdFront: uploadedValidIdFront,
        validIdBack: uploadedValidIdBack,
      });
    },
    onSuccess: (result) => {
      if (result.status !== "verified") {
        setVerificationFailure(result.status);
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
            role="alert"
            className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          >
            <p className="font-semibold">
              {verificationFailure === "email_not_found"
                ? "Your primary email was not found in the RBIM."
                : "Your credentials do not match the RBIM record."}
            </p>
            <p className="mt-1 leading-relaxed">
              {verificationFailure === "email_not_found"
                ? "Click your avatar, select Manage account, and change your primary email to an email listed in the RBIM. Contact the barangay if you think this is a mistake."
                : "The first and last names you provided do not match the record for your primary email. Review your credentials and contact the barangay if you think this is a mistake."}
            </p>
          </div>
        )}
        <ResidentProfileForm onSubmit={submitProfile} defaultValues={defaultValues} />
      </CardContent>
    </Card>
  );
}
