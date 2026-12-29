import "@testing-library/jest-dom"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import TradesPage from "@/app/(app)/trades/page"
import { createTradeAction } from "@/lib/trades/actions"

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() }
  const params = new URLSearchParams()
  return { useRouter: () => router, useSearchParams: () => params }
})
vi.mock("@/lib/trades/actions", () => ({ createTradeAction: vi.fn() }))

type Call = [string, ...unknown[]]
type Result = { data: unknown; error?: unknown }

const db = vi.hoisted(() => ({
  queries: [] as Call[][],
  respond: null as unknown as (calls: Call[]) => Promise<Result>,
}))

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (table: string) => {
      const calls: Call[] = []
      const rows: Record<string, unknown> = {
        profiles: { timezone: "UTC" },
        trading_accounts: [{ id: "acct-1", name: "Main", currency: "USD" }],
        instruments: [
          { id: "1", asset_class: "futures", symbol: "ES", name: "E-mini S&P 500" },
          { id: "2", asset_class: "forex", symbol: "EURUSD", name: "Euro / US Dollar" },
        ],
      }
      const builder: Record<string, unknown> = {}
      for (const m of ["select", "eq", "is", "not", "ilike", "gte", "lte", "order", "range", "maybeSingle"]) {
        builder[m] = (...args: unknown[]) => {
          calls.push([m, ...args])
          return builder
        }
      }
      builder.then = (ok: (r: Result) => unknown, fail: (e: unknown) => unknown) => {
        if (table !== "trades") return Promise.resolve({ data: rows[table] }).then(ok, fail)
        db.queries.push(calls)
        return db.respond(calls).then(ok, fail)
      }
      return builder
    },
  }),
}))

const trade = (over: Record<string, unknown> = {}) => ({
  id: "t1", account_id: "acct-1", asset_class: "futures", symbol: "ES", side: "long", size: 2,
  entry_time: "2026-01-05T14:30:00Z", entry_price: 5000, exit_time: null, exit_price: null,
  stop_price: null, fees: 0, pnl: null, r_multiple: null, setup: null, notes: null,
  created_at: "2026-01-05T15:00:00Z", ...over,
})

const lastQuery = () => db.queries[db.queries.length - 1]
const box = (name: string) => screen.getByRole("combobox", { name })

async function renderPage(rows: unknown[] = [trade()]) {
  db.respond = async () => ({ data: rows })
  const user = userEvent.setup()
  render(<TradesPage />)
  await screen.findByLabelText("Filter symbol")
  return user
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: string, option: RegExp) {
  await user.click(box(name))
  await user.click(await screen.findByRole("option", { name: option }))
}

beforeEach(() => {
  db.queries.length = 0
  vi.mocked(createTradeAction).mockReset()
})

describe("Add trade form", () => {
  it.each([
    [/futures/i, "Contracts", "combobox"],
    [/forex/i, "Lots", "combobox"],
    [/equities/i, "Shares", "textbox"],
  ])("%s shows its size label and symbol control", async (option, label, role) => {
    const user = await renderPage()
    await user.click(screen.getByRole("button", { name: "Add trade" }))
    await pick(user, "Asset class", option)
    expect(screen.getByLabelText(`Size (${label})`)).toBeInTheDocument()
    expect(screen.getByRole(role, { name: "Symbol" })).toBeInTheDocument()
  })

  it("saves once on a double click", async () => {
    vi.mocked(createTradeAction).mockReturnValue(new Promise(() => {}))
    const user = await renderPage()
    await user.click(screen.getByRole("button", { name: "Add trade" }))
    await pick(user, "Symbol", /^ES/)
    fireEvent.change(screen.getByLabelText("Size (Contracts)"), { target: { value: "2" } })
    fireEvent.change(screen.getByLabelText("Entry time"), { target: { value: "2026-01-05T14:30" } })
    fireEvent.change(screen.getByLabelText("Entry price"), { target: { value: "5000" } })
    const save = screen.getByRole("button", { name: "Save trade" })
    act(() => {
      save.click()
      save.click()
    })
    expect(createTradeAction).toHaveBeenCalledTimes(1)
  })
})

describe("Trade list", () => {
  it("shows Open for an open trade and the database P&L for a closed one", async () => {
    await renderPage([
      trade(),
      trade({ id: "t2", symbol: "NQ", exit_time: "2026-01-05T15:00:00Z", exit_price: 5010, pnl: 990, r_multiple: 1.98 }),
    ])
    const open = await screen.findByRole("button", { name: /ES/ })
    const closed = screen.getByRole("button", { name: /NQ/ })
    expect(open).toHaveTextContent("Open")
    expect(closed).not.toHaveTextContent("Open")
    expect(closed).toHaveTextContent("+990")
    expect(closed).toHaveTextContent("1.98")
  })

  it("distinguishes no trades from no matches, and clears filters", async () => {
    const user = await renderPage([])
    expect(await screen.findByText("No trades yet.")).toBeInTheDocument()
    await user.type(screen.getByLabelText("Filter symbol"), "ZZ")
    expect(screen.getByText("No matches.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Clear filters" }))
    expect(await screen.findByText("No trades yet.")).toBeInTheDocument()
  })
})

describe("Filters", () => {
  it.each([
    ["Filter side", /short/i, ["eq", "side", "short"]],
    ["Filter asset class", /forex/i, ["eq", "asset_class", "forex"]],
    ["Filter status", /^open$/i, ["is", "exit_time", null]],
    ["Filter status", /closed/i, ["not", "exit_time", "is", null]],
  ])("%s %s sends one query", async (name, option, expected) => {
    const user = await renderPage()
    await waitFor(() => expect(db.queries).toHaveLength(1))
    await pick(user, name, option)
    await waitFor(() => expect(db.queries).toHaveLength(2))
    await new Promise((r) => setTimeout(r, 400))
    expect(db.queries).toHaveLength(2)
    expect(lastQuery()).toContainEqual(expected)
  })

  it.each([
    ["Filter symbol", "es", ["ilike", "symbol", "es"]],
    ["From date", "2026-01-05", ["gte", "entry_time", expect.stringMatching(/^2026-01-05T00:00:00/)]],
    ["To date", "2026-01-05", ["lte", "entry_time", expect.stringMatching(/^2026-01-05T23:59:59/)]],
  ])("%s filters in the query", async (label, value, expected) => {
    await renderPage()
    await waitFor(() => expect(db.queries).toHaveLength(1))
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
    await waitFor(() => expect(db.queries).toHaveLength(2))
    expect(lastQuery()).toContainEqual(expected)
  })

  it("ignores an older response that arrives after a newer one", async () => {
    const user = await renderPage()
    await screen.findByRole("button", { name: /ES/ })
    const pending: ((r: Result) => void)[] = []
    db.respond = () => new Promise((resolve) => pending.push(resolve))
    await pick(user, "Filter side", /long/i)
    await waitFor(() => expect(pending).toHaveLength(1))
    await pick(user, "Filter side", /short/i)
    await waitFor(() => expect(pending).toHaveLength(2))
    await act(async () => pending[1]({ data: [trade({ id: "new", symbol: "NEWER" })] }))
    await act(async () => pending[0]({ data: [trade({ id: "old", symbol: "OLDER" })] }))
    expect(screen.getByRole("button", { name: /NEWER/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /OLDER/ })).not.toBeInTheDocument()
  })
})
