import "@testing-library/jest-dom"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const mockRule = {
  id: "rule-1",
  account_id: "acct-1",
  rule_key: "rule-key-1",
  type: "max_position_size",
  parameters: { max_size: 10, unit: "contracts" },
  active: false,
  version: 3,
  effective_from: "2026-01-01T00:00:00Z",
  effective_to: null,
  created_at: "2026-01-01T00:00:00Z",
}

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
              order: vi.fn().mockResolvedValue({ data: [{ id: "acct-1", name: "Test", currency: "USD" }] }),
            }),
          }),
        }),
      }
    }
    if (table === "rules") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [mockRule] }),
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

const replaceRuleAction = vi.fn().mockResolvedValue({ ok: true, data: mockRule })
vi.mock("@/lib/rules/actions", () => ({
  addRuleAction: vi.fn(),
  replaceRuleAction: (...args: unknown[]) => replaceRuleAction(...args),
  removeRuleAction: vi.fn().mockResolvedValue({ ok: true }),
}))

import RulesPage from "@/app/(app)/rules/page"

describe("Rules page - edit paused rule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    replaceRuleAction.mockResolvedValue({ ok: true, data: mockRule })
  })

  it("editing a paused rule sends p_active=false", async () => {
    const user = userEvent.setup()
    render(<RulesPage />)

    await waitFor(() => {
      expect(screen.getByText(/version 3/i)).toBeInTheDocument()
    })

    // Click Edit button
    const editButton = screen.getByRole("button", { name: /Edit/i })
    await user.click(editButton)

    await waitFor(() => {
      expect(screen.getByText(/edit rule/i)).toBeInTheDocument()
    })

    // Save without changes
    const saveButton = screen.getByRole("button", { name: /save rule/i })
    await user.click(saveButton)

    await waitFor(() => {
      expect(replaceRuleAction).toHaveBeenCalledTimes(1)
    })

    expect(replaceRuleAction).toHaveBeenCalledWith(
      "rule-key-1",
      3,
      { max_size: 10, unit: "contracts" },
      false,
    )
  })
})