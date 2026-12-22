import { describe, it, expect } from "vitest"
import { mapRuleError, RULE_ERRORS } from "@/lib/rules/errors"

describe("RULE_ERRORS", () => {
  it("has all expected error codes", () => {
    expect(RULE_ERRORS["RL001"]).toBeDefined()
    expect(RULE_ERRORS["RL002"]).toBeDefined()
    expect(RULE_ERRORS["RL003"]).toBeDefined()
    expect(RULE_ERRORS["RL004"]).toBeDefined()
  })

  it("maps RL003 correctly", () => {
    expect(RULE_ERRORS["RL003"]).toBe(
      "This rule was changed or removed in another tab or device. Reload to see the latest version.",
    )
  })

  it("maps RL002 correctly", () => {
    expect(RULE_ERRORS["RL002"]).toBe(
      "You already have a rule of this type. Edit it instead.",
    )
  })
})

describe("mapRuleError", () => {
  it("returns message for known codes", () => {
    expect(mapRuleError("RL001")).toBe(
      "Check the rule values and try again.",
    )
    expect(mapRuleError("RL002")).toBe(
      "You already have a rule of this type. Edit it instead.",
    )
    expect(mapRuleError("RL003")).toBe(
      "This rule was changed or removed in another tab or device. Reload to see the latest version.",
    )
    expect(mapRuleError("RL004")).toBe(
      "That rule or account could not be found.",
    )
  })

  it("returns generic message for unrecognized codes", () => {
    expect(mapRuleError("unknown_code")).toBe(
      "Something went wrong. Try again.",
    )
  })

  it("handles object error with code property", () => {
    expect(mapRuleError({ code: "RL001" })).toBe(
      "Check the rule values and try again.",
    )
    expect(mapRuleError({ code: "RL002" })).toBe(
      "You already have a rule of this type. Edit it instead.",
    )
    expect(mapRuleError({ code: "RL003" })).toBe(
      "This rule was changed or removed in another tab or device. Reload to see the latest version.",
    )
    expect(mapRuleError({ code: "RL004" })).toBe(
      "That rule or account could not be found.",
    )
  })
})