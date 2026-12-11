import { describe, it, expect } from "vitest"
import { decideRoute } from "../route-guard"

const unauthed = { isAuthenticated: false, onboardingCompletedAt: null }
const authedIncomplete = { isAuthenticated: true, onboardingCompletedAt: null }
const authedComplete = { isAuthenticated: true, onboardingCompletedAt: "2026-01-01T00:00:00Z" }

describe("route guard decision function", () => {
  it.each(["/dashboard", "/trades", "/stats", "/rules", "/settings", "/onboarding"])(
    "unauthenticated %s redirects to /login with return path",
    (path) => {
      const decision = decideRoute(path, unauthed)
      expect(decision.type).toBe("redirect")
      if (decision.type === "redirect") {
        expect(decision.to).toBe(`/login?redirect=${encodeURIComponent(path)}`)
      }
    },
  )

  it("authed incomplete hitting /dashboard redirects to /onboarding", () => {
    expect(decideRoute("/dashboard", authedIncomplete)).toEqual({ type: "redirect", to: "/onboarding" })
  })

  it("authed incomplete hitting /onboarding is allowed", () => {
    expect(decideRoute("/onboarding", authedIncomplete)).toEqual({ type: "allow" })
  })

  it("authed complete hitting /dashboard is allowed", () => {
    expect(decideRoute("/dashboard", authedComplete)).toEqual({ type: "allow" })
  })

  it("authed complete hitting /onboarding redirects to /dashboard", () => {
    expect(decideRoute("/onboarding", authedComplete)).toEqual({ type: "redirect", to: "/dashboard" })
  })

  it("authed hitting /login redirects to /dashboard when complete", () => {
    expect(decideRoute("/login", authedComplete)).toEqual({ type: "redirect", to: "/dashboard" })
  })

  it("authed hitting /login redirects to /onboarding when incomplete", () => {
    expect(decideRoute("/login", authedIncomplete)).toEqual({ type: "redirect", to: "/onboarding" })
  })

  it("authed hitting /signup redirects to /dashboard when complete", () => {
    expect(decideRoute("/signup", authedComplete)).toEqual({ type: "redirect", to: "/dashboard" })
  })

  it("authed hitting /signup redirects to /onboarding when incomplete", () => {
    expect(decideRoute("/signup", authedIncomplete)).toEqual({ type: "redirect", to: "/onboarding" })
  })

  it("unauthenticated hitting / is allowed", () => {
    expect(decideRoute("/", unauthed)).toEqual({ type: "allow" })
  })

  it("unauthenticated hitting /login is allowed", () => {
    expect(decideRoute("/login", unauthed)).toEqual({ type: "allow" })
  })

  it("unauthenticated hitting /signup is allowed", () => {
    expect(decideRoute("/signup", unauthed)).toEqual({ type: "allow" })
  })

  it("authed complete hitting /login or /signup redirects to /dashboard", () => {
    expect(decideRoute("/login", authedComplete)).toEqual({ type: "redirect", to: "/dashboard" })
    expect(decideRoute("/signup", authedComplete)).toEqual({ type: "redirect", to: "/dashboard" })
  })

  it("authed incomplete hitting /login or /signup redirects to /onboarding", () => {
    expect(decideRoute("/login", authedIncomplete)).toEqual({ type: "redirect", to: "/onboarding" })
    expect(decideRoute("/signup", authedIncomplete)).toEqual({ type: "redirect", to: "/onboarding" })
  })
})