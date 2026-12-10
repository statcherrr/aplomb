import "@testing-library/jest-dom"
import { describe, it, expect, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AuthForm } from "../../components/auth/auth-form"
import { Step1Form } from "../../components/onboarding/step-forms"
import type { DbProfile } from "../onboarding/data"
import type { ActionState } from "../auth/validation"

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

const profile: DbProfile = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "user@example.com",
  trader_type: null,
  markets: [],
  experience: null,
  timezone: "UTC",
  onboarding_step: 1,
  onboarding_completed_at: null,
}

describe("Auth form component", () => {
  it("submit button is disabled while pending", async () => {
    const user = userEvent.setup()
    let resolveAction: ((value: ActionState) => void) | undefined
    const pendingAction = () =>
      new Promise<ActionState>((resolve) => {
        resolveAction = resolve
      })

    render(
      <AuthForm
        title="Log in"
        description="Log in to continue."
        submitLabel="Log in"
        action={pendingAction}
        redirectPath="/dashboard"
        footer={<span>Footer</span>}
      />,
    )

    const emailInput = screen.getByLabelText(/email/i)
    const passwordInput = screen.getByLabelText(/password/i)
    await user.type(emailInput, "user@example.com")
    await user.type(passwordInput, "password123")

    const submit = screen.getByRole("button", { name: /log in/i })
    await user.click(submit)

    await waitFor(() => expect(submit).toBeDisabled())
    resolveAction?.({ success: false, error: "Email or password is incorrect.", fieldErrors: {} })
  })

  it("field errors are announced with role alert and aria-describedby", async () => {
    const user = userEvent.setup()
    const failingAction = async (): Promise<ActionState> => ({
      success: false,
      error: "Email or password is incorrect.",
      fieldErrors: { email: "Enter a valid email address." },
    })

    render(
      <AuthForm
        title="Log in"
        description="Log in to continue."
        submitLabel="Log in"
        action={failingAction}
        redirectPath="/dashboard"
        footer={<span>Footer</span>}
      />,
    )

    const emailInput = screen.getByLabelText(/email/i)
    const passwordInput = screen.getByLabelText(/password/i)
    await user.type(emailInput, "not-an-email")
    await user.type(passwordInput, "password123")
    await user.click(screen.getByRole("button", { name: /log in/i }))

    expect(await screen.findByText(/enter a valid email address/i)).toHaveAttribute("role", "alert")
    expect(emailInput).toHaveAttribute("aria-describedby", "email-error")
    expect(emailInput).toHaveAttribute("aria-invalid", "true")
  })

  it("client-side validation shows field error without submitting", async () => {
    const user = userEvent.setup()
    const action = vi.fn(async (): Promise<ActionState> => ({
      success: false,
      error: "Email or password is incorrect.",
      fieldErrors: {},
    }))

    render(
      <AuthForm
        title="Log in"
        description="Log in to continue."
        submitLabel="Log in"
        action={action}
        redirectPath="/dashboard"
        footer={<span>Footer</span>}
      />,
    )

    await user.type(screen.getByLabelText(/email/i), "bad")
    await user.type(screen.getByLabelText(/password/i), "short")
    await user.click(screen.getByRole("button", { name: /log in/i }))

    expect(await screen.findByText(/valid email/i)).toBeInTheDocument()
    expect(action).not.toHaveBeenCalled()
  })
})

describe("Onboarding step 1 form", () => {
  it("long-term selection shows the muted note and allows continue", async () => {
    const user = userEvent.setup()
    const action = vi.fn(async (): Promise<ActionState> => ({
      success: true,
      error: null,
      fieldErrors: {},
    }))

    render(<Step1Form action={action} profile={profile} />)

    await user.click(screen.getByText(/long-term/i))
    expect(screen.getByText(/long-term support is coming later/i)).toBeInTheDocument()

    const futures = screen.getByText(/futures/i)
    await user.click(futures)

    const submit = screen.getByRole("button", { name: /continue/i })
    expect(submit).not.toBeDisabled()
    await user.click(submit)
    await waitFor(() => expect(action).toHaveBeenCalled())
  })

  it("submit button is disabled while pending", async () => {
    const user = userEvent.setup()
    let resolveAction: ((value: ActionState) => void) | undefined
    const pendingAction = () =>
      new Promise<ActionState>((resolve) => {
        resolveAction = resolve
      })

    render(<Step1Form action={pendingAction} profile={profile} />)

    await user.click(screen.getByText(/day/i))
    await user.click(screen.getByText(/futures/i))
    const submit = screen.getByRole("button", { name: /continue/i })
    await user.click(submit)

    await waitFor(() => expect(submit).toBeDisabled())
    resolveAction?.({ success: false, error: "Update failed.", fieldErrors: {} })
  })
})
