"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetClose } from "@/components/ui/sheet"
import { createClient } from "@/lib/supabase/client"
import { createTradeAction, type TradeRow } from "@/lib/trades/actions"
import { tradeSchema, sizeLabelFor, ASSET_CLASSES, SIDES } from "@/lib/trades/schema"
import { mapZodIssuesToFieldErrors } from "@/lib/trades/errors"
import { localToIso } from "@/lib/trades/timezone"
import { Num } from "@/components/ui/num"

type Account = { id: string; name: string; currency: string }
type Profile = { timezone: string }
type Instrument = { id: string; asset_class: string; symbol: string; name: string; point_value: number; currency: string }

const PAGE_SIZE = 50

export default function TradesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawAccountId = searchParams.get("account")

  const [accounts, setAccounts] = useState<Account[]>([])
  const [profile, setProfile] = useState<Profile | null>(null)
  const [instruments, setInstruments] = useState<Instrument[]>([])
  const [trades, setTrades] = useState<TradeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  // pagination
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  // filters
  const [filterSymbol, setFilterSymbol] = useState("")
  const [filterSide, setFilterSide] = useState("")
  const [filterAssetClass, setFilterAssetClass] = useState("")
  const [filterStatus, setFilterStatus] = useState("")
  const [filterFrom, setFilterFrom] = useState("")
  const [filterTo, setFilterTo] = useState("")

  // add sheet
  const [sheetOpen, setSheetOpen] = useState(false)
  const [assetClass, setAssetClass] = useState<"futures" | "forex" | "equities">("futures")
  const [symbol, setSymbol] = useState("")
  const [side, setSide] = useState<"long" | "short">("long")
  const [size, setSize] = useState("")
  const [entryTime, setEntryTime] = useState("")
  const [entryPrice, setEntryPrice] = useState("")
  const [exitTime, setExitTime] = useState("")
  const [exitPrice, setExitPrice] = useState("")
  const [stopPrice, setStopPrice] = useState("")
  const [fees, setFees] = useState("")
  const [setup, setSetup] = useState("")
  const [notes, setNotes] = useState("")
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const submittingRef = useRef(false)

  // detail drawer
  const [detailOpen, setDetailOpen] = useState(false)
  const [selectedTrade, setSelectedTrade] = useState<TradeRow | null>(null)

  const selectedAccountId = rawAccountId || (accounts.length > 0 ? accounts[0].id : undefined)
  const showAccountSelector = accounts.length > 1
  const tz = profile?.timezone ?? "UTC"

  const hasActiveFilters = Boolean(filterSymbol || filterSide || filterAssetClass || filterStatus || filterFrom || filterTo)

  const loadTrades = useCallback(async (accountId: string, currentOffset: number, append: boolean, filters: {
    symbol: string; side: string; assetClass: string; status: string; from: string; to: string
  }) => {
    const supabase = createClient()
    let q = supabase.from("trades").select("*").eq("account_id", accountId).is("deleted_at", null)
    if (filters.symbol.trim()) q = q.ilike("symbol", filters.symbol.trim())
    if (filters.side) q = q.eq("side", filters.side)
    if (filters.assetClass) q = q.eq("asset_class", filters.assetClass)
    if (filters.status === "open") q = q.is("exit_time", null)
    if (filters.status === "closed") q = q.not("exit_time", "is", null)
    if (filters.from) {
      try { q = q.gte("entry_time", localToIso(filters.from + "T00:00:00", tz)) } catch { /* ignore */ }
    }
    if (filters.to) {
      try { q = q.lte("entry_time", localToIso(filters.to + "T23:59:59", tz)) } catch { /* ignore */ }
    }
    q = q.order("entry_time", { ascending: false }).range(currentOffset, currentOffset + PAGE_SIZE - 1)
    const { data, error: fetchError } = await q
    if (fetchError) {
      setError("Something went wrong. Try again.")
      return
    }
    const rows = (data as TradeRow[]) ?? []
    if (append) setTrades((prev) => [...prev, ...rows])
    else setTrades(rows)
    setHasMore(rows.length === PAGE_SIZE)
  }, [tz])

  const loadData = useCallback(async () => {
    setError(null)
    try {
      const supabase = createClient()
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) { setError("Something went wrong. Try again."); setLoading(false); return }
      const { data: profileData } = await supabase.from("profiles").select("timezone").eq("id", userData.user.id).maybeSingle()
      setProfile(profileData as Profile | null)
      const { data: accountData, error: acctError } = await supabase.from("trading_accounts").select("id, name, currency").eq("user_id", userData.user.id).is("archived_at", null).order("created_at", { ascending: true })
      if (acctError) { setError("Something went wrong. Try again."); setLoading(false); return }
      const accts = (accountData as Account[]) ?? []
      setAccounts(accts)
      // instruments
      const { data: instrData } = await supabase.from("instruments").select("*").order("symbol")
      setInstruments((instrData as Instrument[]) ?? [])
      const acctId = rawAccountId || (accts.length > 0 ? accts[0].id : undefined)
      if (acctId) {
        setOffset(0)
        await loadTrades(acctId, 0, false, { symbol: filterSymbol, side: filterSide, assetClass: filterAssetClass, status: filterStatus, from: filterFrom, to: filterTo })
      }
    } catch {
      setError("Something went wrong. Try again.")
    } finally {
      setLoading(false)
    }
  }, [rawAccountId, loadTrades, filterSymbol, filterSide, filterAssetClass, filterStatus, filterFrom, filterTo])

  useEffect(() => {
    const timer = setTimeout(() => { void loadData() }, 0)
    return () => clearTimeout(timer)
  }, [loadData])

  // Reload trades when account changes (via URL) - loadData handles initial; but filter changes need reload
  // We'll handle filter apply manually.

  const applyFilterToken = useRef(0)

  const applyFilters = useCallback(async () => {
    if (!selectedAccountId) return
    const token = ++applyFilterToken.current
    setOffset(0)
    setLoading(true)
    await loadTrades(selectedAccountId, 0, false, { symbol: filterSymbol, side: filterSide, assetClass: filterAssetClass, status: filterStatus, from: filterFrom, to: filterTo })
    setLoading(false)
    // Only apply if this is still the latest request
    if (applyFilterToken.current !== token) return
  }, [selectedAccountId, filterSymbol, filterSide, filterAssetClass, filterStatus, filterFrom, filterTo, loadTrades])

  // Auto-apply filters when they change
  useEffect(() => {
    if (!selectedAccountId || loading) return
    const t = setTimeout(() => { void applyFilters() }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterSymbol, filterSide, filterAssetClass, filterStatus, filterFrom, filterTo])

  const handleAccountChange = (val: string | null) => {
    if (val) router.push(`?account=${val}`)
  }

  const handleLoadMore = async () => {
    if (!selectedAccountId || loadingMore) return
    setLoadingMore(true)
    const newOffset = offset + PAGE_SIZE
    await loadTrades(selectedAccountId, newOffset, true, { symbol: filterSymbol, side: filterSide, assetClass: filterAssetClass, status: filterStatus, from: filterFrom, to: filterTo })
    setOffset(newOffset)
    setLoadingMore(false)
  }

  const clearFilters = () => {
    setFilterSymbol("")
    setFilterSide("")
    setFilterAssetClass("")
    setFilterStatus("")
    setFilterFrom("")
    setFilterTo("")
  }

  const openAddSheet = () => {
    setAssetClass("futures")
    setSymbol("")
    setSide("long")
    setSize("")
    setEntryTime("")
    setEntryPrice("")
    setExitTime("")
    setExitPrice("")
    setStopPrice("")
    setFees("")
    setSetup("")
    setNotes("")
    setFieldErrors({})
    setFormError(null)
    setSheetOpen(true)
  }

  const instrumentsForClass = instruments.filter((i) => i.asset_class === assetClass)

  const handleSubmit = async () => {
    if (!selectedAccountId) return
    if (pending || submittingRef.current) return
    submittingRef.current = true
    setPending(true)
    setStatusMessage(null)
    setFieldErrors({})
    setFormError(null)

    // Convert times
    let entryIso: string | undefined
    let exitIso: string | undefined
    try {
      if (entryTime.trim()) entryIso = localToIso(entryTime.trim(), tz)
    } catch {
      setFieldErrors((prev) => ({ ...prev, entry_time: "Enter a valid date and time." }))
      setPending(false)
      submittingRef.current = false
      return
    }
    try {
      if (exitTime.trim()) exitIso = localToIso(exitTime.trim(), tz)
    } catch {
      setFieldErrors((prev) => ({ ...prev, exit_time: "Enter a valid date and time." }))
      setPending(false)
      submittingRef.current = false
      return
    }

    const trade: Record<string, unknown> = {
      asset_class: assetClass,
      symbol: symbol.trim(),
      side,
      size: size === "" ? undefined : Number(size),
      entry_time: entryIso,
      entry_price: entryPrice === "" ? undefined : Number(entryPrice),
    }
    if (exitIso) trade.exit_time = exitIso
    if (exitPrice !== "") trade.exit_price = Number(exitPrice)
    if (stopPrice !== "") trade.stop_price = Number(stopPrice)
    if (fees !== "") trade.fees = Number(fees)
    if (setup.trim()) trade.setup = setup.trim()
    if (notes.trim()) trade.notes = notes.trim()

    const parsed = tradeSchema.safeParse(trade)
    if (!parsed.success) {
      setFieldErrors(mapZodIssuesToFieldErrors(parsed.error.issues))
      setFormError("Check the trade values and try again.")
      setPending(false)
      submittingRef.current = false
      return
    }

    try {
      const result = await createTradeAction(selectedAccountId, parsed.data as Record<string, unknown>)
      if (result.ok) {
        setSheetOpen(false)
        setOffset(0)
        await loadTrades(selectedAccountId, 0, false, { symbol: filterSymbol, side: filterSide, assetClass: filterAssetClass, status: filterStatus, from: filterFrom, to: filterTo })
      } else {
        if (result.fieldErrors && Object.keys(result.fieldErrors).length > 0) {
          setFieldErrors(result.fieldErrors)
        }
        setFormError(result.error)
        setStatusMessage(result.error)
      }
    } catch {
      setStatusMessage("Something went wrong. Try again.")
    } finally {
      setPending(false)
      submittingRef.current = false
    }
  }

  const handleRowClick = (t: TradeRow) => {
    setSelectedTrade(t)
    setDetailOpen(true)
  }


  const fmtDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(undefined, { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    } catch {
      return iso
    }
  }

  const fmtNum = (n: number | null) => {
    if (n === null || n === undefined) return "—"
    return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }

  if (loading && trades.length === 0 && accounts.length === 0) {
    return (
      <section className="p-4 min-h-screen">
        <h1 className="text-2xl font-bold text-text mb-4">Trades</h1>
        <div className="space-y-3">
          <div className="h-20 rounded-lg bg-surface animate-pulse" />
          <div className="h-20 rounded-lg bg-surface animate-pulse" />
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="p-4 min-h-screen">
        <h1 className="text-2xl font-bold text-text mb-4">Trades</h1>
        <p className="text-muted mb-2">{error}</p>
        <Button variant="outline" onClick={() => { setLoading(true); void loadData() }}>Retry</Button>
      </section>
    )
  }

  return (
    <section className="max-w-none p-4 space-y-4">
      <header className="border-b pb-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h1 className="text-2xl font-bold text-text">Trades</h1>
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
          <Button variant="outline" onClick={openAddSheet}>Add trade</Button>
        </div>
      </header>

      {statusMessage && (
        <div className="flex items-center gap-2">
          <p className="text-text text-sm border-l-2 border-border-strong bg-surface-2 px-3 py-2" role="alert">Error: {statusMessage}</p>
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
        <Input placeholder="Symbol" value={filterSymbol} onChange={(e) => setFilterSymbol(e.target.value)} />
        <Select value={filterSide} onValueChange={(v) => setFilterSide(v ?? "")}>
          <SelectTrigger><SelectValue placeholder="Side" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All sides</SelectItem>
            <SelectItem value="long">Long</SelectItem>
            <SelectItem value="short">Short</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterAssetClass} onValueChange={(v) => setFilterAssetClass(v ?? "")}>
          <SelectTrigger><SelectValue placeholder="Asset class" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All classes</SelectItem>
            <SelectItem value="futures">Futures</SelectItem>
            <SelectItem value="forex">Forex</SelectItem>
            <SelectItem value="equities">Equities</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v ?? "")}>
          <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
        <Input type="date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} />
        <Input type="date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} />
      </div>

      {trades.length === 0 ? (
        hasActiveFilters ? (
          <Card className="p-4">
            <CardHeader><CardTitle className="text-sm">No matches.</CardTitle></CardHeader>
            <CardContent>
              <Button variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="p-4">
            <CardHeader><CardTitle className="text-sm">No trades yet.</CardTitle></CardHeader>
            <CardDescription className="text-sm text-muted-foreground">Add your first trade.</CardDescription>
          </Card>
        )
      ) : (
        <div className="space-y-2">
          {/* header */}
          <div className="hidden md:grid md:grid-cols-8 gap-2 text-xs text-muted-foreground font-medium px-2">
            <div>Date/time</div>
            <div>Symbol</div>
            <div>Side</div>
            <div>Size</div>
            <div>Entry</div>
            <div>Exit</div>
            <div>Net P&L</div>
            <div>R</div>
          </div>
          {trades.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleRowClick(t)}
              className="w-full text-left grid grid-cols-2 md:grid-cols-8 gap-2 items-center px-2 py-2 rounded-md border border-border hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong"
            >
              <div className="text-xs text-muted-foreground md:text-text md:text-sm font-geist-mono">{fmtDate(t.entry_time)}</div>
              <div className="font-geist-mono text-sm">{t.symbol}</div>
              <div className="text-sm capitalize">{t.side}</div>
              <div className="font-geist-mono text-sm">{t.size}</div>
              <div className="font-geist-mono text-sm">{fmtNum(t.entry_price)}</div>
              <div className="font-geist-mono text-sm">{t.exit_price !== null ? fmtNum(t.exit_price) : "Open"}</div>
              <div className="font-geist-mono text-sm">
                {t.pnl !== null ? <Num value={t.pnl} sign color={t.pnl >= 0 ? "up" : "down"} /> : <span className="text-muted">Open</span>}
              </div>
              <div className="font-geist-mono text-sm">
                {t.pnl === null ? <span className="text-muted">Open</span> : t.r_multiple !== null ? <Num value={t.r_multiple} /> : <span className="text-muted">No stop set</span>}
              </div>
            </button>
          ))}
          {hasMore && (
            <div className="flex justify-center">
              <Button variant="outline" size="sm" disabled={loadingMore} onClick={() => void handleLoadMore()}>
                {loadingMore ? "Loading..." : "Load more"}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Add trade sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Add trade</SheetTitle>
            <SheetClose />
          </SheetHeader>
          <div className="space-y-4 p-4">
            {formError && <FieldError id="trade-form-error" message={formError} />}
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Asset class</label>
              <Select value={assetClass} onValueChange={(v) => { if (v) { setAssetClass(v as "futures" | "forex" | "equities"); setSymbol("") } }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ASSET_CLASSES.map((ac) => <SelectItem key={ac.value} value={ac.value}>{ac.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Symbol</label>
              {assetClass === "equities" ? (
                <Input value={symbol} onChange={(e) => setSymbol(e.target.value)} aria-invalid={Boolean(fieldErrors.symbol)} />
              ) : (
                <Select value={symbol} onValueChange={(v) => { if (v) setSymbol(v) }}>
                  <SelectTrigger><SelectValue placeholder="Select symbol" /></SelectTrigger>
                  <SelectContent>
                    {instrumentsForClass.map((i) => <SelectItem key={i.id} value={i.symbol}>{i.symbol} — {i.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
              {fieldErrors.symbol && <FieldError id="trade-symbol-error" message={fieldErrors.symbol} />}
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Side</label>
              <Select value={side} onValueChange={(v) => { if (v) setSide(v as "long" | "short") }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SIDES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Size ({sizeLabelFor(assetClass)})</label>
              <Input type="number" min={0} step={assetClass === "futures" ? 1 : 0.01} value={size} onChange={(e) => setSize(e.target.value)} aria-invalid={Boolean(fieldErrors.size)} aria-describedby={fieldErrors.size ? "trade-size-error" : undefined} />
              {fieldErrors.size && <FieldError id="trade-size-error" message={fieldErrors.size} />}
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Entry time ({tz})</label>
              <Input type="datetime-local" value={entryTime} onChange={(e) => setEntryTime(e.target.value)} aria-invalid={Boolean(fieldErrors.entry_time)} aria-describedby={fieldErrors.entry_time ? "trade-entry-time-error" : undefined} />
              {fieldErrors.entry_time && <FieldError id="trade-entry-time-error" message={fieldErrors.entry_time} />}
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Entry price</label>
              <Input type="number" min={0} step="any" value={entryPrice} onChange={(e) => setEntryPrice(e.target.value)} aria-invalid={Boolean(fieldErrors.entry_price)} aria-describedby={fieldErrors.entry_price ? "trade-entry-price-error" : undefined} />
              {fieldErrors.entry_price && <FieldError id="trade-entry-price-error" message={fieldErrors.entry_price} />}
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Exit time ({tz}, optional)</label>
              <Input type="datetime-local" value={exitTime} onChange={(e) => setExitTime(e.target.value)} aria-invalid={Boolean(fieldErrors.exit_time)} aria-describedby={fieldErrors.exit_time ? "trade-exit-time-error" : undefined} />
              {fieldErrors.exit_time && <FieldError id="trade-exit-time-error" message={fieldErrors.exit_time} />}
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Exit price (optional)</label>
              <Input type="number" min={0} step="any" value={exitPrice} onChange={(e) => setExitPrice(e.target.value)} aria-invalid={Boolean(fieldErrors.exit_price)} aria-describedby={fieldErrors.exit_price ? "trade-exit-price-error" : undefined} />
              {fieldErrors.exit_price && <FieldError id="trade-exit-price-error" message={fieldErrors.exit_price} />}
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Stop price (optional)</label>
              <Input type="number" min={0} step="any" value={stopPrice} onChange={(e) => setStopPrice(e.target.value)} aria-invalid={Boolean(fieldErrors.stop_price)} aria-describedby={fieldErrors.stop_price ? "trade-stop-price-error" : undefined} />
              {fieldErrors.stop_price && <FieldError id="trade-stop-price-error" message={fieldErrors.stop_price} />}
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Fees</label>
              <Input type="number" min={0} step="any" value={fees} onChange={(e) => setFees(e.target.value)} aria-invalid={Boolean(fieldErrors.fees)} aria-describedby={fieldErrors.fees ? "trade-fees-error" : undefined} />
              {fieldErrors.fees && <FieldError id="trade-fees-error" message={fieldErrors.fees} />}
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Setup (optional)</label>
              <Input value={setup} onChange={(e) => setSetup(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="block text-sm text-muted-foreground mb-1">Notes (optional)</label>
              <textarea className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
          <SheetFooter>
            <Button type="button" disabled={pending} onClick={() => void handleSubmit()}>
              {pending ? "Saving..." : "Save trade"}
            </Button>
            <Button variant="outline" onClick={() => setSheetOpen(false)} disabled={pending}>Cancel</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Detail drawer */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Trade detail</SheetTitle>
            <SheetClose />
          </SheetHeader>
          {selectedTrade && (
            <div className="space-y-3 p-4 text-sm">
              <div className="flex justify-between"><span className="text-muted">Symbol</span><span className="font-geist-mono">{selectedTrade.symbol}</span></div>
              <div className="flex justify-between"><span className="text-muted">Asset class</span><span>{selectedTrade.asset_class}</span></div>
              <div className="flex justify-between"><span className="text-muted">Side</span><span className="capitalize">{selectedTrade.side}</span></div>
              <div className="flex justify-between"><span className="text-muted">Size</span><span className="font-geist-mono">{selectedTrade.size}</span></div>
              <div className="flex justify-between"><span className="text-muted">Entry time</span><span className="font-geist-mono">{fmtDate(selectedTrade.entry_time)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Entry price</span><span className="font-geist-mono">{fmtNum(selectedTrade.entry_price)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Exit time</span><span className="font-geist-mono">{selectedTrade.exit_time ? fmtDate(selectedTrade.exit_time) : "Open"}</span></div>
              <div className="flex justify-between"><span className="text-muted">Exit price</span><span className="font-geist-mono">{selectedTrade.exit_price !== null ? fmtNum(selectedTrade.exit_price) : "Open"}</span></div>
              <div className="flex justify-between"><span className="text-muted">Stop price</span><span className="font-geist-mono">{selectedTrade.stop_price !== null ? fmtNum(selectedTrade.stop_price) : "No stop set"}</span></div>
              <div className="flex justify-between"><span className="text-muted">Fees</span><span className="font-geist-mono">{fmtNum(selectedTrade.fees)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Net P&L</span><span className="font-geist-mono">{selectedTrade.pnl !== null ? <Num value={selectedTrade.pnl} sign color={selectedTrade.pnl >= 0 ? "up" : "down"} /> : "Open"}</span></div>
              <div className="flex justify-between"><span className="text-muted">R</span><span className="font-geist-mono">{selectedTrade.pnl === null ? "Open" : selectedTrade.r_multiple !== null ? <Num value={selectedTrade.r_multiple} /> : "No stop set"}</span></div>
              {selectedTrade.setup && <div className="flex justify-between"><span className="text-muted">Setup</span><span>{selectedTrade.setup}</span></div>}
              {selectedTrade.notes && <div className="text-sm"><span className="text-muted">Notes: </span>{selectedTrade.notes}</div>}
              <div className="flex justify-between"><span className="text-muted">Created</span><span className="font-geist-mono text-xs">{new Date(selectedTrade.created_at).toLocaleString()}</span></div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <footer className="mt-4 text-xs text-muted-foreground">
        Trades are yours. Aplomb does not recommend trade values.
      </footer>
    </section>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-text text-sm border-l-2 border-border-strong bg-surface-2 px-3 py-2">
      Error: {message}
    </p>
  )
}
