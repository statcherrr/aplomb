"use client"

import * as React from "react"
import { useActionState } from "react"
import Link from "next/link"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent } from "@/components/ui/card"
import { VixenIcon } from "@/components/vixen/vixen-icon"
import type { ActionState } from "@/lib/auth/validation"
import type { DbProfile, DbTradingAccount } from "@/lib/onboarding/data"
import { cn } from "@/lib/utils"

type Action = (state: ActionState | null, formData: FormData) => Promise<ActionState>

const TRADER_TYPES = [
  { value: "day", label: "Day" },
  { value: "swing", label: "Swing" },
  { value: "long-term", label: "Long-term" },
  { value: "prop", label: "Prop" },
] as const

const MARKETS = [
  { value: "futures", label: "Futures" },
  { value: "forex", label: "Forex" },
  { value: "equities", label: "Equities" },
] as const

const CURRENCIES = ["USD", "EUR", "GBP", "JPY", "CAD", "AUD"] as const
const EXPERIENCES = ["under 1 year", "1-3 years", "3-5 years", "5+ years"] as const

function FormError({ state }: { state: ActionState | null }) {
  if (!state || state.success || !state.error) return null
  return (
    <p role="alert" className="text-sm text-text">
      {state.error}
    </p>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-sm text-muted">
      {message}
    </p>
  )
}

function SubmitRow({
  pending,
  label,
  backHref,
}: {
  pending: boolean
  label: string
  backHref?: string
}) {
  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
      {backHref ? (
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-transparent px-4 text-sm font-medium text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong"
        >
          Back
        </Link>
      ) : (
        <span />
      )}
      <Button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="min-h-11 w-full bg-text text-background hover:bg-text/90 sm:w-auto"
      >
        {pending ? "Please wait" : label}
      </Button>
    </div>
  )
}

export function Step1Form({
  action,
  profile,
}: {
  action: Action
  profile: DbProfile
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [traderType, setTraderType] = React.useState(profile.trader_type ?? "")
  const [markets, setMarkets] = React.useState<string[]>(profile.markets ?? [])
  const errors = state?.fieldErrors ?? {}

  function toggleMarket(value: string) {
    setMarkets((prev) => (prev.includes(value) ? prev.filter((m) => m !== value) : [...prev, value]))
  }

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <div className="space-y-3">
        <p className="text-sm font-medium text-text" id="trader-type-label">
          Trader type
        </p>
        <RadioGroup
          name="traderType"
          value={traderType}
          onValueChange={(value) => setTraderType(String(value ?? ""))}
          aria-invalid={Boolean(errors.traderType)}
          aria-describedby={errors.traderType ? "traderType-error" : undefined}
        >
          {TRADER_TYPES.map((option) => (
            <label
              key={option.value}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text"
            >
              <RadioGroupItem value={option.value} className="size-5 shrink-0" />
              <span>{option.label}</span>
            </label>
          ))}
        </RadioGroup>
        <FieldError id="traderType-error" message={errors.traderType} />
        {traderType === "long-term" ? (
          <p className="text-sm text-muted">Long-term support is coming later.</p>
        ) : null}
      </div>

      <fieldset className="space-y-3" aria-describedby={errors.markets ? "markets-error" : undefined}>
        <legend className="text-sm font-medium text-text">Markets</legend>
        <div className="flex flex-wrap gap-2">
          {MARKETS.map((option) => {
            const checked = markets.includes(option.value)
            return (
              <label
                key={option.value}
                className={cn(
                  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm",
                  checked ? "border-border-strong bg-surface-2 text-text" : "border-border bg-transparent text-muted",
                )}
              >
                <Checkbox
                  name="markets"
                  value={option.value}
                  checked={checked}
                  onCheckedChange={() => toggleMarket(option.value)}
                  className="size-5"
                />
                <span>{option.label}</span>
              </label>
            )
          })}
        </div>
        <FieldError id="markets-error" message={errors.markets} />
      </fieldset>

      <FormError state={state} />
      <SubmitRow pending={pending} label="Continue" />
    </form>
  )
}

