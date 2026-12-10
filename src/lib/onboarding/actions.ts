"use server"

import { createClient } from "@/lib/supabase/server"
import {
  onboardingStep1Schema,
  onboardingStep2Schema,
  onboardingStep3Schema,
  onboardingStep4Schema,
  fieldErrors,
  type ActionState,
} from "@/lib/auth/validation"
import { redirect } from "next/navigation"
import { getOnboardingState, type DbProfile } from "./data"
import { canReachStep } from "./gating"
import { upsertOnboardingAccount } from "./account"

async function requireUser() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  return { supabase, user: data.user }
}

function fail(message: string, errors: Record<string, string> = {}): ActionState {
  return { success: false, error: message, fieldErrors: errors }
}

async function assertCanReach(step: number): Promise<typeof requireUser extends never ? never : Awaited<ReturnType<typeof requireUser>>> {
  const ctx = await requireUser()
  if (!ctx.user) redirect("/login")
  const state = await getOnboardingState(ctx.supabase, ctx.user!.id)
  if (!state) redirect("/onboarding")
  if (!canReachStep(state!, step)) redirect("/onboarding")
  return ctx
}

export async function saveStep1Action(_state: ActionState | null, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await assertCanReach(1)
  if (!user) return fail("Update failed.")
  const traderType = formData.get("traderType")
  const markets = formData.getAll("markets").filter((v): v is string => typeof v === "string")
  const parsed = onboardingStep1Schema.safeParse({ traderType, markets })
  if (!parsed.success) return fail("Check the highlighted fields.", fieldErrors(parsed.error))

  const { error } = await supabase
    .from("profiles")
    .update({
      trader_type: parsed.data.traderType,
      markets: parsed.data.markets,
      onboarding_step: 2,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id)
  if (error) return fail("Update failed.")
  redirect("/onboarding?step=2")
}

export async function saveStep2Action(_state: ActionState | null, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await assertCanReach(2)
  if (!user) return fail("Update failed.")

  const name = formData.get("accountName")
  const type = formData.get("accountType")
  const balanceRaw = formData.get("startingBalance")
  const currency = formData.get("currency")
  const experience = formData.get("experience")

  const parsed = onboardingStep2Schema.safeParse({
    accountName: name,
    accountType: type,
    startingBalance: balanceRaw,
    currency,
    experience,
  })
  if (!parsed.success) return fail("Check the highlighted fields.", fieldErrors(parsed.error))

  // Experience lives on profiles; account fields live on trading_accounts.
  // Idempotent: updates the existing active account instead of duplicating.
  const { error: acctError } = await upsertOnboardingAccount(supabase, {
    user_id: user.id,
    name: parsed.data.accountName,
    type: parsed.data.accountType,
    starting_balance: parsed.data.startingBalance,
    currency: parsed.data.currency,
  })
  if (acctError) return fail("Update failed.")

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ experience: parsed.data.experience, onboarding_step: 3, updated_at: new Date().toISOString() })
    .eq("id", user.id)
  if (profileError) return fail("Update failed.")

  redirect("/onboarding?step=3")
}

export async function saveStep3Action(_state: ActionState | null, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await assertCanReach(3)
  if (!user) return fail("Update failed.")
  const parsed = onboardingStep3Schema.safeParse({ voice: formData.get("voice") })
  if (!parsed.success) return fail("Check the highlighted fields.", fieldErrors(parsed.error))

  const { error: settingsError } = await supabase
    .from("settings")
    .update({ voice: parsed.data.voice, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)
  if (settingsError) return fail("Update failed.")

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ onboarding_step: 4, updated_at: new Date().toISOString() })
    .eq("id", user.id)
  if (profileError) return fail("Update failed.")

  redirect("/onboarding?step=4")
}

export async function saveStep4Action(_state: ActionState | null, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await assertCanReach(4)
  if (!user) return fail("Update failed.")

  const disclaimer = formData.get("disclaimerAccepted")
  const parsed = onboardingStep4Schema.safeParse({
    disclaimerAccepted: disclaimer === "true" || disclaimer === "on",
    timezone: formData.get("timezone"),
  })
  if (!parsed.success) return fail("Check the highlighted fields.", fieldErrors(parsed.error))

  const { error } = await supabase
    .from("profiles")
    .update({
      timezone: parsed.data.timezone,
      onboarding_completed_at: new Date().toISOString(),
      onboarding_step: 4,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id)
  if (error) return fail("Update failed.")

  redirect("/rules")
}

export type { DbProfile }
