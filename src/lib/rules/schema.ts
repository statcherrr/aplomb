import { z } from "zod"

/** Rule type enum, mirroring the SQL rule_type. */
export type RuleType = 
  | "max_position_size"
  | "max_risk_per_trade"
  | "daily_loss_limit"
  | "max_trades_per_day"
  | "trading_window"
  | "stop_required"
  | "cooldown_after_losses"
  | "no_adding_to_losers"

/** Labels for UI display, keeping sentence case without advice language. */
export const RULE_TYPE_LABELS: Record<RuleType, string> = {
  "max_position_size": "Max position size",
  "max_risk_per_trade": "Max risk per trade",
  "daily_loss_limit": "Daily loss limit",
  "max_trades_per_day": "Max trades per day",
  "trading_window": "Trading window",
  "stop_required": "Stop required",
  "cooldown_after_losses": "Cooldown after losses",
  "no_adding_to_losers": "No adding to losers",
}

/** Zod discriminated union: one schema per rule type, matching the SQL validate_rule_parameters exactly. */
const maxPositionSizeSchema = z.object({
  max_size: z.number({ error: "Enter a maximum size." }).int().positive().max(1_000_000_000),
  unit: z.enum(["contracts", "lots", "shares"], { error: "Enter a unit." }),
})

const maxRiskPerTradeSchema = z.object({
  mode: z.enum(["amount", "percent"], { error: "Enter a mode." }),
  value: z.number({ error: "Enter a value." }).positive(),
}).refine((data) => {
  if (data.mode === "percent" && data.value > 100) {
    return false
  }
  return true
}, {
  message: "percent value must be <= 100",
})

const dailyLossLimitSchema = z.object({
  mode: z.enum(["amount", "percent"], { error: "Enter a mode." }),
  value: z.number({ error: "Enter a value." }).positive(),
}).refine((data) => {
  if (data.mode === "percent" && data.value > 100) {
    return false
  }
  return true
}, {
  message: "percent value must be <= 100",
})

const maxTradesPerDaySchema = z.object({
  max_trades: z.number({ error: "Enter the number of trades." }).int().min(1).max(1000),
})

const tradingWindowSchema = z.object({
  start: z.string({ error: "Enter start and end times." }).regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "HH:MM format"),
  end: z.string({ error: "Enter start and end times." }).regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "HH:MM format"),
  timezone: z.string({ error: "Enter a timezone." }),
  days: z.array(z.number().int().min(1).max(7)).refine((arr) => {
    if (arr.length === 0) return false
    // Check uniqueness
    if (arr.length !== Array.from(new Set(arr)).length) return false
    // All values 1..7 already constrained by min/max
    return true
  }, "days must be a non-empty unique array of integers 1..7"),
})

const stopRequiredSchema = z.object({})

const cooldownAfterLossesSchema = z.object({
  consecutive_losses: z.number({ error: "Enter a number of consecutive losses." }).int().min(2).max(20),
  cooldown_minutes: z.number({ error: "Enter cooldown minutes." }).int().min(1).max(1440),
})

const noAddingToLosersSchema = z.object({})

/** Discriminated union type: exactly one type field selects the correct sub-schema. */
export const ruleParametersSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("max_position_size"), parameters: maxPositionSizeSchema }),
  z.object({ type: z.literal("max_risk_per_trade"), parameters: maxRiskPerTradeSchema }),
  z.object({ type: z.literal("daily_loss_limit"), parameters: dailyLossLimitSchema }),
  z.object({ type: z.literal("max_trades_per_day"), parameters: maxTradesPerDaySchema }),
  z.object({ type: z.literal("trading_window"), parameters: tradingWindowSchema }),
  z.object({ type: z.literal("stop_required"), parameters: stopRequiredSchema }),
  z.object({ type: z.literal("cooldown_after_losses"), parameters: cooldownAfterLossesSchema }),
  z.object({ type: z.literal("no_adding_to_losers"), parameters: noAddingToLosersSchema }),
])

/** Infer the input type for the discriminated union (type + parameters). */
export type RuleParametersInput = z.infer<typeof ruleParametersSchema>

/** Parse rule parameters from a raw object, validating against the discriminated union.
 *  Returns the parsed parameters or throws/zods the error.
 */
export function parseRuleParameters(type: RuleType, input: unknown): RuleParametersInput {
  return ruleParametersSchema.parse({ type, parameters: input })
}

/** Export the individual schemas for use in form validation. */
export {
  maxPositionSizeSchema,
  maxRiskPerTradeSchema,
  dailyLossLimitSchema,
  maxTradesPerDaySchema,
  tradingWindowSchema,
  stopRequiredSchema,
  cooldownAfterLossesSchema,
  noAddingToLosersSchema,
}