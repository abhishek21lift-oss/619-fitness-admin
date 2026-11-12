import type { Request } from "express";
import type { Session, User } from "../generated/prisma/client.js";

export const SESSION_COOKIE = "ydl_session";
export const SESSION_DAYS = 7;

export type SessionUser = User & { branchIds: number[]; activeBranchId?: number };

export type PublicUser = {
  id: number;
  name: string;
  email: string;
  role: string;
  branch_id: number;
  permissions: string[];
};

export type LoadedSession = {
  session: Session;
  user: SessionUser | null;
  raw: string;
};

export type SessionRequest = Request & {
  user?: SessionUser | null;
  session?: Session;
  sessionRaw?: string;
};
