"use client"

import * as React from "react"
import { VixenIcon } from "./vixen-icon"

export function Vixen() {
  const [open, setOpen] = React.useState(false)
  const iconRef = React.useRef<HTMLButtonElement>(null)

  React.useEffect(() => {
    if (!open) return
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false)
      }
    }
    document.addEventListener("keydown", handleEscape)
    return () => document.removeEventListener("keydown", handleEscape)
  }, [open])

  React.useEffect(() => {
    if (!open) {
      iconRef.current?.focus()
    }
  }, [open])

  return (
    <div className="fixed right-4 z-50">
      <button
        ref={iconRef}
        onClick={() => setOpen(true)}
        aria-label="Open Vixen"
        className="rounded-full p-2 bg-surface border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong focus-visible:ring-offset-2 focus-visible:ring-offset-background vixen-trigger"
      >
        <VixenIcon />
      </button>
      {open && (
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md"
            role="presentation"
          />
          <div
            className="fixed md:right-0 right-0 bottom-md bottom-0 md:w-80 w-full max-w-lg z-50 bg-surface/95 backdrop-blur-md border rounded-md p-4 transition-transform transform md:translate-x-0 md:left-0 left-1/2 -translate-x-1/2"
            role="dialog"
            aria-labelledby="vixen-title"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setOpen(false)
              }
            }}
          >
            <div className="flex items-start justify-between mb-2">
              <span id="vixen-title" className="text-sm font-medium text-text">
                <VixenIcon className="h-5 w-5 mr-1" />
                Vixen
              </span>
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded hover:bg-surface-2"
                aria-label="Close Vixen"
              >
                ✕
              </button>
            </div>

            <div className="mt-2 text-muted">
              No messages yet.
            </div>
          </div>
        </div>
      )}
    </div>
  )
}