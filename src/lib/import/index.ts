import Papa from "papaparse"
import { tradeSchema } from "@/lib/trades/schema"

export const IMPORT_FIELDS = [
  "symbol",
  "side",
  "size",
  "entry_time",
  "entry_price",
  "exit_time",
  "exit_price",
  "stop_price",
  "fees",
  "trade_id",
  "file_pnl",
  "asset_class",
] as const

export type ImportField = (typeof IMPORT_FIELDS)[number]

export const REQUIRED_FIELDS: ImportField[] = ["symbol", "side", "size", "entry_time", "entry_price"]

export const FIELD_LABELS: Record<ImportField, string> = {
  symbol: "Symbol",
  side: "Side",
  size: "Size",
  entry_time: "Entry time",
  entry_price: "Entry price",
  exit_time: "Exit time",
  exit_price: "Exit price",
  stop_price: "Stop",
  fees: "Fees",
  trade_id: "Trade ID",
  file_pnl: "File P&L",
  asset_class: "Asset class",
}

export const MAX_FILE_SIZE = 2 * 1024 * 1024 // 2 MB
export const MAX_ROWS = 2000

export type RowStatus = "Ready" | "Duplicate" | "Unsupported" | "Error"

export interface ColumnMapping {
  [key: string]: ImportField | null
}

export interface ParsedCsv {
  headers: string[]
  rows: Record<string, string>[]
  errors: string[]
}

export interface NormalizedRow {
  symbol?: string
  side?: string
  size?: number
  entry_time?: string
  entry_price?: number
  exit_time?: string | null
  exit_price?: number | null
  stop_price?: number | null
  fees?: number
  trade_id?: string | null
  file_pnl?: number | null
  asset_class?: string
  [key: string]: unknown
}

export interface RowResult {
  rowIndex: number
  status: RowStatus
  reason?: string
  field?: string
  data?: NormalizedRow
  pnlDiffers?: boolean
  computedPnl?: number | null
  filePnl?: number | null
  grossPnl?: number | null
  netPnl?: number | null
  trade?: Record<string, unknown>
  hash?: string
}

export interface ImportSummary {
  total: number
  ready: number
  duplicate: number
  unsupported: number
  error: number
  pnlDiffers: number
}

export interface ImportResult {
  rows: RowResult[]
  summary: ImportSummary
}

// Parse CSV text
export function parseCsvText(text: string): ParsedCsv {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: false,
    transformHeader: (h: string) => h.trim(),
  })

  const errors: string[] = []
  if (result.errors && result.errors.length > 0) {
    for (const e of result.errors) {
      if (e.message) errors.push(e.message)
    }
  }

  const headers = result.meta?.fields ?? []
  const rows = result.data ?? []

  if (headers.length === 0) {
    errors.push("File has no headers.")
  }
  if (rows.length === 0) {
    errors.push("File is empty.")
  }

  return { headers, rows, errors }
}

// Check file limits
export function checkFileLimits(file: { name: string; size: number }): string | null {
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return "Only .csv files are allowed."
  }
  if (file.size > MAX_FILE_SIZE) {
    return "File is too large (max 2 MB)."
  }
  if (file.size === 0) {
    return "File is empty."
  }
  return null
}

