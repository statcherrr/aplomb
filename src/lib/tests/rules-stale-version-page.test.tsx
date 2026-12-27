import "@testing-library/jest-dom"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

let rulesData: Array<Record<string, unknown>> = []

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
              order: vi.fn().mockResolvedValue({ data: [{ id: "acct-1", name: "Main", currency: "USD" }] }),
            }),
          }),
        }),
      }
    }
    if (table === "rules") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: rulesData }),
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

const replaceRuleAction = vi.fn()
vi.mock("@/lib/rules/actions", () => ({
  addRuleAction: vi.fn(),
  replaceRuleAction: (...args: unknown[]) => replaceRuleAction(...args),
  removeRuleAction: vi.fn(),
}))

import RulesPage from "@/app/(app)/rules/page"

describe("rules stale version page", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rulesData = [
      {
        id: "rule-1",
        account_id: "acct-1",
        rule_key: "rk-1",
        type: "max_position_size",
        parameters: { max_size: 10, unit: "contracts" },
        active: true,
        version: 1,
        effective_from: new Date().toISOString(),
        effective_to: null,
        created_at: new Date().toISOString(),
      },
    ]
    replaceRuleAction.mockResolvedValue({
      ok: false,
      error: "This rule was changed or removed in another tab or device. Reload to see the latest version.",
      fieldErrors: {},
    })
  })

  it("shows v1, sends expected_version 1, shows conflict and Reload, keeps v1 until Reload", async () => {
    const user = userEvent.setup()
    render(<RulesPage />)

    await waitFor(() => {
      expect(screen.getByText(/version 1/i)).toBeInTheDocument()
    })

    // Toggle active (uses rendered version 1)
    const sw = screen.getByRole("switch")
    await user.click(sw)

    await waitFor(() => {
      expect(replaceRuleAction).toHaveBeenCalledWith(
        "rk-1",
        1,
        { max_size: 10, unit: "contracts" },
        false,
      )
    })

    await waitFor(() => {
      expect(screen.getByText(/changed or removed in another tab/i)).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /reload/i })).toBeInTheDocument()
    })

    // Version stays v1
    expect(screen.getByText(/version 1/i)).toBeInTheDocument()

    // Reload updates to v2
    rulesData = [
      {
        ...rulesData[0],
        version: 2,
      },
    ]
    await user.click(screen.getByRole("button", { name: /reload/i }))

    await waitFor(() => {
      expect(screen.getByText(/version 2/i)).toBeInTheDocument()
    })
  })
})
