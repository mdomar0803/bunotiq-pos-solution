/**
 * The API client.
 *
 * Every request carries the auth cookies: the access token (15 minutes)
 * and the refresh token (7 days), both `HttpOnly`. Mutating requests
 * also carry the double-submit CSRF token.
 *
 * When an access token has expired but the refresh token is still good,
 * the client silently exchanges it at `POST /auth/refresh` and replays
 * the request once — the operator should never see a sign-in screen
 * because they left the till alone for half an hour.
 *
 * The browser always calls `/api/v1` on its own origin. Next.js proxies that
 * path to the API host when one is configured, so the session cookie stays
 * first-party and is accepted even in private/incognito windows.
 */

export const API_BASE = "/api/v1";

/**
 * The name of the CSRF cookie the server sets.
 *
 * This **must** match `CSRF_COOKIE_NAME` in the backend's config
 * (`bunotiq_csrf`). Reading the wrong name is not a subtle failure:
 * every authenticated write is refused with `403 auth.csrf_failed`, and
 * the symptom reads like a permissions problem rather than a typo.
 */
export const CSRF_COOKIE_NAME = "bunotiq_csrf";

/**
 * The CSRF token for this tab, learned from the login or session response.
 *
 * A cross-origin API's cookie belongs to the API's host, not the
 * frontend's, so the browser's `document.cookie` cannot expose it here.
 */
let csrfToken: string | null = null;

/** Replace the in-memory CSRF token (or clear it on sign-out). */
export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

/** An error the server returned, in the shape api-contracts §1.7 fixes. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly params: Record<string, unknown>;
  readonly details: unknown[];
  /** The parsed response body, when the server sent one. */
  readonly body: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    params: Record<string, unknown> = {},
    details: unknown[] = [],
    body: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.params = params;
    this.details = details;
    this.body = body;
  }
}

/** The error raised when the request never reached the server. */
export const NETWORK_ERROR_CODE = "network.unreachable";

/** The headers every request carries. */
function baseHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);

  // The session cookie. `credentials: "include"` on the request carries it.
  // The cookie is readable only when the API is same-origin; cross-origin
  // uses the token held in memory from login / session.
  const csrf = csrfToken ?? readCookie(CSRF_COOKIE_NAME);
  if (csrf) headers.set("X-CSRF-Token", csrf);

  return headers;
}

/** A cookie value, or null. */
export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;

  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

/**
 * The URL and query string of one request.
 *
 * The query is built here so that every caller — JSON or text — builds
 * it the same way.
 */
function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): string {
  let url = `${API_BASE}${path}`;
  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params.set(key, String(value));
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }
  return url;
}

/**
 * Re-learn the CSRF token from the server's current session.
 *
 * Another tab may have signed in again and rotated the CSRF cookie; the
 * token this tab holds in memory is then stale. The first request is
 * refused with `403 auth.csrf_failed` before the handler runs, so one
 * retry with the fresh token is safe.
 */
async function refreshCsrfToken(): Promise<boolean> {
  try {
    const response = await fetch(buildUrl("/auth/session"), {
      method: "GET",
      credentials: "include",
    });
    if (!response.ok) return false;

    const body = (await response.json().catch(() => null)) as {
      csrf_token?: unknown;
    } | null;
    if (typeof body?.csrf_token !== "string") return false;

    csrfToken = body.csrf_token;
    return true;
  } catch {
    return false;
  }
}

/**
 * Exchange the refresh cookie for a fresh token pair.
 *
 * The refresh token is `HttpOnly`, so there is nothing to read here —
 * the browser simply sends the cookie, and the server answers by
 * setting fresh cookies. `true` means a new pair is in place and the
 * failed request is worth replaying.
 *
 * Concurrent callers share one in-flight refresh: several requests
 * failing with an expired access token at the same moment must not
 * rotate the session several times, because rotation spends the
 * refresh token — the second rotation would fail and cost a sign-in.
 */
let refreshInFlight: Promise<boolean> | null = null;