// Suggest mappings from header names
export function suggestMappings(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {}
  const lower = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""))

  const fieldMatchers: Record<ImportField, string[]> = {
    symbol: ["symbol", "ticker", "instrument", "contract", "market"],
    side: ["side", "action", "direction", "type", "buysell", "position", "marketposition"],
    size: ["size", "qty", "quantity", "contracts", "volume", "lots", "filledqty"],
    entry_time: ["entrytime", "entrydate", "opentime", "opendate", "entry", "starttime", "opendatetime", "openedat", "opened"],
    exit_time: ["exittime", "exitdate", "closetime", "closedate", "exit", "closedatetime", "closedat", "closed"],
    entry_price: ["entryprice", "openprice", "entry", "price", "avgprice", "avgentryprice", "entryavgprice"],
    exit_price: ["exitprice", "closeprice", "avgexitprice", "exitavgprice"],
    stop_price: ["stop", "stopprice", "stoploss", "sl"],
    fees: ["fees", "commission", "costs", "cost"],
    trade_id: ["tradeid", "id", "externalid", "orderid", "execid", "executionid", "deal"],
    file_pnl: ["pnl", "profit", "profitloss", "netpnl", "realizedpnl", "pl", "grosspnl", "grosspnlnusd", "grosspnlusd"],
    asset_class: ["assetclass", "asset", "class", "instrumenttype"],
  }

  for (let i = 0; i < headers.length; i++) {
    const h = lower[i]
    let bestField: ImportField | null = null
    let bestLen = -1

    for (const field of IMPORT_FIELDS) {
      const matchers = fieldMatchers[field]
      if (!matchers) continue
      for (const m of matchers) {
        if (h === m || h.includes(m)) {
          if (m.length > bestLen) {
            bestLen = m.length
            bestField = field
          }
        }
      }
    }

    mapping[headers[i]] = bestField
  }

  // Ensure no duplicate mappings: if a field is matched twice, keep first header
  const used = new Set<ImportField>()
  for (const header of headers) {
    const f = mapping[header]
    if (f) {
      if (used.has(f)) {
        mapping[header] = null
      } else {
        used.add(f)
      }
    }
  }

  return mapping
}

// Check if a mapping has duplicate fields
export function hasDuplicateMapping(mapping: ColumnMapping): boolean {
  const used = new Set<ImportField>()
  for (const field of Object.values(mapping)) {
    if (field) {
      if (used.has(field)) return true
      used.add(field)
    }
  }
  return false
}

// Get the field mapped to a column
export function getMappedField(mapping: ColumnMapping, column: string): ImportField | null {
  return mapping[column] ?? null
}

// Check required fields are mapped
export function getMissingRequired(mapping: ColumnMapping): ImportField[] {
  const mapped = new Set(Object.values(mapping).filter(Boolean) as ImportField[])
  return REQUIRED_FIELDS.filter((f) => !mapped.has(f))
}

// Normalize side value
export function normalizeSide(value: string): string | null {
  const v = value.trim().toLowerCase()
  if (v === "buy" || v === "long" || v === "b") return "long"
  if (v === "sell" || v === "short" || v === "s") return "short"
  return null
}

// Normalize asset class
export function normalizeAssetClass(value: string): string | null {
  const v = value.trim().toLowerCase()
  if (v === "futures" || v === "future") return "futures"
  if (v === "forex" || v === "fx") return "forex"
  if (v === "equities" || v === "equity" || v === "stock" || v === "stocks") return "equities"
  return null
}

// Futures root extraction
export function extractFuturesRoot(symbol: string, instruments: { symbol: string; asset_class: string }[]): string {
  const s = symbol.trim().toUpperCase()
  // Try exact match
  const exact = instruments.find((i) => i.symbol === s && i.asset_class === "futures")
  if (exact) return s

  const futuresInsts = instruments.filter((i) => i.asset_class === "futures")

  // Space-separated contract (e.g. "NQ 03-27", "MNQ 06-26")
  if (s.includes(" ")) {
    const first = s.split(/\s+/)[0]
    const found = futuresInsts.find((i) => i.symbol === first)
    if (found) return first
  }

  // Compact month code (e.g. "ESH7", "NQH24") -> root is letters before month code letter + digits
  const monthCodeMatch = s.match(/^([A-Z]+)[FGHJKMNQUVXZ]\d{1,2}$/)
  if (monthCodeMatch) {
    const candidate = monthCodeMatch[1]
    const found = futuresInsts.find((i) => i.symbol === candidate)
    if (found) return candidate
  }

  // Generic: letters followed by digits (e.g. "NQ1", "ESZ24")
  const genericMatch = s.match(/^([A-Z]+)\d/)
  if (genericMatch) {
    const candidate = genericMatch[1]
    const found = futuresInsts.find((i) => i.symbol === candidate)
    if (found) return candidate
  }

  // Try extracting root by removing trailing digits/month codes (letters then optional space and digits/dashes)
  const rootMatch = s.match(/^([A-Z0-9]+?)[\s\-_]*\d/)
  if (rootMatch) {
    const candidate = rootMatch[1]
    const found = futuresInsts.find((i) => i.symbol === candidate)
    if (found) return candidate
  }

  // Prefix matching (longest instrument first)
  const sorted = [...futuresInsts].sort((a, b) => b.symbol.length - a.symbol.length)
  for (const inst of sorted) {
    if (s.startsWith(inst.symbol)) {
      const rest = s.slice(inst.symbol.length).trim()
      if (rest === "" || /^[\d\s\-_.]+$/.test(rest)) {
        return inst.symbol
      }
    }
  }

  return s
}

