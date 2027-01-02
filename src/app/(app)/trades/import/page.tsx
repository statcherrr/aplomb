"use client"

import { useCallback, useEffect, useState } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import {
  IMPORT_FIELDS,
  FIELD_LABELS,
  REQUIRED_FIELDS,
  MAX_ROWS,
  parseCsvText,
  suggestMappings,
  hasDuplicateMapping,
  getMissingRequired,
  processImport,
  validateFile,
  timeHasOffset,
  type ColumnMapping,
  type RowResult,
  type ImportSummary,
  type RowStatus,
  type ImportField,
} from "@/lib/import/index"

type Account = { id: string; name: string; currency: string }
type Profile = { timezone: string }
type Instrument = { id: string; asset_class: string; symbol: string; name: string; point_value: number; currency: string }

const TIMEZONES = ["UTC", ...Intl.supportedValuesOf("timeZone").filter((z) => z !== "UTC")]

export default function ImportPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawAccountId = searchParams.get("account")

  const [accounts, setAccounts] = useState<Account[]>([])
  const [profile, setProfile] = useState<Profile | null>(null)
  const [instruments, setInstruments] = useState<Instrument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // File state
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [csvText, setCsvText] = useState<string | null>(null)
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<Record<string, string>[]>([])

  // Mapping
  const [mapping, setMapping] = useState<ColumnMapping>({})
  const [mappingError, setMappingError] = useState<string | null>(null)

  // Time zone
  const [timeZone, setTimeZone] = useState<string>("")
  const [tzError, setTzError] = useState<string | null>(null)

  // Default asset class for file
  const [defaultAssetClass, setDefaultAssetClass] = useState<string>("")

  // Preview
  const [preview, setPreview] = useState<{ rows: RowResult[]; summary: ImportSummary } | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>("")

  // Selected account
  const selectedAccountId = rawAccountId || (accounts.length > 0 ? accounts[0].id : undefined)
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId)
  const showAccountSelector = accounts.length > 1
  const tz = profile?.timezone ?? "UTC"

  const loadData = useCallback(async () => {
    setError(null)
    try {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        setError("Something went wrong. Try again.")
        setLoading(false)
        return
      }
      const { data: profileData } = await supabase.from("profiles").select("timezone").eq("id", userData.user.id).maybeSingle()
      setProfile(profileData as Profile | null)
      const { data: accountData, error: acctError } = await supabase
        .from("trading_accounts")
        .select("id, name, currency")
        .eq("user_id", userData.user.id)
        .is("archived_at", null)
        .order("created_at", { ascending: true })
      if (acctError) {
        setError("Something went wrong. Try again.")
        setLoading(false)
        return
      }
      const accts = (accountData as Account[]) ?? []
      setAccounts(accts)
      const { data: instrData } = await supabase.from("instruments").select("*").order("symbol")
      setInstruments((instrData as Instrument[]) ?? [])
      setLoading(false)
    } catch {
      setError("Something went wrong. Try again.")
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData()
    }, 0)
    return () => clearTimeout(timer)
  }, [loadData])

  const handleAccountChange = (val: string | null) => {
    if (val) {
      setPreview(null)
      router.push(`?account=${val}`)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return

    setFile(f)
    setFileError(null)
    setCsvText(null)
    setHeaders([])
    setRows([])
    setMapping({})
    setPreview(null)
    setMappingError(null)

    // Check file limits
    const err = validateFile(f)
    if (err) {
      setFileError(err)
      return
    }

    // Read file
    const reader = new FileReader()
    reader.onload = (ev) => {
      const text = ev.target?.result as string
      try {
        const parsed = parseCsvText(text)
        if (parsed.errors.length > 0 && parsed.rows.length === 0) {
          setFileError(parsed.errors[0] || "Could not parse file.")
          return
        }
        if (parsed.rows.length > MAX_ROWS) {
          setFileError(`Too many rows (max ${MAX_ROWS}).`)
          return
        }
        setCsvText(text)
        setHeaders(parsed.headers)
        setRows(parsed.rows)
        // Suggest mappings
        const suggested = suggestMappings(parsed.headers)
        setMapping(suggested)
      } catch {
        setFileError("Could not read file.")
      }
    }
    reader.onerror = () => {
      setFileError("Could not read file.")
    }
    reader.readAsText(f)
  }

  const handleMappingChange = (column: string, field: string) => {
    setMapping((prev) => ({
      ...prev,
      [column]: field === "" ? null : (field as ImportField),
    }))
    setMappingError(null)
    setPreview(null)
  }

  const handlePreview = async () => {
    if (!csvText) {
      setFileError("Please select a file first.")
      return
    }

    // Check mapping
    const missing = getMissingRequired(mapping)
    if (missing.length > 0) {
      setMappingError(`${FIELD_LABELS[missing[0]]} is required.`)
      return
    }

    if (hasDuplicateMapping(mapping)) {
      setMappingError("One column cannot fill two fields.")
      return
    }

    // Check time zone
    // Determine if any times lack offset
    const needsTz = rows.some((row) => {
      for (const header of headers) {
        const field = mapping[header]
        if (field === "entry_time" || field === "exit_time") {
          const val = row[header]
          if (val && !timeHasOffset(val)) {
            return true
          }
        }
      }
      return false
    })

    if (needsTz && !timeZone) {
      setTzError("Time zone is required.")
      return
    }
    setTzError(null)

    if (!selectedAccountId) return

    // Read-only: IDs already saved in this account, for the duplicate check.
    const { data: existing, error: existingError } = await createClient()
      .from("trades")
      .select("external_id")
      .eq("account_id", selectedAccountId)
      .not("external_id", "is", null)
    if (existingError) {
      setMappingError("Could not check for duplicates. Try again.")
      return
    }

    // Process import
    const result = processImport(
      csvText,
      mapping,
      timeZone || null,
      selectedAccount?.currency ?? "USD",
      instruments,
      (existing as { external_id: string | null }[] | null) ?? [],
      defaultAssetClass || null,
    )

    setPreview(result)
  }

  const filteredRows = preview
    ? statusFilter
      ? preview.rows.filter((r) => r.status === statusFilter)
      : preview.rows
    : []

  if (loading) {
    return (
      <section className="p-4 min-h-screen">
        <h1 className="text-2xl font-bold text-text mb-4">Import CSV</h1>
        <div className="space-y-3">
          <div className="h-20 rounded-lg bg-surface animate-pulse" />
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="p-4 min-h-screen">
        <h1 className="text-2xl font-bold text-text mb-4">Import CSV</h1>
        <p className="text-muted mb-2">{error}</p>
        <Button variant="outline" onClick={() => { setLoading(true); void loadData() }}>Retry</Button>
      </section>
    )
  }

  return (
    <section className="max-w-none p-4 space-y-4">
      <header className="border-b pb-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h1 className="text-2xl font-bold text-text">Import CSV</h1>
          {showAccountSelector && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted">Account:</span>
              <Select value={selectedAccountId ?? ""} onValueChange={handleAccountChange}>
                <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
                <SelectContent>
                  {accounts.map((acct) => (
                    <SelectItem key={acct.id} value={acct.id}>{acct.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button variant="outline" onClick={() => router.push("/trades")}>Back to trades</Button>
        </div>
      </header>

      {/* File upload */}
      <Card className="p-4">
        <CardHeader>
          <CardTitle className="text-sm">Choose file</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Input
            type="file"
            accept=".csv"
            aria-label="CSV file"
            onChange={handleFileChange}
          />
          {fileError && (
            <p className="text-text text-sm border-l-2 border-border-strong bg-surface-2 px-3 py-2" role="alert">
              Error: {fileError}
            </p>
          )}
          {file && !fileError && (
            <p className="text-sm text-muted">{file.name} ({rows.length} rows)</p>
          )}
        </CardContent>
      </Card>

      {/* Column mapping */}
      {headers.length > 0 && (
        <Card className="p-4">
          <CardHeader>
            <CardTitle className="text-sm">Column mapping</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {headers.map((header) => (
              <div key={header} className="flex items-center gap-2">
                <span className="text-sm font-geist-mono w-40 truncate">{header}</span>
                <Select
                  value={mapping[header] ?? ""}
                  onValueChange={(v) => handleMappingChange(header, v ?? "")}
                >
                  <SelectTrigger aria-label={`Map ${header}`}>
                    <SelectValue placeholder="— (not mapped)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">— (not mapped)</SelectItem>
                    {IMPORT_FIELDS.map((field) => (
                      <SelectItem key={field} value={field}>{FIELD_LABELS[field]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
            {mappingError && (
              <p className="text-text text-sm border-l-2 border-border-strong bg-surface-2 px-3 py-2" role="alert">
                Error: {mappingError}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Time zone */}
      {headers.length > 0 && (
        <Card className="p-4">
          <CardHeader>
            <CardTitle className="text-sm">Time zone</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Select value={timeZone} onValueChange={(v) => { if (v) { setTimeZone(v); setPreview(null) } }}>
              <SelectTrigger aria-label="Time zone">
                <SelectValue placeholder="Select time zone" />
              </SelectTrigger>
              <SelectContent>
                {TIMEZONES.map((tz) => (
                  <SelectItem key={tz} value={tz}>{tz}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {tzError && (
              <p className="text-text text-sm border-l-2 border-border-strong bg-surface-2 px-3 py-2" role="alert">
                Error: {tzError}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Default asset class */}
      {headers.length > 0 && (
        <Card className="p-4">
          <CardHeader>
            <CardTitle className="text-sm">Default asset class (if not mapped)</CardTitle>
          </CardHeader>
          <CardContent>
            <Select value={defaultAssetClass} onValueChange={(v) => { if (v) { setDefaultAssetClass(v); setPreview(null) } }}>
              <SelectTrigger aria-label="Default asset class">
                <SelectValue placeholder="Select asset class" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="futures">Futures</SelectItem>
                <SelectItem value="forex">Forex</SelectItem>
                <SelectItem value="equities">Equities</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      )}

      {/* Preview button */}
      {headers.length > 0 && (
        <div className="flex gap-2">
          <Button onClick={() => void handlePreview()}>Preview</Button>
        </div>
      )}

      {/* Summary */}
      {preview && (
        <Card className="p-4">
          <CardHeader>
            <CardTitle className="text-sm">Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-4 text-sm">
              <span>Total: {preview.summary.total}</span>
              <span>Ready: {preview.summary.ready}</span>
              <span>Duplicate: {preview.summary.duplicate}</span>
              <span>Unsupported: {preview.summary.unsupported}</span>
              <span>Error: {preview.summary.error}</span>
              <span>P&L differs: {preview.summary.pnlDiffers}</span>
            </div>
            <div className="mt-2 flex gap-2">
              <Button
                variant={statusFilter === "" ? "primary" : "outline"}
                size="sm"
                onClick={() => setStatusFilter("")}
              >
                All
              </Button>
              {(["Ready", "Duplicate", "Unsupported", "Error"] as RowStatus[]).map((s) => (
                <Button
                  key={s}
                  variant={statusFilter === s ? "primary" : "outline"}
                  size="sm"
                  onClick={() => setStatusFilter(s)}
                >
                  {s}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Preview table */}
      {preview && (
        <Card className="p-4">
          <CardHeader>
            <CardTitle className="text-sm">Preview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2">#</th>
                    <th className="text-left p-2">Status</th>
                    <th className="text-left p-2">Symbol</th>
                    <th className="text-left p-2">Side</th>
                    <th className="text-left p-2">Size</th>
                    <th className="text-left p-2">Entry time</th>
                    <th className="text-left p-2">Entry price</th>
                    <th className="text-left p-2">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => (
                    <tr key={row.rowIndex} className="border-b">
                      <td className="p-2 font-geist-mono">{row.rowIndex}</td>
                      <td className="p-2">
                        <span className={
                          row.status === "Ready" ? "text-text" :
                          row.status === "Duplicate" ? "text-muted" :
                          row.status === "Unsupported" ? "text-muted" :
                          "text-muted"
                        }>
                          {row.status}
                        </span>
                        {row.pnlDiffers && (
                          <span className="ml-1 text-xs text-muted">(P&L differs)</span>
                        )}
                      </td>
                      <td className="p-2 font-geist-mono">{row.trade?.symbol as string ?? "—"}</td>
                      <td className="p-2">{row.trade?.side as string ?? "—"}</td>
                      <td className="p-2 font-geist-mono">{row.trade?.size as number ?? "—"}</td>
                      <td className="p-2 font-geist-mono text-xs">{row.trade?.entry_time as string ?? "—"}</td>
                      <td className="p-2 font-geist-mono">{row.trade?.entry_price as number ?? "—"}</td>
                      <td className="p-2 text-xs text-muted">
                        {row.reason ?? (row.pnlDiffers ? `File P&L: ${row.filePnl}, Computed: ${row.computedPnl}` : "")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <footer className="mt-4 text-xs text-muted-foreground">
        Import preview only. No trades are saved.
      </footer>
    </section>
  )
}
