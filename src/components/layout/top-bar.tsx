import * as React from "react"

const accountItems = [
  { label: "Main account", href: "/" },
]

const userMenuItems = [
  { label: "Settings", href: "/settings" },
  { label: "Sign out", href: "/settings" },
]

export function TopBar() {
  return (
    <header className="hidden md:flex items-center justify-between border-b border-border bg-surface h-14 px-6">
      <h1 className="text-xl font-semibold text-text">Aplomb</h1>
      <div className="flex items-center gap-4">
        <div>
          <button
            className="rounded-md px-3 py-2 text-xs font-medium text-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong"
            aria-haspopup="true"
            aria-label="Account"
          >
            Account
          </button>
          <div
            className="absolute right-0 mt-2 w-32 bg-surface rounded-md shadow-md p-1 origin-top-right transition-opacity duration-200 aria-hidden"
          >
            {accountItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-md px-2 py-1 text-sm text-text hover:bg-surface-2 block"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>

        <div>
          <button
            className="rounded-md px-3 py-2 text-xs font-medium text-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong"
            aria-haspopup="true"
            aria-label="Profile"
          >
            Profile
          </button>
          <div
            className="absolute right-0 mt-2 w-32 bg-surface rounded-md shadow-md p-1 origin-top-right transition-opacity duration-200 aria-hidden"
          >
            {userMenuItems.map((item, index) => (
              <a
                key={index}
                href={item.href}
                className="rounded-md px-2 py-1 text-sm text-text hover:bg-surface-2 block"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </header>
  )
}