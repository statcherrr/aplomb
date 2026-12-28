import { describe, it, expect } from "vitest"
import { mapTradeError, mapZodIssuesToFieldErrors, mapTradeRpcError, TRADE_ERRORS } from "@/lib/trades/errors"
import { z } from "zod"
import { tradeSchema } from "@/lib/trades/schema"

describe("TRADE_ERRORS", () => {
  it("has expected codes", () => {
    expect(TRADE_ERRORS.TR001).toBeDefined()
    expect(TRADE_ERRORS.TR002).toBeDefined()
    expect(TRADE_ERRORS.TR004).toBeDefined()
    expect(TRADE_ERRORS.TR005).toBeDefined()
  })
})

describe("mapTradeError", () => {
  it("maps ZodError to TR001 message", () => {
    expect(mapTradeError(new z.ZodError([]))).toBe("Check the trade values and try again.")
  })
  it("maps known codes", () => {
    expect(mapTradeError("TR001")).toBe("Check the trade values and try again.")
    expect(mapTradeError("TR002")).toBe("Unknown instrument.")
    expect(mapTradeError("TR004")).toBe("That account or trade could not be found.")
    expect(mapTradeError("TR005")).toBe("Account currency does not match instrument.")
  })
  it("maps object with code", () => {
    expect(mapTradeError({ code: "TR002" })).toBe("Unknown instrument.")
  })
  it("extracts code from message", () => {
    expect(mapTradeError({ message: "error TR004 here" })).toBe("That account or trade could not be found.")
  })
  it("TR003/TR006 graceful", () => {
    expect(mapTradeError("TR003")).toBe("This trade was changed. Reload to see the latest version.")
    expect(mapTradeError("TR006")).toBe("This trade is in the wrong state.")
  })
  it("unknown code generic", () => {
    expect(mapTradeError("NOPE")).toBe("Something went wrong. Try again.")
  })
})

describe("mapZodIssuesToFieldErrors", () => {
  it("maps issues to field names", () => {
    const result = tradeSchema.safeParse({ asset_class: "futures", symbol: "", side: "long", size: 1, entry_time: "2026-11-20T09:41:00+00:00", entry_price: 5 })
    expect(result.success).toBe(false)
    if (!result.success) {
      const fe = mapZodIssuesToFieldErrors(result.error.issues)
      expect(fe.symbol).toBeDefined()
    }
  })
  it("empty path uses _form", () => {
    const fe = mapZodIssuesToFieldErrors([{ code: "custom", path: [], message: "boom" } as unknown as z.ZodIssue])
    expect(fe._form).toBe("boom")
  })
  it("first wins per field", () => {
    const issues = [
      { code: "custom", path: ["size"], message: "first" } as unknown as z.ZodIssue,
      { code: "custom", path: ["size"], message: "second" } as unknown as z.ZodIssue,
    ]
    const fe = mapZodIssuesToFieldErrors(issues)
    expect(fe.size).toBe("first")
  })
  it("fallback _form when empty", () => {
    const fe = mapZodIssuesToFieldErrors([])
    expect(fe._form).toBe("Check the trade values and try again.")
  })
})

describe("mapTradeRpcError", () => {
  it("returns message and code", () => {
    const r = mapTradeRpcError({ code: "TR002", message: "x" })
    expect(r.message).toBe("Unknown instrument.")
    expect(r.code).toBe("TR002")
  })
  it("extracts code from message", () => {
    const r = mapTradeRpcError({ message: "TR005 mismatch" })
    expect(r.message).toBe("Account currency does not match instrument.")
    expect(r.code).toBe("TR005")
  })
})
