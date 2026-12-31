import { z } from "zod"

export const TRADE_ERRORS: Record<string, string> = {
  TR001: "Check the trade values and try again.",
  TR002: "Unknown instrument.",
  TR003: "This trade changed elsewhere. Reload it and try again.",
  TR004: "That account or trade could not be found.",
  TR005: "Account currency does not match instrument.",
  TR006: "This trade is in the wrong state.",
}

export function mapTradeError(error: unknown): string {
  if (error instanceof z.ZodError) {
    return TRADE_ERRORS.TR001
  }
  let code: string | undefined
  if (typeof error === "object" && error !== null && "code" in error) {
    code = String((error as { code: unknown }).code)
  } else if (typeof error === "string") {
    code = error
  }
  // Supabase/Postgres error codes may be like "P0001" with message containing TR00x;
  // also support code embedded in message.
  if (!code && typeof error === "object" && error !== null && "message" in error) {
    const msg = String((error as { message: unknown }).message)
    const m = msg.match(/TR00[1-6]/)
    if (m) code = m[0]
  }
  if (code && code in TRADE_ERRORS) {
    return TRADE_ERRORS[code]
  }
  // TR003/TR006 not in required map but handle gracefully
  if (code === "TR003") return "This trade changed elsewhere. Reload it and try again."
  if (code === "TR006") return "This trade is in the wrong state."
  return "Something went wrong. Try again."
}

export function mapZodIssuesToFieldErrors(issues: z.ZodIssue[]): Record<string, string> {
  const result: Record<string, string> = {}
  for (const issue of issues) {
    const field = String(issue.path[issue.path.length - 1] ?? "_form")
    if (!field) continue
    if (!result[field]) result[field] = issue.message
  }
  // If path empty, use _form
  for (const issue of issues) {
    if (issue.path.length === 0) {
      if (!result["_form"]) result["_form"] = issue.message
    }
  }
  if (Object.keys(result).length === 0) result["_form"] = "Check the trade values and try again."
  return result
}

export function mapTradeRpcError(error: unknown): { message: string; code?: string } {
  let code: string | undefined
  if (typeof error === "object" && error !== null && "code" in error) {
    code = String((error as { code: unknown }).code)
  }
  if (!code && typeof error === "object" && error !== null && "message" in error) {
    const msg = String((error as { message: unknown }).message)
    const m = msg.match(/TR00[1-6]/)
    if (m) code = m[0]
  }
  return { message: mapTradeError(code ?? error), code }
}
