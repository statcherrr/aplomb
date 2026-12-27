"use server"

import { createClient } from "@/lib/supabase/server"
import { ruleParametersSchema, type RuleType } from "@/lib/rules/schema"
import { mapRuleError, mapZodIssuesToFieldErrors } from "@/lib/rules/errors"
import { z } from "zod"

type RuleRow = {
  id: string
  account_id: string
  rule_key: string
  type: RuleType
  parameters: Record<string, unknown>
  active: boolean
  version: number
  effective_from: string
  effective_to: string | null
  created_at: string
}

type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> }

async function requireUser(): Promise<{ supabase: Awaited<ReturnType<typeof createClient>>; user: { id: string } }> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) {
    throw new Error("Unauthenticated")
  }
  return { supabase, user: data.user }
}

function logServerError(context: string, err: unknown) {
  // Log issue paths and messages (no values the user typed) for Zod errors;
  // otherwise log code, message, details, hint only.
  let safe: unknown
  if (err instanceof z.ZodError) {
    safe = err.issues.map((issue) => ({
      path: issue.path,
      message: issue.message,
    }))
  } else if (Array.isArray(err) && err.every((item) => item && typeof item === "object" && "path" in item && "message" in item)) {
    safe = (err as Array<{ path: unknown; message: unknown }>).map((issue) => ({
      path: issue.path,
      message: issue.message,
    }))
  } else {
    const obj: Record<string, unknown> = {}
    if (typeof err === "object" && err !== null) {
      if ("code" in err) obj.code = (err as { code: unknown }).code
      if ("message" in err) obj.message = (err as { message: unknown }).message
      if ("details" in err) obj.details = (err as { details: unknown }).details
      if ("hint" in err) obj.hint = (err as { hint: unknown }).hint
    } else {
      obj.value = String(err)
    }
    safe = obj
  }
  console.error(`[rules:${context}]`, JSON.stringify(safe))
}

export async function addRuleAction(
  p_account_id: string,
  p_type: string,
  p_parameters: Record<string, unknown>,
): Promise<ActionResult<RuleRow>> {
  try {
    const parsed = ruleParametersSchema.parse({
      type: p_type as RuleType,
      parameters: p_parameters,
    })

    const { supabase } = await requireUser()

    const { data, error } = await supabase.rpc("add_rule", {
      p_account_id: p_account_id,
      p_type: p_type,
      p_parameters: parsed.parameters,
    })

    if (error) {
      logServerError("add", error)
      return {
        ok: false,
        error: mapRuleError(error),
        fieldErrors: {},
      }
    }

    return {
      ok: true,
      data: data as RuleRow,
    }
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      logServerError("add:zod", err.issues)
      return {
        ok: false,
        error: mapRuleError(err),
        fieldErrors: mapZodIssuesToFieldErrors(err.issues),
      }
    }
    logServerError("add", err)
    return {
      ok: false,
      error: mapRuleError(err),
      fieldErrors: {},
    }
  }
}

export async function replaceRuleAction(
  p_rule_key: string,
  p_expected_version: number,
  p_parameters: Record<string, unknown>,
  p_active: boolean,
): Promise<ActionResult<RuleRow>> {
  try {
    const { supabase } = await requireUser()

    // Fetch only the TYPE (never the version) to validate parameters
    const { data: currentRule, error: fetchError } = await supabase
      .from("rules")
      .select("type")
      .eq("rule_key", p_rule_key)
      .is("effective_to", null)
      .maybeSingle()

    if (fetchError || !currentRule) {
      logServerError("replace:fetch", fetchError ?? { code: "RL004" })
      return {
        ok: false,
        error: mapRuleError({ code: "RL004" }),
        fieldErrors: {},
      }
    }

    const ruleType = (currentRule as { type: RuleType }).type
    const parsed = ruleParametersSchema.parse({
      type: ruleType,
      parameters: p_parameters,
    })

    const { data, error } = await supabase.rpc("replace_rule", {
      p_rule_key: p_rule_key,
      p_expected_version: p_expected_version,
      p_parameters: parsed.parameters,
      p_active: p_active,
    })

    if (error) {
      console.error(
        "[rules:replace:conflict]",
        JSON.stringify({
          rule_key: p_rule_key,
          expected_version: p_expected_version,
          error: { code: (error as { code?: unknown }).code },
        }),
      )
      logServerError("replace", error)
      return {
        ok: false,
        error: mapRuleError(error),
        fieldErrors: {},
      }
    }

    return {
      ok: true,
      data: data as RuleRow,
    }
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      logServerError("replace:zod", err.issues)
      return {
        ok: false,
        error: mapRuleError(err),
        fieldErrors: mapZodIssuesToFieldErrors(err.issues),
      }
    }
    logServerError("replace", err)
    return {
      ok: false,
      error: mapRuleError(err),
      fieldErrors: {},
    }
  }
}

export async function removeRuleAction(
  p_rule_key: string,
  p_expected_version: number,
): Promise<ActionResult<RuleRow>> {
  try {
    const { supabase } = await requireUser()

    const { data, error } = await supabase.rpc("remove_rule", {
      p_rule_key: p_rule_key,
      p_expected_version: p_expected_version,
    })

    if (error) {
      logServerError("remove", error)
      return {
        ok: false,
        error: mapRuleError(error),
        fieldErrors: {},
      }
    }

    return {
      ok: true,
      data: (data ?? {}) as RuleRow,
    }
  } catch (err: unknown) {
    logServerError("remove", err)
    return {
      ok: false,
      error: mapRuleError(err),
      fieldErrors: {},
    }
  }
}
