import { describe, it, expect, vi } from "vitest"
import { upsertOnboardingAccount } from "../onboarding/account"
import type { SupabaseClient } from "../onboarding/data"

type Row = { id: string; user_id: string; name: string }

function makeMockSupabase(existing: Row | null) {
  const updateEq = vi.fn().mockResolvedValue({ error: null })
  const update = vi.fn(() => ({
    eq: vi.fn(() => ({ eq: updateEq })),
  }))
  const insert = vi.fn().mockResolvedValue({ error: null })

  const selectChain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: existing, error: null }),
  }

  const from = vi.fn(() => ({
    select: () => selectChain,
    update,
    insert,
  }))

  const supabase = { from } as unknown as SupabaseClient

  return { supabase, update, insert }
}

const payload = {
  user_id: "00000000-0000-0000-0000-000000000001",
  name: "Main",
  type: "live" as const,
  starting_balance: 1000,
  currency: "USD",
}

describe("onboarding step 2 account save is idempotent", () => {
  it("updates the existing account instead of inserting a second row", async () => {
    const { supabase, update, insert } = makeMockSupabase({
      id: "acct-1",
      user_id: payload.user_id,
      name: "Old name",
    })

    const { error } = await upsertOnboardingAccount(supabase, payload)

    expect(error).toBeNull()
    expect(update).toHaveBeenCalledTimes(1)
    expect(insert).not.toHaveBeenCalled()
  })

  it("inserts when no active account exists", async () => {
    const { supabase, update, insert } = makeMockSupabase(null)

    const { error } = await upsertOnboardingAccount(supabase, payload)

    expect(error).toBeNull()
    expect(insert).toHaveBeenCalledTimes(1)
    expect(update).not.toHaveBeenCalled()
  })
})
