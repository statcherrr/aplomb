import { describe, it, expect } from "vitest"
import {
  emailPasswordSchema,
  accountNameSchema,
  startingBalanceSchema,
  marketsSchema,
  onboardingStep1Schema,
  onboardingStep3Schema,
} from "../auth/validation"
import { sanitizeReturnPath } from "../return-path-sanitizer"
import { decideRoute } from "../route-guard"
import {
  canReachStep,
  resolveOnboardingStep,
  type OnboardingState,
} from "../onboarding/gating"

function baseState(overrides: Partial<OnboardingState> = {}): OnboardingState {
  return {
    profile: {
      trader_type: null,
      markets: [],
      onboarding_step: 1,
      onboarding_completed_at: null,
    },
    hasAccount: false,
    voice: null,
    ...overrides,
  }
}

describe("email/password zod schemas", () => {
  const validPassword = "password123"

  it("email: blank is rejected", () => {
    const result = emailPasswordSchema.safeParse({ email: "", password: validPassword })
    expect(result.success).toBe(false)
  })

  it("email: spaces only is rejected", () => {
    const result = emailPasswordSchema.safeParse({ email: "   ", password: validPassword })
    expect(result.success).toBe(false)
  })

  it("email: uppercase is lowercased and accepted", () => {
    const result = emailPasswordSchema.safeParse({
      email: "User@Example.COM",
      password: validPassword,
    })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.email).toBe("user@example.com")
  })

  it("email: 255 characters is rejected", () => {
    const longEmail = `${"a".repeat(243)}@example.com`
    expect(longEmail.length).toBe(255)
    const result = emailPasswordSchema.safeParse({ email: longEmail, password: validPassword })
    expect(result.success).toBe(false)
  })

  it("email: missing @ is rejected", () => {
    const result = emailPasswordSchema.safeParse({ email: "userexample.com", password: validPassword })
    expect(result.success).toBe(false)
  })

  it("email: surrounding whitespace is trimmed", () => {
    const result = emailPasswordSchema.safeParse({
      email: "  user@example.com  ",
      password: validPassword,
    })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.email).toBe("user@example.com")
  })

  it("password: blank is rejected", () => {
    const result = emailPasswordSchema.safeParse({ email: "user@example.com", password: "" })
    expect(result.success).toBe(false)
  })

  it("password: 9 characters is rejected", () => {
    const result = emailPasswordSchema.safeParse({ email: "user@example.com", password: "123456789" })
    expect(result.success).toBe(false)
  })

  it("password: 10 characters is accepted", () => {
    const result = emailPasswordSchema.safeParse({ email: "user@example.com", password: "1234567890" })
    expect(result.success).toBe(true)
  })

  it("password: spaces only is rejected", () => {
    const result = emailPasswordSchema.safeParse({ email: "user@example.com", password: "          " })
    expect(result.success).toBe(false)
  })

  it("password: 73 characters is rejected", () => {
    const result = emailPasswordSchema.safeParse({
      email: "user@example.com",
      password: "a".repeat(73),
    })
    expect(result.success).toBe(false)
  })

  it("password: emoji password of at least 10 chars is accepted", () => {
    const result = emailPasswordSchema.safeParse({
      email: "user@example.com",
      password: "🔑🔑🔑🔑🔑🔑🔑🔑🔑🔑",
    })
    expect(result.success).toBe(true)
  })
})

describe("account name schema", () => {
  it("empty is rejected", () => {
    expect(accountNameSchema.safeParse("").success).toBe(false)
    expect(accountNameSchema.safeParse("   ").success).toBe(false)
  })

  it("51 characters is rejected", () => {
    expect(accountNameSchema.safeParse("a".repeat(51)).success).toBe(false)
  })

  it("emoji name is accepted", () => {
    expect(accountNameSchema.safeParse("Main 🚀 account").success).toBe(true)
  })

  it("Arabic name is accepted", () => {
    expect(accountNameSchema.safeParse("حساب رئيسي").success).toBe(true)
  })

  it("Chinese name is accepted", () => {
    expect(accountNameSchema.safeParse("主账户").success).toBe(true)
  })
})

describe("starting balance schema", () => {
  it("negative is rejected", () => {
    expect(startingBalanceSchema.safeParse(-1).success).toBe(false)
    expect(startingBalanceSchema.safeParse("-5").success).toBe(false)
  })

  it("NaN is rejected", () => {
    expect(startingBalanceSchema.safeParse(NaN).success).toBe(false)
    expect(startingBalanceSchema.safeParse("").success).toBe(false)
  })

  it("zero is accepted", () => {
    expect(startingBalanceSchema.safeParse(0).success).toBe(true)
    expect(startingBalanceSchema.safeParse("0").success).toBe(true)
  })

  it("huge balance above 1e12 is rejected", () => {
    expect(startingBalanceSchema.safeParse(1_000_000_000_001).success).toBe(false)
  })

  it("balance at 1e12 is accepted", () => {
    expect(startingBalanceSchema.safeParse(1_000_000_000_000).success).toBe(true)
  })
})

describe("markets schema", () => {
  it("at least one market is required", () => {
    expect(marketsSchema.safeParse([]).success).toBe(false)
  })

  it("one market is accepted", () => {
    expect(marketsSchema.safeParse(["futures"]).success).toBe(true)
  })

  it("step 1 requires trader type and at least one market", () => {
    expect(onboardingStep1Schema.safeParse({ traderType: "day", markets: [] }).success).toBe(false)
    expect(onboardingStep1Schema.safeParse({ traderType: "day", markets: ["forex"] }).success).toBe(true)
  })
})

