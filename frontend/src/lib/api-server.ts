import "server-only";
import { cookies } from "next/headers";
import { ApiError, parseJson } from "./api";
import type { MeResponse } from "./types";

const apiOrigin = process.env.API_ORIGIN || "http://localhost:3000";

export async function apiGetServer<T>(path: string): Promise<T> {
  const cookie = (await cookies()).toString();
  let response: Response;
  try {
    response = await fetch(`${apiOrigin}/api/v1${path}`, {
      headers: { accept: "application/json", ...(cookie ? { cookie } : {}) },
      cache: "no-store"
    });
  } catch {
    throw new ApiError(503, "API_UNREACHABLE", "The API server is not reachable. Start it with `npm start`.");
  }
  return parseJson<T>(response);
}

export function getMeServer(): Promise<MeResponse> {
  return apiGetServer<MeResponse>("/auth/me");
}
