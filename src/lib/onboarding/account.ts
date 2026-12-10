import type { SupabaseClient } from "./data"

type AccountPayload = {
  user_id: string
  name: string
  type: "live" | "demo" | "prop"
  starting_balance: number
  currency: string
}

/**
 * Idempotent save for onboarding step 2.
 * If an active trading_accounts row already exists for the user, it is
 * updated in place so re-saving step 2 never creates a duplicate.
 */
export async function upsertOnboardingAccount(supabase: SupabaseClient, payload: AccountPayload) {
  const { data: existing, error: selectError } = await supabase
    .from("trading_accounts")
    .select("id")
    .eq("user_id", payload.user_id)
    .is("archived_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()

  if (selectError) return { error: selectError }

  if (existing?.id) {
    const { error } = await supabase
      .from("trading_accounts")
      .update(payload)
      .eq("id", existing.id)
      .eq("user_id", payload.user_id)
    return { error }
  }

  const { error } = await supabase.from("trading_accounts").insert(payload)
  return { error }
}
