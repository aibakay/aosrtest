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
 * Parses the X-Skipped-Fields header set by document-generation endpoints
 * (bookmarks that exist in the template but couldn't be written — see
 * backend/src/services/bookmarkFiller.ts). Returns null when absent/malformed.
 */
export function parseSkippedFieldsHeader<T = string[]>(res: Response): T | null {
  const raw = res.headers.get("X-Skipped-Fields");
  if (!raw) return null;
  try {
    return JSON.parse(decodeURIComponent(raw)) as T;
  } catch {
    return null;
  }
}
