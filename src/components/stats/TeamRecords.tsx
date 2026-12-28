'use client'

import { useMemo, useState } from 'react'
import { PlayerName } from '@/components/player/PlayerCardHost'
import { LABELS, LOWER_BETTER, careerLines, fmt, ipOuts, isCounting, num, type GcLine, type GcType } from '@/lib/gcStats'

/** What goes in the book, best known first */
const BOOK: { title: string; type: GcType; standard: string[]; advanced: string[] }[] = [
  { title: 'Hitting', type: 'batting', standard: ['AVG', 'OBP', 'SLG', 'OPS', 'H', '2B', '3B', 'HR', 'RBI', 'R', 'SB', 'BB'], advanced: ['QAB%', 'QAB', 'C%', 'BB/K', 'PS/PA', '6+%', 'HHB', 'LD%', 'BA/RISP', '2OUTRBI'] },
  { title: 'Pitching', type: 'pitching', standard: ['ERA', 'WHIP', 'BAA', 'IP', 'W', 'SV', 'SO'], advanced: ['S%', 'FPS%', 'K/BF', 'K/BB', 'BB/INN', 'P/IP', '123INN', 'SM%', 'WEAK%', 'HHB%', 'FIP'] },
]
const NAME: Record<string, string> = {
  AVG: 'Batting Average', OBP: 'On-Base %', OPS: 'OPS', ERA: 'ERA', WHIP: 'WHIP', BAA: 'Opponent Average', FIP: 'FIP',
  'QAB%': 'Quality At-Bat %', 'C%': 'Contact %', 'PS/PA': 'Pitches Seen per PA', '6+%': '6+ Pitch At-Bat %', HHB: 'Hard-Hit Balls', 'BA/RISP': 'Average with RISP', '2OUTRBI': '2-Out RBI',
  '123INN': '1-2-3 Innings', 'SM%': 'Swing & Miss %',
}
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
  const [adv, setAdv] = useState<Record<string, boolean>>({})
  const lines = useMemo(() => all.filter((l) => l.season_type === 'Spring'), [all])
  const pool = useMemo(() => (span === 'career' ? careerLines(lines) : lines), [lines, span])
  const years = [...new Set(lines.map((l) => l.season_year))].sort((a, b) => a - b)
  const newest = years[years.length - 1]
  const mine = (l: GcLine) => !!myId && l.player_id === myId
  const when = (l: GcLine) => (span === 'season' ? String(l.season_year) : `${num(l.stats.seasons) ?? 1} ${(num(l.stats.seasons) ?? 1) === 1 ? 'season' : 'seasons'}`)
  return (
    <div className="space-y-2.5">
      <h2 className="sr-only">Program Records</h2>
      <div data-still className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-200/70 lg:max-w-sm">
        {([['season', 'Single Season'], ['career', 'All-Time']] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={span === k} onClick={() => (onSpan(k), setOpen(null))} className={`gen-hit relative min-h-9 rounded-[10px] text-[13px] font-extrabold cursor-pointer ${span === k ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-600'}`}>
            {l}
          </button>
        ))}
      </div>
      <div className="space-y-2.5 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
        {BOOK.map((b) => (
          <section key={b.title} className="bg-white rounded-3xl border border-slate-200/90 px-3.5 pt-2.5 pb-1 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-slate-900">{b.title}</h3>
              <div data-still role="group" aria-label={`${b.title} records`} className="flex p-0.5 rounded-[10px] bg-slate-100">
                {([false, true] as const).map((x) => (
                  <button key={String(x)} type="button" aria-pressed={!!adv[b.type] === x} onClick={() => (setAdv({ ...adv, [b.type]: x }), setOpen(null))} className={`gen-hit relative min-h-8 px-2.5 rounded-lg text-xs font-extrabold cursor-pointer ${!!adv[b.type] === x ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-600'}`}>
                    {x ? 'Advanced' : 'Standard'}
                  </button>
                ))}
              </div>
            </div>
            <ul className="divide-y divide-slate-100">
              {(adv[b.type] ? b.advanced : b.standard).map((k) => {
                const rows = book(pool, b.type, k, span)
                if (!rows.length) return null
                const id = `${b.type}${k}`
                const best = rows.filter((r) => r.v === rows[0].v)
                const who = [...new Set(best.map((r) => r.line.player_name))]
                const me = rows.findIndex((r) => mine(r.line))
                const on = open === id
                const rank = (i: number) => rows.findIndex((r) => r.v === rows[i].v) + 1
                const show = (r: Row) => fmt(k, r.line.stats[k])
                const top = rows.slice(0, 10)
                return (
                  <li key={k}>
                    <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : id)} className="w-full min-h-11 py-1 flex items-center gap-3 text-left cursor-pointer">
                      <span className="flex-1 min-w-0 leading-tight">
                        <span className="block text-xs font-bold text-slate-600">
                          {NAME[k] ?? LABELS[k] ?? k}
                          {me >= 0 && <span className="font-extrabold text-[#1746b8]"> · {me < best.length ? 'You hold it' : `You ${show(rows[me])}, ${rank(me)} of ${rows.length}`}</span>}
                        </span>
                        <span className="block text-[15px] font-black text-slate-900">
                          {best.length > 2 ? `${best.length} tied` : who.length > 1 ? who.map((n) => n.split(' ').slice(1).join(' ') || n).join(' & ') : who[0]}
                          <span className="text-xs font-semibold text-slate-600"> {best.length > 2 ? best.map((r) => r.line.player_name.split(' ').pop()).slice(0, 4).join(', ') : [...new Set(best.map((r) => when(r.line)))].join(', ')}</span>
                          {span === 'season' && best.some((r) => r.line.season_year === newest) && <span className="ml-1.5 px-1.5 rounded bg-[#ffd447] text-[#0b1c4d] text-[11px] font-black">New</span>}
                        </span>
                      </span>
                      <span className="shrink-0 text-lg font-black tabular-nums text-[#1746b8]">{show(rows[0])}</span>
                    </button>
                    {on && (
                      <ol className="mb-2 rounded-xl bg-slate-50 px-3 divide-y divide-slate-200/70">
                        {[...top, ...(me >= 10 ? [rows[me]] : [])].map((r) => {
                          const i = rows.indexOf(r)
                          return (
                            <li key={r.line.id} className={`flex items-center gap-2 min-h-9 text-[13px] ${mine(r.line) ? 'text-[#1746b8]' : 'text-slate-900'}`}>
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
      <p className="px-1 text-xs font-semibold text-slate-600">
        Rate stats need {MIN[span].PA} plate appearances or {MIN[span].IP} innings.
      </p>
    </div>
  )
}
