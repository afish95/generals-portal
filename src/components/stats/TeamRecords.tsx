'use client'

import { useMemo, useState } from 'react'
import { PlayerName } from '@/components/player/PlayerCardHost'
import { LABELS, LOWER_BETTER, careerLines, fmt, ipOuts, isCounting, num, type GcLine, type GcType } from '@/lib/gcStats'

/** What goes in the book, best known first */
const BOOK: { title: string; type: GcType; keys: string[] }[] = [
  { title: 'Hitting', type: 'batting', keys: ['AVG', 'OBP', 'SLG', 'OPS', 'H', '2B', '3B', 'HR', 'RBI', 'R', 'SB', 'BB', 'QAB%'] },
  { title: 'Pitching', type: 'pitching', keys: ['ERA', 'WHIP', 'BAA', 'IP', 'W', 'SV', 'SO', 'K/BB', 'FPS%', 'S%'] },
]
const NAME: Record<string, string> = { OBP: 'On-Base %', OPS: 'OPS', 'QAB%': 'Quality At-Bat %', WHIP: 'WHIP', BAA: 'Opponent Average', ERA: 'ERA', 'K/BB': 'Strikeouts per Walk', AVG: 'Batting Average' }
/** Playing time a rate stat needs before it can be a record: enough that one hot week can't own it */
const MIN = { season: { PA: 50, IP: 20 }, career: { PA: 100, IP: 40 } }
export type Span = 'season' | 'career'
type Row = { line: GcLine; v: number }

const value = (l: GcLine, k: string) => (k === 'IP' ? (num(l.stats.IP) == null ? null : ipOuts(num(l.stats.IP))) : num(l.stats[k]))
function book(lines: GcLine[], type: GcType, k: string, span: Span): Row[] {
  const lower = LOWER_BETTER[type].has(k) && k !== 'BB'
  const free = isCounting(k) || k === 'IP'
  return lines
    .filter((l) => l.stat_type === type && (free || (type === 'batting' ? (num(l.stats.PA) ?? 0) >= MIN[span].PA : ipOuts(num(l.stats.IP)) >= MIN[span].IP * 3)))
    .flatMap((line) => {
      const v = value(line, k)
      return v == null || (free && v <= 0) ? [] : [{ line, v }]
    })
    .sort((a, b) => (lower ? a.v - b.v : b.v - a.v) || a.line.season_year - b.line.season_year)
}

/** Program Records: Spring Varsity only. Best single season and best career. Everybody who ever played stays in it. */
export default function TeamRecords({ lines: all, span, onSpan, myId }: { lines: GcLine[]; span: Span; onSpan: (s: Span) => void; myId?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const lines = useMemo(() => all.filter((l) => l.season_type === 'Spring'), [all])
  const pool = useMemo(() => (span === 'career' ? careerLines(lines) : lines), [lines, span])
  const years = [...new Set(lines.map((l) => l.season_year))].sort((a, b) => a - b)
  const newest = years[years.length - 1]
  const mine = (l: GcLine) => !!myId && l.player_id === myId
  const when = (l: GcLine) => (span === 'season' ? String(l.season_year) : `${num(l.stats.seasons) ?? 1} ${(num(l.stats.seasons) ?? 1) === 1 ? 'season' : 'seasons'}`)
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-black text-slate-900">Program Records</h2>
        <p className="text-[13px] font-semibold text-slate-600">Spring Varsity, {years[0]} to {newest}</p>
      </div>
      <div data-still className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-200/70">
        {([['season', 'Single Season'], ['career', 'All-Time']] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={span === k} onClick={() => onSpan(k)} className={`min-h-11 rounded-xl text-sm font-extrabold cursor-pointer ${span === k ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-600'}`}>
            {l}
          </button>
        ))}
      </div>
      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
        {BOOK.map((b) => (
          <section key={b.title} className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs">
            <h3 className="text-lg font-black text-slate-900">{b.title}</h3>
            <ul className="divide-y divide-slate-100">
              {b.keys.map((k) => {
                const rows = book(pool, b.type, k, span)
                if (!rows.length) return null
                const id = `${b.type}${k}`
                const best = rows.filter((r) => r.v === rows[0].v)
                const me = rows.findIndex((r) => mine(r.line))
                const on = open === id
                const rank = (i: number) => rows.findIndex((r) => r.v === rows[i].v) + 1
                const show = (r: Row) => fmt(k, r.line.stats[k])
                const top = rows.slice(0, 10)
                return (
                  <li key={k}>
                    <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : id)} className="w-full min-h-16 py-2.5 flex items-center gap-3 text-left cursor-pointer">
                      <span className="flex-1 min-w-0">
                        <span className="block text-[13px] font-extrabold text-slate-600">{NAME[k] ?? LABELS[k] ?? k}</span>
                        <span className="block text-base font-black text-slate-900 leading-tight mt-0.5">{best.length > 2 ? `${best.length} tied` : best.map((r) => r.line.player_name).join(' and ')}</span>
                        <span className="block text-[13px] font-semibold text-slate-600">
                          {best.length > 2 ? best.map((r) => r.line.player_name.split(' ').pop()).slice(0, 4).join(', ') : best.map((r) => when(r.line)).join(' and ')}
                          {me >= 0 && <span className="font-extrabold text-[#1746b8]"> · {me < best.length ? 'You hold it' : `You ${show(rows[me])}, ${rank(me)} of ${rows.length}`}</span>}
                        </span>
                      </span>
                      {span === 'season' && best.some((r) => r.line.season_year === newest) && <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#ffd447] text-[#0b1c4d] text-xs font-black">New</span>}
                      <span className="shrink-0 text-2xl font-black tabular-nums text-[#1746b8]">{show(rows[0])}</span>
                    </button>
                    {on && (
                      <ol className="mb-3 rounded-2xl bg-slate-50 px-3 divide-y divide-slate-200/70">
                        {[...top, ...(me >= 10 ? [rows[me]] : [])].map((r) => {
                          const i = rows.indexOf(r)
                          return (
                            <li key={r.line.id} className={`flex items-center gap-2 min-h-11 text-sm ${mine(r.line) ? 'text-[#1746b8]' : 'text-slate-900'}`}>
                              <span className="w-7 font-black tabular-nums">{rank(i)}</span>
                              <span className="flex-1 min-w-0 truncate font-extrabold"><PlayerName id={r.line.player_id} name={r.line.player_name} /></span>
                              <span className="text-[13px] font-semibold text-slate-600">{when(r.line)}</span>
                              <span className="w-14 text-right font-black tabular-nums">{show(r)}</span>
                            </li>
                          )
                        })}
                      </ol>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="px-1 text-[13px] font-semibold text-slate-600">
        Rate stats need {MIN[span].PA} plate appearances or {MIN[span].IP} innings.
      </p>
    </div>
  )
}