function refreshAuthSession(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    try {
      const response = await fetch(buildUrl("/auth/refresh"), {
        method: "POST",
        credentials: "include",
        headers: baseHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({}),
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/** The paths whose own 401 must never trigger a refresh. */
const REFRESH_EXEMPT_PATHS = new Set([
  "/auth/login",
  "/auth/refresh",
  "/auth/logout",
]);

/**
 * One request, answered with the raw `Response`.
 *
 * The body is **not** read here: some endpoints answer with something
 * other than JSON — a CSV download, for one — and a helper that always
 * parsed JSON would destroy them. The error body *is* parsed, because
 * an error is always JSON.
 */
async function fetchResponse(
  path: string,
  init: RequestInit & {
    query?: Record<string, string | number | boolean | undefined>;
  } = {},
  retried = false,
  refreshed = false,
): Promise<Response> {
  const { query, ...rest } = init;
  const url = buildUrl(path, query);

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      headers: baseHeaders(rest.headers),
      credentials: "include",
    });
  } catch {
    // The request never reached the server.
    throw new ApiError(
      0,
      NETWORK_ERROR_CODE,
      "The server could not be reached.",
    );
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = (body as { error?: Record<string, unknown> } | null)?.error;

    if (
      !refreshed &&
      response.status === 401 &&
      !REFRESH_EXEMPT_PATHS.has(path) &&
      (error?.code === "auth.session_expired" ||
        error?.code === "auth.session_revoked") &&
      (await refreshAuthSession())
    ) {
      return fetchResponse(path, init, retried, true);
    }

    if (
      !retried &&
      response.status === 403 &&
      error?.code === "auth.csrf_failed" &&
      (await refreshCsrfToken())
    ) {
      return fetchResponse(path, init, true, refreshed);
    }

    throw new ApiError(
      response.status,
      (error?.code as string) ?? "unknown",
      (error?.message as string) ?? "The request failed.",
      (error?.params as Record<string, unknown>) ?? {},
      (error?.details as unknown[]) ?? [],
      body,
    );
  }

  return response;
}

/** One request. */
export async function request<T>(
  path: string,
  init: RequestInit & {
    query?: Record<string, string | number | boolean | undefined>;
  } = {},
): Promise<T> {
  const response = await fetchResponse(path, init);

  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json().catch(() => null);
  return body as T;
}

/**
 * One request, answered with text.
 *
 * Used by the endpoints that answer with something other than JSON —
 * the report CSV, for one. The text is returned **exactly as the server
 * wrote it**: no reformatting, because a CSV that re-renders
 * `48250.00` as `48250` has lost the two decimals, and a spreadsheet
 * will then read it as a different number.
 */
export async function getText(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): Promise<string> {
  const response = await fetchResponse(path, { method: "GET", query });
  return response.text();
}

/** A GET. */
export function get<T>(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): Promise<T> {
  return request<T>(path, { method: "GET", query });
}

/** A POST. */
export function post<T>(
  path: string,
  body?: unknown,
  headers?: HeadersInit,
): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(headers ?? {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** A PUT. */
export function put<T>(
  path: string,
  body?: unknown,
  headers?: HeadersInit,
): Promise<T> {
  return request<T>(path, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...(headers ?? {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/**
 * A PATCH.
 *
 * The body holds **only** the fields that changed. The server treats an
 * omitted field as "leave it alone", so a PATCH never clears a field by
 * accident.
 */
export function patch<T>(
  path: string,
  body?: unknown,
  headers?: HeadersInit,
): Promise<T> {
  return request<T>(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...(headers ?? {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** A DELETE. */
export function del<T>(
  path: string,
  headers?: HeadersInit,
): Promise<T> {
  return request<T>(path, { method: "DELETE", headers });
}

/**
 * A multipart upload.
 *
 * The `Content-Type` is **not** set: the browser must add it, with the
 * multipart boundary. Setting it by hand produces a body the server
 * cannot parse.
 */
export function upload<T>(
  path: string,
  form: FormData,
  headers?: HeadersInit,
): Promise<T> {
  return request<T>(path, { method: "POST", body: form, headers });
}
