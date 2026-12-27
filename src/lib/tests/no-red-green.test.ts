import { describe, it, expect } from "vitest"
import fs from "node:fs"
import path from "node:path"

function walk(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

describe("no red or green utility classes in app or components", () => {
  it("does not use text-destructive, text-red-*, bg-red-*, text-green-* or bg-green-*", () => {
    const root = path.resolve(__dirname, "..", "..")
    const files = [...walk(path.join(root, "app")), ...walk(path.join(root, "components"))]
      .filter((f) => /\.(ts|tsx|css)$/.test(f))
    const forbidden = /text-destructive|text-red-[A-Za-z0-9-]+|bg-red-[A-Za-z0-9-]+|text-green-[A-Za-z0-9-]+|bg-green-[A-Za-z0-9-]+/
    const hits: string[] = []
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8")
      if (forbidden.test(content)) {
        hits.push(path.relative(root, file))
      }
    }
    expect(hits).toEqual([])
  })
})
