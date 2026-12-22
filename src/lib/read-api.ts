/**
 * One read of the site's own JSON API from the browser: `{ data }` when the reply carries it, otherwise the
 * HTTP status and the error code the API gave. A network failure still throws, for the caller's catch.
 */
export type ApiReply<T> = { data: T; status: number; code: null } | { data: null; status: number; code: string | null };

// Leave time for the existing eight-second paging prompt before giving up.
const READ_TIMEOUT_MS = 15_000;

export async function readApi<T>(url: string, init?: RequestInit): Promise<ApiReply<T>> {
  // Only the caller can supersede a read. A deadline must still reach its retry UI.
  const caller = init?.signal;
  caller?.throwIfAborted();
  const request = new AbortController();
  const cancel = () => request.abort(caller?.reason);
  caller?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(() => request.abort(new DOMException("Read timed out", "TimeoutError")), READ_TIMEOUT_MS);
  try {
    const response = await fetch(url, { cache: "no-store", ...init, signal: request.signal });
    const body = await response.json().catch(() => null);
    request.signal.throwIfAborted();
    if (response.ok && body?.data) return { data: body.data as T, status: response.status, code: null };
    return { data: null, status: response.status, code: typeof body?.error?.code === "string" ? body.error.code : null };
  } finally {
    clearTimeout(timer);
    caller?.removeEventListener("abort", cancel);
  }
}

/** How a failed read is told to the reader: being rate-limited is "busy" (try again shortly), anything else "failed". */
export function readProblem(code: string | null): "busy" | "failed" {
  return code === "RATE_LIMITED" ? "busy" : "failed";
}
