import { describe, it, expect } from "vitest"
import { readFile } from "node:fs/promises"
import { readdirSync } from "node:fs"
import path from "node:path"

const SRC_DIR = path.resolve("src")
const IGNORED_FILES = ["/styles/tokens.css", "/app/icon.svg", "/lib/tests/tokens.test.tsx"]
const HEX_PATTERN = /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?/g

describe("No hex literals in src/ outside tokens.css and icon.svg", () => {
  it("should not contain hex color literals in source files", async () => {
    function getAllFiles(dir: string, baseDir: string): string[] {
      const files: string[] = []
      const entries = readdirSync(dir, { withFileTypes: true })
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          files.push(...getAllFiles(fullPath, baseDir))
        } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx") || entry.name.endsWith(".js") || entry.name.endsWith(".jsx")) {
          files.push(fullPath)
        }
      }
      return files
    }

    const srcFiles = getAllFiles(SRC_DIR, SRC_DIR)

    for (const file of srcFiles) {
      if (IGNORED_FILES.some((ignored) => file.includes(ignored.slice(1)))) {
        continue
      }

      const content = await readFile(file, "utf-8")
      const hexMatches = content.match(HEX_PATTERN)

      if (hexMatches) {
        throw new Error(`Hex literal found in ${file}: ${hexMatches.join(", ")}`)
      }
    }
  })
})