"use client";

import { useMutation } from "@tanstack/react-query";
import { readReceipt } from "@/actions/receipts";
import type { MediaItem } from "@/components/file-uploader";
import { getReceiptError, type ExpectedPayment, type PaidSubmission } from "@/lib/payment-receipt";

const MAX_IMAGE_SIDE = 1600;

// Server actions accept up to 1 MB, and receipts can be up to 15 MB.
async function shrinkImage(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);

  const context = canvas.getContext("2d")!;
  // JPEGs have no transparency, which would turn black.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The image couldn't be read."))),
      "image/jpeg",
      0.8
    );
  });
}

// Reads the receipt a resident adds to a payment form, so they find out about a wrong one right
// away. The server reads it again when they submit. `current` is the submission being edited.
export function useReceiptReading(expected: ExpectedPayment, current?: PaidSubmission) {
  const { mutate, reset, data, isPending, isError } = useMutation({
    mutationFn: async (file: File) => readReceipt(await shrinkImage(file), current),
  });

  function readAddedReceipt(files: MediaItem[]) {
    const file = files[0]?.file;
    if (file) mutate(file);
    else reset();
  }

  const message = data && getReceiptError(data, expected);
  return {
    reading: data,
    // For the receipt's upload field.
    error: message ? { type: "receipt", message } : undefined,
    isReading: isPending,
    isUnreadable: isError,
    readAddedReceipt,
  };
}
