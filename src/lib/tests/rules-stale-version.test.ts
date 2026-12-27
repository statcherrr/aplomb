import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}))

import { createClient } from "@/lib/supabase/server"
import { replaceRuleAction, removeRuleAction } from "@/lib/rules/actions"

interface MockSupabase {
  auth: { getUser: ReturnType<typeof vi.fn> }
  from: ReturnType<typeof vi.fn>
  rpc: ReturnType<typeof vi.fn>
}

describe("M2.3 stale version handling", () => {
  let mockSupabase: MockSupabase

  beforeEach(() => {
    vi.clearAllMocks()
    mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: "test-user" } } }),
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            is: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { type: "max_position_size" },
                error: null,
              }),
            })),
          })),
        })),
      })),
      rpc: vi.fn(),
    } as MockSupabase
    ;(createClient as unknown as { mockResolvedValue: (v: MockSupabase) => void }).mockResolvedValue(mockSupabase)
  })

  it("replaceRuleAction passes client expected version to RPC when DB current version differs", async () => {
    // DB has version 2, but client sends expected version 1
    mockSupabase.rpc.mockResolvedValue({ data: { id: "rule-1", version: 2 }, error: null })

    const result = await replaceRuleAction("rule-key-1", 1, { max_size: 10, unit: "contracts" }, true)

    expect(mockSupabase.rpc).toHaveBeenCalledWith("replace_rule", {
      p_rule_key: "rule-key-1",
      p_expected_version: 1,
      p_parameters: { max_size: 10, unit: "contracts" },
      p_active: true,
    })
    expect(result.ok).toBe(true)
  })

  it("replaceRuleAction RPC receives client expected version even when DB version differs", async () => {
    // Simulate: DB current version is 2, client expected version is 1
    // The action should still pass 1 to the RPC (not re-fetch version)
    mockSupabase.rpc.mockResolvedValue({
      data: null,
      error: { code: "RL003", message: "stale_rule_version" },
    })

    const result = await replaceRuleAction("rule-key-1", 1, { max_size: 10, unit: "contracts" }, true)

    // RPC should have been called with client's expected version (1), not DB's (2)
    expect(mockSupabase.rpc).toHaveBeenCalledWith("replace_rule", expect.objectContaining({
      p_expected_version: 1,
    }))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("another tab")
    }
  })

  it("removeRuleAction passes client expected version to RPC", async () => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: null })

    const result = await removeRuleAction("rule-key-1", 3)

    expect(mockSupabase.rpc).toHaveBeenCalledWith("remove_rule", {
      p_rule_key: "rule-key-1",
      p_expected_version: 3,
    })
    expect(result.ok).toBe(true)
  })

  it("removeRuleAction RL003 produces stale message", async () => {
    mockSupabase.rpc.mockResolvedValue({
      data: null,
      error: { code: "RL003", message: "stale_rule_version" },
    })

    const result = await removeRuleAction("rule-key-1", 1)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain("another tab")
    }
  })

  it("RL003 error maps to changed in another tab message", async () => {
    mockSupabase.rpc.mockResolvedValue({
      data: null,
      error: { code: "RL003", message: "stale_rule_version" },
    })

    const result = await replaceRuleAction("rule-key-1", 1, { max_size: 10, unit: "contracts" }, true)

    if (!result.ok) {
      expect(result.error).toBe("This rule was changed or removed in another tab or device. Reload to see the latest version.")
    }
  })
})