// Parse time value - returns ISO string or null
export function parseTimeValue(value: string, timeZone: string | null, hasOffset: boolean): string | null {
  const v = value.trim()
  if (!v) return null

  // ISO 8601 with offset
  const isoMatch = v.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/)
  if (isoMatch) {
    // If it has an offset, use as-is
    if (v.includes("Z") || /[+-]\d{2}/.test(v.slice(10))) {
      return v
    }
    // No offset - need timezone
    if (!timeZone) return null // will be error
    // Convert local to ISO
    try {
      const normalized = v.replace(" ", "T")
      return localToIsoImport(normalized, timeZone)
    } catch {
      return null
    }
  }

  // YYYY-MM-DD HH:mm:ss or YYYY.MM.DD HH:mm:ss
  const spaceMatch = v.match(/^(\d{4})[-.](\d{2})[-.](\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (spaceMatch) {
    const [, y, m, d, hh, mm, ss] = spaceMatch
    const local = `${y}-${m}-${d}T${hh}:${mm}:${ss ?? "00"}`
    if (!timeZone) return null // need timezone
    try {
      return localToIsoImport(local, timeZone)
    } catch {
      return null
    }
  }

  // ISO with space separator
  const isoSpaceMatch = v.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/)
  if (isoSpaceMatch) {
    const local = `${isoSpaceMatch[1]}T${isoSpaceMatch[2]}`
    if (!timeZone) return null
    try {
      return localToIsoImport(local, timeZone)
    } catch {
      return null
    }
  }

  return null
}

// Check if a time string has an offset
export function timeHasOffset(value: string): boolean {
  const v = value.trim()
  return v.includes("Z") || /[+-]\d{2}(:?\d{2})?$/.test(v) || /[+-]\d{2}:\d{2}$/.test(v)
}

// Need to import localToIso
import { localToIso } from "@/lib/trades/timezone"

function localToIsoImport(local: string, timeZone: string): string {
  return localToIso(local, timeZone)
}

// Parse number
export function parseNumber(value: string): number | null {
  const v = value.trim()
  if (v === "") return null
  const n = Number(v)
  if (isNaN(n)) return null
  return n
}

// Compute P&L mirroring 003_trades.sql formula
export function computePnl(params: {
  side: string
  size: number
  entry_price: number
  exit_price: number
  point_value: number
  fees: number
}): number {
  const direction = params.side === "long" ? 1 : -1
  return Math.round(((params.exit_price - params.entry_price) * direction * params.size * params.point_value - params.fees) * 100) / 100
}

// Compute risk multiple
export function computeRMultiple(params: {
  pnl: number
  entry_price: number
  stop_price: number
  size: number
  point_value: number
}): number | null {
  const v_risk = Math.abs(params.entry_price - params.stop_price) * params.size * params.point_value
  if (v_risk > 0) {
    return Math.round((params.pnl / v_risk) * 10000) / 10000
  }
  return null
}

// Generate stable hash for a trade (when no trade ID)
export function stableHash(trade: Record<string, unknown>): string {
  const keys = ["asset_class", "symbol", "side", "size", "entry_time", "entry_price", "exit_time", "exit_price", "stop_price", "fees"]
  const parts = keys.map((k) => `${k}=${trade[k] ?? ""}`).join("|")
  // Simple hash
  let hash = 0
  for (let i = 0; i < parts.length; i++) {
    const char = parts.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash
  }
  return `hash_${Math.abs(hash).toString(36)}`
}

// Check P&L differs
export function pnlDiffers(filePnl: number, computedGross: number, computedNet: number): boolean {
  const grossDiff = Math.abs(filePnl - computedGross)
  const netDiff = Math.abs(filePnl - computedNet)
  return grossDiff > 0.01 && netDiff > 0.01
}

