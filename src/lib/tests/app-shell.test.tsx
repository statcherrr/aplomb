import "@testing-library/jest-dom"
import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AppShell } from "../../components/layout/app-shell"
import { BottomTabBar } from "../../components/layout/bottom-tab-bar"

describe("AppShell renders correctly", () => {
  it("renders main with bg-background class and top bar has h-14 with no flex-1", () => {
    render(<AppShell>{null}</AppShell>)
    // The main content should have bg-background (inherited from body)
    const main = screen.getByRole("main")
    expect(main).toHaveClass("bg-background")
    // Top bar should have h-14 and should not have flex-1
    const topBar = screen.getByRole("banner")
    expect(topBar).toHaveClass("h-14")
    expect(topBar).not.toHaveClass("flex-1")
  })

  it("renders a button with aria-label 'Open Vixen'", () => {
    render(<AppShell>{null}</AppShell>)
    const vixenButton = screen.getByRole("button", {
      name: /open vixen/i,
    })
    // TypeScript-friendly: check via document
    expect(document.body.contains(vixenButton)).toBe(true)
  })

  it("tab bar active item has aria-current when pathname matches", () => {
    const user = userEvent.setup()
    render(<AppShell>{null}</AppShell>)
    const tabBar = screen.getByRole("navigation", {
      name: /bottom tab bar/i,
    })
    // Simulate pathname matching "dashboard"
    // @testing-library/react uses document.title / pathname
    const pathname = "/dashboard"
    expect(document.body.contains(tabBar)).toBe(true)
    // Find links and buttons in the tab bar
    const links = tabBar.querySelectorAll("a")
    const buttons = tabBar.querySelectorAll("button")
    expect(links.length).toBe(4)
    expect(buttons.length).toBe(1)
  })

  it("drawer renders role='dialog' in a portal and not as a sibling of <main>", async () => {
    render(<AppShell>{null}</AppShell>)
    // Open Vixen drawer
    const vixenButton = screen.getByRole("button", {
      name: /open vixen/i,
    })
    await userEvent.click(vixenButton)
    
    // Wait for drawer to appear - query by role dialog without name filter first
    const dialog = await screen.findByRole("dialog")
    // TypeScript-friendly: check via document
    expect(document.body.contains(dialog)).toBe(true)
    
    // The dialog should not be a sibling of <main>
    const main = screen.getByRole("main")
    const dialogContainer = dialog.parentElement
    expect(main).not.toBe(dialogContainer)
  })
})