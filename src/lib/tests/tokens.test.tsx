import { describe, it, expect } from "vitest"
import { readFile } from "node:fs/promises"
import { readdirSync } from "node:fs"
import path from "node:path"

const SRC_DIR = path.resolve("src")

const TOKENS_FILE = path.resolve(SRC_DIR, "styles/tokens.css")
const HEX_PATTERN = /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?/g

describe("Token values are correct literal values", () => {
  it("--background equals #0B0C0E in tokens.css", async () => {
    const content = await readFile(TOKENS_FILE, "utf-8")
    expect(content).toContain('--background: #0B0C0E;')
  })

  it("no token value contains var() of itself", async () => {
    const content = await readFile(TOKENS_FILE, "utf-8")
    const varMatches = content.match(/var\(--[\w-]+\)/g)
    if (varMatches) {
      for (const match of varMatches) {
        // The var() should not reference the same token it defines
        const tokenName = match.match(/var\(--([\w-]+)\)/)?.[1] || ""
        ;(expect(match).not.toContain(`var(--${tokenName})`))
      }
    }
  })
})