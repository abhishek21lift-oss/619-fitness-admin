"use client";

import { createContext, useContext } from "react";
import type { User } from "@/lib/types";

type SessionValue = {
  user: User;
  csrfToken: string;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({
  user,
  csrfToken,
  children
}: SessionValue & { children: React.ReactNode }) {
  return <SessionContext.Provider value={{ user, csrfToken }}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside SessionProvider");
  return session;
}
