import { createServerClient } from "@supabase/ssr"
import type { NextRequest } from "next/server"

export function createServerClientFunc(req: NextRequest) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          const cookieHeader = req.headers.get("cookie")
          return cookieHeader ? cookieHeader.split("; ").map((c) => {
            const [name, ...rest] = c.split("=")
            return { name, value: rest.join("=") }
          }) : []
        },
        setAll(cookies: { name: string; value: string; options?: Record<string, unknown> }[]) {
          // no-op
        },
      },
    }
  )
}