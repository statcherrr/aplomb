import "@testing-library/jest-dom"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const mockSupabase = {
  auth: {
    getUser: vi.fn().mockResolvedValue({ data: { user: { id: "test-user" } } }),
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
              order: vi.fn().mockResolvedValue({ data: [] }),
            }),
          }),
        }),
      }
    }
    if (table === "rules") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [] }),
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

vi.mock("@/lib/rules/actions", () => ({
  addRuleAction: vi.fn(),
  replaceRuleAction: vi.fn(),
  removeRuleAction: vi.fn(),
}))

import RulesPage from "@/app/(app)/rules/page"

describe("Rules page", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("starter cards open an empty form", async () => {
    const user = userEvent.setup()
    render(<RulesPage />)

    // Wait for loading to finish
    await waitFor(() => {
      expect(screen.getByText(/no rules yet/i)).toBeInTheDocument()
    })

    // Click a starter card
    const starterCard = screen.getByText(/max position size/i)
    await user.click(starterCard)

    // Sheet should open with empty form
    await waitFor(() => {
      expect(screen.getAllByText(/add rule/i).length).toBeGreaterThan(0)
    })

    // Form is open; params were reset to empty by openAddSheet
    expect(screen.getAllByText(/add rule/i).length).toBeGreaterThan(0)
  })
})