/**
 * Sanitize return paths for redirect-after-login/logout.
 * Only allow same-origin relative paths.
 * Reject anything starting with // or containing a URL scheme.
 *
 * Used in middleware.ts and server actions for redirect decisions.
 *
 * Examples:
 *   "/dashboard"       => "/dashboard"  (safe)
 *   "//evil.com"       => "/dashboard"  (unsafe: protocol-relative)
 *   "https://evil.com" => "/dashboard"  (unsafe: external)
 *   "/\\evil"          => "/dashboard"  (unsafe: backslash)
 *   "javascript:alert(1)" => "/dashboard" (unsafe: JS)
 *   "/%2f%2fevil.com"  => "/dashboard"  (unsafe: URL-encoded //)
 */

export const RETURN_PATH_FALLBACK = "/dashboard"

export function sanitizeReturnPath(path: string | null | undefined): string {
  if (!path || typeof path !== "string") return RETURN_PATH_FALLBACK

  // Reject whitespace/control characters anywhere in the path.
  if (/[\s\u0000-\u001f\u007f]/.test(path)) return RETURN_PATH_FALLBACK

  // Decode (repeatedly, to catch double-encoding) only for inspection:
  // "/%2f%2fevil.com" decodes to "///evil.com", which must be rejected
  // even though the raw string looks like a harmless relative path.
  let decoded = path
  try {
    for (let i = 0; i < 3; i++) {
      const next = decodeURIComponent(decoded)
      if (next === decoded) break
      decoded = next
    }
  } catch {
    return RETURN_PATH_FALLBACK
  }

  // Reject protocol-relative URLs, including encoded forms (//, /\, ///)
  if (decoded.startsWith("//") || decoded.startsWith("/\\")) return RETURN_PATH_FALLBACK

  // Reject absolute URLs with a scheme (https:, http:, javascript:, etc.)
  if (/^[a-z][a-z0-9+.-]*:/i.test(decoded)) return RETURN_PATH_FALLBACK
  if (/:/.test(decoded) && !decoded.startsWith("/")) return RETURN_PATH_FALLBACK

  // Reject paths containing backslashes (raw or decoded, e.g. %5c)
  if (decoded.includes("\\")) return RETURN_PATH_FALLBACK

  // Ensure the path starts with / (relative)
  if (!decoded.startsWith("/")) return RETURN_PATH_FALLBACK

  return path
}

export function isValidReturnPath(path: string | null | undefined): boolean {
  return sanitizeReturnPath(path) === path
}
