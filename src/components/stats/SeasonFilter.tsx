'use client'

import { useState } from 'react'
import type { GcLine, SeasonType } from '@/lib/gcStats'

/** One season, or several combined from raw totals. */
export type Period = number | number[]

/* Context shared across Stats tabs (Game Stats <-> Percentiles) for the visit. */
export type StatsContext = { type: SeasonType | null; period: Period | null; side: 'batting' | 'pitching'; level: 'standard' | 'advanced' }
let saved: StatsContext = { type: null, period: null, side: 'batting', level: 'standard' }
export const getStatsContext = () => saved
export const saveStatsContext = (p: Partial<StatsContext>) => void (saved = { ...saved, ...p })

const ORDER: SeasonType[] = ['Spring', 'JV', 'Summer', 'JV2']
const SHORT: Record<SeasonType, string> = { Spring: 'Varsity', JV: 'JV', Summer: 'Summer', JV2: 'JV2' }
const sameYears = (a: Period, b: number[]) => Array.isArray(a) && a.length === b.length && b.every((y) => a.includes(y))

/**
 * Scrollable context row: most recent season per team, then gray "Past Seasons",
 * then Records / last year / Last 3 Years / Since 2018 / Custom chips.
 * A range applies to the selected team; tapping a team chip resets to its current season.
 */
export default function SeasonFilter({ lines, type, period, onType, onPeriod, extra, records }: {
  records?: { on: boolean; onPick: () => void }
  lines: GcLine[]
  type: SeasonType
  period: Period
  onType: (t: SeasonType) => void
  onPeriod: (p: Period) => void
  extra?: React.ReactNode
}) {
  const [customOpen, setCustomOpen] = useState(false)
  const yearsOf = (t: SeasonType) => [...new Set(lines.filter((l) => l.season_type === t).map((l) => l.season_year))].sort((a, b) => b - a)
  const types = ORDER.filter((t) => yearsOf(t).length)
  const years = yearsOf(type)
  const latest = years[0]
  const prev = years[1]
  const last3 = years.filter((y) => y > latest - 3)
  const since2018 = years.filter((y) => y >= 2018)
  const customYears = Array.isArray(period) ? period : [period]
  const isCustom = customOpen || (Array.isArray(period) && !sameYears(period, last3) && !sameYears(period, since2018))
  const chip = (on: boolean) => `snap-start shrink-0 px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer whitespace-nowrap ${on ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`
  return (
    <div>
      <div className="flex items-center gap-2 overflow-x-auto overflow-y-hidden pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [overscroll-behavior-x:contain] [overscroll-behavior-y:none] [touch-action:pan-x] [-webkit-overflow-scrolling:touch] snap-x snap-proximity">
        {types.map((t) => {
          const on = type === t && !records?.on && period === yearsOf(t)[0]
          return (
            <button key={t} type="button" aria-pressed={on} onClick={() => { setCustomOpen(false); onType(t) }} className={chip(on)}>
              {yearsOf(t)[0]} {SHORT[t]}
            </button>
          )
        })}
        <span className="shrink-0 pl-2 text-xs font-extrabold text-slate-400 whitespace-nowrap">Past Seasons</span>
        {records && (
          <button type="button" aria-pressed={records.on} onClick={records.onPick} className={chip(records.on)}>Records</button>
        )}
        {prev != null && (
          <button type="button" aria-pressed={!records?.on && period === prev} onClick={() => { setCustomOpen(false); onPeriod(prev) }} className={chip(!records?.on && period === prev)}>
            {prev} {type === 'Spring' ? 'Spring' : SHORT[type]}
          </button>
        )}
        {last3.length > 1 && (
          <button type="button" aria-pressed={!records?.on && sameYears(period, last3)} onClick={() => { setCustomOpen(false); onPeriod(last3) }} className={chip(!records?.on && sameYears(period, last3))}>Last 3 Years</button>
        )}
        {since2018.length > 1 && (
          <button type="button" aria-pressed={!records?.on && sameYears(period, since2018)} onClick={() => { setCustomOpen(false); onPeriod(since2018) }} className={chip(!records?.on && sameYears(period, since2018))}>Since 2018</button>
        )}
        <button type="button" aria-pressed={!records?.on && isCustom} aria-expanded={customOpen} onClick={() => setCustomOpen(!customOpen)} className={chip(!records?.on && isCustom)}>Custom</button>
        {extra}
      </div>
      {customOpen && !records?.on && (
        <div className="mt-1.5 rounded-2xl bg-white border border-slate-200 p-3">
          <p className="text-[11px] font-semibold text-slate-500 mb-2">Pick seasons to combine for {SHORT[type]}. Stats add up from raw totals; rate stats qualify on combined playing time.</p>
          <div className="flex flex-wrap gap-1.5">
            {years.map((y) => {
              const on = customYears.includes(y)
              return (
                <button key={y} type="button" aria-pressed={on} onClick={() => {
                  const next = on ? customYears.filter((x) => x !== y) : [...customYears, y].sort((a, b) => b - a)
                  if (next.length) onPeriod(next.length === 1 ? next[0] : next)
                }} className={`px-2.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>{y}</button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
