"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

type RealtimeEvent = {
  type: string;
  branchId: number;
  at: string;
  data: Record<string, unknown>;
};

const INVALIDATE: Record<string, string[][]> = {
  "attendance.checkin": [["attendance"], ["dashboard"], ["member"]],
  "attendance.checkout": [["attendance"], ["dashboard"], ["member"]],
  "class.capacity": [["class-session"], ["class-sessions"], ["bookings"]],
  "payment.received": [["subscriptions"], ["dues"], ["payments"], ["member"], ["dashboard"]],
  "task.created": []
};

const REFRESH = new Set(["payment.received", "task.created"]);

export function RealtimeListener() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connected = useRef(false);

  useEffect(() => {
    // Vercel + Render: the session cookie lives on the frontend origin, so the
    // cross-origin Socket.io handshake has no cookie. Disable it there.
    if (process.env.NEXT_PUBLIC_REALTIME_ENABLED === "false") return;
    const base =
      process.env.NEXT_PUBLIC_REALTIME_URL ||
      (process.env.NODE_ENV === "development" ? "http://localhost:3002" : "");
    const socket = io(`${base}/realtime`, { withCredentials: true });

    const refresh = () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => router.refresh(), 750);
    };

    socket.on("connect", () => {
      if (connected.current) {
        for (const keys of Object.values(INVALIDATE)) {
          for (const key of keys) {
            queryClient.invalidateQueries({ queryKey: key });
          }
        }
        refresh();
      }
      connected.current = true;
    });

    socket.on("event", (event: RealtimeEvent) => {
      for (const key of INVALIDATE[event.type] ?? []) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      if (REFRESH.has(event.type)) refresh();
    });

    return () => {
      socket.disconnect();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [queryClient, router]);

  return null;
}
