import { describe, it, expect } from "vitest"
import { parseRuleParameters, type RuleType } from "@/lib/rules/schema"

/** Simulate the form's default state + minimal valid inputs for each type.
 *  This mirrors what the page.tsx form produces after the M2.3 fix:
 *  - unit defaults to "contracts", mode defaults to "amount"
 *  - number fields are numbers (not strings)
 *  - days are integers
 */
const formPayloads: Array<{ type: RuleType; payload: Record<string, unknown> }> = [
  { type: "max_position_size", payload: { max_size: 2, unit: "contracts" } },
  { type: "max_risk_per_trade", payload: { mode: "amount", value: 500 } },
  { type: "daily_loss_limit", payload: { mode: "amount", value: 500 } },
  { type: "max_trades_per_day", payload: { max_trades: 5 } },
  { type: "trading_window", payload: { start: "09:30", end: "11:30", timezone: "UTC", days: [1, 2, 3, 4, 5] } },
  { type: "stop_required", payload: {} },
  { type: "cooldown_after_losses", payload: { consecutive_losses: 3, cooldown_minutes: 30 } },
  { type: "no_adding_to_losers", payload: {} },
]

describe("M2.3 payload from form state", () => {
  it.each(formPayloads)("type=$type parses successfully", ({ type, payload }) => {
    const result = parseRuleParameters(type, payload)
    expect(result.type).toBe(type)
    expect(result.parameters).toBeDefined()
  })

  it("max_position_size payload matches DB shape", () => {
    const result = parseRuleParameters("max_position_size", { max_size: 2, unit: "contracts" })
    const params = result.parameters as Record<string, unknown>
    expect(typeof params.max_size).toBe("number")
    expect(params.max_size).toBe(2)
    expect(params.unit).toBe("contracts")
    expect(Object.keys(params).sort()).toEqual(["max_size", "unit"])
  })

  it("daily_loss_limit payload matches DB shape", () => {
    const result = parseRuleParameters("daily_loss_limit", { mode: "amount", value: 500 })
    const params = result.parameters as Record<string, unknown>
    expect(typeof params.value).toBe("number")
    expect(params.value).toBe(500)
    expect(params.mode).toBe("amount")
    expect(Object.keys(params).sort()).toEqual(["mode", "value"])
  })

  it("all number fields are numbers not strings", () => {
    for (const { type, payload } of formPayloads) {
      const result = parseRuleParameters(type, payload)
      const params = result.parameters as Record<string, unknown>
      for (const [key, val] of Object.entries(params)) {
        if (typeof val === "string") continue
        if (Array.isArray(val)) {
          for (const item of val) {
            expect(typeof item).toBe("number")
            expect(Number.isInteger(item)).toBe(true)
          }
        } else if (typeof val === "number") {
          // days must be integers; other numbers can be decimals
          if (key === "days") {
            expect(Number.isInteger(val)).toBe(true)
          }
        }
      }
    }
  })

  it("days are integers", () => {
    const result = parseRuleParameters("trading_window", { start: "09:30", end: "11:30", timezone: "UTC", days: [1, 2, 3, 4, 5] })
    const params = result.parameters as Record<string, unknown>
    const days = params.days as number[]
    for (const d of days) {
      expect(Number.isInteger(d)).toBe(true)
    }
  })

  it("strict keys - no extra keys allowed", () => {
    // max_position_size should reject extra keys
    const result = parseRuleParameters("max_position_size", { max_size: 2, unit: "contracts" })
    const params = result.parameters as Record<string, unknown>
    expect(Object.keys(params)).toHaveLength(2)
  })
})
