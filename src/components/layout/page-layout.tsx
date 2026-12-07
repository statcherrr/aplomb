"use client"

import * as React from "react"
import { MoreSheet } from "./more-sheet"
import { BottomTabBar } from "./bottom-tab-bar"

export function PageLayout({ children }: { children: React.ReactNode }) {
  const [moreOpen, setMoreOpen] = React.useState(false)

  return (
    <div>
      {/* Header that only shows on md+ - will be in top-level layout */}
      <div>{children}</div>
    </div>
  )
}