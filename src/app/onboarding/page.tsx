import type { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { loadOnboarding } from "@/lib/onboarding/data"
import { resolveOnboardingStep } from "@/lib/onboarding/gating"
import {
  saveStep1Action,
  saveStep2Action,
  saveStep3Action,
  saveStep4Action,
} from "@/lib/onboarding/actions"
import { Step1Form, Step2Form, Step3Form, Step4Form } from "@/components/onboarding/step-forms"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress"
import { signOutAction } from "@/lib/auth/form-actions"

export const metadata: Metadata = {
  title: "Onboarding",
  description: "Set up your Aplomb account.",
}

const STEP_TITLES: Record<number, { title: string; description: string }> = {
  1: { title: "Trader type and markets", description: "Choose how you trade and what you trade." },
  2: { title: "Account", description: "Name your first trading account." },
  3: { title: "Voice", description: "Choose how Vixen speaks to you." },
  4: { title: "Disclaimer and start", description: "Confirm the disclaimer and your timezone." },
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string | string[] }>
}) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect("/login")

  const loaded = await loadOnboarding(supabase, data.user.id)
  if (!loaded) redirect("/login?notice=check-email")

  const params = await searchParams
  const stepRaw = Array.isArray(params.step) ? params.step[0] : params.step
  const requestedStep = stepRaw ? Number(stepRaw) : undefined
  const step = resolveOnboardingStep(loaded.state, Number.isFinite(requestedStep) ? requestedStep : undefined)

  if (loaded.profile.onboarding_completed_at) {
    redirect("/dashboard")
  }

  const meta = STEP_TITLES[step] ?? STEP_TITLES[1]
  const progressValue = (step / 4) * 100

  const timezones =
    typeof Intl !== "undefined" && "supportedValuesOf" in Intl
      ? Intl.supportedValuesOf("timeZone")
      : [loaded.profile.timezone || "UTC"]

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-background px-4 py-6 text-text">
      <div className="mx-auto w-full max-w-xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-text">Aplomb</p>
          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong"
            >
              Sign out
            </button>
          </form>
        </div>

        <Progress value={progressValue} className="mb-4 gap-2">
          <ProgressLabel className="text-sm text-muted">
            Step {step} of 4
          </ProgressLabel>
          <ProgressValue className="text-sm text-muted" />
        </Progress>

        <Card className="w-full border-border bg-surface text-text shadow-none ring-1 ring-border">
          <CardHeader>
            <CardTitle className="text-lg text-text">{meta.title}</CardTitle>
            <CardDescription className="text-muted">{meta.description}</CardDescription>
          </CardHeader>
          <CardContent>
            {step === 1 ? <Step1Form action={saveStep1Action} profile={loaded.profile} /> : null}
            {step === 2 ? (
              <Step2Form action={saveStep2Action} profile={loaded.profile} account={loaded.account} />
            ) : null}
            {step === 3 ? <Step3Form action={saveStep3Action} voice={loaded.voice} /> : null}
            {step === 4 ? (
              <Step4Form action={saveStep4Action} profile={loaded.profile} timezones={timezones} />
            ) : null}
          </CardContent>
        </Card>

        <p className="mt-4 text-center text-sm text-muted">
          <Link href="/dashboard" className="underline underline-offset-4 hover:text-text">
            Dashboard
          </Link>
        </p>
      </div>
    </main>
  )
}
