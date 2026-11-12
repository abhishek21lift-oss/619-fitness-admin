import "server-only";
import { cookies } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { ApiError, parseJson } from "./api";
import { BRANCH_COOKIE } from "./branch-cookie";
import type { MeResponse } from "./types";

const apiOrigin = process.env.API_ORIGIN || "http://localhost:3002";

type ServerRequestOptions = {
  // Pages that render their own 403 state pass this; everything else gets the app's forbidden page.
  allowForbidden?: boolean;
};

export async function apiGetServer<T>(
  path: string,
  { allowForbidden = false }: ServerRequestOptions = {}
): Promise<T> {
  const store = await cookies();
  const cookie = store.toString();
  const branchId = store.get(BRANCH_COOKIE)?.value;
  let response: Response;
  try {
    response = await fetch(`${apiOrigin}/api/v1${path}`, {
      headers: {
        accept: "application/json",
        ...(cookie ? { cookie } : {}),
        ...(branchId && /^\d+$/.test(branchId) ? { "x-branch-id": branchId } : {})
      },
      cache: "no-store"
    });
  } catch {
    throw new ApiError(503, "API_UNREACHABLE", "The API server is not reachable. Start it with `npm start`.");
  }
  if (response.status === 401) redirect("/login");
  if (response.status === 403 && !allowForbidden) forbidden();
  return parseJson<T>(response);
}

export function getMeServer(): Promise<MeResponse> {
  return apiGetServer<MeResponse>("/auth/me");
}
