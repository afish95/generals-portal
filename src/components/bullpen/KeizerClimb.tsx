'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { KEIZER_ENDS, type Climb } from '@/lib/bullpenGames'

/** Afternoon at the bottom, under the lights at the top */
const SKY: [string, string][] = [
  ['#3f8df0', '#a9d8ff'],
  ['#2b6fdc', '#8cc5ff'],
  ['#2a5fc9', '#ffd9a0'],
  ['#3550b0', '#ffbf7a'],
  ['#4a429f', '#ff9d62'],
  ['#4d338c', '#fb7750'],
  ['#3d2673', '#e4524c'],
  ['#281a58', '#b7355a'],
  ['#160f3d', '#7b2560'],
  ['#070a24', '#40206b'],
]
const sky = (level: number) => SKY[Math.max(0, Math.min(9, level - 1))]
export const climbSky = (level: number) => `linear-gradient(${sky(level)[0]},${sky(level)[1]})`
const END: string[] = ['bg-[#ffd447] text-[#1a1a1a]', 'bg-emerald-600 text-white', 'bg-[#1746b8] text-white', 'bg-slate-700 text-white', 'bg-red-600 text-white']

/** Ten steps up to Keizer. The ball sits on the one he's on. */
function Stairs({ c }: { c: Climb }) {
  const x = (i: number) => 14 + i * 29
  const y = (i: number) => 168 - i * 11.5
  const at = Math.min(9, c.cleared)
  const night = c.level >= 7
  return (
    <svg viewBox="0 0 360 200" className="w-full h-full" aria-hidden="true">
      {/* the park at the top */}
      <g transform="translate(306 0)">
        {[4, 44].map((lx) => (
          <g key={lx}>
            <path d={`M${lx} 58V14`} stroke={night ? '#dbe4ff' : '#24345f'} strokeWidth="2.5" />
            <rect x={lx - 8} y="7" width="16" height="9" rx="1.5" fill={night ? '#fff7cc' : '#24345f'} />
            {night && <path d={`M${lx - 8} 16h16l16 44h-48z`} fill="#fff3b0" fillOpacity=".2" />}
          </g>
        ))}
        <path d="M-6 40q30-14 60 0v26H-6z" fill="#0b1c4d" />
        <path d="M-6 50h60" stroke="#ffd447" strokeWidth="2.5" />
        <text x="24" y="62" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#fff" fontFamily="system-ui,Arial,sans-serif">
          KEIZER
        </text>
      </g>
      {Array.from({ length: 10 }, (_, i) => {
        const done = i < c.cleared
        const on = !c.done && i === c.cleared
        return (
          <g key={i}>
            <rect x={x(i)} y={y(i)} width="27" height={200 - y(i) + 6} rx="4" fill={done ? '#ffd447' : on ? '#fff' : '#0b1c4d'} fillOpacity={done || on ? 1 : 0.5} />
            <text x={x(i) + 13.5} y={y(i) + 18} textAnchor="middle" fontSize="13" fontWeight="900" fill={done || on ? '#0b1c4d' : '#fff'} fillOpacity={done || on ? 1 : 0.75} fontFamily="system-ui,Arial,sans-serif">
              {i + 1}
            </text>
          </g>
        )
      })}
      <path d="M304 66V200H360V66z" fill="#0b1c4d" fillOpacity=".55" />
      <g className="gen-climb-ball" style={{ transform: c.champ ? 'translate(330px,28px)' : `translate(${x(at) + 13.5}px,${y(at) - 11}px)` }}>
        <circle r="10" fill="#fff" stroke="#0b1c4d" strokeWidth="1.2" />
        <path d="M-5.6-8.1C-2-4-2 4-5.6 8.1M5.6-8.1C2-4 2 4 5.6 8.1" fill="none" stroke="#dc2626" strokeWidth="1.7" strokeLinecap="round" />
      </g>
    </svg>
  )
}

