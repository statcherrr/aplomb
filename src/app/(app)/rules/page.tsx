"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetClose } from "@/components/ui/sheet"
import { describeRule } from "@/lib/rules/describe"
import { addRuleAction, replaceRuleAction, removeRuleAction } from "@/lib/rules/actions"
import { createClient } from "@/lib/supabase/client"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import type { RuleType } from "@/lib/rules/schema"

type RuleRow = {
  id: string
  account_id: string
  rule_key: string
  type: string
  parameters: Record<string, unknown>
  active: boolean
  version: number
  effective_from: string
  effective_to: string | null
  created_at: string
}

type Account = {
  id: string
  name: string
  currency: string
}

type Profile = {
  timezone: string
}

const STARTER_TYPES: Array<{ type: RuleType; label: string }> = [
  { type: "max_position_size", label: "Max position size" },
  { type: "daily_loss_limit", label: "Daily loss limit" },
  { type: "max_trades_per_day", label: "Max trades per day" },
  { type: "stop_required", label: "Stop required" },
]

const ALL_RULE_TYPES: Array<{ value: RuleType; label: string }> = [
  { value: "max_position_size", label: "Max position size" },
  { value: "max_risk_per_trade", label: "Max risk per trade" },
  { value: "daily_loss_limit", label: "Daily loss limit" },
  { value: "max_trades_per_day", label: "Max trades per day" },
  { value: "trading_window", label: "Trading window" },
  { value: "stop_required", label: "Stop required" },
  { value: "cooldown_after_losses", label: "Cooldown after losses" },
  { value: "no_adding_to_losers", label: "No adding to losers" },
]

