"use client";

import { useCallback } from "react";
import type { FileRejection } from "react-dropzone";
import { useDropzone } from "react-dropzone";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileSpreadsheet, UploadIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { formatFileSize } from "@/components/file-uploader";
import { fetchFile, uploadFile } from "@/lib/storage";
import { parseRbimWorkbook } from "@/lib/excel/rbim";
import { getRBIMDocument, replaceRBIMDocument, saveRBIMRecords } from "@/actions/rbim";

const RBIM_QUERY_KEY = ["rbim-document"];
const MAX_RBIM_FILE_SIZE = 15 * 1024 * 1024;
const RBIM_FILE_TYPES = {
  "application/vnd.ms-excel": [".xls"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
};

export default function RBIManager() {
  const queryClient = useQueryClient();

  const { data: document, isLoading } = useQuery({
    queryKey: RBIM_QUERY_KEY,
    queryFn: getRBIMDocument,
  });

  const { mutate: uploadDocument, isPending } = useMutation({
    mutationFn: async (file: File) => {
      // Checked here before uploading, since errors thrown by a server action lose their message
      // in production.
      await parseRbimWorkbook(await file.arrayBuffer());

      const key = await uploadFile(file, "rbim-registry");
      const { inserted } = await saveRBIMRecords(key);
      await replaceRBIMDocument({ key, fileName: file.name });
      return inserted;
    },
    onSuccess: (inserted) => {
      queryClient.invalidateQueries({ queryKey: RBIM_QUERY_KEY });
      // The upload also rechecks every resident profile against the new records.
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["resident-profile"] });
      toast.success(`RBIM registry uploaded. ${inserted} record${inserted === 1 ? "" : "s"} imported.`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to upload the RBIM registry. Please try again.");
    },
  });

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      const [file] = acceptedFiles;
      if (file) uploadDocument(file);
    },
    [uploadDocument]
  );

  const onDropRejected = useCallback((rejections: FileRejection[]) => {
    for (const { file, errors } of rejections) {
      for (const error of errors) {
        if (error.code === "file-too-large") {
          toast.error(`"${file.name}" exceeds the ${formatFileSize(MAX_RBIM_FILE_SIZE)} limit.`);
        } else if (error.code === "file-invalid-type") {
          toast.error(`"${file.name}" must be an Excel file (.xls or .xlsx).`);
        } else {
          toast.error(`"${file.name}": ${error.message}`);
        }
      }
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected,
    accept: RBIM_FILE_TYPES,
    maxSize: MAX_RBIM_FILE_SIZE,
    maxFiles: 1,
    disabled: isPending,
  });

  return (
    <Card>
      <CardHeader className="flex-row items-center gap-3 space-y-0">
        <div className="rounded-lg bg-primary/10 p-2 text-primary [&_svg]:size-5">
          <FileSpreadsheet />
        </div>
        <div>
          <CardTitle className="text-lg">Registry of Barangay Inhabitants and Migrants (RBIM)</CardTitle>
          <CardDescription>
            Upload an RBIM spreadsheet to replace the existing records and stored workbook. The RBIM will serve as the
            basis for resident verification. The workbook is private to barangay admins.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex items-center justify-center rounded-lg border p-6">
            <Spinner />
          </div>
        ) : document ? (
          <a
            className="flex min-w-0 items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-accent"
            href={fetchFile(document.fileKey)}
            rel="noopener noreferrer"
            target="_blank"
          >
            <FileSpreadsheet className="size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{document.fileName}</p>
              <p className="text-xs text-muted-foreground">
                Uploaded by {document.uploadedByName} on {new Date(document.uploadedAt).toLocaleDateString()}
              </p>
            </div>
            <Download className="size-4 shrink-0 text-muted-foreground" />
          </a>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            No RBIM registry uploaded yet.
          </p>
        )}

        <div
          {...getRootProps()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition-all",
            isDragActive ? "border-primary bg-accent" : "hover:border-primary hover:bg-accent",
            isPending && "pointer-events-none opacity-60"
          )}
        >
          <input {...getInputProps()} />
          {isPending ? (
            <>
              <Spinner className="size-6" />
              <p className="text-sm">Importing and uploading registry…</p>
            </>
          ) : (
            <>
              <UploadIcon className="size-6 text-muted-foreground" />
              <p className="text-sm">Drag & drop an Excel file here, or click to select</p>
              <p className="text-xs text-muted-foreground">
                .xls or .xlsx · Max {formatFileSize(MAX_RBIM_FILE_SIZE)}
              </p>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