// Process a single row
export function processRow(
  rawRow: Record<string, string>,
  mapping: ColumnMapping,
  headers: string[],
  timeZone: string | null,
  accountCurrency: string,
  instruments: { id: string; asset_class: string; symbol: string; point_value: number; currency: string }[],
  existingTradeIds: Set<string>,
  existingHashes: Set<string>,
  fileSeenIds: Set<string>,
  fileSeenHashes: Set<string>,
  defaultAssetClass?: string | null,
): RowResult {
  const rowIndex = 0 // will be set by caller

  // Build mapped values
  const mapped: Record<string, string> = {}
  for (const header of headers) {
    const field = mapping[header]
    if (field) {
      mapped[field] = rawRow[header] ?? ""
    }
  }

  // Check required fields
  for (const field of REQUIRED_FIELDS) {
    if (!mapped[field] || mapped[field].trim() === "") {
      return {
        rowIndex,
        status: "Error",
        reason: `${FIELD_LABELS[field]} is required.`,
        field,
      }
    }
  }

  // Normalize side
  const side = normalizeSide(mapped.side)
  if (!side) {
    return {
      rowIndex,
      status: "Error",
      reason: "Side must be Buy/Long or Sell/Short.",
      field: "side",
    }
  }

  // Parse size
  const size = parseNumber(mapped.size)
  if (size === null || size <= 0) {
    return {
      rowIndex,
      status: "Error",
      reason: "Size must be a positive number.",
      field: "size",
    }
  }

  // Parse entry price
  const entryPrice = parseNumber(mapped.entry_price)
  if (entryPrice === null || entryPrice <= 0) {
    return {
      rowIndex,
      status: "Error",
      reason: "Entry price must be greater than zero.",
      field: "entry_price",
    }
  }

  // Parse exit price if present
  let exitPrice: number | null = null
  if (mapped.exit_price && mapped.exit_price.trim() !== "") {
    exitPrice = parseNumber(mapped.exit_price)
    if (exitPrice === null || exitPrice <= 0) {
      return {
        rowIndex,
        status: "Error",
        reason: "Exit price must be greater than zero.",
        field: "exit_price",
      }
    }
  }

  // Parse stop price if present
  let stopPrice: number | null = null
  if (mapped.stop_price && mapped.stop_price.trim() !== "") {
    stopPrice = parseNumber(mapped.stop_price)
    if (stopPrice === null || stopPrice <= 0) {
      return {
        rowIndex,
        status: "Error",
        reason: "Stop price must be greater than zero.",
        field: "stop_price",
      }
    }
  }

  // Parse fees if present (absolute value)
  let fees = 0
  if (mapped.fees && mapped.fees.trim() !== "") {
    const f = parseNumber(mapped.fees)
    if (f === null) {
      return {
        rowIndex,
        status: "Error",
        reason: "Fees must be a number.",
        field: "fees",
      }
    }
    fees = Math.abs(f)
  }

  // Parse symbol
  const rawSymbol = mapped.symbol.trim().toUpperCase()

  // Determine asset class
  let assetClass: string | null = null
  if (mapped.asset_class && mapped.asset_class.trim() !== "") {
    assetClass = normalizeAssetClass(mapped.asset_class)
    if (!assetClass) {
      // Maybe it's a symbol-like asset class? Try treating as-is
      assetClass = mapped.asset_class.trim().toLowerCase()
      if (!["futures", "forex", "equities"].includes(assetClass)) {
        assetClass = null
      }
    }
  }

  // If no asset class specified, we need to determine it
  // Check if symbol matches an instrument
  if (!assetClass) {
    // Try to find in instruments
    const found = instruments.find((i) => i.symbol === rawSymbol)
    if (found) {
      assetClass = found.asset_class
    }
  }

  // Handle futures root extraction
  let symbol = rawSymbol
  if (assetClass === "futures" || !assetClass) {
    const futuresInsts = instruments.filter((i) => i.asset_class === "futures")
    const root = extractFuturesRoot(rawSymbol, futuresInsts)
    if (root !== rawSymbol) {
      // Check if root is in instruments
      const rootInst = futuresInsts.find((i) => i.symbol === root)
      if (rootInst) {
        symbol = root
        if (!assetClass) assetClass = "futures"
      }
    }
  }

  // If still no asset class, check instruments again with resolved symbol
  if (!assetClass) {
    const found = instruments.find((i) => i.symbol === symbol)
    if (found) {
      assetClass = found.asset_class
    }
  }

  // Fall back to default asset class for the file
  if (!assetClass && defaultAssetClass) {
    const normalized = normalizeAssetClass(defaultAssetClass)
    if (normalized) assetClass = normalized
    else if (["futures", "forex", "equities"].includes(defaultAssetClass)) assetClass = defaultAssetClass
  }

  // Validate asset class
  if (!assetClass || !["futures", "forex", "equities"].includes(assetClass)) {
    return {
      rowIndex,
      status: "Unsupported",
      reason: "Unknown asset class.",
    }
  }

  // Check if instrument exists (for futures/forex)
  if (assetClass !== "equities") {
    const inst = instruments.find((i) => i.asset_class === assetClass && i.symbol === symbol)
    if (!inst) {
      return {
        rowIndex,
        status: "Unsupported",
        reason: "Unknown instrument.",
      }
    }
  }

  // Parse times
  const hasEntryOffset = timeHasOffset(mapped.entry_time)
  const tz = hasEntryOffset ? null : timeZone

  if (!hasEntryOffset && !timeZone) {
    return {
      rowIndex,
      status: "Error",
      reason: "Time zone is required.",
      field: "entry_time",
    }
  }

  const entryTimeIso = parseTimeValue(mapped.entry_time, tz, hasEntryOffset)
  if (!entryTimeIso) {
    return {
      rowIndex,
      status: "Error",
      reason: "Entry time is invalid or nonexistent.",
      field: "entry_time",
    }
  }

  // Validate entry time is not in future (basic check, skip for now)

  let exitTimeIso: string | null = null
  if (mapped.exit_time && mapped.exit_time.trim() !== "") {
    const hasExitOffset = timeHasOffset(mapped.exit_time)
    const exitTz = hasExitOffset ? null : timeZone
    if (!hasExitOffset && !timeZone) {
      return {
        rowIndex,
        status: "Error",
        reason: "Time zone is required.",
        field: "exit_time",
      }
    }
    exitTimeIso = parseTimeValue(mapped.exit_time, exitTz, hasExitOffset)
    if (!exitTimeIso) {
      return {
        rowIndex,
        status: "Error",
        reason: "Exit time is invalid or nonexistent.",
        field: "exit_time",
      }
    }
  }

  // Exit time/price consistency
  if ((exitTimeIso === null) !== (exitPrice === null)) {
    return {
      rowIndex,
      status: "Error",
      reason: "Exit time and exit price must be given together.",
      field: "exit_time",
    }
  }

  // Exit time before entry time
  if (exitTimeIso && new Date(exitTimeIso) < new Date(entryTimeIso)) {
    return {
      rowIndex,
      status: "Error",
      reason: "Exit time is before entry time.",
      field: "exit_time",
    }
  }

  // Futures size must be whole
  if (assetClass === "futures" && !Number.isInteger(size)) {
    return {
      rowIndex,
      status: "Error",
      reason: "Futures size must be whole contracts.",
      field: "size",
    }
  }

  // Build trade object
  const trade: Record<string, unknown> = {
    asset_class: assetClass,
    symbol,
    side,
    size,
    entry_time: entryTimeIso,
    entry_price: entryPrice,
  }
  if (exitTimeIso) trade.exit_time = exitTimeIso
  if (exitPrice !== null) trade.exit_price = exitPrice
  if (stopPrice !== null) trade.stop_price = stopPrice
  if (fees !== 0) trade.fees = fees
  else trade.fees = 0

  // Point value from instrument
  let pointValue = 1
  if (assetClass !== "equities") {
    const inst = instruments.find((i) => i.asset_class === assetClass && i.symbol === symbol)
    if (inst) pointValue = inst.point_value
  }

  // Trade ID / external_id
  const tradeId = mapped.trade_id && mapped.trade_id.trim() !== "" ? mapped.trade_id.trim() : null
  if (tradeId) trade.external_id = tradeId

  // File P&L
  let filePnl: number | null = null
  if (mapped.file_pnl && mapped.file_pnl.trim() !== "") {
    filePnl = parseNumber(mapped.file_pnl)
  }

  // Validate with tradeSchema
  const tradeSchemaResult = tradeSchema.safeParse(trade as Record<string, unknown>)
  if (!tradeSchemaResult.success) {
    const firstIssue = tradeSchemaResult.error.issues[0]
    return {
      rowIndex,
      status: "Error",
      reason: firstIssue.message,
      field: firstIssue.path[0] as string | undefined,
    }
  }

  // Duplicate check
  let hash: string | null = null
  if (tradeId) {
    if (existingTradeIds.has(tradeId) || fileSeenIds.has(tradeId)) {
      return {
        rowIndex,
        status: "Duplicate",
        reason: "Duplicate trade ID.",
        trade,
        hash: tradeId,
      }
    }
  } else {
    hash = stableHash(trade)
    if (existingHashes.has(hash) || fileSeenHashes.has(hash)) {
      return {
        rowIndex,
        status: "Duplicate",
        reason: "Duplicate trade.",
        trade,
        hash,
      }
    }
  }

  // P&L check
  let pnlDiffersFlag = false
  let computedPnl: number | null = null
  let grossPnl: number | null = null
  let netPnl: number | null = null

  if (exitTimeIso && exitPrice !== null) {
    computedPnl = computePnl({
      side,
      size,
      entry_price: entryPrice,
      exit_price: exitPrice,
      point_value: pointValue,
      fees,
    })
    grossPnl = computePnl({
      side,
      size,
      entry_price: entryPrice,
      exit_price: exitPrice,
      point_value: pointValue,
      fees: 0,
    })
    netPnl = computedPnl

    if (filePnl !== null) {
      pnlDiffersFlag = pnlDiffers(filePnl, grossPnl, netPnl)
    }
  }

  // Track seen
  if (tradeId) {
    fileSeenIds.add(tradeId)
  } else if (hash) {
    fileSeenHashes.add(hash)
  }

  return {
    rowIndex,
    status: "Ready",
    trade,
    pnlDiffers: pnlDiffersFlag,
    computedPnl,
    filePnl,
    grossPnl,
    netPnl,
    hash: tradeId ?? hash ?? undefined,
  }
}

