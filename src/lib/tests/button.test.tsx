import "@testing-library/jest-dom"
import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { Button } from "../../components/ui/button"

describe("Button primary has classes bg-text and text-background", () => {
  it("renders with bg-text and text-background classes", () => {
    render(<Button>Test</Button>)
    const button = screen.getByRole("button")
    expect(button).toHaveClass("bg-text")
expect(button).toHaveClass("text-background")
  })
})