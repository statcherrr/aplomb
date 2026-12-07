"use client"

import { usePathname } from "next/navigation"

import * as React from "react"

const tabItems = [
  { label: "Dashboard" },
  { label: "Trades" },
  { label: "Stats" },
  { label: "Rules" },
  { label: "More" },
]

export function BottomTabBar({ onMore }: { onMore: () => void }) {
  const pathname = usePathname()
  return (
    <nav className="border-t border-border bg-surface fixed bottom-0 left-0 right-0 px-6 py-2 grid grid-cols-5 gap-2" aria-label="Bottom Tab Bar">
      {tabItems.map((item) => {
        const normalizedPathname = pathname?.replace('/', '') || ''
        const isActive = item.label === normalizedPathname
        return (
          <button
            key={item.label}
            aria-current={isActive ? "page" : undefined}
            className={[
              "rounded-md px-2 py-2 text-center text-xs font-medium",
              isActive ? "text-text border-t-2 border-text" : "text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong",
              "min-w-[44px] min-h-[44px] flex flex-col items-center justify-center"
            ].join(" ")}
            onClick={() => item.label === "More" && onMore()}
          >
            {item.label}
          </button>
        )
      })}
    </nav>
  )
}
