"use server"

import { createClient } from "@/lib/supabase/server"
import { emailPasswordSchema, fieldErrors, type ActionState } from "@/lib/auth/validation"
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
  const neutral: ActionState = { success: false, error: "Check your email", fieldErrors: {} }
  if ("errors" in result) {
    return { success: false, error: "Check your email", fieldErrors: result.errors }
  }
  const supabase = await createClient()
  // Behavior while email confirmation is off in dev: signUp creates the
  // account (and profile/settings via the DB trigger) and returns a session,
  // so we can redirect straight to the safe return path. If confirmation is
  // later turned on, signUp returns no session; we still redirect to
  // /login?notice=check-email without revealing whether the account existed.
  const { data, error } = await supabase.auth.signUp({ email: result.email, password: result.password })
  if (error) return neutral
  if (!data.session) {
    redirect("/login?notice=check-email")
  }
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
