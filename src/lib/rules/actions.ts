"use server"

import { createClient } from "@/lib/supabase/server"
import { ruleParametersSchema, type RuleType } from "@/lib/rules/schema"
import { mapRuleError } from "@/lib/rules/errors"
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

function mapZodFieldErrors(err: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {}
  for (const issue of err.issues) {
    const field = String(issue.path[0] ?? "")
    if (field && !result[field]) result[field] = issue.message
  }
  return result
}

async function requireUser(): Promise<{ supabase: Awaited<ReturnType<typeof createClient>>; user: { id: string } }> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) {
    throw new Error("Unauthenticated")
  }
  return { supabase, user: data.user }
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
      return {
        ok: false,
        error: mapRuleError(err),
        fieldErrors: mapZodFieldErrors(err),
      }
    }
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

    // Fetch current rule to get type for validation
    const { data: currentRule, error: fetchError } = await supabase
      .from("rules")
      .select("type")
      .eq("rule_key", p_rule_key)
      .is("effective_to", null)
      .maybeSingle()

    if (fetchError || !currentRule) {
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
      return {
        ok: false,
        error: mapRuleError(err),
        fieldErrors: mapZodFieldErrors(err),
      }
    }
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
    return {
      ok: false,
      error: mapRuleError(err),
      fieldErrors: {},
    }
  }
}