import { AuthForm } from "@/components/auth/auth-form"
import { signUpAction } from "@/lib/auth/form-actions"
import { sanitizeReturnPath } from "@/lib/return-path-sanitizer"
import Link from "next/link"

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[] }>
}) {
  const params = await searchParams
  const redirectRaw = Array.isArray(params.redirect) ? params.redirect[0] : params.redirect
  const redirectPath = redirectRaw ? sanitizeReturnPath(redirectRaw) : "/dashboard"

  return (
    <AuthForm
      title="Sign up"
      description="Create your account."
      submitLabel="Sign up"
      action={signUpAction}
      redirectPath={redirectPath}
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="text-text underline underline-offset-4">
            Log in
          </Link>
        </>
      }
    />
  )
}
