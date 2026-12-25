'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { holeAt, nine, parText, type GolfLive, type Mark } from '@/lib/golf'
import type { BallAt } from '@/lib/golfFx'
import GolfScene from './GolfScene'

/** A score the way it's written on a real card: circle = birdie, square = bogey, two of either = eagle or double */
export function Score({ m, big = false, dark = false }: { m: Mark; big?: boolean; dark?: boolean }) {
  const s = m.s
  const box = big ? 'w-[min(6.4vw,30px)] h-[min(6.4vw,30px)] text-[min(3.7vw,16px)]' : 'w-[19px] h-[19px] text-[11px]'
  if (s == null) return <span className={`inline-flex items-center justify-center ${box} ${dark ? 'text-white/35' : 'text-slate-300'}`}>·</span>
  const shape = s < 0 ? 'rounded-full' : 'rounded-[3px]'
  const ink = s < 0 ? (dark ? '#ff9d8f' : '#d42a2a') : s > 0 ? (dark ? '#b9d2ff' : '#1746b8') : 'transparent'
  return (
    <span className={`relative inline-flex items-center justify-center font-black tabular-nums ${box} ${shape}`} style={{ boxShadow: s ? `inset 0 0 0 1.5px ${ink}` : undefined }}>
      {Math.abs(s) >= 2 && <span className={`absolute inset-[2.5px] ${shape}`} style={{ boxShadow: `inset 0 0 0 1px ${ink}` }} />}
      {m.par + s}
    </span>
  )
}

