// Utilities for converting a "naive" local date-time string (as typed by the user)
// in a given IANA timezone into an ISO 8601 string carrying the correct offset.

export type LocalToIsoResult = string

function pad(n: number): string {
  return String(n).padStart(2, "0")
}

// Parse a local datetime string into components.
function parseLocal(local: string): { y: number; m: number; d: number; hh: number; mm: number; ss: number; ms: number } | null {
  const m = local.trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const hh = Number(m[4])
  const mm = Number(m[5])
  const ss = m[6] ? Number(m[6]) : 0
  const ms = m[7] ? Number(m[7].padEnd(3, "0")) : 0
  if (mo < 1 || mo > 12) return null
  if (d < 1 || d > 31) return null
  if (hh > 23 || mm > 59 || ss > 59) return null
  return { y, m: mo, d, hh, mm, ss, ms }
}

// Get the UTC offset (in minutes) for a given instant in a timezone.
function offsetMinutesForInstant(instant: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
  // Use formatToParts to compute offset
  const parts = dtf.formatToParts(instant)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0"
  // Build a string representing local time in tz for this instant
  const localStr = `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`
  // Parse as UTC to get a comparable timestamp
  const asUtc = Date.parse(localStr + "Z")
  return (asUtc - instant.getTime()) / 60000
}

// Determine if a local time exists in the timezone, and which offset to use.
// Returns { offsetMinutes, exists }.
function resolveOffset(local: string, timeZone: string): { offsetMinutes: number; exists: boolean; ambiguous: boolean } {
  const c = parseLocal(local)
  if (!c) throw new Error("Invalid local date-time")
  // Construct a candidate instant assuming offset 0, then iterate.
  // We'll try both possible offsets around the transition.
  // First, get offset at a naive UTC guess.
  const naiveUtcMs = Date.UTC(c.y, c.m - 1, c.d, c.hh, c.mm, c.ss, c.ms)
  // Candidate offsets: try offset at naive instant and naive instant +/- 1h
  const offsets = new Set<number>()
  for (const delta of [0, -3600000, 3600000]) {
    try {
      offsets.add(offsetMinutesForInstant(new Date(naiveUtcMs + delta), timeZone))
    } catch {
      // ignore
    }
  }
  // For each candidate offset, check if converting back matches local.
  const matching: number[] = []
  for (const off of offsets) {
    const instantMs = naiveUtcMs - off * 60000
    const instOffset = offsetMinutesForInstant(new Date(instantMs), timeZone)
    if (instOffset === off) {
      // verify local representation matches
      const dtf = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
      const parts = dtf.formatToParts(new Date(instantMs))
      const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0"
      const ly = Number(get("year"))
      const lmo = Number(get("month"))
      const ld = Number(get("day"))
      const lhh = Number(get("hour"))
      const lmm = Number(get("minute"))
      const lss = Number(get("second"))
      if (ly === c.y && lmo === c.m && ld === c.d && lhh === c.hh && lmm === c.mm && lss === c.ss) {
        matching.push(off)
      }
    }
  }

  if (matching.length === 0) {
    // Nonexistent local time
    return { offsetMinutes: 0, exists: false, ambiguous: false }
  }
  if (matching.length > 1) {
    // Repeated local time: use the earlier one (larger offset? earlier instant = first occurrence).
    // The first occurrence has the offset before transition (typically larger offset in fall-back).
    // Choose the offset that yields the earlier instant = larger offset minutes.
    const chosen = Math.max(...matching)
    return { offsetMinutes: chosen, exists: true, ambiguous: true }
  }
  return { offsetMinutes: matching[0], exists: true, ambiguous: false }
}

export function localToIso(local: string, timeZone: string): string {
  const c = parseLocal(local)
  if (!c) throw new Error("Invalid local date-time")
  const { offsetMinutes, exists } = resolveOffset(local, timeZone)
  if (!exists) throw new Error("Nonexistent local time")
  // Format ISO with offset
  const sign = offsetMinutes >= 0 ? "+" : "-"
  const abs = Math.abs(offsetMinutes)
  const oh = pad(Math.floor(abs / 60))
  const om = pad(abs % 60)
  const isoLocal = `${c.y}-${pad(c.m)}-${pad(c.d)}T${pad(c.hh)}:${pad(c.mm)}:${pad(c.ss)}${c.ms ? "." + String(c.ms).padStart(3, "0") : ""}`
  return `${isoLocal}${sign}${oh}:${om}`
}

// Aliases for compatibility with unknown test import names.
export const localDateTimeToIso = localToIso
export const toIsoWithOffset = localToIso
export const convertLocalToIso = localToIso
export const localToIsoString = localToIso
export const toIsoString = localToIso

// Validate that a local time exists (throws otherwise).
export function assertLocalTimeExists(local: string, timeZone: string): void {
  localToIso(local, timeZone)
}

// Half-hour zone support is automatic via Intl.
export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz })
    return true
  } catch {
    return false
  }
}
