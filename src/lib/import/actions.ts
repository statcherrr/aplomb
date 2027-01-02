"use server"

import { createClient } from "@/lib/supabase/server"
import { processImport, type ImportResult, validateFile } from "@/lib/import/index"

type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

async function requireUser(): Promise<{ supabase: Awaited<ReturnType<typeof createClient>>; user: { id: string } }> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) {
    throw new Error("Unauthenticated")
  }
  return { supabase, user: data.user }
}

export async function csvImportAction(
  file: File,
  timeZone: string | null,
  accountId: string,
): Promise<ActionResult<ImportResult>> {
  if (!timeZone) {
    return { ok: false, error: "Time zone is required to parse timestamps." }
  }

  const fileError = validateFile(file)
  if (fileError) {
    return { ok: false, error: fileError }
  }

  const text = await file.text()

  const { supabase } = await requireUser()

  const { data: instData, error: instError } = await supabase
    .from("instruments")
    .select("id, asset_class, symbol, point_value, currency")

  if (instError) {
    return { ok: false, error: "Failed to load instruments." }
  }

  const instruments = (instData as Array<{ id: string; asset_class: string; symbol: string; point_value: number; currency: string }>) || []

  const { data: tradeData } = await supabase
    .from("trades")
    .select("external_id")
    .eq("account_id", accountId)

  const existingTrades = (tradeData as Array<{ external_id: string | null }>) || []

  const result = processImport(
    text,
    {},
    timeZone,
    "USD",
    instruments,
    existingTrades,
  )

  return { ok: true, data: result }
}
