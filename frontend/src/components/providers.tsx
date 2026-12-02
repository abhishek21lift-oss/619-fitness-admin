"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type CSSProperties } from "react";
import { Toaster } from "sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60_000, retry: 1 }
        }
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster
        richColors
        position="top-center"
        theme="light"
        style={
          {
            "--success-bg": "#e8f8ee",
            "--success-border": "#c6ecd4",
            "--success-text": "#0a6b2a"
          } as CSSProperties
        }
      />
    </QueryClientProvider>
  );
}
