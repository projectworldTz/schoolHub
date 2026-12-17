import { Gift, PartyPopper, Sparkles } from 'lucide-react'
import type { SeasonalTheme } from '@/lib/seasonal'

/** Greeting strip shown at the top of each app page during a festive period. */
export function FestiveBanner({ theme }: { theme: SeasonalTheme | null }) {
  if (!theme) return null

  if (theme === 'christmas') {
    return (
      <div role="status" className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-center text-sm text-emerald-900">
        <Gift className="size-4 shrink-0 text-red-600" />
        <span className="font-semibold">Merry Christmas!</span>
        <span className="text-emerald-800/80">Wishing you and your family a season of joy and good gifts.</span>
      </div>
    )
  }

  return (
    <div role="status" className="border-b border-blue-200 bg-sidebar px-4 py-3 text-center text-white">
      <p className="flex items-center justify-center gap-2">
        <PartyPopper className="size-4 shrink-0 text-yellow-300" />
        <span className="festive-shimmer text-base font-extrabold tracking-wide">HAPPY NEW YEAR!</span>
        <Sparkles className="size-4 shrink-0 text-yellow-300" />
      </p>
      <p className="mt-0.5 text-xs text-white/80">May this new year bring success, happiness, growth, and new achievements.</p>
    </div>
  )
}
