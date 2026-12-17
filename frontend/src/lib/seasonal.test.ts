import { describe, expect, it } from 'vitest'
import { seasonalTheme } from '@/lib/seasonal'

// Noon UTC is the same calendar day in every timezone from UTC-11 to UTC+11,
// so these checks don't depend on the machine's own clock or zone.
const at = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day, 12))
const tz = 'Africa/Dar_es_Salaam'

describe('seasonalTheme', () => {
  it('is normal up to 13 December', () => {
    expect(seasonalTheme(at(2026, 12, 13), tz)).toBeNull()
  })

  it('is Christmas from 14 to 27 December', () => {
    expect(seasonalTheme(at(2026, 12, 14), tz)).toBe('christmas')
    expect(seasonalTheme(at(2026, 12, 25), tz)).toBe('christmas')
    expect(seasonalTheme(at(2026, 12, 27), tz)).toBe('christmas')
  })

  it('is New Year from 28 December to 2 January', () => {
    expect(seasonalTheme(at(2026, 12, 28), tz)).toBe('new-year')
    expect(seasonalTheme(at(2026, 12, 31), tz)).toBe('new-year')
    expect(seasonalTheme(at(2027, 1, 1), tz)).toBe('new-year')
    expect(seasonalTheme(at(2027, 1, 2), tz)).toBe('new-year')
  })

  it('returns to normal from 3 January', () => {
    expect(seasonalTheme(at(2027, 1, 3), tz)).toBeNull()
  })

  it('repeats every year, across the December-January transition', () => {
    expect(seasonalTheme(at(2030, 12, 20), tz)).toBe('christmas')
    expect(seasonalTheme(at(2031, 1, 1), tz)).toBe('new-year')
    expect(seasonalTheme(at(2031, 1, 3), tz)).toBeNull()
    expect(seasonalTheme(at(2035, 12, 13), tz)).toBeNull()
  })

  it('uses the given timezone, so a late-evening instant can fall on the next day', () => {
    // 23:30 UTC on 13 Dec is already 14 Dec in Dar es Salaam (UTC+3).
    const lateUtc = new Date(Date.UTC(2026, 11, 13, 23, 30))
    expect(seasonalTheme(lateUtc, 'Africa/Dar_es_Salaam')).toBe('christmas')
    expect(seasonalTheme(lateUtc, 'UTC')).toBeNull()
  })
})
