import "@testing-library/jest-dom"
import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { BottomTabBar } from "../../components/layout/bottom-tab-bar"

describe("Tab bar renders 5 items with 'More' last", () => {
  it("renders 5 tab items with More as the last item", () => {
    render(<BottomTabBar onMore={() => {}} />)
    const tabItems = screen.getAllByRole("button", { name: /dashboard|trades|stats|rules|more/i })
    expect(tabItems).toHaveLength(5)
    expect(tabItems[4]).toHaveTextContent("More")
  })
})