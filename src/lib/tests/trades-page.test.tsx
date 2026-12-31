import "@testing-library/jest-dom"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import TradesPage from "@/app/(app)/trades/page"
import { createTradeAction, updateTradeAction, deleteTradeAction, restoreTradeAction } from "@/lib/trades/actions"

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() }
  const params = new URLSearchParams()
  return { useRouter: () => router, useSearchParams: () => params }
})
vi.mock("@/lib/trades/actions", () => ({
  createTradeAction: vi.fn(),
  updateTradeAction: vi.fn(),
  deleteTradeAction: vi.fn(),
  restoreTradeAction: vi.fn(),
}))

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
  for (const a of [createTradeAction, updateTradeAction, deleteTradeAction, restoreTradeAction]) vi.mocked(a).mockReset()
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

describe("Edit, delete, restore", () => {
  const closed = (over: Record<string, unknown> = {}) =>
    trade({
      revision: 3, external_id: "broker-9", entry_time: "2026-01-05T14:30:17+00:00",
      exit_time: "2026-01-05T15:00:42+00:00", exit_price: 5010, stop_price: 4990, pnl: 1000, r_multiple: 1,
      setup: "Open drive", deleted_at: null, ...over,
    })
  const ok = { ok: true as const, data: closed() as never }
  const fail = (error: string) => ({ ok: false as const, error, fieldErrors: {} })
  const stale = "This trade changed elsewhere. Reload it and try again."

  async function openDrawer(row = closed()) {
    const user = await renderPage([row])
    await user.click(await screen.findByRole("button", { name: /ES/ }))
    return user
  }

  it("sends the whole trade with its revision, external id and untouched times", async () => {
    vi.mocked(updateTradeAction).mockResolvedValue(ok)
    const user = await openDrawer()
    await user.click(screen.getByRole("button", { name: "Edit" }))
    fireEvent.change(screen.getByLabelText("Exit price"), { target: { value: "5020" } })
    fireEvent.change(screen.getByLabelText("Setup"), { target: { value: "" } })
    await user.click(screen.getByRole("button", { name: "Save trade" }))
    expect(updateTradeAction).toHaveBeenCalledWith("t1", 3, {
      asset_class: "futures", symbol: "ES", side: "long", size: 2,
      entry_time: "2026-01-05T14:30:17+00:00", entry_price: 5000,
      exit_time: "2026-01-05T15:00:42+00:00", exit_price: 5020,
      stop_price: 4990, fees: 0, external_id: "broker-9",
    })
    expect(createTradeAction).not.toHaveBeenCalled()
  })

  it("asks before deleting, and cancel sends nothing", async () => {
    vi.mocked(deleteTradeAction).mockResolvedValue(ok)
    const user = await openDrawer()
    await user.click(screen.getByRole("button", { name: "Delete trade" }))
    expect(screen.getByText(/restore it later/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(deleteTradeAction).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "Delete trade" }))
    await user.click(await screen.findByRole("button", { name: "Delete" }))
    expect(deleteTradeAction).toHaveBeenCalledWith("t1", 3)
  })

  it("lists deleted trades and restores one", async () => {
    vi.mocked(restoreTradeAction).mockResolvedValue(ok)
    const user = await renderPage([closed({ deleted_at: "2026-01-06T00:00:00Z" })])
    await user.click(screen.getByRole("checkbox", { name: "Show deleted" }))
    await waitFor(() => expect(lastQuery()).toContainEqual(["not", "deleted_at", "is", null]))
    await user.click(await screen.findByRole("button", { name: /ES/ }))
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Restore" }))
    expect(restoreTradeAction).toHaveBeenCalledWith("t1", 3)
  })

  it("shows a stale delete inside the drawer with Reload", async () => {
    vi.mocked(deleteTradeAction).mockResolvedValue(fail(stale))
    const user = await openDrawer()
    await user.click(screen.getByRole("button", { name: "Delete trade" }))
    await user.click(await screen.findByRole("button", { name: "Delete" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(stale)
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument()
  })

  it("shows a stale edit in the form, and Reload refills it", async () => {
    vi.mocked(updateTradeAction).mockResolvedValue(fail(stale))
    const user = await openDrawer()
    await user.click(screen.getByRole("button", { name: "Edit" }))
    await user.click(screen.getByRole("button", { name: "Save trade" }))
    expect(await screen.findByText(new RegExp(stale))).toBeInTheDocument()
    // The single-row reload returns an object, the list reload an array.
    db.respond = async (calls) => {
      const fresh = closed({ revision: 4, exit_price: 5033 })
      return { data: calls.some(([m]) => m === "maybeSingle") ? fresh : [fresh] }
    }
    await user.click(screen.getByRole("button", { name: "Reload" }))
    await waitFor(() => expect(screen.getByLabelText("Exit price")).toHaveValue(5033))
  })

  it("says so beside Save when the request itself fails", async () => {
    vi.mocked(updateTradeAction).mockRejectedValue(new Error("network"))
    const user = await openDrawer()
    await user.click(screen.getByRole("button", { name: "Edit" }))
    const save = screen.getByRole("button", { name: "Save trade" })
    await user.click(save)
    const alert = await screen.findByText(/Something went wrong/, { selector: "#trade-form-error" })
    expect(screen.getByLabelText("Notes").compareDocumentPosition(alert)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(alert.compareDocumentPosition(save)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it.each(["save", "delete", "restore"])("%s sends once on a double click", async (kind) => {
    const never = new Promise<never>(() => {})
    const action = { save: updateTradeAction, delete: deleteTradeAction, restore: restoreTradeAction }[kind]!
    vi.mocked(action).mockReturnValue(never)
    const user = await openDrawer(closed(kind === "restore" ? { deleted_at: "2026-01-06T00:00:00Z" } : {}))
    if (kind === "save") await user.click(screen.getByRole("button", { name: "Edit" }))
    if (kind === "delete") await user.click(screen.getByRole("button", { name: "Delete trade" }))
    const button = await screen.findByRole("button", { name: { save: "Save trade", delete: "Delete", restore: "Restore" }[kind]! })
    act(() => {
      button.click()
      button.click()
    })
    expect(action).toHaveBeenCalledTimes(1)
  })
})
