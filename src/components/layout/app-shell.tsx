"use client"

import * as React from "react"
import { Sidebar } from "./sidebar"
import { TopBar } from "./top-bar"
import { Content } from "./content"
import { BottomTabBar } from "./bottom-tab-bar"
import { MoreSheet } from "./more-sheet"
import { Vixen } from "../vixen/vixen"

export function AppShell({ children }: { children?: React.ReactNode }) {
  const [moreOpen, setMoreOpen] = React.useState(false)

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex flex-1 flex-col">
        <TopBar />
        <Content>{children}</Content>
      </div>
      {/* Floating Vixen on authed layout */}
      <Vixen />
      {/* Mobile bottom tab bar */}
      <div className="md:hidden">
        <BottomTabBar onMore={() => setMoreOpen(true)} />
        <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} />
      </div>
    </div>
  )
}