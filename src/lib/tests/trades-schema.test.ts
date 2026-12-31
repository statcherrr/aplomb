import { describe, it, expect } from "vitest"
import { tradeSchema, sizeLabelFor, ASSET_CLASSES, SIDES, TRADE_ALLOWED_KEYS, isAllowedTradeKey } from "@/lib/trades/schema"

describe("tradeSchema - valid inputs", () => {
  it("accepts a minimal valid trade", () => {
    const result = tradeSchema.safeParse({
      asset_class: "futures",
      symbol: "ES",
      side: "long",
      size: 2,
      entry_time: "2026-11-20T09:41:00+00:00",
      entry_price: 5000,
    })
    expect(result.success).toBe(true)
  })

  it("accepts an open trade (no exit)", () => {
    const result = tradeSchema.safeParse({
      asset_class: "forex",
      symbol: "EURUSD",
      side: "short",
      size: 1.5,
      entry_time: "2026-11-20T09:41:00+00:00",
      entry_price: 1.1,
    })
    expect(result.success).toBe(true)
  })

  it("accepts a closed trade with exit time and price", () => {
    const result = tradeSchema.safeParse({
      asset_class: "equities",
      symbol: "AAPL",
      side: "long",
      size: 10,
      entry_time: "2026-11-20T09:41:00+00:00",
      entry_price: 150,
      exit_time: "2026-11-20T10:15:00+00:00",
      exit_price: 155,
    })
    expect(result.success).toBe(true)
  })

  it("accepts optional stop_price, fees, setup, notes", () => {
    const result = tradeSchema.safeParse({
      asset_class: "futures",
      symbol: "ES",
      side: "long",
      size: 2,
      entry_time: "2026-11-20T09:41:00+00:00",
      entry_price: 5000,
      stop_price: 4990,
      fees: 5,
      setup: "opening range",
      notes: "test note",
    })
    expect(result.success).toBe(true)
  })
})

describe("tradeSchema - required field messages", () => {
  it("missing asset_class", () => {
    const r = tradeSchema.safeParse({ symbol: "ES", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5 })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues.some((i) => i.message === "Select an asset class.")).toBe(true)
  })
  it("missing symbol", () => {
    const r = tradeSchema.safeParse({ asset_class: "futures", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5 })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues.some((i) => i.message === "Enter a symbol.")).toBe(true)
  })
  it("missing side", () => {
    const r = tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5 })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues.some((i) => i.message === "Select a side.")).toBe(true)
  })
  it("missing size", () => {
    const r = tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5 })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues.some((i) => i.message === "Enter a size.")).toBe(true)
  })
  it("missing entry_time", () => {
    const r = tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 1, entry_price: 5 })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues.some((i) => i.message === "Enter an entry time.")).toBe(true)
  })
  it("missing entry_price", () => {
    const r = tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00" })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues.some((i) => i.message === "Enter an entry price.")).toBe(true)
  })
})

describe("tradeSchema - invalid bounds", () => {
  it("size must be positive", () => {
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 0, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5 }).success).toBe(false)
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: -1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5 }).success).toBe(false)
  })
  it("entry_price must be positive", () => {
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 0 }).success).toBe(false)
  })
  it("futures size must be whole contracts", () => {
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 1.5, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5 }).success).toBe(false)
  })
  it("exit time and price must be given together", () => {
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5, exit_time: "2026-11-20T10:00:00+00:00" }).success).toBe(false)
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5, exit_price: 6 }).success).toBe(false)
  })
  it("exit time before entry time rejected", () => {
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 1, entry_time: "2026-11-20T10:00:00+00:00", entry_price: 5, exit_time: "2026-11-20T09:00:00+00:00", exit_price: 6 }).success).toBe(false)
  })
  it("fees cannot be negative", () => {
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5, fees: -1 }).success).toBe(false)
  })
  it("symbol invalid chars rejected", () => {
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "E S", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5 }).success).toBe(false)
  })
  it("unknown keys rejected (strict)", () => {
    expect(tradeSchema.safeParse({ asset_class: "futures", symbol: "ES", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5, foo: "bar" }).success).toBe(false)
  })
})

describe("sizeLabelFor", () => {
  it("futures -> Contracts", () => expect(sizeLabelFor("futures")).toBe("Contracts"))
  it("forex -> Lots", () => expect(sizeLabelFor("forex")).toBe("Lots"))
  it("equities -> Shares", () => expect(sizeLabelFor("equities")).toBe("Shares"))
})

describe("ASSET_CLASSES / SIDES", () => {
  it("has 3 asset classes", () => expect(ASSET_CLASSES).toHaveLength(3))
  it("has 2 sides", () => expect(SIDES).toHaveLength(2))
})

describe("TRADE_ALLOWED_KEYS / isAllowedTradeKey", () => {
  it("allows known keys", () => {
    expect(isAllowedTradeKey("asset_class")).toBe(true)
    expect(isAllowedTradeKey("entry_time")).toBe(true)
    expect(isAllowedTradeKey("notes")).toBe(true)
  })
  it("rejects unknown keys", () => {
    expect(isAllowedTradeKey("foo")).toBe(false)
    expect(isAllowedTradeKey("pnl")).toBe(false)
  })
  it("TRADE_ALLOWED_KEYS has 13 entries", () => expect(TRADE_ALLOWED_KEYS).toHaveLength(13))
})
