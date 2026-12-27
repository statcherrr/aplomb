import { z } from "zod"

/** Map RPC error codes to user-friendly messages.
 *  Never show raw database errors.
 */
export const RULE_ERRORS: Record<string, string> = {
  "RL001": "Check the rule values and try again.",
  "RL002": "You already have a rule of this type. Edit it instead.",
  "RL003": "This rule was changed or removed in another tab or device. Reload to see the latest version.",
  "RL004": "That rule or account could not be found.",
}

/** Map Zod issue paths to field names for the rule form.
 *  The discriminated union prefixes parameter paths with "parameters".
 *  Remove that segment; use "_form" when no field remains.
 */
export function mapZodIssuesToFieldErrors(issues: z.ZodIssue[]): Record<string, string> {
  const result: Record<string, string> = {}
  for (const issue of issues) {
    let field = String(issue.path[0] ?? "")
    if (field === "parameters") field = String(issue.path[1] ?? "")
    if (!field) field = "_form"
    if (!result[field]) result[field] = issue.message
  }
  return result
}

/** Given an error thrown by an RPC, return the user message.
 *  Falls back to the generic unknown message for unrecognized codes.
 */
export function mapRuleError(error: unknown): string {
  if (error instanceof z.ZodError) {
    return RULE_ERRORS.RL001
  }
  let code: string | undefined
  if (typeof error === "object" && error !== null && "code" in error) {
    code = String((error as { code: unknown }).code)
  } else if (typeof error === "string") {
    code = error
  }
  if (code && code in RULE_ERRORS) {
    return RULE_ERRORS[code]
  }
  return "Something went wrong. Try again."
}
