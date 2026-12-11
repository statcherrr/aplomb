"use server"

import { createClient } from "@/lib/supabase/server"
import { emailPasswordSchema, fieldErrors, SIGNUP_GENERIC_ERROR, type ActionState } from "@/lib/auth/validation"
import { sanitizeReturnPath } from "@/lib/return-path-sanitizer"
import { redirect } from "next/navigation"

function getRedirect(formData: FormData): string {
  const raw = formData.get("redirect")
  return typeof raw === "string" && raw ? sanitizeReturnPath(raw) : "/dashboard"
}

function validate(formData: FormData): { email: string; password: string } | { errors: Record<string, string> } {
  const email = formData.get("email")
  const password = formData.get("password")
  if (typeof email !== "string" || typeof password !== "string") {
    return { errors: { email: "Email is required.", password: "Password is required." } }
  }
  const parsed = emailPasswordSchema.safeParse({ email, password })
  if (!parsed.success) return { errors: fieldErrors(parsed.error) }
  return parsed.data
}

export async function signUpAction(_state: ActionState | null, formData: FormData): Promise<ActionState> {
  const result = validate(formData)
  if ("errors" in result) {
    return { success: false, error: "Check your email", fieldErrors: result.errors }
  }
  const supabase = await createClient()
  // Stay on /signup (no redirect to /login) when:
  //  - signUp errors (e.g. email already registered), or
  //  - signUp returns no session (the neutral "Check your email" path while
  //    email confirmation is off).
  // NOTE: this leaks account existence while confirmation is off and must be
  // revisited when confirmation is turned on. When confirmation is on, Supabase
  // returns a generic fake-success for existing emails, so this path should
  // become the neutral check-email message again.
  const signupFailed: ActionState = {
    success: false,
    error: SIGNUP_GENERIC_ERROR,
    fieldErrors: {},
    errorLink: { href: "/login", label: "sign in" },
  }
  const { data, error } = await supabase.auth.signUp({ email: result.email, password: result.password })
  if (error) return signupFailed
  if (!data.session) return signupFailed
  // Confirmation off in dev: account created with a session -> proceed.
  redirect(getRedirect(formData))
}

export async function signInAction(_state: ActionState | null, formData: FormData): Promise<ActionState> {
  const result = validate(formData)
  const generic: ActionState = { success: false, error: "Email or password is incorrect.", fieldErrors: {} }
  if ("errors" in result) return generic
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email: result.email, password: result.password })
  if (error) return generic
  redirect(getRedirect(formData))
}

export async function signOutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect("/login")
}