/** One nine: holes, par, his score and the total. Two rows of scores when it's a match */
function NineCard({ from, rows, label }: { from: number; rows: { name?: string; color?: string; marks: Mark[]; won?: (boolean | null)[] }[]; label: string }) {
  const holes = rows[0].marks
  return (
    <div className="overflow-hidden rounded-xl border border-[#0f5a30]/25 bg-[#fffdf4] text-[#1a1a1a]">
      <div className="grid grid-cols-[repeat(9,minmax(0,1fr))_minmax(0,1.5fr)] items-center text-center bg-[#0f5a30] text-white text-[11px] font-extrabold h-6">
        {holes.map((_, i) => (
          <span key={i}>{from + i + 1}</span>
        ))}
        <span className="uppercase text-[10px]">{label}</span>
      </div>
      <div className="grid grid-cols-[repeat(9,minmax(0,1fr))_minmax(0,1.5fr)] items-center text-center text-[11px] font-bold text-slate-500 h-5 border-b border-[#0f5a30]/15">
        {holes.map((m, i) => (
          <span key={i}>{m.par}</span>
        ))}
        <span>{holes.reduce((s, m) => s + m.par, 0)}</span>
      </div>
      {rows.map((r, k) => {
        const t = nine(r.marks)
        return (
          <div key={k} className={k ? 'border-t border-[#0f5a30]/15' : ''}>
            {r.name && (
              <div className="px-2 pt-1 text-left text-[11px] font-black truncate" style={{ color: r.color }}>
                {r.name}
              </div>
            )}
            <div className="grid grid-cols-[repeat(9,minmax(0,1fr))_minmax(0,1.5fr)] items-center text-center h-[min(9vw,40px)]">
              {r.marks.map((m, i) => (
                <span key={i} className={`flex items-center justify-center self-stretch ${r.won?.[i] ? 'bg-[#ffd447]/60' : ''}`}>
                  <Score m={m} big />
                </span>
              ))}
              <span className="self-stretch flex flex-col items-center justify-center bg-[#0f5a30]/10 leading-none">
                <span className="text-[15px] font-black tabular-nums">{t.n ? t.par + t.s : '–'}</span>
                {t.n > 0 && <span className={`text-[10px] font-black tabular-nums mt-0.5 ${t.s < 0 ? 'text-[#d42a2a]' : 'text-slate-500'}`}>{parText(t.s)}</span>}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** The scorecard: front 9, back 9, total */
export function Scorecard({ rows, totals = true }: { /** the total row under the nines */ totals?: boolean; rows: { name?: string; color?: string; marks: Mark[]; won?: (boolean | null)[] }[] }) {
  const n = rows[0].marks.length
  const cut = (a: number, b: number) => rows.map((r) => ({ ...r, marks: r.marks.slice(a, b), won: r.won?.slice(a, b) }))
  return (
    <div className="space-y-2" role="group" aria-label="Scorecard">
      <div className={n > 9 ? 'grid gap-2 sm:grid-cols-2' : ''}>
        <NineCard from={0} rows={cut(0, 9)} label="Front" />
        {n > 9 && <NineCard from={9} rows={cut(9, 18)} label="Back" />}
      </div>
      {totals &&
        n > 9 &&
        rows.map((r, k) => {
          const [f, b, t] = [nine(r.marks.slice(0, 9)), nine(r.marks.slice(9)), nine(r.marks)]
          return (
            <div key={k} className="grid grid-cols-[1fr_1fr_1.25fr] overflow-hidden rounded-xl bg-[#0f5a30] text-white text-center">
              {([['Front', f], ['Back', b], ['Total', t]] as const).map(([l, x]) => (
                <div key={l} className={`py-1.5 ${l === 'Total' ? 'bg-[#ffd447] text-[#1a1a1a]' : ''}`}>
                  <div className="text-[10px] font-extrabold uppercase truncate px-1">{r.name && l === 'Total' ? r.name : l}</div>
                  <div className="text-lg font-black tabular-nums leading-tight">
                    {x.n ? x.par + x.s : '–'} <span className="text-xs">{x.n ? parText(x.s) : ''}</span>
                  </div>
                </div>
              ))}
            </div>
          )
        })}
    </div>
  )
}

/** Top of the playing screen: the hole he's on, or the shot he just hit, with front, back and total */
export function GolfBar({ g, balls }: { g: GolfLive; balls: BallAt[] | null }) {
  // while the shot is on, stay on that hole
  const thrown = nine(g.marks).n
  const hole = balls ? thrown - 1 : g.hole
  const on = hole >= 9 ? 9 : 0
  const [f, b, t] = [nine(g.marks.slice(0, 9)), nine(g.marks.slice(9)), nine(g.marks)]
  const cells: [string, string][] = g.n > 9 ? [['Front', f.n ? parText(f.s) : '–'], ['Back', b.n ? parText(b.s) : '–'], ['Total', t.n ? parText(t.s) : 'E']] : [['Score', t.n ? parText(t.s) : 'E']]
  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#0f5a30] text-white">
      <div className="relative h-[clamp(72px,14.6dvh,190px)]">
        <GolfScene key={`${hole}${balls ? 's' : ''}`} strip hole={hole} balls={balls ?? undefined} mid={0.56} />
        <div className="absolute left-2 top-2 rounded-xl bg-[#062b17]/80 px-2.5 py-1 leading-none">
          <div className="text-[15px] font-black whitespace-nowrap">Hole {hole + 1}</div>
          <div className="text-[11px] font-extrabold text-[#c9f2b8] mt-0.5">Par {holeAt(hole).par}</div>
        </div>
        <div className="absolute right-2 top-2 flex overflow-hidden rounded-xl bg-[#062b17]/80 text-center leading-none">
          {cells.map(([l, v], i) => (
            <div key={l} className={`min-w-9 px-1.5 py-1 ${i === cells.length - 1 ? 'bg-[#ffd447] text-[#1a1a1a]' : ''}`}>
              <div className="text-[10px] font-extrabold">{l}</div>
              <div key={v} className="text-[16px] font-black tabular-nums mt-0.5 animate-gen-pop">{v}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-9 h-6 bg-[#0b4424]">
        {g.marks.slice(on, on + 9).map((m, i) => (
          <div key={on + i} className={`flex items-center justify-center ${on + i === hole && !g.done ? 'bg-white/20' : ''}`}>
            {m.s == null ? <span className="text-[11px] font-bold text-white/55">{on + i + 1}</span> : <Score m={m} dark />}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Full screen: a hole in one, an eagle, the turn, the last putt. Tap to go on. */
export function GolfCall({ hole, ball, kick, big, sub, gold = false, party = false, wait = false, go, children, onClose }: { hole: number; ball?: BallAt; kick: string; big: string; sub?: string; gold?: boolean; party?: boolean; /** stays up until he taps */ wait?: boolean; /** what a tap does */ go?: string; children?: ReactNode; onClose: () => void }) {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (wait) return
    const t = setTimeout(() => close.current(), 4600)
    return () => clearTimeout(t)
  }, [wait])
  const late = ball ? { animationDelay: '1.5s' } : undefined
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`${kick}. ${big}. ${sub ?? ''}`} onClick={onClose} className="gen-dim-in fixed inset-0 z-[70] overflow-hidden bg-[#0f5a30] text-white text-center cursor-pointer">
      <GolfScene hole={hole} balls={ball ? [ball] : undefined} party={party} mid={children ? 0.42 : 0.56} />
      <div className="absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-[#0a3d86]/80 to-transparent" />
      {children && <div className="absolute inset-x-0 bottom-0 h-[70%] bg-gradient-to-t from-[#05210f] via-[#05210f]/85 to-transparent" />}
      <div className="absolute inset-0 flex flex-col items-center justify-between gap-[1.5dvh] px-4 pt-[max(4.5dvh,calc(env(safe-area-inset-top)+10px))] pb-[max(3dvh,calc(env(safe-area-inset-bottom)+12px))]">
        <div className="animate-gen-burst w-full" style={late}>
          <div className="text-[clamp(13px,2.1dvh,22px)] font-black uppercase tracking-[0.18em] [text-shadow:0_2px_8px_#000]">{kick}</div>
          <div className={`${gold ? 'gen-gold' : '[text-shadow:0_4px_18px_#000]'} font-black italic leading-[0.95] tracking-tight mt-1`} style={{ fontSize: `min(${Math.min(24, 126 / Math.max(4, big.length))}vw, 13dvh, 130px)` }}>
            {big}
          </div>
          {sub && <div className="text-[clamp(14px,2.2dvh,24px)] font-black mt-1 [text-shadow:0_2px_8px_#000]">{sub}</div>}
        </div>
        {(children || go) && (
          <div className="w-full max-w-md sm:max-w-2xl space-y-[1.4dvh]">
            {children}
            {go && (
              <button type="button" onClick={onClose} className="w-full h-[clamp(42px,6.5dvh,58px)] rounded-2xl bg-[#ffd447] text-[#1a1a1a] text-lg font-black cursor-pointer">
                {go}
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
