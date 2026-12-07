import * as React from "react"

export function Content({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1 p-4 bg-background overflow-y-auto pb-20 pb-[env(safe-area-inset-bottom)] md:pb-0">
      <div className="max-w-1280 w-full">{children}</div>
    </main>
  )
}