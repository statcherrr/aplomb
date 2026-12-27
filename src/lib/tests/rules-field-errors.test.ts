import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}))

import { createClient } from "@/lib/supabase/server"
import { addRuleAction } from "@/lib/rules/actions"

interface MockSupabase {
  auth: { getUser: ReturnType<typeof vi.fn> }
  from: ReturnType<typeof vi.fn>
  rpc: ReturnType<typeof vi.fn>
}

describe("rule field errors", () => {
  let mockSupabase: MockSupabase

  beforeEach(() => {
    vi.clearAllMocks()
    mockSupabase = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "test-user" } } }) },
      from: vi.fn(),
      rpc: vi.fn(),
    }
    ;(createClient as unknown as { mockResolvedValue: (v: MockSupabase) => void }).mockResolvedValue(mockSupabase)
  })

  it("empty required field returns specific fieldErrors key and message", async () => {
    const result = await addRuleAction("acct-1", "max_position_size", {})
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe("Check the rule values and try again.")
      expect(result.fieldErrors?.max_size).toBe("Enter a maximum size.")
    }
  })

  it("valid minimal input passes", async () => {
    mockSupabase.rpc.mockResolvedValue({ data: { id: "r1", version: 1 }, error: null })
    const result = await addRuleAction("acct-1", "max_position_size", { max_size: 2, unit: "contracts" })
    expect(result.ok).toBe(true)
  })

  it("ZodError yields Check the rule values message", async () => {
    const result = await addRuleAction("acct-1", "max_position_size", { max_size: "abc" as unknown as number, unit: "contracts" })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe("Check the rule values and try again.")
    }
  })
})
