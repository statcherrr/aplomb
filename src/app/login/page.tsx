import { AuthForm } from "@/components/auth/auth-form"
import { signInAction } from "@/lib/auth/form-actions"
import { sanitizeReturnPath } from "@/lib/return-path-sanitizer"
import Link from "next/link"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[]; notice?: string | string[] }>
}) {
  const params = await searchParams
  const redirectRaw = Array.isArray(params.redirect) ? params.redirect[0] : params.redirect
  const notice = Array.isArray(params.notice) ? params.notice[0] : params.notice
  const redirectPath = redirectRaw ? sanitizeReturnPath(redirectRaw) : "/dashboard"

  return (
    <div>
      {notice === "check-email" ? (
        <p role="status" className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-md border border-border bg-surface px-4 py-2 text-sm text-text">
          Check your email to confirm your account, then log in.
        </p>
      ) : null}
      <AuthForm
        title="Log in"
        description="Log in to continue."
        submitLabel="Log in"
        action={signInAction}
        redirectPath={redirectPath}
        footer={
          <>
            New here?{" "}
            <Link href="/signup" className="text-text underline underline-offset-4">
              Sign up
            </Link>
          </>
        }
      />
    </div>
  )
}
