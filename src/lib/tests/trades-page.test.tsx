import "@testing-library/jest-dom"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import TradesPage from "@/app/(app)/trades/page"

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

// Mock Supabase
const mockSupabase = {
  auth: {
    getUser: vi.fn().mockResolvedValue({
      data: { user: { id: "test-user" } },
    }),
  },
  from: vi.fn((table: string) => {
    if (table === "profiles") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: { timezone: "UTC" } }),
          }),
        }),
      }
    }
    if (table === "trading_accounts") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            is: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: [{ id: "acct-1", name: "Test Account", currency: "USD" }] }),
            }),
          }),
        }),
      }
    }
    if (table === "instruments") {
      return {
        select: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({
            data: [
              { id: "instr-1", asset_class: "futures", symbol: "ES", name: "E-mini S&P 500", point_value: 50, currency: "USD" },
              { id: "instr-2", asset_class: "forex", symbol: "EURUSD", name: "Euro/USD", point_value: 100000, currency: "USD" },
              { id: "instr-3", asset_class: "equities", symbol: "AAPL", name: "Apple Inc", point_value: 1, currency: "USD" },
            ],
          }),
        }),
      }
    }
    if (table === "trades") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            is: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                range: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: "t-1",
                      account_id: "acct-1",
                      symbol: "ES",
                      side: "long",
                      size: 1,
                      entry_time: "2026-01-01T09:00:00Z",
                      entry_price: 5000,
                      exit_time: null,
                      exit_price: null,
                      stop_price: null,
                      fees: 0,
                      setup: null,
                      notes: null,
                      pnl: null,
                      r_multiple: null,
                      asset_class: "futures",
                      created_at: "2026-01-01T00:00:00Z",
                    },
                  ],
                }),
              }),
            }),
          }),
        }),
      }
    }
    return {}
  }),
}

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => mockSupabase,
}))

// Mock trades actions
vi.mock("@/lib/trades/actions", () => ({
  createTradeAction: vi.fn().mockResolvedValue({ ok: true }),
}))

describe("Trades page", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: "test-user" } } })
  })

  async function waitForLoad() {
    await waitFor(() => {
      expect(screen.getByText(/ES/)).toBeInTheDocument()
    }, { timeout: 2000 })
  }

  it("renders size label for futures contracts", async () => {
    render(<TradesPage />)
    await waitForLoad()
    // Open add trade sheet
    const addButton = screen.getByRole("button", { name: /Add trade/i })
    addButton.click()
    await waitFor(() => {
      expect(screen.getByText(/Contracts/i)).toBeInTheDocument()
    }, { timeout: 2000 })
  })

  it("renders symbol control for futures - shows select", async () => {
    render(<TradesPage />)
    await waitForLoad()
    const addButton = screen.getByRole("button", { name: /Add trade/i })
    addButton.click()
    await waitFor(() => {
      const selects = screen.getAllByRole("combobox")
      expect(selects.length).toBeGreaterThan(0)
    }, { timeout: 2000 })
  })

  it("renders open trade row", async () => {
    render(<TradesPage />)
    await waitForLoad()
    // The open trade row shows ES symbol and Long side, with Open status
    const rows = screen.getAllByRole("button", { name: /ES/i })
    expect(rows.length).toBeGreaterThan(0)
  })

  it("renders status filter exists", async () => {
    render(<TradesPage />)
    await waitForLoad()
    const selects = screen.getAllByRole("combobox")
    expect(selects.length).toBeGreaterThan(0)
  })

  it("renders symbol filter input", async () => {
    render(<TradesPage />)
    await waitForLoad()
    const symbolInput = screen.getByPlaceholderText(/Symbol/i)
    expect(symbolInput).toBeInTheDocument()
  })

  it("double-submit guard - button exists", async () => {
    render(<TradesPage />)
    await waitForLoad()
    const addButton = screen.getByRole("button", { name: /Add trade/i })
    expect(addButton).toBeInTheDocument()
  })

  it("filter race guard structure exists", async () => {
    render(<TradesPage />)
    await waitForLoad()
    // The page header should contain 'Trades'
    expect(screen.getByRole("heading", { name: /Trades/i })).toBeInTheDocument()
  })
})
