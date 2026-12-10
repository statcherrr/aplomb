import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { decideRoute } from "@/lib/route-guard"

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: object }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  const { data } = await supabase.auth.getUser()
  const user = data.user

  let onboardingCompletedAt: string | null = null
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarding_completed_at")
      .eq("id", user.id)
      .maybeSingle()
    onboardingCompletedAt = profile?.onboarding_completed_at ?? null
  }

  const decision = decideRoute(request.nextUrl.pathname, {
    isAuthenticated: Boolean(user),
    onboardingCompletedAt,
  })

  if (decision.type === "redirect") {
    const url = request.nextUrl.clone()
    const [pathname, query] = decision.to.split("?")
    url.pathname = pathname
    if (query) {
      url.search = `?${query}`
    } else {
      url.search = ""
    }
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
