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
  active: true,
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

vi.mock("@/lib/rules/actions", () => ({
  addRuleAction: vi.fn(),
  replaceRuleAction: vi.fn(),
  removeRuleAction: vi.fn().mockResolvedValue({ ok: true }),
}))

import RulesPage from "@/app/(app)/rules/page"

describe("Rules page - remove dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("clicking Remove opens the dialog; Cancel does not call remove_rule; Confirm calls it once with the expected version", async () => {
    const user = userEvent.setup()
    render(<RulesPage />)

    await waitFor(() => {
      expect(screen.getByText(/version 3/i)).toBeInTheDocument()
    })

    const { removeRuleAction } = await import("@/lib/rules/actions")

    // Click Remove button
    const removeButton = screen.getByRole("button", { name: /Remove/i })
    await user.click(removeButton)

    // Dialog should be open
    await waitFor(() => {
      expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    })
    expect(screen.getByText(/remove this rule/i)).toBeInTheDocument()
    expect(screen.getByText(/past trades stay judged under it/i)).toBeInTheDocument()

    // Click Cancel
    const cancelButton = screen.getByRole("button", { name: /Cancel/i })
    await user.click(cancelButton)

    // remove_rule should not have been called
    expect(removeRuleAction).not.toHaveBeenCalled()

    // Click Remove again to open dialog
    await user.click(removeButton)

    await waitFor(() => {
      expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    })

    // Click Confirm (Remove button in dialog)
    const confirmButton = screen.getAllByRole("button", { name: /Remove/i }).find((b) => b.getAttribute('data-slot') === 'alert-dialog-action')!
    await user.click(confirmButton)

    // remove_rule should have been called once with expected version
    expect(removeRuleAction).toHaveBeenCalledTimes(1)
    expect(removeRuleAction).toHaveBeenCalledWith("rule-key-1", 3)
  })
})