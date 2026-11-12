"use client";

import { createContext, useContext } from "react";
import type { Branch, User } from "@/lib/types";

type SessionValue = {
  user: User;
  branches: Branch[];
  csrfToken: string;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({
  user,
  branches,
  csrfToken,
  children
}: SessionValue & { children: React.ReactNode }) {
  return (
    <SessionContext.Provider value={{ user, branches, csrfToken }}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionValue {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside SessionProvider");
  return session;
}
