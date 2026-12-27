import { describe, it, expect } from "vitest"
import { readFile } from "node:fs/promises"
import { readdirSync } from "node:fs"
import path from "node:path"

const SRC_DIR = path.resolve("src")

const TOKENS_FILE = path.resolve(SRC_DIR, "styles/tokens.css")
const HEX_PATTERN = /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?/g

function hexToLuminance(hex: string): number {
  const clean = hex.replace("#", "")
  const bigint = parseInt(clean, 16)
  const r = ((bigint >> 16) & 255) / 255
  const g = ((bigint >> 8) & 255) / 255
  const b = (bigint & 255) / 255

  const toLinear = (c: number) => {
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

function contrastRatio(l1: number, l2: number): number {
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

describe("M2.4 Color regression", () => {
  it("--color-muted resolves to var(--muted) in globals.css", async () => {
    const content = await readFile(SRC_DIR + "/styles/globals.css", "utf-8")
    expect(content).toContain("--color-muted: var(--muted);")
    expect(content).toContain("--color-muted-foreground")
  })

  it("no bg-muted class in src/components/ui or src/app", async () => {
    function getAllFiles(dir: string): string[] {
      const files: string[] = []
      const entries = readdirSync(dir, { withFileTypes: true })
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          files.push(...getAllFiles(fullPath))
        } else {
          files.push(fullPath)
        }
      }
      return files
    }

    const srcFiles = getAllFiles(SRC_DIR)
    const uiAppFiles = srcFiles.filter(
      (f) => f.includes("/components/ui/") || f.includes("/app/"),
    )

    for (const file of uiAppFiles) {
      const content = await readFile(file, "utf-8")
      expect(content).not.toContain("bg-muted")
    }
  })

  it("contrast ratios pass WCAG 2.1 AA", async () => {
    const tokens = await readFile(TOKENS_FILE, "utf-8")

    const bgMatch = tokens.match(/--background:\s*#([0-9a-fA-F]{6});/)
    const mutedMatch = tokens.match(/--muted:\s*#([0-9a-fA-F]{6});/)
    const surface2Match = tokens.match(/--surface-2:\s*#([0-9a-fA-F]{6});/)

    expect(bgMatch).not.toBeNull()
    expect(mutedMatch).not.toBeNull()
    expect(surface2Match).not.toBeNull()

    const bgHex = bgMatch![1]
    const mutedHex = mutedMatch![1]
    const surface2Hex = surface2Match![1]

    const bgLum = hexToLuminance(`#${bgHex}`)
    const mutedLum = hexToLuminance(`#${mutedHex}`)
    const surface2Lum = hexToLuminance(`#${surface2Hex}`)

    const ratio1 = contrastRatio(mutedLum, bgLum)
    const ratio2 = contrastRatio(mutedLum, surface2Lum)

    expect(ratio1).toBeGreaterThanOrEqual(4.5)
    expect(ratio2).toBeGreaterThanOrEqual(4.5)
  })
})
