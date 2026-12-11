import { describe, it, expect } from "vitest"
import { sanitizeReturnPath } from "../return-path-sanitizer"

describe("return-path sanitizer", () => {
  it('"/dashboard" is allowed', () => {
    expect(sanitizeReturnPath("/dashboard")).toBe("/dashboard")
  })

  it('"/trades?x=1" is allowed', () => {
    expect(sanitizeReturnPath("/trades?x=1")).toBe("/trades?x=1")
  })

  it('"//evil.com" is rejected (protocol-relative)', () => {
    expect(sanitizeReturnPath("//evil.com")).toBe("/dashboard")
  })

  it('"https://evil.com" is rejected (external)', () => {
    expect(sanitizeReturnPath("https://evil.com")).toBe("/dashboard")
  })

  it('"/\\evil.com" is rejected (backslash)', () => {
    expect(sanitizeReturnPath("/\\evil.com")).toBe("/dashboard")
  })

  it('"javascript:alert(1)" is rejected (JS scheme)', () => {
    expect(sanitizeReturnPath("javascript:alert(1)")).toBe("/dashboard")
  })

  it('"" (empty) falls back to /dashboard', () => {
    expect(sanitizeReturnPath("")).toBe("/dashboard")
  })

  it("null falls back to /dashboard", () => {
    expect(sanitizeReturnPath(null as unknown as string)).toBe("/dashboard")
  })

  it("undefined falls back to /dashboard", () => {
    expect(sanitizeReturnPath(undefined as unknown as string)).toBe("/dashboard")
  })

  it('"dashboard" (no leading slash) is rejected', () => {
    expect(sanitizeReturnPath("dashboard")).toBe("/dashboard")
  })

  it('"/%2f%2fevil.com" is rejected (URL-encoded)', () => {
    expect(sanitizeReturnPath("/%2f%2fevil.com")).toBe("/dashboard")
  })

  it('default fallback is "/dashboard" for unknown paths', () => {
    // The sanitizer returns "/" for unsafe paths. The callers (form-actions)
    // default to "/dashboard" when the path param is empty/missing.
    // This test documents the contract: unsafe input -> "/"
    expect(sanitizeReturnPath("//evil.com")).toBe("/dashboard")
    expect(sanitizeReturnPath("https://evil.com")).toBe("/dashboard")
    // osascript-style: the actual fallback to /dashboard happens in callers
    // when sanitizeReturnPath receives empty/falsy input
    expect(sanitizeReturnPath("")).toBe("/dashboard")
  })
})