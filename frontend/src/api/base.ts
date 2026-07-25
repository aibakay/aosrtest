const FALLBACK_PROD_API = "https://jubilant-unity-production-cdbb.up.railway.app/api";

const configuredUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");

if (!configuredUrl && import.meta.env.PROD) {
  // VITE_API_URL should always be set explicitly for a production build —
  // this fallback exists so a misconfigured deploy doesn't fail outright,
  // but silently pointing at a hardcoded URL (which can go stale, e.g. if
  // the backend moves) is exactly the kind of bug that's invisible until a
  // user reports "nothing works". Surface it loudly instead.
  console.warn(
    "VITE_API_URL is not set for this production build — falling back to " +
      `${FALLBACK_PROD_API}, which may be stale. Set VITE_API_URL explicitly.`
  );
}

/** Shared backend base URL + fetch wrapper (adds the API key header everywhere). */
export const API_BASE = configuredUrl ?? (import.meta.env.PROD ? FALLBACK_PROD_API : "/api");

const API_KEY = import.meta.env.VITE_API_KEY as string | undefined;

/** fetch() with the API key header pre-attached. Use for all backend calls. */
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (API_KEY) headers.set("X-API-Key", API_KEY);
  return fetch(`${API_BASE}${path}`, { ...init, headers });
}

/**
 * Filename the server chose for a download, from Content-Disposition.
 *
 * The backend already sanitises these names (Cyrillic is RFC 5987-encoded);
 * re-deriving them on the client duplicates rules that then drift apart, so
 * every download path should go through here and only fall back when the
 * header is missing.
 */
export function fileNameFromResponse(res: Response, fallback: string): string {
  const cd = res.headers.get("Content-Disposition") ?? "";
  const match = cd.match(/filename\*=UTF-8''(.+)/i) ?? cd.match(/filename="?([^";]+)"?/i);
  if (!match) return fallback;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return fallback;
  }
}

/**
 * Skipped-bookmark report from a generation endpoint.
 *  - `details` — the parsed payload, or null when the backend had to truncate
 *    it because it wouldn't fit in a response header (large registries).
 *  - `count` — how many entries were affected; always meaningful, so the user
 *    is warned even when the details are gone.
 */
export interface SkippedFieldsReport<T> {
  details: T | null;
  count: number;
}

interface TruncatedMarker {
  truncated: true;
  count: number;
}

function isTruncated(value: unknown): value is TruncatedMarker {
  return typeof value === "object" && value !== null && (value as TruncatedMarker).truncated === true;
}

/**
 * Parses the X-Skipped-Fields header set by document-generation endpoints
 * (bookmarks that exist in the template but couldn't be written — see
 * backend/src/services/bookmarkFiller.ts). Returns null when absent/malformed.
 */
export function parseSkippedFieldsHeader<T extends string[] | Record<string, string[]>>(
  res: Response
): SkippedFieldsReport<T> | null {
  const raw = res.headers.get("X-Skipped-Fields");
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeURIComponent(raw));
  } catch {
    return null;
  }

  if (isTruncated(parsed)) return { details: null, count: parsed.count };

  const count = Array.isArray(parsed)
    ? parsed.length
    : typeof parsed === "object" && parsed !== null
      ? Object.keys(parsed).length
      : 0;
  if (count === 0) return null;

  return { details: parsed as T, count };
}
