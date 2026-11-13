export class ApiError extends Error {
  status: number;
  code: string;
  fields?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, fields?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

import { readBranchCookie } from "./branch-cookie";

type ErrorBody = {
  error?: { code?: string; message?: string; fields?: Record<string, unknown> };
};

// API errors often carry per-field detail ("Title is required"); append it to the message.
export function apiErrorText(error: unknown): string {
  const api = error as { message?: string; fields?: Record<string, unknown> };
  const details = Object.values(api.fields ?? {}).filter(
    (value): value is string => typeof value === "string"
  );
  const message = api.message ?? "The request could not be completed.";
  return details.length === 0 ? message : `${message} ${details.join(" ")}`;
}

export async function parseJson<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (body as ErrorBody | null)?.error;
    throw new ApiError(
      response.status,
      error?.code || "REQUEST_FAILED",
      error?.message || "The request could not be completed.",
      error?.fields
    );
  }
  return body as T;
}

function branchHeaders(): Record<string, string> {
  const branchId = readBranchCookie();
  return branchId == null ? {} : { "x-branch-id": String(branchId) };
}

export function apiGet<T>(path: string, csrfToken?: string): Promise<T> {
  return fetch(`/api/v1${path}`, {
    headers: {
      accept: "application/json",
      ...(csrfToken ? { "x-csrf-token": csrfToken } : {}),
      ...branchHeaders()
    }
  }).then(parseJson<T>);
}

export async function* apiStream<T>(
  path: string,
  {
    body,
    csrfToken,
    signal
  }: { body?: unknown; csrfToken: string; signal?: AbortSignal }
): AsyncGenerator<T> {
  const response = await fetch(`/api/v1${path}`, {
    method: "POST",
    headers: {
      accept: "text/event-stream",
      "content-type": "application/json",
      "x-csrf-token": csrfToken,
      ...branchHeaders()
    },
    body: JSON.stringify(body ?? {}),
    signal
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as ErrorBody | null;
    const error = payload?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "REQUEST_FAILED",
      error?.message ?? "Request failed",
      error?.fields
    );
  }
  if (!response.body) {
    throw new ApiError(500, "STREAM_UNAVAILABLE", "The stream could not be read.");
  }

  const reader = response.body.getReader();
  try {
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf("\n\n");
      while (boundary >= 0) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        for (const line of frame.split("\n")) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data) yield JSON.parse(data) as T;
        }
        boundary = buffer.indexOf("\n\n");
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export function apiSend<T>(
  path: string,
  {
    method = "POST",
    body,
    csrfToken
  }: { method?: "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; csrfToken: string }
): Promise<T> {
  return fetch(`/api/v1${path}`, {
    method,
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "x-csrf-token": csrfToken,
      ...branchHeaders()
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  }).then(parseJson<T>);
}

export function apiUpload<T>(
  path: string,
  {
    file,
    fields,
    csrfToken
  }: { file: File; fields?: Record<string, string>; csrfToken: string }
): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  for (const [key, value] of Object.entries(fields ?? {})) form.append(key, value);
  return fetch(`/api/v1${path}`, {
    method: "POST",
    headers: {
      accept: "application/json",
      "x-csrf-token": csrfToken,
      ...branchHeaders()
    },
    body: form
  }).then(parseJson<T>);
}

export async function apiDownload(path: string, fallbackFilename: string): Promise<void> {
  const response = await fetch(`/api/v1${path}`, {
    headers: { accept: "text/csv", ...branchHeaders() }
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const error = (body as ErrorBody | null)?.error;
    throw new ApiError(
      response.status,
      error?.code || "REQUEST_FAILED",
      error?.message || "The request could not be completed.",
      error?.fields
    );
  }
  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") ?? "";
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackFilename;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
