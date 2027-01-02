import "@testing-library/jest-dom"
import { describe, it, expect, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { readFileSync } from "fs"
import ImportPage from "@/app/(app)/trades/import/page"

vi.mock("next/navigation", () => {
  const router = { push: vi.fn() }
  const params = new URLSearchParams()
  return { useRouter: () => router, useSearchParams: () => params }
})

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (table: string) => {
      const rows: Record<string, unknown> = {
        profiles: { timezone: "UTC" },
        trading_accounts: [{ id: "a1", name: "Main", currency: "USD" }],
        instruments: ["ES", "NQ", "MES", "MNQ"].map((symbol) => ({ id: symbol, asset_class: "futures", symbol, point_value: 20, currency: "USD" })),
        trades: [{ external_id: "SIM-TS-3001" }],
      }
      const b: Record<string, unknown> = {}
      for (const m of ["select", "eq", "is", "not", "order", "maybeSingle"]) b[m] = () => b
      b.then = (ok: (r: unknown) => unknown) => Promise.resolve({ data: rows[table], error: null }).then(ok)
      return b
    },
  }),
}))

describe("Import page", () => {
  it("previews a file, flags a saved trade, and drops the preview when inputs change", async () => {
    const user = userEvent.setup()
    render(<ImportPage />)
    const csv = readFileSync("src/lib/tests/fixtures/import/SAMPLE_TopstepX_Trade_History.csv", "utf8")
    await user.upload(await screen.findByLabelText("CSV file"), new File([csv], "t.csv", { type: "text/csv" }))
    await user.click(await screen.findByRole("button", { name: "Preview" }))
    expect(screen.getByText("Error: Time zone is required.")).toBeInTheDocument()
    await user.click(screen.getByRole("combobox", { name: "Time zone" }))
    await user.click(await screen.findByRole("option", { name: "America/Port-au-Prince" }))
    await user.click(screen.getByRole("button", { name: "Preview" }))
    expect(await screen.findByText("Duplicate: 1")).toBeInTheDocument()
    expect(screen.getByText("Total: 6")).toBeInTheDocument()
    await user.click(screen.getByRole("combobox", { name: "Time zone" }))
    await user.click(await screen.findByRole("option", { name: "UTC" }))
    expect(screen.queryByText("Total: 6")).not.toBeInTheDocument()
  }, 30000)
})
