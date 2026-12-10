import type { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import type { OnboardingState } from "./gating"

export type SupabaseClient = Awaited<ReturnType<typeof createClient>>

export type DbProfile = {
  id: string
  email: string
  trader_type: string | null
  markets: string[] | null
  experience: string | null
  timezone: string
  onboarding_step: number
  onboarding_completed_at: string | null
}

export type DbTradingAccount = {
  id: string
  name: string
  type: string
  starting_balance: number | string
  currency: string
}

export type LoadedOnboarding = {
  state: OnboardingState
  profile: DbProfile
  account: DbTradingAccount | null
  voice: string | null
}

export async function getOnboardingState(
  supabase: SupabaseClient,
  userId: string,
): Promise<OnboardingState | null> {
  const [profileResult, accountResult, settingsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("trader_type, markets, onboarding_step, onboarding_completed_at")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("trading_accounts")
      .select("id")
      .eq("user_id", userId)
      .is("archived_at", null)
      .limit(1)
      .maybeSingle(),
    supabase.from("settings").select("voice").eq("user_id", userId).maybeSingle(),
  ])

  if (profileResult.error || !profileResult.data) return null

  return {
    profile: {
      trader_type: profileResult.data.trader_type,
      markets: profileResult.data.markets,
      onboarding_step: profileResult.data.onboarding_step,
      onboarding_completed_at: profileResult.data.onboarding_completed_at,
    },
    hasAccount: Boolean(accountResult.data),
    voice: settingsResult.data?.voice ?? null,
  }
}

export async function loadOnboarding(supabase: SupabaseClient, userId: string): Promise<LoadedOnboarding | null> {
  const [profileResult, accountResult, settingsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, trader_type, markets, experience, timezone, onboarding_step, onboarding_completed_at")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("trading_accounts")
      .select("id, name, type, starting_balance, currency")
      .eq("user_id", userId)
      .is("archived_at", null)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase.from("settings").select("voice").eq("user_id", userId).maybeSingle(),
  ])

  if (profileResult.error || !profileResult.data) return null

  const profile = profileResult.data as DbProfile
  const account = (accountResult.data as DbTradingAccount | null) ?? null
  const voice = settingsResult.data?.voice ?? null

  return {
    state: {
      profile: {
        trader_type: profile.trader_type,
        markets: profile.markets,
        onboarding_step: profile.onboarding_step,
        onboarding_completed_at: profile.onboarding_completed_at,
      },
      hasAccount: Boolean(account),
      voice,
    },
    profile,
    account,
    voice,
  }
}

export function requireOnboardingUser(user: { id: string } | null): string {
  if (!user) redirect("/login")
  return user!.id
}
