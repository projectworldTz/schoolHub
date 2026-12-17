import type { CSSProperties } from 'react'
import type { SeasonalTheme } from '@/lib/seasonal'

/** Deterministic pseudo-random number in [0, 1), so the decorations look the same on every render. */
function rand(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const BULB_COLORS = ['#f87171', '#facc15', '#4ade80', '#60a5fa', '#f472b6']

function Snowfall() {
  return (
    <>
      {range(18).map((i) => (
        <span
          key={i}
          className="festive-snow"
          style={{
            '--x': `${(rand(i + 1) * 100).toFixed(1)}%`,
            '--size': `${(3 + rand(i + 7) * 4).toFixed(1)}px`,
            '--dur': `${(9 + rand(i + 13) * 9).toFixed(1)}s`,
            '--delay': `${(-rand(i + 19) * 14).toFixed(1)}s`,
            '--drift': `${(rand(i + 23) * 60 - 30).toFixed(0)}px`,
          } as CSSProperties}
        />
      ))}
    </>
  )
}

/** A strip of coloured lights along the top edge of the viewport. */
function Garland() {
  return (
    <div className="absolute inset-x-0 top-0 h-7 overflow-hidden">
      <svg className="h-full w-full" preserveAspectRatio="none" viewBox="0 0 1200 28">
        <path d="M0 4 Q 75 20 150 4 T 300 4 T 450 4 T 600 4 T 750 4 T 900 4 T 1050 4 T 1200 4" fill="none" stroke="#166534" strokeWidth="1.5" />
        {range(24).map((i) => (
          <circle
            key={i}
            className="festive-bulb"
            style={{ '--delay': `${-(i % 5) * 0.5}s` } as CSSProperties}
            cx={i * 50 + 12}
            cy={i % 2 === 0 ? 9 : 14}
            r={4}
            fill={BULB_COLORS[i % BULB_COLORS.length]}
          />
        ))}
      </svg>
    </div>
  )
}

/** A small wrapped gift that bobs in the corner. Decorative; it does not respond to clicks. */
function GiftBox() {
  return (
    <svg className="festive-gift absolute right-4 bottom-4 h-16 w-16 drop-shadow-md sm:right-8 sm:bottom-6 sm:h-20 sm:w-20" viewBox="0 0 80 80">
      <rect x="14" y="34" width="52" height="38" rx="4" fill="#dc2626" />
      <rect x="10" y="26" width="60" height="14" rx="3" fill="#b91c1c" />
      <rect x="36" y="26" width="8" height="46" fill="#facc15" />
      <path d="M40 26 C 28 6, 14 14, 26 26 M40 26 C 52 6, 66 14, 54 26" fill="none" stroke="#facc15" strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}

/** A small Christmas tree with twinkling lights. */
function Tree() {
  return (
    <svg className="absolute bottom-4 left-4 h-20 w-16 drop-shadow-md sm:right-32 sm:bottom-6 sm:left-auto sm:h-24 sm:w-20" viewBox="0 0 60 80">
      <rect x="25" y="66" width="10" height="12" fill="#78350f" />
      <polygon points="30,4 46,28 38,28 52,48 8,48 22,28 14,28" fill="#15803d" />
      <polygon points="30,26 50,56 10,56" fill="#16a34a" />
      <circle cx="30" cy="4" r="3" fill="#facc15" />
      {[[20, 36], [40, 36], [30, 52], [16, 56], [44, 56]].map(([x, y], i) => (
        <circle key={i} className="festive-bulb" style={{ '--delay': `${-i * 0.4}s` } as CSSProperties} cx={x} cy={y} r={2.2} fill={BULB_COLORS[i % BULB_COLORS.length]} />
      ))}
    </svg>
  )
}

function Stars() {
  return (
    <>
      {range(6).map((i) => (
        <span
          key={i}
          className="festive-star text-xs text-yellow-200"
          style={{
            '--x': `${(8 + rand(i + 31) * 84).toFixed(1)}%`,
            '--y': `${(6 + rand(i + 37) * 30).toFixed(1)}%`,
            '--c': '#fef08a',
            '--delay': `${-rand(i + 41) * 3}s`,
          } as CSSProperties}
        >
          ✦
        </span>
      ))}
    </>
  )
}

function Confetti() {
  return (
    <>
      {range(26).map((i) => (
        <span
          key={i}
          className="festive-confetti"
          style={{
            '--x': `${(rand(i + 51) * 100).toFixed(1)}%`,
            '--c': BULB_COLORS[i % BULB_COLORS.length],
            '--dur': `${(7 + rand(i + 53) * 7).toFixed(1)}s`,
            '--delay': `${-rand(i + 57) * 12}s`,
            '--drift': `${(rand(i + 59) * 80 - 40).toFixed(0)}px`,
          } as CSSProperties}
        />
      ))}
    </>
  )
}

/** Three firework bursts that repeat on their own, with sparks radiating from each centre. */
function Fireworks() {
  const bursts = [
    { x: '22%', y: '18%', delay: 0 },
    { x: '52%', y: '12%', delay: 1.2 },
    { x: '80%', y: '22%', delay: 2.4 },
  ]
  return (
    <>
      {bursts.map((burst, b) =>
        range(14).map((i) => {
          const angle = (i / 14) * Math.PI * 2
          const r = 46
          return (
            <span
              key={`${b}-${i}`}
              className="festive-spark"
              style={{
                '--x': burst.x,
                '--y': burst.y,
                '--dx': `${(Math.cos(angle) * r).toFixed(1)}px`,
                '--dy': `${(Math.sin(angle) * r).toFixed(1)}px`,
                '--c': BULB_COLORS[(i + b) % BULB_COLORS.length],
                '--delay': `${burst.delay}s`,
              } as CSSProperties}
            />
          )
        })
      )}
    </>
  )
}

/**
 * Full-screen decorative overlay for the active festive theme. Sits above the
 * page content without taking pointer events, so navigation, forms, and tables
 * keep working. Renders nothing outside the festive periods.
 */
export function FestiveLayer({ theme }: { theme: SeasonalTheme | null }) {
  if (!theme) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[25] overflow-hidden" aria-hidden="true">
      {theme === 'christmas' ? (
        <>
          <Garland />
          <Snowfall />
          <Stars />
          <Tree />
          <GiftBox />
        </>
      ) : (
        <>
          <Garland />
          <Fireworks />
          <Confetti />
          <Stars />
        </>
      )}
    </div>
  )
}
