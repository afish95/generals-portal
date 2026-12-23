'use client'

import { useRef } from 'react'
import { CATS } from '@/lib/combine'

export type BoardRow = { key: string; rank: number | null; /** null = name kept private */ name: string | null; grad: number | null; total: number | null; power: number | null; lifts: number | null; speed: number | null; me?: boolean; note?: string | null; sub?: string | null }

const pill = (s: number | null, big = false) => {
  const size = big ? 'w-11 h-9 text-lg' : 'w-8 h-7 text-[13px]'
  const tone = s == null ? 'text-blue-200/50' : s >= 80 ? 'bg-emerald-600 text-white' : s >= 50 ? 'bg-[#2f63e0] text-white' : 'text-blue-100/80'
  return <span className={`${size} rounded-lg flex items-center justify-center font-black tabular-nums ${tone}`}>{s ?? '–'}</span>
}

/** Program rankings: Strength Score 0-100, highest first, with a line where the program average (50) falls. The list scrolls inside the board, the column row stays put, and the player's own row is highlighted. */
export default function StrengthBoard({ title, sub, rows, onOpen }: { title: string; sub: string; rows: BoardRow[]; onOpen?: (key: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const mine = rows.find((r) => r.me)
  const findMe = () => {
    const [b, el] = [box.current, box.current?.querySelector<HTMLElement>('[data-me]')]
    if (b && el) b.scrollTo({ top: el.offsetTop - b.clientHeight / 2, behavior: 'smooth' })
  }
  const ranked = rows.filter((r) => r.total != null)
  const waiting = rows.filter((r) => r.total == null)
  const cut = ranked.findIndex((r) => (r.total as number) < 50)
  const line = (r: BoardRow) => {
    const body = (
      <>
        <span className={`w-7 shrink-0 text-center text-sm font-black tabular-nums ${r.rank === 1 ? 'bg-[#ffd447] text-[#0b1c4d] rounded-md py-0.5' : 'text-blue-100'}`}>{r.rank ?? '–'}</span>
        <span className="flex-1 min-w-0">
          {r.name ? <span className="block text-sm font-extrabold leading-tight break-words">{r.name}{r.me && <span className="ml-1.5 text-[11px] text-[#ffd447]">You</span>}</span> : <span className="block h-3 w-24 rounded-full bg-white/15" role="img" aria-label="Name kept private" />}
          <span className="block mt-0.5 text-[11px] font-semibold text-blue-200">{[r.grad, r.sub].filter(Boolean).join(' · ')}</span>
          {r.note && <span className="block text-[11px] font-bold text-[#ffd447]">{r.note}</span>}
        </span>
        {pill(r.total, true)}
        <span className="flex gap-1">{pill(r.power)}{pill(r.lifts)}{pill(r.speed)}</span>
      </>
    )
    const cls = `w-full px-2.5 py-2 flex items-center gap-2 text-left ${r.me ? 'bg-[#ffd447]/20 shadow-[inset_4px_0_0_#ffd447]' : ''}`
    return onOpen ? <button type="button" onClick={() => onOpen(r.key)} className={`${cls} cursor-pointer`}>{body}</button> : <div className={cls}>{body}</div>
  }
  return (
    <section className="rounded-3xl overflow-hidden bg-gradient-to-b from-[#113694] to-[#0b1c4d] text-white shadow-xs">
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-start gap-2">
          <h3 className="flex-1 pc-head text-[26px] leading-none">{title}</h3>
          {mine && <button type="button" onClick={findMe} className="shrink-0 h-8 px-3 rounded-full bg-[#ffd447] text-[#0b1c4d] text-xs font-black cursor-pointer">Find Me{mine.rank ? ` · #${mine.rank}` : ''}</button>}
        </div>
        <div className="mt-1 text-xs font-bold text-blue-200">{sub}</div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {([['50', 'Program average'], ['80', 'Better than about 80% of the program']] as const).map(([n, t]) => (
            <div key={n} className="rounded-xl bg-white/10 px-3 py-2 flex items-center gap-2">
              <span className="pc-head text-2xl leading-none">{n}</span>
              <span className="text-[11px] font-bold leading-tight text-blue-100">{t}</span>
            </div>
          ))}
        </div>
      </div>
      <div ref={box} tabIndex={0} role="region" aria-label={title} className="relative max-h-[68dvh] overflow-y-auto overscroll-contain">
      <div className="sticky top-0 z-10 px-2.5 py-1.5 flex items-end gap-2 bg-[#0b1c4d] border-y border-white/15 text-[10px] font-extrabold text-blue-200">
        <span className="w-7 text-center">#</span>
        <span className="flex-1">Player</span>
        <span className="w-11 text-center text-white">Score</span>
        <span className="flex gap-1">{CATS.map((c) => <span key={c.key} className="w-8 text-center">{c.key === 'lifts' ? 'Str' : c.key === 'power' ? 'Pwr' : 'Spd'}<br />{c.weight}%</span>)}</span>
      </div>
      {!ranked.length && <p className="px-4 py-5 text-xs font-semibold text-blue-100">No Strength Scores yet. They start once 5 players have scores in Power, Strength and Speed.</p>}
      <ol className="divide-y divide-white/10">
        {ranked.map((r, i) => (
          <li key={r.key} {...(r.me ? { 'data-me': true } : {})}>
            {i === cut && cut > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-black/25 text-[11px] font-extrabold text-[#ffd447]">
                <span className="flex-1 border-t border-dashed border-[#ffd447]/60" />50 Program Average<span className="flex-1 border-t border-dashed border-[#ffd447]/60" />
              </div>
            )}
            {line(r)}
          </li>
        ))}
      </ol>
      {waiting.length > 0 && (
        <>
          <div className="px-4 py-1.5 bg-black/25 text-[11px] font-extrabold text-blue-200">Not Ranked Yet</div>
          <ul className="divide-y divide-white/10">{waiting.map((r) => <li key={r.key}>{line(r)}</li>)}</ul>
        </>
      )}
      </div>
      <div className="px-4 py-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-blue-100 border-t border-white/10">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-600" />80+</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-[#2f63e0]" />50–79</span>
        <span className="text-blue-200">Plain number = under 50</span>
      </div>
    </section>
  )
}
