import { describe, it, expect } from "vitest"
import { rulesInForceAt } from "@/lib/rules/inForce"

/** Minimal rule shape for rulesInForceAt tests. */
type Rule = {
  rule_key: string
  version: number
  effective_from: string
  effective_to: string | null
}

/** Helper to create a rule. */
const rule = (overrides: Partial<Rule> = {}): Rule => ({
  rule_key: "r1",
  version: 1,
  effective_from: "2024-01-01T00:00:00Z",
  effective_to: null,
  ...overrides,
})

describe("rulesInForceAt - pure function, no I/O", () => {
  it("before first version -> none", () => {
    const rules: Rule[] = [rule({ effective_from: "2024-06-01T00:00:00Z" })]
    const at = new Date("2023-12-01")
    const result = rulesInForceAt(rules, at)
    expect(result).toHaveLength(0)
  })

  it("exactly at effective_from -> included", () => {
    const rules: Rule[] = [rule({ effective_from: "2024-01-01T00:00:00Z" })]
    const at = new Date("2024-01-01T00:00:00Z")
    const result = rulesInForceAt(rules, at)
    expect(result).toHaveLength(1)
    expect(result[0].rule_key).toBe("r1")
  })

  it("exactly at effective_to -> belongs to the next version, not the closed one", () => {
    const rules: Rule[] = [
      rule({ effective_from: "2024-01-01T00:00:00Z", effective_to: "2024-06-01T00:00:00Z" }),
      rule({ effective_from: "2024-06-01T00:00:00Z", effective_to: null }),
    ]
    const at = new Date("2024-06-01T00:00:00Z")
    const result = rulesInForceAt(rules, at)
    // effective_to is exclusive, so at effective_to should belong to the next version
    expect(result).toHaveLength(1)
    expect(result[0].rule_key).toBe("r1") // the second version
  })

  it("mid-week change (Mon to Wed v1, Wed onward v2)", () => {
    const rules: Rule[] = [
      rule({ effective_from: "2024-01-01T00:00:00Z", effective_to: "2024-01-03T00:00:00Z", version: 1 }),
      rule({ effective_from: "2024-01-03T00:00:00Z", effective_to: null, version: 2 }),
    ]
    // Monday (2024-01-01) -> v1
    let result = rulesInForceAt(rules, new Date("2024-01-01"))
    expect(result).toHaveLength(1)
    expect(result[0].version).toBe(1)

    // Wednesday (2024-01-03) -> v2 (effective_from of v2)
    result = rulesInForceAt(rules, new Date("2024-01-03"))
    expect(result).toHaveLength(1)
    expect(result[0].version).toBe(2)
  })

  it("after remove -> none", () => {
    const rules: Rule[] = [
      rule({ effective_from: "2024-01-01T00:00:00Z", effective_to: "2024-06-01T00:00:00Z" }),
      // The second rule has effective_to set, effectively "removed" from active set
    ]
    const at = new Date("2024-07-01")
    const result = rulesInForceAt(rules, at)
    expect(result).toHaveLength(0)
  })

  it("multiple rule keys at once", () => {
    const rules: Rule[] = [
      rule({ rule_key: "r1", effective_from: "2024-01-01T00:00:00Z", effective_to: null }),
      rule({ rule_key: "r2", effective_from: "2024-02-01T00:00:00Z", effective_to: null }),
      rule({ rule_key: "r3", effective_from: "2024-03-01T00:00:00Z", effective_to: null }),
    ]
    const at = new Date("2024-06-01")
    const result = rulesInForceAt(rules, at)
    expect(result).toHaveLength(3)
    const keys = result.map((r) => r.rule_key).sort()
    expect(keys).toEqual(["r1", "r2", "r3"].sort())
  })

  it("gap between versions -> none", () => {
    const rules: Rule[] = [
      rule({ effective_from: "2024-01-01T00:00:00Z", effective_to: "2024-01-15T00:00:00Z" }),
      rule({ effective_from: "2024-01-30T00:00:00Z", effective_to: null }), // gap 15-30
    ]
    const at = new Date("2024-01-20")
    const result = rulesInForceAt(rules, at)
    expect(result).toHaveLength(0) // in the gap
  })

  it("overlap should keep the later version (higher effective_from)", () => {
    // This tests the tie-breaking logic in rulesInForceAt
    const rules: Rule[] = [
      rule({ effective_from: "2024-01-01T00:00:00Z", effective_to: null, version: 1, rule_key: "r1" }),
      rule({ effective_from: "2024-02-01T00:00:00Z", effective_to: null, version: 2, rule_key: "r1" }),
    ]
    const at = new Date("2024-06-01")
    const result = rulesInForceAt(rules, at)
    // Should keep the one with later effective_from
    expect(result).toHaveLength(1)
    expect(result[0].version).toBe(2)
  })
})