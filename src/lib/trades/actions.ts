"use server"

import { createClient } from "@/lib/supabase/server"
import { tradeSchema, TRADE_ALLOWED_KEYS } from "@/lib/trades/schema"
import { mapTradeError, mapZodIssuesToFieldErrors } from "@/lib/trades/errors"
import { z } from "zod"

export type TradeRow = {
  id: string
  account_id: string
  instrument_id: string | null
  asset_class: string
  symbol: string
  side: string
  size: number
  entry_time: string
  entry_price: number
  exit_time: string | null
  exit_price: number | null
  stop_price: number | null
  fees: number
  point_value: number
  pnl: number | null
  r_multiple: number | null
  setup: string | null
  notes: string | null
  external_id: string | null
  revision: number
  deleted_at: string | null
  created_at: string
  updated_at: string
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
  let safe: unknown
  if (err instanceof z.ZodError) {
    safe = err.issues.map((issue) => ({ path: issue.path, message: issue.message }))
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
  console.error(`[trades:${context}]`, JSON.stringify(safe))
}

export async function createTradeAction(
  p_account_id: string,
  p_trade: Record<string, unknown>,
): Promise<ActionResult<TradeRow>> {
  try {
    // Reject unknown keys up front
    for (const key of Object.keys(p_trade)) {
      if (!TRADE_ALLOWED_KEYS.includes(key as (typeof TRADE_ALLOWED_KEYS)[number])) {
        return { ok: false, error: "Check the trade values and try again.", fieldErrors: { _form: "Unexpected field." } }
      }
    }

    const parsed = tradeSchema.parse(p_trade)

    // Build clean payload with only allowed keys, undefined -> omit
    const clean: Record<string, unknown> = {}
    for (const key of TRADE_ALLOWED_KEYS) {
      if (parsed[key as keyof typeof parsed] !== undefined) {
        clean[key] = parsed[key as keyof typeof parsed]
      }
    }
    // Normalize null/empty for optional text fields
    if (clean.setup === null) delete clean.setup
    if (clean.notes === null) delete clean.notes
    if (clean.external_id === null) delete clean.external_id
    if (clean.exit_time === null) delete clean.exit_time
    if (clean.exit_price === null) delete clean.exit_price
    if (clean.stop_price === null) delete clean.stop_price
    if (clean.fees === undefined) clean.fees = 0

    const { supabase } = await requireUser()

    const { data, error } = await supabase.rpc("create_trade", {
      p_account_id: p_account_id,
      p_trade: clean,
    })

    if (error) {
      logServerError("create", error)
      return {
        ok: false,
        error: mapTradeError(error),
        fieldErrors: {},
      }
    }

    return { ok: true, data: data as TradeRow }
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      logServerError("create:zod", err.issues)
      return {
        ok: false,
        error: mapTradeError(err),
        fieldErrors: mapZodIssuesToFieldErrors(err.issues),
      }
    }
    logServerError("create", err)
    return {
      ok: false,
      error: mapTradeError(err),
      fieldErrors: {},
    }
  }
}

export async function updateTradeAction(
  p_trade_id: string,
  p_expected_revision: number,
  p_trade: Record<string, unknown>,
): Promise<ActionResult<TradeRow>> {
  try {
    // Validate id and revision
    const idSchema = z.string().uuid()
    const revSchema = z.number().int().positive()
    idSchema.parse(p_trade_id)
    revSchema.parse(p_expected_revision)

    // Reject unknown keys up front
    for (const key of Object.keys(p_trade)) {
      if (!TRADE_ALLOWED_KEYS.includes(key as (typeof TRADE_ALLOWED_KEYS)[number])) {
        return { ok: false, error: "Check the trade values and try again.", fieldErrors: { _form: "Unexpected field." } }
      }
    }

    const parsed = tradeSchema.parse(p_trade)

    const clean: Record<string, unknown> = {}
    for (const key of TRADE_ALLOWED_KEYS) {
      if (parsed[key as keyof typeof parsed] !== undefined) {
        clean[key] = parsed[key as keyof typeof parsed]
      }
    }
    if (clean.setup === null) delete clean.setup
    if (clean.notes === null) delete clean.notes
    if (clean.external_id === null) delete clean.external_id
    if (clean.exit_time === null) delete clean.exit_time
    if (clean.exit_price === null) delete clean.exit_price
    if (clean.stop_price === null) delete clean.stop_price
    if (clean.fees === undefined) clean.fees = 0

    const { supabase } = await requireUser()

    const { data, error } = await supabase.rpc("update_trade", {
      p_trade_id: p_trade_id,
      p_expected_revision: p_expected_revision,
      p_trade: clean,
    })

    if (error) {
      logServerError("update", error)
      return {
        ok: false,
        error: mapTradeError(error),
        fieldErrors: {},
      }
    }

    return { ok: true, data: data as TradeRow }
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      logServerError("update:zod", err.issues)
      return {
        ok: false,
        error: mapTradeError(err),
        fieldErrors: mapZodIssuesToFieldErrors(err.issues),
      }
    }
    logServerError("update", err)
    return {
      ok: false,
      error: mapTradeError(err),
      fieldErrors: {},
    }
  }
}

export async function deleteTradeAction(
  p_trade_id: string,
  p_expected_revision: number,
): Promise<ActionResult<TradeRow>> {
  try {
    const idSchema = z.string().uuid()
    const revSchema = z.number().int().positive()
    idSchema.parse(p_trade_id)
    revSchema.parse(p_expected_revision)

    const { supabase } = await requireUser()

    const { data, error } = await supabase.rpc("delete_trade", {
      p_trade_id: p_trade_id,
      p_expected_revision: p_expected_revision,
    })

    if (error) {
      logServerError("delete", error)
      return {
        ok: false,
        error: mapTradeError(error),
        fieldErrors: {},
      }
    }

    return { ok: true, data: data as TradeRow }
  } catch (err: unknown) {
    logServerError("delete", err)
    return {
      ok: false,
      error: mapTradeError(err),
      fieldErrors: {},
    }
  }
}

export async function restoreTradeAction(
  p_trade_id: string,
  p_expected_revision: number,
): Promise<ActionResult<TradeRow>> {
  try {
    const idSchema = z.string().uuid()
    const revSchema = z.number().int().positive()
    idSchema.parse(p_trade_id)
    revSchema.parse(p_expected_revision)

    const { supabase } = await requireUser()

    const { data, error } = await supabase.rpc("restore_trade", {
      p_trade_id: p_trade_id,
      p_expected_revision: p_expected_revision,
    })

    if (error) {
      logServerError("restore", error)
      return {
        ok: false,
        error: mapTradeError(error),
        fieldErrors: {},
      }
    }

    return { ok: true, data: data as TradeRow }
  } catch (err: unknown) {
    logServerError("restore", err)
    return {
      ok: false,
      error: mapTradeError(err),
      fieldErrors: {},
    }
  }
}
