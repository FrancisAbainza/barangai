"use client";

import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  requiresValidIdBack,
  residentProfileFormSchema,
  ResidentProfileFormValues,
  VALID_ID_TYPES,
} from "@/schemas/resident-profile-schema";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Loader2, Save } from "lucide-react";
import FileUploadField from "@/components/file-upload-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ResidentProfileFormProps {
  defaultValues?: Partial<ResidentProfileFormValues>;
  onSubmit: (data: ResidentProfileFormValues) => Promise<unknown>;
  onCancel?: () => void;
}

const baseDefaults: ResidentProfileFormValues = {
  firstName: "",
  lastName: "",
  validIdType: VALID_ID_TYPES[0],
  validIdFront: [],
  validIdBack: [],
};

export default function ResidentProfileForm({
  defaultValues,
  onSubmit,
  onCancel,
}: ResidentProfileFormProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResidentProfileFormValues>({
    resolver: zodResolver(residentProfileFormSchema),
    defaultValues: { ...baseDefaults, ...defaultValues },
  });
  const isBackRequired = requiresValidIdBack(useWatch({ control, name: "validIdType" }));

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <fieldset disabled={isSubmitting} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.firstName}>
            <FieldLabel htmlFor="firstName">First Name</FieldLabel>
            <Input
              {...register("firstName")}
              id="firstName"
              placeholder="Juan"
              aria-invalid={!!errors.firstName}
            />
            <FieldError errors={[errors.firstName]} />
          </Field>

          <Field data-invalid={!!errors.lastName}>
            <FieldLabel htmlFor="lastName">Last Name</FieldLabel>
            <Input
              {...register("lastName")}
              id="lastName"
              placeholder="Dela Cruz"
              aria-invalid={!!errors.lastName}
            />
            <FieldError errors={[errors.lastName]} />
          </Field>
        </div>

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

        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            name="validIdFront"
            control={control}
            render={({ field, fieldState }) => (
              <FileUploadField
                label={
                  <>
                  Valid ID Photo (Front){" "}
                  <span className="text-muted-foreground font-normal">(max 1)</span>
                  </>
                }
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
                label={
                  <>
                  Valid ID Photo (Back){" "}
                  <span className="text-muted-foreground font-normal">
                    {isBackRequired ? "(max 1)" : "(optional, max 1)"}
                  </span>
                  </>
                }
                files={field.value}
                onFilesChange={field.onChange}
                error={fieldState.error}
                maxFiles={1}
                accept={["images"]}
              />
            )}
          />
        </div>
        <FieldDescription>
          Use JPG, PNG or WebP photos. An AI service (OpenAI) checks the front photo automatically.
          {isBackRequired && " The back of a National ID is the side with the QR code."}
        </FieldDescription>

        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" className="gap-2">
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Checking your ID
              </>
            ) : (
              <>
                <Save className="size-4" />
                Submit Credentials
              </>
            )}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
