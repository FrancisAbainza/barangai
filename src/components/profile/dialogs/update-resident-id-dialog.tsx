"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Pencil, Save } from "lucide-react";
import { updateResidentId } from "@/actions/resident-profile";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import FileUploadField from "@/components/file-upload-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ResidentProfile } from "@/db/schema";
import type { MediaItem } from "@/components/file-uploader";
import { deleteRemovedFiles, uploadAddedFiles } from "@/lib/storage";
import {
  requiresValidIdBack,
  residentIdUpdateSchema,
  type ResidentIdUpdateFormValues,
  VALID_ID_TYPES,
} from "@/schemas/resident-profile-schema";

export default function UpdateResidentIdDialog({
  profile,
}: {
  profile: ResidentProfile;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const {
    control,
    handleSubmit,
    reset,
    setError,
  } = useForm<ResidentIdUpdateFormValues>({
    resolver: zodResolver(residentIdUpdateSchema),
    defaultValues: {
      validIdType: profile.validIdType,
      validIdFront: (profile.validIdFront as MediaItem[]) ?? [],
      validIdBack: (profile.validIdBack as MediaItem[]) ?? [],
    },
  });
  const isBackRequired = requiresValidIdBack(useWatch({ control, name: "validIdType" }));

  const { mutateAsync: submitIdUpdate, isPending } = useMutation({
    mutationFn: async (data: ResidentIdUpdateFormValues) => {
      const validIdFrontItems = await uploadAddedFiles(data.validIdFront, "profile/valid-id");
      const validIdBackItems = await uploadAddedFiles(data.validIdBack ?? [], "profile/valid-id");
      const result = await updateResidentId(profile.userId, {
        validIdType: data.validIdType,
        validIdFront: validIdFrontItems,
        validIdBack: validIdBackItems,
      });

      if (result.status === "id_rejected") {
        await Promise.all([
          deleteRemovedFiles(validIdFrontItems, profile.validIdFront),
          deleteRemovedFiles(validIdBackItems, profile.validIdBack),
        ]);
        return { rejection: result.message, cleanupFailed: false };
      }

      const cleanupResults = await Promise.all([
        deleteRemovedFiles(profile.validIdFront as MediaItem[], validIdFrontItems),
        deleteRemovedFiles(profile.validIdBack as MediaItem[], validIdBackItems),
      ]);
      return { rejection: null, cleanupFailed: cleanupResults.some(Boolean) };
    },
    onSuccess: ({ rejection, cleanupFailed }) => {
      if (rejection) {
        setError("validIdFront", { message: rejection });
        return;
      }

      toast.success("Valid ID updated successfully.");
      if (cleanupFailed) toast.error("Some replaced ID photos could not be deleted.");
      setOpen(false);
      router.refresh();
    },
    onError: () => {
      toast.error("Failed to update valid ID. Please try again.");
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (isOpen) {
          reset({
            validIdType: profile.validIdType,
            validIdFront: (profile.validIdFront as MediaItem[]) ?? [],
            validIdBack: (profile.validIdBack as MediaItem[]) ?? [],
          });
        }
        setOpen(isOpen);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Pencil className="size-4" />
          Update Valid ID
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Update Valid ID</DialogTitle>
          <DialogDescription>
            Choose the ID type and upload clear photos of your ID.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit((data) => submitIdUpdate(data))}>
          <fieldset disabled={isPending} className="space-y-4">
            <Controller
              name="validIdType"
              control={control}
              rules={{ deps: ["validIdBack"] }}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel>Valid ID Type</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-invalid={fieldState.invalid}>
                      <SelectValue placeholder="Select ID type" />
                    </SelectTrigger>
                    <SelectContent>
                      {VALID_ID_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              name="validIdFront"
              control={control}
              render={({ field, fieldState }) => (
                <FileUploadField
                  label="Valid ID Photo (Front)"
                  description="Use a JPG, PNG or WebP photo. An AI service (OpenAI) checks it automatically."
                  files={field.value}
                  onFilesChange={field.onChange}
                  error={fieldState.error}
                  maxFiles={1}
                  accept={["images"]}
                />
              )}
            />

            <Controller
              name="validIdBack"
              control={control}
              render={({ field, fieldState }) => (
                <FileUploadField
                  label={isBackRequired ? "Valid ID Photo (Back)" : "Valid ID Photo (Back, optional)"}
                  description={isBackRequired ? "Upload the side with the QR code." : undefined}
                  files={field.value ?? []}
                  onFilesChange={field.onChange}
                  error={fieldState.error}
                  maxFiles={1}
                  accept={["images"]}
                />
              )}
            />

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Saving
                  </>
                ) : (
                  <>
                    <Save className="size-4" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
