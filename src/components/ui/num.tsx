import * as React from "react"

export interface NumProps {
  value: number | string
  sign?: boolean
  color?: "up" | "down"
  className?: string
}

export function Num({ value, sign = false, color, className }: NumProps) {
  const num = typeof value === "number" ? value : parseFloat(String(value))
  const isPositive = !isNaN(num) && num >= 0
  const display = typeof value === "number" ? value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(value)
  const signPrefix = sign ? (isPositive ? "+" : "") : null
  const colorClass = color === "up" ? "text-pnl-up" : color === "down" ? "text-pnl-down" : ""

  return (
    <span className={["font-geist-mono", "tabular-nums", colorClass, className].filter(Boolean).join(" ")}>
      {signPrefix}{display}
    </span>
  )
}