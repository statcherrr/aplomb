import "@testing-library/jest-dom"

// Extend Vitest's expect type to include jest-dom matchers
declare global {
  namespace Vitest {
    interface Expect {
      toHaveClass(className: string): void
      toHaveTextContent(text: string | RegExp): void
      toBeInTheDocument(): void
    }
  }
}