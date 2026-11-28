"use client";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    /** Full error body, e.g. `{ error, row }` for batch requests. */
    public data: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

/** JSON fetch that throws ApiError with the server's error code. */
export async function api<T = unknown>(
  url: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: {
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
      ...rest.headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const body = data as Record<string, unknown>;
    throw new ApiError(res.status, (body.error as string) ?? "server_error", body);
  }
  return data as T;
}

export const fetcher = <T>(url: string) => api<T>(url);
