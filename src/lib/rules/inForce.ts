/** Pure function: given a list of rules (all versions, any order) and a point in time,
 *  return the ones in force at that time: for each rule_key, the row whose
 *  [effective_from, effective_to) contains `at` (effective_to exclusive, null = open-ended).
 *  Used by the detection engine in M6 to answer: which rule version was in force at time T?.
 */
export function rulesInForceAt(
  rules: Array<{
    rule_key: string
    version: number
    effective_from: string
    effective_to: string | null
    [key: string]: unknown
  }>,
  at: Date,
): Array<{
  rule_key: string
  version: number
  effective_from: string
  effective_to: string | null
  [key: string]: unknown
}> {
  const atTime = at.getTime()
  const byKey = new Map<string, typeof rules[0]>()

  for (const rule of rules) {
    const fromTime = new Date(rule.effective_from).getTime()
    const toTime = rule.effective_to === null ? Infinity : new Date(rule.effective_to).getTime()

    // [effective_from, effective_to) contains at: from <= at < to
    if (fromTime <= atTime && atTime < toTime) {
      const existing = byKey.get(rule.rule_key)
      if (!existing) {
        byKey.set(rule.rule_key, rule)
      } else {
        // If somehow two versions overlap (shouldn't happen due to exclusion constraint),
        // keep the higher version (later effective_from or version number)
        const existingFrom = new Date(existing.effective_from).getTime()
        if (fromTime > existingFrom || (fromTime === existingFrom && rule.version > existing.version)) {
          byKey.set(rule.rule_key, rule)
        }
      }
    }
  }

  return Array.from(byKey.values())
}
