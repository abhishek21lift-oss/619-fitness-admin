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

type ErrorBody = {
  error?: { code?: string; message?: string; fields?: Record<string, unknown> };
};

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

export function apiGet<T>(path: string, csrfToken?: string): Promise<T> {
  return fetch(`/api/v1${path}`, {
    headers: {
      accept: "application/json",
      ...(csrfToken ? { "x-csrf-token": csrfToken } : {})
    }
  }).then(parseJson<T>);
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
      "x-csrf-token": csrfToken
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
      "x-csrf-token": csrfToken
    },
    body: form
  }).then(parseJson<T>);
}
