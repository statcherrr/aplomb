import * as React from "react"
import Link from "next/link"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"
import { signOutAction } from "@/lib/auth/form-actions"

export function TopBar() {
  return (
    <header className="hidden md:flex items-center justify-between border-b border-border bg-surface h-14 px-6">
      <h1 className="text-xl font-semibold text-text">Aplomb</h1>
      <div className="flex items-center gap-4">
        {/* Account switcher */}
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1 rounded-md px-3 py-2 text-xs font-medium text-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong">
            Main account
            <svg
              className="h-3 w-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Main account</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 text-xs font-medium text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong">
            U
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem>
              <Link href="/settings">Settings</Link>
            </DropdownMenuItem>
            <DropdownMenuItem closeOnClick={false}>
              <form action={signOutAction} className="w-full">
                <button type="submit" className="w-full text-left">
                  Sign out
                </button>
              </form>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}