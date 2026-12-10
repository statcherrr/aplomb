"use client"

import * as React from "react"
import { signOutAction } from "@/lib/auth/form-actions"

export function MoreSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <div className={open ? "fixed inset-0 z-50" : "hidden"}>
      <div
        className="fixed inset-0 bg-background/80"
        onClick={() => onOpenChange(false)}
      />
      <div className="fixed bottom-0 left-0 right-0 bg-surface border-t border-border p-4">
        <nav className="flex flex-col gap-2">
          <a href="/settings" className="rounded-md px-3 py-2 text-sm font-medium text-text hover:bg-surface-2">
            Settings
          </a>
          <form action={signOutAction}>
            <button type="submit" className="w-full rounded-md px-3 py-2 text-sm font-medium text-muted hover:bg-surface-2 text-left">
              Sign out
            </button>
          </form>
        </nav>
      </div>
    </div>
  )
}