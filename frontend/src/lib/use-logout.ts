"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/session-provider";
import { apiSend } from "@/lib/api";
import { clearBranchCookie } from "@/lib/branch-cookie";

export function useLogout() {
  const { csrfToken } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => {
      clearBranchCookie();
      return apiSend<void>("/auth/logout", { csrfToken });
    },
    onSuccess: () => {
      queryClient.clear();
      router.replace("/login");
      router.refresh();
    }
  });

  return { logout: () => mutation.mutate(), isPending: mutation.isPending };
}
