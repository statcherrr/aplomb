"use client"

import * as React from "react"
import { VixenIcon } from "./vixen-icon"
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetClose,
} from "@/components/ui/sheet"

export function Vixen() {
  const [open, setOpen] = React.useState(false)
  const triggerRef = React.useRef<HTMLButtonElement>(null)

  React.useEffect(() => {
    if (!open) {
      // Return focus to trigger when closing
      if (triggerRef.current) {
        triggerRef.current.focus()
      }
    }
  }, [open])

  return (
    <div className="fixed right-4 z-50">
      <Sheet open={open} onOpenChange={setOpen} modal={false}>
        <SheetTrigger
          render={
            <button
              ref={triggerRef}
              aria-label="Open Vixen"
              className="rounded-full p-2 bg-surface border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-strong focus-visible:ring-offset-2 focus-visible:ring-offset-background vixen-trigger"
            />
          }
        >
          <VixenIcon />
        </SheetTrigger>
        <SheetContent
          side="right"
          className="w-[400px] sm:max-w-[400px] max-h-[85vh] rounded-t-lg md:rounded-none"
        >
          <SheetHeader className="flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <VixenIcon className="h-5 w-5" />
              <SheetTitle>Vixen</SheetTitle>
            </div>
            <SheetClose className="p-1 rounded hover:bg-surface-2" />
          </SheetHeader>
          <div className="mt-2 text-muted">
            No messages yet.
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}