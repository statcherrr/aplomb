import { describe, it, expect, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AuthForm } from "../../components/auth/auth-form"
import type { ActionState } from "../auth/validation"

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

describe("Auth form existing-email message", () => {
  it("renders role='alert' with sign-in link and does not navigate", async () => {
    const user = userEvent.setup()

    const existingEmailAction = async (): Promise<ActionState> => ({
      success: false,
      error:
        "We couldn't create an account with those details. If you already have one, sign in.",
      fieldErrors: {},
      errorLink: { href: "/login", label: "sign in" },
    })

    render(
      <AuthForm
        title="Sign up"
        description="Create your account."
        submitLabel="Sign up"
        action={existingEmailAction}
        redirectPath="/dashboard"
        footer={
          <>
            Already have an account?{" "}
            <a href="/login" className="text-text underline underline-offset-4">
              Log in
            </a>
          </>
        }
      />
    )

    await user.type(screen.getByLabelText(/email/i), "user@example.com")
    await user.type(screen.getByLabelText(/password/i), "password123")
    await user.click(screen.getByRole("button", { name: /sign up/i }))

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(
      "We couldn't create an account with those details. If you already have one, sign in."
    )

    // The alert itself carries a link to /login; no navigation occurred
    const alertLink = screen.getByRole("link", { name: /sign in/i })
    expect(alertLink).toBeInTheDocument()
    expect(alertLink).toHaveAttribute("href", "/login")
    const loginLink = screen.getByRole("link", { name: /log in/i })
    expect(loginLink).toHaveAttribute("href", "/login")
    expect(screen.getAllByText("Sign up").length).toBeGreaterThan(0)
    expect(window.location.pathname).toBe("/")

    await waitFor(() => expect(loginLink).toBeInTheDocument())
  })
})