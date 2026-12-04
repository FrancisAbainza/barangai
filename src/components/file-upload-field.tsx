"use client";

import type { ReactNode } from "react";
import type { FieldError as FormFieldError } from "react-hook-form";
import FileUploader, { type FileKind, type MediaItem } from "@/components/file-uploader";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";

interface FileUploadFieldProps {
  label: ReactNode;
  description?: ReactNode;
  files?: MediaItem[];
  onFilesChange: (files: MediaItem[]) => void;
  error?: FormFieldError;
  maxFiles?: number;
  accept?: FileKind[];
}

export default function FileUploadField({
  label,
  description,
  files,
  onFilesChange,
  error,
  maxFiles = 5,
  accept = ["images", "documents"],
}: FileUploadFieldProps) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel>{label}</FieldLabel>
      {description && <FieldDescription>{description}</FieldDescription>}
      <FileUploader
        files={files}
        onFilesChange={onFilesChange}
        maxFiles={maxFiles}
        accept={accept}
      />
      <FieldError errors={[error]} />
    </Field>
  );
}
