/**
 * Sanitize return paths for redirect-after-login/logout.
 * Only allow same-origin relative paths.
 * Reject anything starting with // or containing a URL scheme.
 *
 * Used in middleware.ts and server actions for redirect decisions.
 *
 * Examples:
 *   "/dashboard"       => "/dashboard"  (safe)
 *   "//evil.com"       => "/"       (unsafe: protocol-relative)
 *   "https://evil.com" => "/"       (unsafe: external)
 *   "/\\evil"          => "/"       (unsafe: backslash)
 *   "javascript:alert(1)" => "/" (unsafe: JS)
 */

export function sanitizeReturnPath(path: string): string {
  if (!path) return "/"

  // Reject protocol-relative URLs starting with //
  if (path.startsWith("//")) return "/"

  // Reject absolute URLs with a scheme (https:, http:, javascript:, etc.)
  if (/:/.test(path) && !path.startsWith("/")) return "/"

  // Reject paths containing backslashes
  if (path.includes("\\")) return "/"

  // Ensure the path starts with / (relative)
  if (!path.startsWith("/")) return "/"

  return path
}

export function isValidReturnPath(path: string): boolean {
  return sanitizeReturnPath(path) === path
}
