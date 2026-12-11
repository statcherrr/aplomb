import { z } from "zod"

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Email is required.")
  .max(254, "Email is too long.")
  .refine((value) => value.trim().length > 0, { message: "Email is required." })
  .pipe(z.email("Enter a valid email address."))

const passwordSchema = z
  .string()
  .min(1, "Password is required.")
  .max(72, "Password is too long.")
  .refine((value) => value.trim().length > 0, {
    message: "Password must not be only whitespace.",
  })
  .refine((value) => value.length >= 10, {
    message: "Password must be at least 10 characters.",
  })

export const emailPasswordSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
})

export const accountNameSchema = z
  .string()
  .trim()
  .min(1, "Account name is required.")
  .max(50, "Account name must be 50 characters or fewer.")

export const startingBalanceSchema = z.preprocess(
  (value) => {
    if (typeof value === "number") return value
    if (typeof value === "string") return value.trim() === "" ? NaN : Number(value)
    return value
  },
  z
    .number({ message: "Starting balance must be a number." })
    .finite("Starting balance must be a number.")
    .min(0, "Starting balance must be 0 or more.")
    .max(1_000_000_000_000, "Starting balance is too large."),
)

export const traderTypeSchema = z.enum(["day", "swing", "long-term", "prop"])
export const marketSchema = z.enum(["futures", "forex", "equities"])
export const marketsSchema = z.array(marketSchema).min(1, "Select at least one market.")
export const accountTypeSchema = z.enum(["live", "demo", "prop"])
export const currencySchema = z.enum(["USD", "EUR", "GBP", "JPY", "CAD", "AUD"])
export const experienceSchema = z.enum([
  "under 1 year",
  "1-3 years",
  "3-5 years",
  "5+ years",
])
export const voiceSchema = z.enum(["professional", "aggressive"])

export const onboardingStep1Schema = z.object({
  traderType: traderTypeSchema,
  markets: marketsSchema,
})

export const onboardingStep2Schema = z.object({
  accountName: accountNameSchema,
  accountType: accountTypeSchema,
  startingBalance: startingBalanceSchema,
  currency: currencySchema,
  experience: experienceSchema,
})

export const onboardingStep3Schema = z.object({
  voice: voiceSchema,
})

export const onboardingStep4Schema = z.object({
  disclaimerAccepted: z.literal(true, {
    message: "Confirm the disclaimer to continue.",
  }),
  timezone: z.string().trim().min(1, "Timezone is required."),
})

export type EmailPasswordInput = z.infer<typeof emailPasswordSchema>
export type OnboardingStep1Input = z.infer<typeof onboardingStep1Schema>
export type OnboardingStep2Input = z.infer<typeof onboardingStep2Schema>
export type OnboardingStep3Input = z.infer<typeof onboardingStep3Schema>
export type OnboardingStep4Input = z.infer<typeof onboardingStep4Schema>

export type ActionState = {
  success: boolean
  error: string | null
  fieldErrors: Record<string, string>
  /** When set, AuthForm renders this link inside the role="alert" error. */
  errorLink?: { href: string; label: string }
}

/**
 * Signup failure shown on /signup (also returned, not redirected, when
 * signUp indicates the email is already registered or returns no session
 * while email confirmation is off). NOTE: this leaks account existence
 * while confirmation is off and must be revisited when confirmation is
 * turned on.
 */
export const SIGNUP_GENERIC_ERROR =
  "We couldn't create an account with those details. If you already have one, sign in." 

export function firstFieldError(
  error: z.ZodError,
  fieldOrder: readonly string[],
): { field: string; message: string } | null {
  for (const field of fieldOrder) {
    const issue = error.issues.find((entry) => String(entry.path[0] ?? "") === field)
    if (issue) return { field, message: issue.message }
  }
  const first = error.issues[0]
  return first ? { field: String(first.path[0] ?? ""), message: first.message } : null
}

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {}
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "")
    if (field && !result[field]) result[field] = issue.message
  }
  return result
}
