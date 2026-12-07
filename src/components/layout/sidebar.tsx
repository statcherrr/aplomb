import Link from "next/link"
import { usePathname } from "next/navigation"

const navItems = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Trades", href: "/trades" },
  { label: "Stats", href: "/stats" },
  { label: "Rules", href: "/rules" },
  { label: "Settings", href: "/settings" },
]

export function Sidebar() {
  const pathname = usePathname()
  return (
    <aside className="hidden md:flex w-60 flex-col border-r border-border bg-surface">
      <nav className="flex flex-col gap-1 p-4">
        {navItems.map((item) => {
          const isActive = item.href === pathname
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`rounded-md px-3 py-2 text-sm font-medium ${
                isActive ? "bg-surface-2 text-text" : "text-muted hover:text-text"
              }`}
            >
              {item.label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}