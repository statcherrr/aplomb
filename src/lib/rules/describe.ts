/** Return a plain-English description of a rule, for UI display.
 *  Never uses advice wording; sentence case, no emojis, no hype.
 *  Accepts { currency: string } for rules that reference currency amounts/percentages.
 */
export function describeRule(
  rule: {
    type: string
    parameters: unknown
    version: number
    active: boolean
    effective_from: string
    effective_to: string | null
  },
  { currency }: { currency?: string } = {},
): string {
  const params = rule.parameters as {
    max_size?: number
    unit?: "contracts" | "lots" | "shares"
    mode?: "amount" | "percent"
    value?: number
    max_trades?: number
    start?: string
    end?: string
    timezone?: string
    days?: number[]
    consecutive_losses?: number
    cooldown_minutes?: number
  }

  const type = rule.type as string
  const active = rule.active

  const pausedMarker = !active ? " (Paused)" : ""

  switch (type) {
    case "max_position_size": {
      const size = params.max_size ?? 0
      const unit = params.unit ?? "contracts"
      return `Max position size: ${size} ${unit}${pausedMarker}`
    }

    case "max_risk_per_trade": {
      const mode = params.mode ?? "amount"
      const value = params.value ?? 0
      if (mode === "percent") {
        const label = currency
          ? `${value}% of ${currency}`
          : `${value}% of account balance`
        return `Daily loss limit: ${label}${pausedMarker}`
      } else {
        const label = currency ? `${value} ${currency}` : `${value} (amount)`
        return `Max risk per trade: ${label}${pausedMarker}`
      }
    }

    case "daily_loss_limit": {
      const mode = params.mode ?? "amount"
      const value = params.value ?? 0
      if (mode === "percent") {
        const label = currency
          ? `${value}% of ${currency}`
          : `${value}% of account balance`
        return `Daily loss limit: ${label}${pausedMarker}`
      } else {
        const label = currency ? `${value} ${currency}` : `${value} (amount)`
        return `Daily loss limit: ${label}${pausedMarker}`
      }
    }

    case "max_trades_per_day": {
      const maxTrades = params.max_trades ?? 0
      return `Max trades per day: ${maxTrades}${pausedMarker}`
    }

    case "trading_window": {
      const start = params.start ?? "00:00"
      const end = params.end ?? "23:59"
      const tz = params.timezone ?? "UTC"
      const dayNames = [
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat",
        "Sun",
      ]
      const selectedDays = (params.days ?? []).filter((d) => d >= 1 && d <= 7).map((d) => dayNames[d - 1])
      const daysDisplay =
        selectedDays.length === 5 &&
        selectedDays[0] === "Mon" &&
        selectedDays[4] === "Fri"
          ? "Mon to Fri"
          : selectedDays.join(" to ")
      return `Trading window: ${start} to ${end}, ${tz}, ${daysDisplay}${pausedMarker}`
    }

    case "stop_required": {
      return `Stop required on every trade${pausedMarker}`
    }

    case "cooldown_after_losses": {
      const consecutiveLosses = params.consecutive_losses ?? 0
      const cooldownMinutes = params.cooldown_minutes ?? 0
      return `Cooldown: ${cooldownMinutes} minutes after ${consecutiveLosses} consecutive losses${pausedMarker}`
    }

    case "no_adding_to_losers": {
      return `No adding to losers${pausedMarker}`
    }

    default:
      return "Rule"
  }
}