export function Step2Form({
  action,
  profile,
  account,
}: {
  action: Action
  profile: DbProfile
  account: DbTradingAccount | null
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const errors = state?.fieldErrors ?? {}

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <div className="space-y-2">
        <Label htmlFor="accountName">Account name</Label>
        <Input
          id="accountName"
          name="accountName"
          defaultValue={account?.name ?? ""}
          disabled={pending}
          aria-invalid={Boolean(errors.accountName)}
          aria-describedby={errors.accountName ? "accountName-error" : undefined}
          className="min-h-11 border-border bg-surface-2 text-text focus-visible:border-border-strong focus-visible:ring-border-strong"
        />
        <FieldError id="accountName-error" message={errors.accountName} />
      </div>

      <div className="space-y-3">
        <p className="text-sm font-medium text-text" id="account-type-label">
          Account type
        </p>
        <RadioGroup
          name="accountType"
          defaultValue={account?.type ?? "live"}
          aria-invalid={Boolean(errors.accountType)}
          aria-describedby={errors.accountType ? "accountType-error" : undefined}
        >
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text">
            <RadioGroupItem value="live" className="size-5 shrink-0" />
            <span>Live</span>
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text">
            <RadioGroupItem value="demo" className="size-5 shrink-0" />
            <span>Demo</span>
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface-2 px-3 text-sm text-text">
            <RadioGroupItem value="prop" className="size-5 shrink-0" />
            <span>Prop</span>
          </label>
        </RadioGroup>
        <FieldError id="accountType-error" message={errors.accountType} />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="startingBalance">Starting balance</Label>
          <Input
            id="startingBalance"
            name="startingBalance"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            defaultValue={account ? String(account.starting_balance) : ""}
            disabled={pending}
            aria-invalid={Boolean(errors.startingBalance)}
            aria-describedby={errors.startingBalance ? "startingBalance-error" : undefined}
            className="min-h-11 border-border bg-surface-2 text-text focus-visible:border-border-strong focus-visible:ring-border-strong"
          />
          <FieldError id="startingBalance-error" message={errors.startingBalance} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="currency">Currency</Label>
          <Select name="currency" defaultValue={account?.currency ?? "USD"} disabled={pending}>
            <SelectTrigger
              id="currency"
              aria-invalid={Boolean(errors.currency)}
              aria-describedby={errors.currency ? "currency-error" : undefined}
              className="min-h-11 w-full border-border bg-surface-2 text-text focus-visible:border-border-strong focus-visible:ring-border-strong data-[size=default]:h-11"
            >
              <SelectValue placeholder="Select currency" />
            </SelectTrigger>
            <SelectContent className="border-border bg-surface text-text">
              {CURRENCIES.map((currency) => (
                <SelectItem key={currency} value={currency} className="min-h-11 hover:bg-surface-2 focus:bg-surface-2">
                  {currency}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError id="currency-error" message={errors.currency} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="experience">Experience</Label>
        <Select name="experience" defaultValue={profile.experience ?? undefined} disabled={pending}>
          <SelectTrigger
            id="experience"
            aria-invalid={Boolean(errors.experience)}
            aria-describedby={errors.experience ? "experience-error" : undefined}
            className="min-h-11 w-full border-border bg-surface-2 text-text focus-visible:border-border-strong focus-visible:ring-border-strong data-[size=default]:h-11"
          >
            <SelectValue placeholder="Select experience" />
          </SelectTrigger>
          <SelectContent className="border-border bg-surface text-text">
            {EXPERIENCES.map((experience) => (
              <SelectItem key={experience} value={experience} className="min-h-11 hover:bg-surface-2 focus:bg-surface-2">
                {experience}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError id="experience-error" message={errors.experience} />
      </div>

      <FormError state={state} />
      <SubmitRow pending={pending} label="Continue" backHref="/onboarding?step=1" />
    </form>
  )
}

const VOICE_OPTIONS = [
  {
    value: "professional",
    label: "Professional",
    sample:
      "Trade 3 exceeded your size rule of 2 contracts by 1 contract. Your rule is the standard here.",
  },
  {
    value: "aggressive",
    label: "Aggressive",
    sample:
      "You wrote the rule: 2 contracts. You traded 3. The rule was fine; the follow-through wasn't.",
  },
] as const

export function Step3Form({
  action,
  voice,
}: {
  action: Action
  voice: string | null
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [selected, setSelected] = React.useState(voice && voice !== "enforcer" ? voice : "professional")
  const errors = state?.fieldErrors ?? {}

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <RadioGroup
        name="voice"
        value={selected}
        onValueChange={(value) => setSelected(String(value ?? "professional"))}
        aria-invalid={Boolean(errors.voice)}
        aria-describedby={errors.voice ? "voice-error" : undefined}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {VOICE_OPTIONS.map((option) => {
            const isSelected = selected === option.value
            return (
              <label
                key={option.value}
                className={cn(
                  "block cursor-pointer rounded-xl border bg-surface p-4 text-text",
                  isSelected ? "border-border-strong" : "border-border",
                )}
              >
                <span className="flex items-center gap-3">
                  <RadioGroupItem value={option.value} className="size-5 shrink-0" />
                  <span className="text-sm font-medium">{option.label}</span>
                  <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2 py-1 text-xs text-text">
                    <VixenIcon className="size-3.5 text-vixen" />
                    <span className="text-vixen">Vixen</span>
                  </span>
                </span>
                <span className="mt-3 block text-sm leading-6 text-text">{option.sample}</span>
                <span className="mt-2 block text-xs text-muted">Sample, not your data</span>
              </label>
            )
          })}
        </div>
      </RadioGroup>
      <FieldError id="voice-error" message={errors.voice} />

      <FormError state={state} />
      <SubmitRow pending={pending} label="Continue" backHref="/onboarding?step=2" />
    </form>
  )
}

export function Step4Form({
  action,
  profile,
  timezones,
}: {
  action: Action
  profile: DbProfile
  timezones: string[]
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const [accepted, setAccepted] = React.useState(false)
  const [selectedTimezone, setSelectedTimezone] = React.useState<string | null>(null)
  const errors = state?.fieldErrors ?? {}

  // Browser timezone, read without setState-in-effect. Server snapshot is
  // null so SSR HTML matches first hydration render.
  const browserTimezone = React.useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone
      } catch {
        return null
      }
    },
    () => null,
  )

  const timezone =
    selectedTimezone ??
    (profile.timezone && profile.timezone !== "UTC" ? profile.timezone : browserTimezone ?? profile.timezone ?? "UTC")

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <input type="hidden" name="disclaimerAccepted" value={accepted ? "true" : "false"} />
      <input type="hidden" name="timezone" value={timezone} />

      <div className="space-y-3">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface-2 px-3 py-3 text-sm text-text">
          <Checkbox
            checked={accepted}
            onCheckedChange={(checked) => setAccepted(Boolean(checked))}
            disabled={pending}
            aria-invalid={Boolean(errors.disclaimerAccepted)}
            aria-describedby={errors.disclaimerAccepted ? "disclaimerAccepted-error" : undefined}
            className="mt-0.5 size-5 shrink-0"
          />
          <span>I understand Aplomb is not financial advice and does not give trading recommendations.</span>
        </label>
        <FieldError id="disclaimerAccepted-error" message={errors.disclaimerAccepted} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="timezone">Timezone</Label>
        <Select
          value={timezone}
          onValueChange={(value) => setSelectedTimezone(String(value ?? "UTC"))}
          disabled={pending}
        >
          <SelectTrigger
            id="timezone"
            aria-invalid={Boolean(errors.timezone)}
            aria-describedby={errors.timezone ? "timezone-error" : undefined}
            className="min-h-11 w-full border-border bg-surface-2 text-text focus-visible:border-border-strong focus-visible:ring-border-strong data-[size=default]:h-11"
          >
            <SelectValue placeholder="Select timezone" />
          </SelectTrigger>
          <SelectContent className="max-h-72 border-border bg-surface text-text">
            {timezones.map((tz) => (
              <SelectItem key={tz} value={tz} className="min-h-11 hover:bg-surface-2 focus:bg-surface-2">
                {tz}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {browserTimezone ? <p className="text-sm text-muted">Detected: {browserTimezone}</p> : null}
        <FieldError id="timezone-error" message={errors.timezone} />
      </div>

      <Card className="border-border bg-surface text-text shadow-none ring-1 ring-border">
        <CardContent className="pt-4 text-sm text-muted">
          <p>Finishing sets onboarding complete and opens Rules.</p>
        </CardContent>
      </Card>

      <FormError state={state} />
      <SubmitRow pending={pending} label="Finish" backHref="/onboarding?step=3" />
    </form>
  )
}