// Process entire import
export function processImport(
  csvText: string,
  mapping: ColumnMapping,
  timeZone: string | null,
  accountCurrency: string,
  instruments: { id: string; asset_class: string; symbol: string; point_value: number; currency: string }[],
  existingTrades: { external_id: string | null }[] = [],
  defaultAssetClass?: string | null,
): ImportResult {
  const parsed = parseCsvText(csvText)

  if (parsed.errors.length > 0 && parsed.rows.length === 0) {
    return {
      rows: [],
      summary: { total: 0, ready: 0, duplicate: 0, unsupported: 0, error: 0, pnlDiffers: 0 },
    }
  }

  // Check row limit
  if (parsed.rows.length > MAX_ROWS) {
    // Still process but mark as error? Or truncate?
    // We'll process first MAX_ROWS
  }

  const existingTradeIds = new Set(existingTrades.map((t) => t.external_id).filter(Boolean) as string[])
  const existingHashes = new Set<string>()

  const fileSeenIds = new Set<string>()
  const fileSeenHashes = new Set<string>()

  const rows: RowResult[] = []

  for (let i = 0; i < Math.min(parsed.rows.length, MAX_ROWS); i++) {
    const row = parsed.rows[i]
    const result = processRow(
      row,
      mapping,
      parsed.headers,
      timeZone,
      accountCurrency,
      instruments,
      existingTradeIds,
      existingHashes,
      fileSeenIds,
      fileSeenHashes,
      defaultAssetClass,
    )
    result.rowIndex = i + 1 // 1-based for display
    rows.push(result)
  }

  // Summary
  const summary: ImportSummary = {
    total: rows.length,
    ready: rows.filter((r) => r.status === "Ready").length,
    duplicate: rows.filter((r) => r.status === "Duplicate").length,
    unsupported: rows.filter((r) => r.status === "Unsupported").length,
    error: rows.filter((r) => r.status === "Error").length,
    pnlDiffers: rows.filter((r) => r.pnlDiffers).length,
  }

  return { rows, summary }
}

// Validate file
export function validateFile(file: File): string | null {
  return checkFileLimits({ name: file.name, size: file.size })
}