/** Top of the playing screen: his level, his hits, the pitch count, and the finish he's on pace for */
export function ClimbBar({ c }: { c: Climb }) {
  const early = c.used < 5 && !c.done
  return (
    <div className="grid grid-cols-[1.15fr_.8fr_.8fr_1.75fr] gap-1.5 text-center">
      <div className="rounded-xl py-1.5 text-white" style={{ background: sky(c.level)[0] }}>
        <div key={c.level} className="animate-gen-pop text-[15px] font-black tabular-nums leading-tight">
          {c.level}
          <span className="text-[11px] opacity-80">/10</span>
        </div>
        <div className="text-[10px] font-bold opacity-90">Level</div>
      </div>
      {([['Hits', `${c.hits}/${c.need}`], ['Pitches', c.used]] as const).map(([l, v]) => (
        <div key={l} className="rounded-xl bg-white border border-slate-200 py-1.5">
          <div className="text-[15px] font-black text-slate-900 tabular-nums leading-tight">{v}</div>
          <div className="text-[10px] font-bold text-slate-500">{l}</div>
        </div>
      ))}
      {/* too early to call before pitch 5 */}
      <div className={`rounded-xl py-1.5 px-1 ${early ? 'bg-slate-900 text-white' : END[c.pace]}`}>
        <div key={early ? 'early' : c.pace} className="animate-gen-pop text-[14px] font-black leading-tight truncate">{early ? '–' : KEIZER_ENDS[c.pace].short}</div>
        <div className="text-[10px] font-bold opacity-90">{c.done ? 'Final' : 'On Pace For'}</div>
      </div>
    </div>
  )
}

const CONFETTI = Array.from({ length: 36 }, (_, i) => ({ left: `${(i * 37) % 100}%`, delay: `${((i * 13) % 20) / 10}s`, time: `${2.4 + ((i * 7) % 16) / 10}s`, color: ['#ffd447', '#ffffff', '#2f6bea', '#f0322f'][i % 4] }))

/** Full screen every 5 pitches, and at the end. Tap to get back on the mound. */
export function ClimbCall({ c, onClose }: { c: Climb; onClose: () => void }) {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (c.done) return
    const t = setTimeout(() => close.current(), 5000)
    return () => clearTimeout(t)
  }, [c.done])
  const end = KEIZER_ENDS[c.pace]
  const [kick, big] = !c.done ? [`Pitch ${c.used}`, `Level ${c.level}`] : c.cleared < 10 ? ['Out of Pitches', end.name] : [`Finished in ${c.used}`, end.name]
  return createPortal(
    <button type="button" onClick={onClose} aria-label={`${kick}. ${big}. ${c.done ? '' : `On pace for ${end.name}. `}Tap to continue.`} className="gen-dim-in fixed inset-0 z-[70] overflow-hidden flex flex-col items-center justify-center gap-[2.4dvh] px-5 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] text-center text-white cursor-pointer" style={{ background: climbSky(c.level) }}>
      {c.champ && CONFETTI.map((f, i) => <span key={i} className="animate-gen-confetti absolute top-0 w-2.5 h-4 rounded-[2px]" style={{ left: f.left, background: f.color, animationDelay: f.delay, animationDuration: f.time }} />)}
      <span className="relative block [text-shadow:0_2px_12px_rgb(0_0_0/.35)]">
        <span className="block text-base font-black uppercase tracking-[0.18em]">{kick}</span>
        <span className="animate-gen-burst block text-[clamp(44px,14vw,104px)] font-black leading-none tracking-tight mt-1">{big}</span>
      </span>
      <span className="relative block w-full max-w-xl aspect-[9/5] max-h-[38dvh]">
        <Stairs c={c} />
      </span>
      <span className="relative block w-full max-w-sm rounded-3xl bg-[#0b1026]/70 p-2.5 space-y-1">
        <span className="block text-xs font-extrabold text-white/80 pt-0.5 pb-1">{c.done ? 'Your Finish' : 'On Pace For'}</span>
        {KEIZER_ENDS.slice(0, 4).map((e, i) => {
          const here = i === c.pace
          const gone = !here && c.used > e.max
          return (
            <span key={e.name} className={`flex items-center justify-between rounded-2xl px-4 h-[clamp(28px,4.7dvh,44px)] text-[15px] font-black ${here ? `${END[i]} animate-gen-pop` : gone ? 'text-white/35 line-through' : 'text-white/80'}`}>
              <span>{e.name}</span>
              <span className="text-[13px] tabular-nums">{i === 0 ? `${e.max} or fewer` : `${KEIZER_ENDS[i - 1].max + 1}–${e.max}`}</span>
            </span>
          )
        })}
        {c.pace === 4 && <span className={`flex items-center justify-center rounded-2xl px-4 h-[clamp(28px,4.7dvh,44px)] text-[15px] font-black ${END[4]}`}>{c.done ? 'Didn’t Make It' : 'Missing Playoffs. Pick It Up'}</span>}
      </span>
    </button>,
    document.body,
  )
}
