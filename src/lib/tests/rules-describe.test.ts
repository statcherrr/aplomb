import { describe, it, expect } from "vitest"
import { describeRule } from "@/lib/rules/describe"

/** Minimal rule UI shape for describeRule tests. */
type RuleUI = {
  type: string
  parameters: unknown
  version: number
  active: boolean
  effective_from: string
  effective_to: string | null
}

const makeRule = (overrides: Partial<RuleUI> = {}): RuleUI => ({
  type: "max_position_size",
  parameters: { max_size: 10, unit: "contracts" },
  version: 1,
  active: true,
  effective_from: "2024-01-01T00:00:00Z",
  effective_to: null,
  ...overrides,
})

describe("describeRule - plain English, sentence case, no advice language", () => {
  it("max_position_size", () => {
    const rule: RuleUI = makeRule({
      type: "max_position_size",
      parameters: { max_size: 2, unit: "contracts" },
    })
    const result = describeRule(rule)
    expect(result).toBe("Max position size: 2 contracts")
  })

  it("max_position_size with paused marker", () => {
    const rule: RuleUI = makeRule({
      type: "max_position_size",
      parameters: { max_size: 2, unit: "contracts" },
      active: false,
    })
    const result = describeRule(rule)
    expect(result).toBe("Max position size: 2 contracts (Paused)")
  })

  it("daily_loss_limit with percent mode and currency", () => {
    const rule: RuleUI = makeRule({
      type: "daily_loss_limit",
      parameters: { mode: "percent", value: 5 },
    })
    const result = describeRule(rule, { currency: "USD" })
    expect(result).toBe("Daily loss limit: 5% of USD")
  })

  it("daily_loss_limit with percent mode no currency", () => {
    const rule: RuleUI = makeRule({
      type: "daily_loss_limit",
      parameters: { mode: "percent", value: 5 },
    })
    const result = describeRule(rule)
    expect(result).toContain("Daily loss limit: 5% of account balance")
  })

  it("max_risk_per_trade with amount mode and currency", () => {
    const rule: RuleUI = makeRule({
      type: "max_risk_per_trade",
      parameters: { mode: "amount", value: 200 },
    })
    const result = describeRule(rule, { currency: "EUR" })
    expect(result).toBe("Max risk per trade: 200 EUR")
  })

  it("max_trades_per_day", () => {
    const rule: RuleUI = makeRule({
      type: "max_trades_per_day",
      parameters: { max_trades: 5 },
    })
    const result = describeRule(rule)
    expect(result).toBe("Max trades per day: 5")
  })

  it("trading_window with timezone and days", () => {
    const rule: RuleUI = makeRule({
      type: "trading_window",
      parameters: {
        start: "09:30",
        end: "11:30",
        timezone: "America/New_York",
        days: [1, 2, 3, 4, 5],
      },
    })
    const result = describeRule(rule)
    expect(result).toContain("Trading window: 09:30 to 11:30, America/New_York")
    expect(result).toContain("Mon to Fri")
  })

  it("trading_window overnight window", () => {
    const rule: RuleUI = makeRule({
      type: "trading_window",
      parameters: {
        start: "22:00",
        end: "06:00",
        timezone: "UTC",
        days: [1, 2, 3],
      },
    })
    const result = describeRule(rule)
    expect(result).toContain("Trading window: 22:00 to 06:00, UTC")
    expect(result).toContain("Mon to Tue to Wed")
  })

  it("stop_required", () => {
    const rule: RuleUI = makeRule({
      type: "stop_required",
      parameters: {},
    })
    const result = describeRule(rule)
    expect(result).toBe("Stop required on every trade")
  })

  it("stop_required paused", () => {
    const rule: RuleUI = makeRule({
      type: "stop_required",
      parameters: {},
      active: false,
    })
    const result = describeRule(rule)
    expect(result).toBe("Stop required on every trade (Paused)")
  })

  it("cooldown_after_losses", () => {
    const rule: RuleUI = makeRule({
      type: "cooldown_after_losses",
      parameters: { consecutive_losses: 3, cooldown_minutes: 30 },
    })
    const result = describeRule(rule)
    expect(result).toBe("Cooldown: 30 minutes after 3 consecutive losses")
  })

  it("cooldown_after_losses paused", () => {
    const rule: RuleUI = makeRule({
      type: "cooldown_after_losses",
      parameters: { consecutive_losses: 3, cooldown_minutes: 30 },
      active: false,
    })
    const result = describeRule(rule)
    expect(result).toBe("Cooldown: 30 minutes after 3 consecutive losses (Paused)")
  })

  it("no_adding_to_losers", () => {
    const rule: RuleUI = makeRule({
      type: "no_adding_to_losers",
      parameters: {},
    })
    const result = describeRule(rule)
    expect(result).toBe("No adding to losers")
  })

  it("no_adding_to_losers paused", () => {
    const rule: RuleUI = makeRule({
      type: "no_adding_to_losers",
      parameters: {},
      active: false,
    })
    const result = describeRule(rule)
    expect(result).toBe("No adding to losers (Paused)")
  })
})