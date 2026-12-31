import { z } from "zod"

export type AssetClass = "futures" | "forex" | "equities"
export type Side = "long" | "short"

export const ASSET_CLASSES: Array<{ value: AssetClass; label: string }> = [
  { value: "futures", label: "Futures" },
  { value: "forex", label: "Forex" },
  { value: "equities", label: "Equities" },
]

export const SIDES: Array<{ value: Side; label: string }> = [
  { value: "long", label: "Long" },
  { value: "short", label: "Short" },
]

export const tradeSchema = z
  .object({
    asset_class: z.enum(["futures", "forex", "equities"], { error: "Select an asset class." }),
    symbol: z
      .string({ error: "Enter a symbol." })
      .trim()
      .min(1, "Enter a symbol.")
      .max(15, "Symbol is too long.")
      .regex(/^[A-Za-z0-9][A-Za-z0-9.\-]*$/, "Symbol is invalid."),
    side: z.enum(["long", "short"], { error: "Select a side." }),
    size: z.number({ error: "Enter a size." }).positive("Size must be greater than zero.").max(1_000_000_000_000),
    entry_time: z.string({ error: "Enter an entry time." }).min(1, "Enter an entry time."),
    entry_price: z.number({ error: "Enter an entry price." }).positive("Entry price must be greater than zero.").max(1_000_000_000_000),
    exit_time: z.string().nullable().optional(),
    exit_price: z.number().positive("Exit price must be greater than zero.").max(1_000_000_000_000).nullable().optional(),
    stop_price: z.number().positive("Stop price must be greater than zero.").max(1_000_000_000_000).nullable().optional(),
    fees: z.number().min(0, "Fees cannot be negative.").max(1_000_000_000_000).optional(),
    setup: z.string().max(100, "Setup is too long.").optional().nullable(),
    notes: z.string().max(5000, "Notes are too long.").optional().nullable(),
    external_id: z.string().max(200, "External ID is too long.").optional().nullable(),
  })
  .strict()
  .refine(
    (d) => (d.exit_time == null) === (d.exit_price == null),
    { message: "Exit time and exit price must be given together.", path: ["exit_time"] },
  )
  .refine(
    (d) => {
      if (d.exit_time && d.entry_time) {
        return new Date(d.exit_time) >= new Date(d.entry_time)
      }
      return true
    },
    { message: "Exit time is before entry time.", path: ["exit_time"] },
  )
  .refine(
    (d) => {
      if (d.asset_class === "futures" && !Number.isInteger(d.size)) return false
      return true
    },
    { message: "Futures size must be whole contracts.", path: ["size"] },
  )

export type TradeInput = z.infer<typeof tradeSchema>

export const TRADE_ALLOWED_KEYS = [
  "asset_class",
  "symbol",
  "side",
  "size",
  "entry_time",
  "entry_price",
  "exit_time",
  "exit_price",
  "stop_price",
  "fees",
  "setup",
  "notes",
  "external_id",
] as const

export function isAllowedTradeKey(key: string): boolean {
  return (TRADE_ALLOWED_KEYS as readonly string[]).includes(key)
}

export function sizeLabelFor(assetClass: AssetClass | string): string {
  if (assetClass === "futures") return "Contracts"
  if (assetClass === "forex") return "Lots"
  return "Shares"
}
