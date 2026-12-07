import type { Metadata } from "next"
import { GeistSans } from "geist/font/sans"
import { GeistMono } from "geist/font/mono"
import "./../styles/tokens.css"
import "./../styles/globals.css"
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Aplomb",
  description: "Aplomb trading journal",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={cn(GeistSans.variable, GeistMono.variable)}>
      <body className="font-sans antialiased bg-background text-text" suppressHydrationWarning>
        {children}
      </body>
    </html>
  )
}