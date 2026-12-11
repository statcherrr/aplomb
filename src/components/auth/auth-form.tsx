"use client"

import * as React from "react"
import { useActionState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { emailPasswordSchema, fieldErrors, firstFieldError, type ActionState } from "@/lib/auth/validation"
import { cn } from "@/lib/utils"

type AuthAction = (state: ActionState | null, formData: FormData) => Promise<ActionState>

export function AuthForm({
  title,
  description,
  submitLabel,
  action,
  redirectPath,
  footer,
}: {
  title: string
  description: string
  submitLabel: string
  action: AuthAction
  redirectPath: string
  footer: React.ReactNode
}) {
  const [state, formAction, isPending] = useActionState(action, null)
  const emailRef = React.useRef<HTMLInputElement>(null)
  const passwordRef = React.useRef<HTMLInputElement>(null)
  const [clientErrors, setClientErrors] = React.useState<Record<string, string>>({})

  const errors = { ...(state?.fieldErrors ?? {}), ...clientErrors }
  const errorMessage = state?.error && !state.success ? state.error : null

  React.useEffect(() => {
    if (!state || state.success) return
    const first = firstFieldError(
      { issues: Object.entries(state.fieldErrors).map(([path, message]) => ({ path: [path], message })) } as never,
      ["email", "password"],
    )
    if (first?.field === "email") emailRef.current?.focus()
    if (first?.field === "password") passwordRef.current?.focus()
  }, [state])

  function validateOnSubmit(event: React.FormEvent<HTMLFormElement>) {
    const form = event.currentTarget
    const email = String(new FormData(form).get("email") ?? "")
    const password = String(new FormData(form).get("password") ?? "")
    const parsed = emailPasswordSchema.safeParse({ email, password })
    if (!parsed.success) {
      event.preventDefault()
      setClientErrors(fieldErrors(parsed.error))
      const first = firstFieldError(parsed.error, ["email", "password"])
      if (first?.field === "email") emailRef.current?.focus()
      if (first?.field === "password") passwordRef.current?.focus()
    } else {
      setClientErrors({})
    }
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-sm border-border bg-surface text-text shadow-none ring-1 ring-border">
        <CardHeader>
          <CardTitle className="text-text">{title}</CardTitle>
          <CardDescription className="text-muted">{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} onSubmit={validateOnSubmit} className="space-y-4" noValidate>
            <input type="hidden" name="redirect" value={redirectPath} />

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                disabled={isPending}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "email-error" : undefined}
                className="min-h-11 border-border bg-surface-2 text-text focus-visible:border-border-strong focus-visible:ring-border-strong"
              />
              {errors.email ? (
                <p id="email-error" role="alert" className="text-sm text-muted">
                  {errors.email}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                ref={passwordRef}
                id="password"
                name="password"
                type="password"
                autoComplete={title === "Log in" ? "current-password" : "new-password"}
                required
                disabled={isPending}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "password-error" : undefined}
                className="min-h-11 border-border bg-surface-2 text-text focus-visible:border-border-strong focus-visible:ring-border-strong"
              />
              {errors.password ? (
                <p id="password-error" role="alert" className="text-sm text-muted">
                  {errors.password}
                </p>
              ) : null}
            </div>

            {errorMessage ? (
              <p role="alert" className="text-sm text-text">
                {errorMessage}
                {state?.errorLink ? (
                  <>
                    {" "}
                    <a href={state.errorLink.href} className="text-text underline underline-offset-4">
                      {state.errorLink.label}
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}

            <Button
              type="submit"
              disabled={isPending}
              aria-busy={isPending}
              className={cn("min-h-11 w-full bg-text text-background hover:bg-text/90")}
            >
              {isPending ? "Please wait" : submitLabel}
            </Button>
          </form>

          <div className="mt-4 text-sm text-muted">{footer}</div>
        </CardContent>
      </Card>
    </div>
  )
}
