import { sanitizeReturnPath } from "./return-path-sanitizer"

/**
 * Pure function: decides whether to allow a request or redirect, based on
 * path + auth state + onboarding state. Used by middleware.ts and server
 * helpers. This function is pure (no I/O, no Supabase calls) and is
 * fully unit-testable.
 *
 * Guard table (M1):
 *   - Public paths: `/`, `/login`, `/signup`
 *   - Protected paths: `/dashboard`, `/trades`, `/stats`, `/rules`, `/settings`, `/onboarding`
 *
 * Rules:
 *   1. Unauthenticated -> /login (preserve safe return path) for protected paths.
 *   2. Authed user, onboarding_completed_at is null -> /onboarding (unless already there).
 *   3. Authed users hitting /login or /signup -> /dashboard (or /onboarding if incomplete).
 *   4. Public paths: allow.
 *   5. Authed user + onboarding complete + protected path: allow.
 *   6. Authed user + onboarding complete + onboarding path: redirect to /dashboard
 *      (onboarding is finished; no need to show it).
 */

export type AuthState = {
  isAuthenticated: boolean
  onboardingCompletedAt: string | null
}

export type GuardDecision =
  | { type: "allow" }
  | { type: "redirect"; to: string }

const PUBLIC_PATHS = new Set(["/", "/login", "/signup"])
const PROTECTED_PREFIXES = ["/dashboard", "/trades", "/stats", "/rules", "/settings", "/onboarding"]

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname)
}

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

export function decideRoute(pathname: string, auth: AuthState): GuardDecision {
  const cleanPath = sanitizeReturnPath(pathname)

  // Public paths
  if (isPublic(cleanPath)) {
    if (cleanPath === "/login" || cleanPath === "/signup") {
      if (auth.isAuthenticated) {
        return {
          type: "redirect",
          to: auth.onboardingCompletedAt ? "/dashboard" : "/onboarding",
        }
      }
    }
    return { type: "allow" }
  }

  // Protected paths need auth
  if (isProtected(cleanPath)) {
    if (!auth.isAuthenticated) {
      const returnPath = sanitizeReturnPath(cleanPath)
      // Preserve safe return path for after login
      return {
        type: "redirect",
        to: `/login?redirect=${encodeURIComponent(returnPath)}`,
      }
    }

    // Authed but onboarding not complete -> force to /onboarding
    if (!auth.onboardingCompletedAt && cleanPath !== "/onboarding") {
      return { type: "redirect", to: "/onboarding" }
    }

    // Authed + onboarding complete: block access to /onboarding itself
    if (auth.onboardingCompletedAt && cleanPath === "/onboarding") {
      return { type: "redirect", to: "/dashboard" }
    }

    return { type: "allow" }
  }

  // Unknown path: allow (App Router will 404 if needed)
  // But if unauth + protected-ish, treat as login
  if (!auth.isAuthenticated && cleanPath.startsWith("/")) {
    // Default deny for unknown authed paths? Spec says only listed protected
    // paths are guarded. Unknown paths are allowed through.
    return { type: "allow" }
  }

  return { type: "allow" }
}
