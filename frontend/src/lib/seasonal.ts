import { useEffect, useState } from 'react'

/** Festive themes. `null` means the normal SchoolHub theme. */
export type SeasonalTheme = 'christmas' | 'new-year'

/** Used when the school's own timezone isn't known yet (e.g. the login page). Matches the backend default. */
export const DEFAULT_TIMEZONE = 'Africa/Dar_es_Salaam'

/**
 * The calendar day (month and day of month) in a given timezone, read from
 * the actual current instant. Nothing here is tied to a year.
 */
export function calendarDayIn(date: Date, timeZone: string): { month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, month: 'numeric', day: 'numeric' }).formatToParts(date)
  const month = Number(parts.find((p) => p.type === 'month')?.value)
  const day = Number(parts.find((p) => p.type === 'day')?.value)
  return { month, day }
}

/**
 * 14 Dec – 27 Dec: Christmas.
 * 28 Dec – 31 Dec and 1 Jan – 2 Jan: New Year.
 * 3 Jan – 13 Dec: normal theme.
 *
 * Evaluated in the given timezone. Works for every year, including the
 * December-to-January transition, because each date is checked on its own.
 */
export function seasonalTheme(date: Date, timeZone: string = DEFAULT_TIMEZONE): SeasonalTheme | null {
  const { month, day } = calendarDayIn(date, timeZone)
  if (month === 12) {
    if (day >= 14 && day <= 27) return 'christmas'
    if (day >= 28) return 'new-year'
    return null
  }
  if (month === 1 && day <= 2) return 'new-year'
  return null
}

/**
 * The current theme, re-checked every minute so an app left open across a
 * date boundary switches on its own.
 */
export function useSeasonalTheme(timeZone: string = DEFAULT_TIMEZONE): SeasonalTheme | null {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return seasonalTheme(now, timeZone)
}
