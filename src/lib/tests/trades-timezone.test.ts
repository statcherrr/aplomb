import { describe, it, expect } from "vitest"
import { localToIso, isValidTimeZone, assertLocalTimeExists, localDateTimeToIso } from "@/lib/trades/timezone"

describe("localToIso - basic", () => {
  it("UTC no offset", () => {
    const r = localToIso("2026-01-15T10:30:00", "UTC")
    expect(r).toBe("2026-01-15T10:30:00+00:00")
  })
  it("America/New_York standard (EST)", () => {
    const r = localToIso("2026-01-15T10:30:00", "America/New_York")
    expect(r).toBe("2026-01-15T10:30:00-05:00")
  })
  it("America/New_York daylight (EDT)", () => {
    const r = localToIso("2026-07-15T10:30:00", "America/New_York")
    expect(r).toBe("2026-07-15T10:30:00-04:00")
  })
  it("half-hour zone (Asia/Kolkata)", () => {
    const r = localToIso("2026-01-15T10:30:00", "Asia/Kolkata")
    expect(r).toBe("2026-01-15T10:30:00+05:30")
  })
  it("throws on invalid local string", () => {
    expect(() => localToIso("not a date", "UTC")).toThrow()
  })
  it("throws on nonexistent local time", () => {
    // Spring forward in US: 2026-03-08 02:30 does not exist in America/New_York
    expect(() => localToIso("2026-03-08T02:30:00", "America/New_York")).toThrow()
  })
  it("aliases work", () => {
    expect(localDateTimeToIso("2026-01-15T10:30:00", "UTC")).toBe(localToIso("2026-01-15T10:30:00", "UTC"))
  })
})

describe("localToIso - DST transitions", () => {
  it("repeated local time (fall back) uses first occurrence", () => {
    // 2026-11-01 01:30 occurs twice in America/New_York (EDT then EST).
    // First occurrence is EDT (-04:00).
    const r = localToIso("2026-11-01T01:30:00", "America/New_York")
    expect(r).toBe("2026-11-01T01:30:00-04:00")
  })
})

describe("isValidTimeZone", () => {
  it("valid", () => expect(isValidTimeZone("UTC")).toBe(true))
  it("invalid", () => expect(isValidTimeZone("Foo/Bar")).toBe(false))
})

describe("assertLocalTimeExists", () => {
  it("does not throw for valid", () => expect(() => assertLocalTimeExists("2026-01-15T10:30:00", "UTC")).not.toThrow())
  it("throws for nonexistent", () => expect(() => assertLocalTimeExists("2026-03-08T02:30:00", "America/New_York")).toThrow())
})
