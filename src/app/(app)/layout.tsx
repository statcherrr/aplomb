import { AppShell } from "@/components/layout/app-shell"

export const revalidate = 0

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div>
      <AppShell>{children}</AppShell>
    </div>
  )
}