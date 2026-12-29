import "@testing-library/jest-dom"
import { describe, it, expect, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { BottomTabBar } from "../../components/layout/bottom-tab-bar"

vi.mock("next/navigation", () => ({
  usePathname: () => "/trades",
}))

describe("BottomTabBar renders links and active state", () => {
  it("renders Dashboard, Trades, Stats, Rules as next/link", () => {
    render(<BottomTabBar onMore={() => {}} />)
    const links = screen.getAllByRole("link", { name: /dashboard|trades|stats|rules/i })
    expect(links).toHaveLength(4)
    expect(links[0]).toHaveAttribute("href", "/dashboard")
    expect(links[1]).toHaveAttribute("href", "/trades")
    expect(links[2]).toHaveAttribute("href", "/stats")
    expect(links[3]).toHaveAttribute("href", "/rules")
  })

  it("renders More as a button", () => {
    render(<BottomTabBar onMore={() => {}} />)
    const moreButton = screen.getByRole("button", { name: /more/i })
    expect(moreButton).toBeDefined()
  })

  it("applies active class when pathname matches", () => {
    render(<BottomTabBar onMore={() => {}} />)
    const links = screen.getAllByRole("link", { name: /dashboard|trades|stats|rules/i })
    // Trades link should have active class since pathname effectively matches
    expect(links[1]).toHaveClass("text-text")
    expect(links[1]).toHaveClass("border-t-2")
    // Others should not have active classes
    expect(links[0]).not.toHaveClass("border-t-2")
    expect(links[2]).not.toHaveClass("border-t-2")
    expect(links[3]).not.toHaveClass("border-t-2")
  })
})