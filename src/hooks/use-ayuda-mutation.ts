"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

// Runs an ayuda action, shows its result and loads the ayuda lists again. The actions return their
// refusals as `{ error }`. `run` resolves to whether it was saved.
export function useAyudaMutation() {
  const queryClient = useQueryClient();

  const { mutateAsync, isPending } = useMutation({
    mutationFn: async ({ action }: { action: () => Promise<object | undefined>; success: string }) => {
      const result = await action();
      if (result && "error" in result) throw new Error(String(result.error));
    },
    onSuccess: (_data, { success }) => {
      toast.success(success);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    },
    // Also after an error, since someone else may have changed the record.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["ayuda"] });
    },
  });

  async function run(action: () => Promise<object | undefined>, success: string) {
    return mutateAsync({ action, success }).then(
      () => true,
      () => false
    );
  }

  return { run, isPending };
}
