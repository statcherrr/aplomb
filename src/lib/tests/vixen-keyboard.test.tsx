import "@testing-library/jest-dom"
import { describe, it, expect } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import { Vixen } from "../../components/vixen/vixen"

describe("Vixen drawer opens and closes by keyboard (Esc), focus returns to the icon", () => {
  it("opens on button click", async () => {
    render(<Vixen />)
    const button = screen.getByRole("button", { name: /open vixen/i })
    fireEvent.click(button)
    const drawer = screen.getByRole("dialog", { name: /Vixen/ })
    expect(drawer).toBeInTheDocument()
  })

  it("closes on Escape key", async () => {
    render(<Vixen />)
    const button = screen.getByRole("button", { name: /open vixen/i })
    fireEvent.click(button)
    const drawer = screen.getByRole("dialog", { name: /Vixen/ })

    fireEvent.keyDown(document, { key: "Escape" })
    const drawerAfterEsc = screen.queryByRole("dialog", { name: /Vixen/ })
    expect(drawerAfterEsc).not.toBeInTheDocument()
  })

  it("focus returns to icon after closing", async () => {
    render(<Vixen />)
    const button = screen.getByRole("button", { name: /open vixen/i })
    fireEvent.click(button)
    fireEvent.keyDown(document, { key: "Escape" })
    // Button should have focus
    expect(document.activeElement).toBe(button)
  })

  it("has exactly one close button labeled 'Close'", async () => {
    render(<Vixen />)
    const button = screen.getByRole("button", { name: /open vixen/i })
    fireEvent.click(button)
    const closeButton = screen.getByRole("button", { name: /Close/ })
    const closeButtons = screen.getAllByRole("button", { name: /Close/ })
    expect(closeButtons.length).toBe(1)
  })
})