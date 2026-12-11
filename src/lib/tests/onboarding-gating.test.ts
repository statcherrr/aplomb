import { describe, it, expect } from "vitest"
import { canReachStep, resolveOnboardingStep, type OnboardingState } from "../onboarding/gating"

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

describe("onboarding gating", () => {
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

  it("cannot reach step 3 with step 1 incomplete", () => {
    const state = baseState()
    expect(canReachStep(state, 1)).toBe(true)
    expect(canReachStep(state, 3)).toBe(false)
    expect(resolveOnboardingStep(state, 3)).toBe(1)
  })

  it("step param beyond allowed resolves to highest allowed step", () => {
    const state = baseState({
      profile: {
        trader_type: "day",
        markets: ["futures"],
        onboarding_step: 2,
        onboarding_completed_at: null,
      },
    })
    expect(resolveOnboardingStep(state, 99)).toBe(2)
  })

  it("completed profile resolves correctly to step 4", () => {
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
    expect(resolveOnboardingStep(state, 4)).toBe(4)
  })

  it("crafted values (0, -1, 99, abc) fall back safely", () => {
    const state = baseState({
      profile: {
        trader_type: "day",
        markets: ["futures"],
        onboarding_step: 2,
        onboarding_completed_at: null,
      },
    })
    expect(canReachStep(state, 0)).toBe(false)
    expect(resolveOnboardingStep(state, 0)).toBe(2)

    expect(canReachStep(state, -1)).toBe(false)
    expect(resolveOnboardingStep(state, -1)).toBe(2)

    expect(resolveOnboardingStep(state, 99)).toBe(2)

    const abc = Number("abc")
    expect(canReachStep(state, abc)).toBe(false)
    expect(resolveOnboardingStep(state, abc)).toBe(2)
  })

  it("new user can only reach step 1", () => {
    const state = baseState()
    expect(canReachStep(state, 1)).toBe(true)
    expect(canReachStep(state, 2)).toBe(false)
    expect(canReachStep(state, 4)).toBe(false)
    expect(resolveOnboardingStep(state)).toBe(1)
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

  it("step 2 complete allows step 3 but not step 4", () => {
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
