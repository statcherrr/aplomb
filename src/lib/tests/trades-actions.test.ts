import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}))

import { createClient } from "@/lib/supabase/server"
import { createTradeAction } from "@/lib/trades/actions"

interface MockSupabase {
  auth: { getUser: ReturnType<typeof vi.fn> }
  from: ReturnType<typeof vi.fn>
  rpc: ReturnType<typeof vi.fn>
}

describe("createTradeAction", () => {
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

  it("unknown key returns fieldErrors", async () => {
    const result = await createTradeAction("acct-1", { asset_class: "futures", symbol: "ES", side: "long", size: 1, entry_time: "2026-01-01T00:00:00+00:00", entry_price: 5, foo: "bar" })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe("Check the trade values and try again.")
      expect(result.fieldErrors?._form).toBe("Unexpected field.")
    }
  })

  it("empty required field returns fieldErrors keyed by name", async () => {
    const result = await createTradeAction("acct-1", {})
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe("Check the trade values and try again.")
      expect(result.fieldErrors?.asset_class).toBeDefined()
    }
  })

  it("valid input calls rpc create_trade", async () => {
    mockSupabase.rpc.mockResolvedValue({ data: { id: "t1", account_id: "acct-1" }, error: null })
    const result = await createTradeAction("acct-1", {
      asset_class: "futures",
      symbol: "ES",
      side: "long",
      size: 2,
      entry_time: "2026-01-01T00:00:00+00:00",
      entry_price: 5000,
    })
    expect(result.ok).toBe(true)
    expect(mockSupabase.rpc).toHaveBeenCalledWith("create_trade", expect.objectContaining({ p_account_id: "acct-1" }))
  })

  it("rpc error maps to message", async () => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: "TR002", message: "unknown instrument" } })
    const result = await createTradeAction("acct-1", {
      asset_class: "futures",
      symbol: "ES",
      side: "long",
      size: 2,
      entry_time: "2026-01-01T00:00:00+00:00",
      entry_price: 5000,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe("Unknown instrument.")
  })

  it("ZodError yields fieldErrors", async () => {
    const result = await createTradeAction("acct-1", {
      asset_class: "futures",
      symbol: "ES",
      side: "long",
      size: 1.5,
      entry_time: "2026-01-01T00:00:00+00:00",
      entry_price: 5000,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.fieldErrors?.size).toBeDefined()
    }
  })

  it("fees defaults to 0 in payload", async () => {
    mockSupabase.rpc.mockResolvedValue({ data: { id: "t1" }, error: null })
    await createTradeAction("acct-1", {
      asset_class: "futures",
      symbol: "ES",
      side: "long",
      size: 2,
      entry_time: "2026-01-01T00:00:00+00:00",
      entry_price: 5000,
    })
    const call = mockSupabase.rpc.mock.calls[0][1] as { p_trade: Record<string, unknown> }
    expect(call.p_trade.fees).toBe(0)
  })
})
