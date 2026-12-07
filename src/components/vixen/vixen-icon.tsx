import * as React from "react"

export function VixenIcon({ className }: { className?: string }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="vixen-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--vixen-gradient-1)" />
          <stop offset="50%" stopColor="var(--vixen-gradient-2)" />
          <stop offset="100%" stopColor="var(--vixen-gradient-3)" />
        </linearGradient>
      </defs>
      <path
        d="M12 2L22 12L12 22L2 12Z"
        fill="url(#vixen-gradient)"
      />
    </svg>
  )
}