describe("voice schema", () => {
  it("enforcer is not offered", () => {
    expect(onboardingStep3Schema.safeParse({ voice: "enforcer" }).success).toBe(false)
  })

  it("professional and aggressive are accepted", () => {
    expect(onboardingStep3Schema.safeParse({ voice: "professional" }).success).toBe(true)
    expect(onboardingStep3Schema.safeParse({ voice: "aggressive" }).success).toBe(true)
  })
})

describe("return-path sanitizer", () => {
  it('"/dashboard" is ok', () => {
    expect(sanitizeReturnPath("/dashboard")).toBe("/dashboard")
  })

  it('"//evil.com" is rejected', () => {
    expect(sanitizeReturnPath("//evil.com")).toBe("/dashboard")
  })

  it('"https://evil.com" is rejected', () => {
    expect(sanitizeReturnPath("https://evil.com")).toBe("/dashboard")
  })

  it('"/\\evil" is rejected', () => {
    expect(sanitizeReturnPath("/\\evil")).toBe("/dashboard")
  })

  it('"javascript:alert(1)" is rejected', () => {
    expect(sanitizeReturnPath("javascript:alert(1)")).toBe("/dashboard")
  })

  it("empty path falls back to /dashboard", () => {
    expect(sanitizeReturnPath("")).toBe("/dashboard")
  })
})

describe("route guard decision function", () => {
  const unauthed = { isAuthenticated: false, onboardingCompletedAt: null }
  const authedIncomplete = { isAuthenticated: true, onboardingCompletedAt: null }
  const authedComplete = { isAuthenticated: true, onboardingCompletedAt: "2026-01-01T00:00:00Z" }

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

  it("unauthenticated hitting / is allowed", () => {
    expect(decideRoute("/", unauthed)).toEqual({ type: "allow" })
  })

  it("unauthenticated hitting /login is allowed", () => {
    expect(decideRoute("/login", unauthed)).toEqual({ type: "allow" })
  })

  it("unauthenticated hitting /signup is allowed", () => {
    expect(decideRoute("/signup", unauthed)).toEqual({ type: "allow" })
  })
})

describe("onboarding step-gating logic", () => {
  it("new user can only reach step 1", () => {
    const state = baseState()
    expect(canReachStep(state, 1)).toBe(true)
    expect(canReachStep(state, 2)).toBe(false)
    expect(canReachStep(state, 4)).toBe(false)
    expect(resolveOnboardingStep(state)).toBe(1)
  })

  it("cannot reach step 4 with step 2 incomplete", () => {
    const state = baseState({
      profile: {
        trader_type: "day",
        markets: ["futures"],
        onboarding_step: 2,
        onboarding_completed_at: null,
      },
    })
    expect(canReachStep(state, 4)).toBe(false)
    expect(resolveOnboardingStep(state, 4)).toBe(2)
  })

  it("step 1 complete allows step 2 but not step 3", () => {
    const state = baseState({
      profile: {
        trader_type: "swing",
        markets: ["forex"],
        onboarding_step: 2,
        onboarding_completed_at: null,
      },
    })
    expect(canReachStep(state, 2)).toBe(true)
    expect(canReachStep(state, 3)).toBe(false)
  })

  it("step 2 complete (account exists) allows step 3", () => {
    const state = baseState({
      profile: {
        trader_type: "day",
        markets: ["futures"],
        onboarding_step: 3,
        onboarding_completed_at: null,
      },
      hasAccount: true,
    })
    expect(canReachStep(state, 3)).toBe(true)
    expect(canReachStep(state, 4)).toBe(false)
    expect(resolveOnboardingStep(state)).toBe(3)
  })

  it("step 3 saved allows step 4", () => {
    const state = baseState({
      profile: {
        trader_type: "day",
        markets: ["futures"],
        onboarding_step: 4,
        onboarding_completed_at: null,
      },
      hasAccount: true,
      voice: "aggressive",
    })
    expect(canReachStep(state, 4)).toBe(true)
    expect(resolveOnboardingStep(state)).toBe(4)
  })

  it("default professional voice without step-3 save does not allow step 4", () => {
    const state = baseState({
      profile: {
        trader_type: "day",
        markets: ["futures"],
        onboarding_step: 3,
        onboarding_completed_at: null,
      },
      hasAccount: true,
      voice: "professional",
    })
    expect(canReachStep(state, 4)).toBe(false)
  })

  it("completed onboarding resolves to step 4", () => {
    const state = baseState({
      profile: {
        trader_type: "day",
        markets: ["futures"],
        onboarding_step: 4,
        onboarding_completed_at: "2026-01-01T00:00:00Z",
      },
      hasAccount: true,
      voice: "professional",
    })
    expect(canReachStep(state, 4)).toBe(true)
    expect(resolveOnboardingStep(state)).toBe(4)
  })

  it("back navigation to earlier steps is allowed", () => {
    const state = baseState({
      profile: {
        trader_type: "day",
        markets: ["futures"],
        onboarding_step: 3,
        onboarding_completed_at: null,
      },
      hasAccount: true,
    })
    expect(canReachStep(state, 1)).toBe(true)
    expect(resolveOnboardingStep(state, 1)).toBe(1)
    expect(resolveOnboardingStep(state, 2)).toBe(2)
  })
})
