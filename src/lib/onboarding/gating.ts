/**
 * Pure onboarding step-gating logic.
 *
 * Step completion is derived from profile/settings/account data, not just
 * onboarding_step, so a crafted request cannot skip ahead.
 *   - Step 1 complete: trader_type is set AND markets has at least one entry.
 *   - Step 2 complete: at least one trading_accounts row exists for the user.
 *   - Step 3 complete: settings.voice is a valid offerable voice
 *     (professional/aggressive). True once the user has saved step 3.
 *   - Step 4 complete: onboarding_completed_at is set.
 */

export type OnboardingProfile = {
  trader_type: string | null
  markets: string[] | null
  onboarding_step: number
  onboarding_completed_at: string | null
}

export type OnboardingState = {
  profile: OnboardingProfile
  hasAccount: boolean
  voice: string | null
}

export function isStep1Complete(state: OnboardingState): boolean {
  return Boolean(state.profile.trader_type) && (state.profile.markets?.length ?? 0) >= 1
}

export function isStep2Complete(state: OnboardingState): boolean {
  return state.hasAccount
}

export function isStep3Complete(state: OnboardingState): boolean {
  // settings.voice defaults to 'professional' at signup, so a valid voice
  // alone does not prove step 3 was saved. The server only advances
  // onboarding_step to 4 after a validated step 3 save, so require both.
  return (
    (state.voice === "professional" || state.voice === "aggressive") &&
    state.profile.onboarding_step >= 4
  )
}

export function highestCompletedStep(state: OnboardingState): number {
  let step = 1
  if (isStep1Complete(state)) step = Math.max(step, 2)
  if (isStep2Complete(state)) step = Math.max(step, 3)
  if (isStep3Complete(state)) step = Math.max(step, 4)
  return step
}

/**
 * Returns the step a user may view, or the highest step they may reach.
 * A user cannot reach step N unless steps 1..N-1 complete.
 */
export function allowedStep(state: OnboardingState): number {
  if (state.profile.onboarding_completed_at) return 4
  // highestCompletedStep is the first incomplete step (or 4 when all done)
  return highestCompletedStep(state)
}

export function canReachStep(state: OnboardingState, requestedStep: number): boolean {
  if (requestedStep < 1 || requestedStep > 4) return false
  if (state.profile.onboarding_completed_at) return requestedStep <= 4
  return requestedStep <= allowedStep(state)
}

export function resolveOnboardingStep(state: OnboardingState, requestedStep?: number): number {
  if (state.profile.onboarding_completed_at) return 4
  const maxAllowed = allowedStep(state)
  const saved = state.profile.onboarding_step >= 1 && state.profile.onboarding_step <= 4
    ? state.profile.onboarding_step
    : 1
  if (requestedStep === undefined) {
    return Math.min(Math.max(saved, 1), maxAllowed)
  }
  if (!canReachStep(state, requestedStep)) {
    return maxAllowed
  }
  return requestedStep
}
