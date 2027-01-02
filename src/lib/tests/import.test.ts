import { describe, it, expect } from "vitest"
import { readFileSync } from "fs"
import { parseCsvText, suggestMappings, processImport, getMissingRequired, hasDuplicateMapping, checkFileLimits, timeHasOffset } from "@/lib/import"

const instruments = ([
  ["futures", "NQ", 20], ["futures", "MNQ", 2], ["futures", "ES", 50], ["futures", "MES", 5],
  ["forex", "EURUSD", 100000], ["forex", "GBPUSD", 100000],
] as const).map(([asset_class, symbol, point_value], i) => ({ id: String(i), asset_class, symbol, point_value, currency: "USD" }))

const file = (name: string) => readFileSync(`src/lib/tests/fixtures/import/SAMPLE_${name}.csv`, "utf8")
function run(name: string, existing: { external_id: string | null }[] = [], currency = "USD") {
  const text = file(name)
  const mapping = suggestMappings(parseCsvText(text).headers)
  return processImport(text, mapping, "America/Chicago", currency, instruments, existing)
}
const differing = (r: ReturnType<typeof run>) => r.rows.filter((x) => x.pnlDiffers).map((x) => x.rowIndex)

describe("broker fixtures", () => {
  it.each([
    ["Tradovate_Trades", [1]],
    ["NinjaTrader_Executions", [3]],
    ["TopstepX_Trade_History", []],
  ])("%s: 6 ready", (name, differs) => {
    const r = run(name)
    expect(r.summary).toMatchObject({ total: 6, ready: 6 })
    expect(differing(r)).toEqual(differs)
  })

  it("reduces futures contracts to their root", () => {
    const symbols = run("NinjaTrader_Executions").rows.map((x) => x.trade?.symbol)
    expect([...new Set(symbols)].sort()).toEqual(["ES", "MNQ", "NQ"])
  })

  it("does not treat MT5's Entry or Time column as the entry time", () => {
    const mapping = suggestMappings(parseCsvText(file("MT5_Deals")).headers)
    expect(mapping.Entry).toBeNull()
    expect(mapping.Time).toBeNull()
    expect(getMissingRequired(mapping)).toEqual(["entry_time"])
    expect(run("MT5_Deals").summary.ready).toBe(0)
  })

  it("lists crypto rows as unsupported", () => {
    expect(run("Generic_Crypto_Trade_History").summary).toMatchObject({ total: 6, unsupported: 6 })
  })

  it("marks trades already in the account as duplicates", () => {
    const ids = run("TopstepX_Trade_History").rows.map((x) => ({ external_id: x.trade!.external_id as string }))
    expect(run("TopstepX_Trade_History", ids).summary).toMatchObject({ duplicate: 6, ready: 0 })
  })

  it("rejects instruments in another currency than the account", () => {
    expect(run("TopstepX_Trade_History", [], "EUR").summary.unsupported).toBe(6)
  })
})

describe("rows without an ID", () => {
  const csv = "Symbol,Side,Size,Entry Time,Entry Price\nES,Buy,1,2026-03-08 09:00:00,5000\n"
  const mapping = suggestMappings(parseCsvText(csv).headers)
  const preview = (text: string, existing: { external_id: string }[] = []) =>
    processImport(text, mapping, "America/New_York", "USD", instruments, existing)

  it("match on their hash, in the file and in the account", () => {
    const first = preview(csv)
    expect(first.summary.ready).toBe(1)
    expect(preview(csv, [{ external_id: first.rows[0].hash! }]).summary.duplicate).toBe(1)
    expect(preview(csv + "ES,Buy,1,2026-03-08 09:00:00,5000\n").summary).toMatchObject({ ready: 1, duplicate: 1 })
  })

  it("rejects a local time skipped by DST", () => {
    expect(preview(csv.replace("09:00:00", "02:30:00")).rows[0].status).toBe("Error")
  })
})

describe("limits and mapping", () => {
  it("checks type and size", () => {
    expect(checkFileLimits({ name: "a.xlsx", size: 10 })).toMatch(/csv/)
    expect(checkFileLimits({ name: "a.csv", size: 3 * 1024 * 1024 })).toMatch(/large/)
    expect(checkFileLimits({ name: "a.csv", size: 0 })).toMatch(/empty/)
  })

  it("catches one field mapped twice", () => {
    expect(hasDuplicateMapping({ a: "symbol", b: "symbol" })).toBe(true)
  })

  it("knows which times carry an offset", () => {
    expect(timeHasOffset("2026-01-05T14:30:00Z")).toBe(true)
    expect(timeHasOffset("2026-01-05 14:30:00-05:00")).toBe(true)
    expect(timeHasOffset("2026-01-05 14:30:00")).toBe(false)
    expect(timeHasOffset("2026-01-05")).toBe(false)
  })
})
