"use client"

import * as React from "react"
import { VixenIcon } from "./vixen-icon"
import { useMediaQuery } from "../../lib/use-media-query"
import { XIcon } from "lucide-react"
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

export function Vixen() {
  const [open, setOpen] = React.useState(false)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const side = useMediaQuery(768)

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
          side={side}
          className="w-full sm:w-[400px] max-w-[400px] h-dvh border-l border-border rounded-t-xl bg-surface"
          showCloseButton={false}
        >
          <SheetHeader className="flex-row items-center justify-between p-4 pt-4 pb-2">
            <div className="flex items-center gap-2">
              <VixenIcon className="h-5 w-5" />
              <SheetTitle className="text-text text-base font-medium"><XIcon className="h-4 w-4" /> Vixen</SheetTitle>
            </div>
            <button className="p-1 rounded absolute top-4 right-4 w-8 h-8 flex items-center justify-center text-muted hover:text-text" aria-label="Close" onClick={() => setOpen(false)}><XIcon /></button>
          </SheetHeader>
          <div className="flex-1 p-4 text-sm text-muted">
            No messages yet.
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}