export default function RulesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawAccountId = searchParams.get("account")

  const [accounts, setAccounts] = useState<Account[]>([])
  const [profile, setProfile] = useState<Profile | null>(null)
  const [rules, setRules] = useState<RuleRow[]>([])
  const [allVersions, setAllVersions] = useState<RuleRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  // Sheet state
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingRuleKey, setEditingRuleKey] = useState<string | null>(null)
  const [sheetType, setSheetType] = useState<RuleType>("max_position_size")
  const [sheetParams, setSheetParams] = useState<Record<string, unknown>>({})
  const [sheetFieldErrors, setSheetFieldErrors] = useState<Record<string, string>>({})

  // History toggle
  const [historyOpen, setHistoryOpen] = useState<Record<string, boolean>>({})
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false)
  const [ruleToRemove, setRuleToRemove] = useState<RuleRow | null>(null)
  const removeButtonRef = useRef<HTMLButtonElement | null>(null)

  const selectedAccountId = rawAccountId || (accounts.length > 0 ? accounts[0].id : undefined)
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? null
  const showAccountSelector = accounts.length > 1

  const loadRules = useCallback(async (accountId: string) => {
    const supabase = createClient()
    const { data, error: fetchError } = await supabase
      .from("rules")
      .select("*")
      .eq("account_id", accountId)
      .order("effective_from", { ascending: false })

    if (fetchError) {
      setError("Something went wrong. Try again.")
      return
    }
    setAllVersions((data as RuleRow[]) ?? [])
    // Current rules = latest version per rule_key where effective_to is null
    const current: RuleRow[] = []
    const seen = new Set<string>()
    for (const row of (data as RuleRow[]) ?? []) {
      if (row.effective_to === null && !seen.has(row.rule_key)) {
        seen.add(row.rule_key)
        current.push(row)
      }
    }
    setRules(current)
  }, [])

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

      // Load profile
      const { data: profileData } = await supabase
        .from("profiles")
        .select("timezone")
        .eq("id", userData.user.id)
        .maybeSingle()
      setProfile(profileData as Profile | null)

      // Load non-archived accounts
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

      const acctId = rawAccountId || (accts.length > 0 ? accts[0].id : undefined)
      if (acctId) {
        await loadRules(acctId)
      }
    } catch {
      setError("Something went wrong. Try again.")
    } finally {
      setLoading(false)
    }
  }, [rawAccountId, loadRules])

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData()
    }, 0)
    return () => clearTimeout(timer)
  }, [loadData])

  const handleAccountChange = (val: string | null) => {
    if (val) router.push(`?account=${val}`)
  }

  const openAddSheet = (type?: RuleType) => {
    setEditingRuleKey(null)
    setSheetType(type ?? "max_position_size")
    setSheetParams({})
    setSheetFieldErrors({})
    setSheetOpen(true)
  }

  const openEditSheet = (rule: RuleRow) => {
    setEditingRuleKey(rule.rule_key)
    setSheetType(rule.type as RuleType)
    setSheetParams(rule.parameters)
    setSheetFieldErrors({})
    setSheetOpen(true)
  }

  const handleSave = async () => {
    if (!selectedAccountId) return
    setPending(true)
    setStatusMessage(null)
    setSheetFieldErrors({})

    try {
      if (editingRuleKey) {
        // Find current rule to get version
        const currentRule = rules.find((r) => r.rule_key === editingRuleKey)
        if (!currentRule) {
          setStatusMessage("That rule or account could not be found.")
          setPending(false)
          return
        }
        const result = await replaceRuleAction(
          editingRuleKey,
          currentRule.version,
          sheetParams,
          true,
        )
        if (result.ok) {
          setStatusMessage(null)
          setSheetOpen(false)
          await loadRules(selectedAccountId)
        } else {
          if (result.fieldErrors && Object.keys(result.fieldErrors).length > 0) {
            setSheetFieldErrors(result.fieldErrors)
          }
          setStatusMessage(result.error)
        }
      } else {
        const result = await addRuleAction(selectedAccountId, sheetType, sheetParams)
        if (result.ok) {
          setStatusMessage(null)
          setSheetOpen(false)
          await loadRules(selectedAccountId)
        } else {
          if (result.fieldErrors && Object.keys(result.fieldErrors).length > 0) {
            setSheetFieldErrors(result.fieldErrors)
          }
          setStatusMessage(result.error)
        }
      }
    } catch {
      setStatusMessage("Something went wrong. Try again.")
    } finally {
      setPending(false)
    }
  }

  const handleToggleActive = async (rule: RuleRow) => {
    if (!selectedAccountId) return
    setPending(true)
    setStatusMessage(null)
    try {
      const result = await replaceRuleAction(
        rule.rule_key,
        rule.version,
        rule.parameters,
        !rule.active,
      )
      if (result.ok) {
        await loadRules(selectedAccountId)
      } else {
        setStatusMessage(result.error)
      }
    } catch {
      setStatusMessage("Something went wrong. Try again.")
    } finally {
      setPending(false)
    }
  }

  const handleRemove = (rule: RuleRow) => {
    setRuleToRemove(rule)
    setRemoveDialogOpen(true)
    removeButtonRef.current?.focus()
  }

  const handleConfirmRemove = async () => {
    if (!selectedAccountId) return
    setPending(true)
    setStatusMessage(null)
    try {
      const result = await removeRuleAction(ruleToRemove!.rule_key, ruleToRemove!.version)
      if (result.ok) {
        await loadRules(selectedAccountId)
      } else {
        setStatusMessage(result.error)
      }
    } catch {
      setStatusMessage("Something went wrong. Try again.")
    } finally {
      setPending(false)
      setRemoveDialogOpen(false)
    }
  }

  const handleCancelRemove = () => {
    removeButtonRef.current?.focus()
    setRemoveDialogOpen(false)
  }

  const handleRetry = () => {
    setLoading(true)
    void loadData()
  }

  const currency = selectedAccount?.currency ?? "USD"
  const tz = profile?.timezone ?? "UTC"

  if (loading) {
    return (
      <section className="p-4 min-h-screen">
        <h1 className="text-2xl font-bold text-text mb-4">Rules</h1>
        <div className="space-y-3">
          <div className="h-20 rounded-lg bg-surface animate-pulse" />
          <div className="h-20 rounded-lg bg-surface animate-pulse" />
          <div className="h-20 rounded-lg bg-surface animate-pulse" />
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="p-4 min-h-screen">
        <h1 className="text-2xl font-bold text-text mb-4">Rules</h1>
        <p className="text-muted mb-2">{error}</p>
        <Button variant="outline" onClick={handleRetry}>Retry</Button>
      </section>
    )
  }

  // Group versions by rule_key for history
  const versionsByKey = new Map<string, RuleRow[]>()
  for (const v of allVersions) {
    const existing = versionsByKey.get(v.rule_key) ?? []
    existing.push(v)
    versionsByKey.set(v.rule_key, existing)
  }

  return (
    <section className="max-w-none p-4 space-y-4">
      <header className="border-b pb-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-text">Rules</h1>
          {showAccountSelector && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted">Account:</span>
              <Select
                value={selectedAccountId ?? ""}
                onValueChange={handleAccountChange}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((acct) => (
                    <SelectItem key={acct.id} value={acct.id}>
                      {acct.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </header>

      {statusMessage && (
        <p className="text-sm text-destructive" role="alert">{statusMessage}</p>
      )}

      {rules.length === 0 ? (
        <div className="space-y-3">
          <Card className="p-4">
            <CardHeader>
              <CardTitle className="text-sm">No rules yet.</CardTitle>
            </CardHeader>
            <CardDescription className="text-sm text-muted-foreground">
              Add the rules you already trade by.
            </CardDescription>
          </Card>

          {STARTER_TYPES.map((starter) => (
            <Card key={starter.type} className="p-3 text-center cursor-pointer" onClick={() => openAddSheet(starter.type)}>
              <CardHeader className="px-2 pb-2">
                <CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">
                  {starter.label}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground mt-1">
                  Examples of rule types, not recommendations.
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => {
            const versions = (versionsByKey.get(rule.rule_key) ?? []).sort(
              (a, b) => b.version - a.version,
            )
            const isHistoryOpen = historyOpen[rule.rule_key] ?? false
            return (
              <Card key={rule.rule_key} className="p-4">
                <CardHeader>
                  <CardTitle>
                    <span className="font-geist-mono font-mono">
                      {describeRule(rule, { currency })}
                    </span>
                  </CardTitle>
                </CardHeader>

                <CardContent>
                  <div className="text-xs text-muted-foreground mb-2">
                    Version {rule.version}, in force since{" "}
                    {new Date(rule.effective_from).toLocaleDateString(undefined, { timeZone: tz })}
                  </div>

                  {!rule.active && (
                    <div className="text-xs text-muted mb-2">Paused</div>
                  )}

                  <div className="mt-3 flex items-center gap-2">
                    <Switch
                      checked={rule.active}
                      disabled={pending}
                      onCheckedChange={() => void handleToggleActive(rule)}
                    />
                    <span className={rule.active ? "text-text text-sm" : "text-muted text-sm"}>
                      Active
                    </span>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => openEditSheet(rule)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      ref={removeButtonRef}
                      onClick={() => handleRemove(rule)}
                    >
                      Remove
                    </Button>
                  </div>

                  <details
                    className="mt-3"
                    open={isHistoryOpen}
                    onToggle={(e) => {
                      const target = e.target as HTMLDetailsElement
                      setHistoryOpen((prev) => ({
                        ...prev,
                        [rule.rule_key]: target.open,
                      }))
                    }}
                  >
                    <summary className="cursor-pointer text-sm text-muted-foreground">
                      History
                    </summary>
                    <div className="mt-1 space-y-1 max-h-32 overflow-y-auto">
                      {versions.map((v) => {
                        const isLastVersion = v.version === Math.max(...versions.map((x) => x.version))
                        const isRemoved = isLastVersion && v.effective_to !== null
                        return (
                          <div key={v.id} className="text-xs text-muted-foreground">
                            v{v.version}, {new Date(v.effective_from).toLocaleDateString(undefined, { timeZone: tz })}{" "}
                            {isRemoved
                              ? `Removed ${new Date(v.effective_to as string).toLocaleDateString(undefined, { timeZone: tz })}`
                              : `to ${v.effective_to ? new Date(v.effective_to).toLocaleDateString(undefined, { timeZone: tz }) : "now"}`}
                            , {describeRule(v, { currency })}, {v.active ? "active" : "paused"}
                          </div>
                        )
                      })}
                    </div>
                  </details>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Remove confirmation dialog */}
      <AlertDialog open={removeDialogOpen} onOpenChange={setRemoveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this rule?</AlertDialogTitle>
            <AlertDialogDescription>Past trades stay judged under it.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelRemove}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="outline" onClick={handleConfirmRemove}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add/Edit Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>{editingRuleKey ? "Edit Rule" : "Add Rule"}</SheetTitle>
            <SheetClose />
          </SheetHeader>

          <div className="space-y-4 p-4">
            <Select
              value={sheetType}
              onValueChange={(val) => {
                if (val) {
                  setSheetType(val as RuleType)
                  setSheetParams({})
                }
              }}
              disabled={editingRuleKey !== null}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select rule type" />
              </SelectTrigger>
              <SelectContent>
                {ALL_RULE_TYPES.map((rt) => (
                  <SelectItem key={rt.value} value={rt.value}>
                    {rt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {sheetFieldErrors.type && (
              <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.type}</p>
            )}

            {/* Fields per type */}
            {sheetType === "max_position_size" && (
              <div className="space-y-2">
                <label className="block text-sm text-muted-foreground mb-1">Max size</label>
                <Input
                  type="number"
                  min={1}
                  max={1000000000}
                  step={1}
                  placeholder="e.g. 10"
                  value={(sheetParams.max_size as number) ?? ""}
                  onChange={(e) =>
                    setSheetParams({ ...sheetParams, max_size: Number(e.target.value) || undefined })
                  }
                />
                {sheetFieldErrors.max_size && (
                  <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.max_size}</p>
                )}
                <label className="block text-sm text-muted-foreground mb-1">Unit</label>
                <Select
                  value={(sheetParams.unit as string) ?? "contracts"}
                  onValueChange={(val) => { if (val) setSheetParams({ ...sheetParams, unit: val }) }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="contracts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="contracts">contracts</SelectItem>
                    <SelectItem value="lots">lots</SelectItem>
                    <SelectItem value="shares">shares</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {(sheetType === "max_risk_per_trade" || sheetType === "daily_loss_limit") && (
              <div className="space-y-2">
                <label className="block text-sm text-muted-foreground mb-1">Mode</label>
                <Select
                  value={(sheetParams.mode as string) ?? "amount"}
                  onValueChange={(val) => { if (val) setSheetParams({ ...sheetParams, mode: val }) }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="amount" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="amount">amount</SelectItem>
                    <SelectItem value="percent">percent</SelectItem>
                  </SelectContent>
                </Select>
                <label className="block text-sm text-muted-foreground mb-1">Value</label>
                <Input
                  type="number"
                  min={0}
                  step={sheetParams.mode === "percent" ? 0.01 : 1}
                  placeholder="e.g. 5"
                  value={(sheetParams.value as number) ?? ""}
                  onChange={(e) =>
                    setSheetParams({ ...sheetParams, value: Number(e.target.value) || undefined })
                  }
                />
                {sheetFieldErrors.value && (
                  <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.value}</p>
                )}
                {sheetParams.mode === "percent" && (
                  <span className="text-xs text-muted">% of {currency}</span>
                )}
              </div>
            )}

            {sheetType === "max_trades_per_day" && (
              <div className="space-y-2">
                <label className="block text-sm text-muted-foreground mb-1">Max trades</label>
                <Input
                  type="number"
                  min={1}
                  max={1000}
                  step={1}
                  placeholder="e.g. 5"
                  value={(sheetParams.max_trades as number) ?? ""}
                  onChange={(e) =>
                    setSheetParams({ ...sheetParams, max_trades: Number(e.target.value) || undefined })
                  }
                />
                {sheetFieldErrors.max_trades && (
                  <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.max_trades}</p>
                )}
              </div>
            )}

            {sheetType === "stop_required" && (
              <p className="text-sm text-muted-foreground">
                No parameters required. Saving creates version N+1. Past trades stay judged by the rule in force when they were taken.
              </p>
            )}

            {sheetType === "cooldown_after_losses" && (
              <div className="space-y-2">
                <label className="block text-sm text-muted-foreground mb-1">Consecutive losses</label>
                <Input
                  type="number"
                  min={2}
                  max={20}
                  step={1}
                  placeholder="e.g. 3"
                  value={(sheetParams.consecutive_losses as number) ?? ""}
                  onChange={(e) =>
                    setSheetParams({ ...sheetParams, consecutive_losses: Number(e.target.value) || undefined })
                  }
                />
                {sheetFieldErrors.consecutive_losses && (
                  <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.consecutive_losses}</p>
                )}
                <label className="block text-sm text-muted-foreground mb-1">Cooldown minutes</label>
                <Input
                  type="number"
                  min={1}
                  max={1440}
                  step={1}
                  placeholder="e.g. 30"
                  value={(sheetParams.cooldown_minutes as number) ?? ""}
                  onChange={(e) =>
                    setSheetParams({ ...sheetParams, cooldown_minutes: Number(e.target.value) || undefined })
                  }
                />
                {sheetFieldErrors.cooldown_minutes && (
                  <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.cooldown_minutes}</p>
                )}
              </div>
            )}

            {sheetType === "no_adding_to_losers" && (
              <p className="text-sm text-muted-foreground">
                No parameters required. Saving creates version N+1. Past trades stay judged by the rule in force when they were taken.
              </p>
            )}

            {sheetType === "trading_window" && (
              <div className="space-y-2">
                <label className="block text-sm text-muted-foreground mb-1">Start HH:MM</label>
                <Input
                  type="text"
                  placeholder="e.g. 09:30"
                  value={(sheetParams.start as string) ?? ""}
                  onChange={(e) => setSheetParams({ ...sheetParams, start: e.target.value })}
                />
                {sheetFieldErrors.start && (
                  <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.start}</p>
                )}
                <label className="block text-sm text-muted-foreground mb-1">End HH:MM</label>
                <Input
                  type="text"
                  placeholder="e.g. 11:30"
                  value={(sheetParams.end as string) ?? ""}
                  onChange={(e) => setSheetParams({ ...sheetParams, end: e.target.value })}
                />
                {sheetFieldErrors.end && (
                  <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.end}</p>
                )}
                <label className="block text-sm text-muted-foreground mb-1">Timezone</label>
                <Input
                  type="text"
                  placeholder={tz}
                  value={(sheetParams.timezone as string) ?? tz}
                  onChange={(e) => setSheetParams({ ...sheetParams, timezone: e.target.value })}
                />
                {sheetFieldErrors.timezone && (
                  <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.timezone}</p>
                )}
                <label className="block text-sm text-muted-foreground mb-1">Days (1=Mon .. 7=Sun)</label>
                <Input
                  type="text"
                  placeholder="1,2,3,4,5"
                  value={
                    Array.isArray(sheetParams.days)
                      ? (sheetParams.days as number[]).join(",")
                      : ""
                  }
                  onChange={(e) =>
                    setSheetParams({
                      ...sheetParams,
                      days: e.target.value
                        .split(",")
                        .map((v) => Number(v.trim()))
                        .filter((v) => !isNaN(v)),
                    })
                  }
                />
                {sheetFieldErrors.days && (
                  <p className="text-sm text-destructive" role="alert">{sheetFieldErrors.days}</p>
                )}
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Saving creates version {editingRuleKey ? "N+1" : "1"}. Past trades stay judged by the rule in force when they were taken.
            </p>
          </div>

          <SheetFooter>
            <Button
              type="button"
              disabled={pending}
              onClick={() => void handleSave()}
            >
              {pending ? "Saving..." : editingRuleKey ? "Update Rule" : "Add Rule"}
            </Button>
            <Button variant="outline" onClick={() => setSheetOpen(false)} disabled={pending}>
              Cancel
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <footer className="mt-4 text-xs text-muted-foreground">
        Rules are yours. Aplomb does not recommend rule values.
      </footer>
    </section>
  )
}