'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { TEST, buildReport, fmtValue, peakWatts, rankText, type Ranked, type TestKey } from '@/lib/combine'
import { ordinal } from '@/lib/rank'

const bar = (p: number) => (p >= 75 ? 'bg-emerald-500' : p >= 40 ? 'bg-[#1746b8]' : 'bg-amber-500')
export const scoreInk = (p: number) => (p >= 75 ? 'text-emerald-600' : p >= 40 ? 'text-[#1746b8]' : 'text-amber-600')

const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
/** "Jan 6 – Feb 26" */
export const span = (a: string, b: string) => (a === b ? day(a) : `${day(a)} – ${day(b)}`)

/** One player's combine card. Coaches and the player see the same thing. `last` is his best on each test in earlier combines. */
export default function CombineReport({ name, title, dates, rows, last, onClose }: { name: string; title: string; dates: string; rows: Ranked[]; last?: Map<string, number>; onClose: () => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const rep = buildReport(rows)
  const val = (k: string) => rows.find((r) => r.test === k)?.value ?? null
  const height = val('height')
  const weight = val('weight')
  const extra = (k: TestKey, v: number): string | null => {
    if (k === 'vertical' && weight) return `Peak Power ${peakWatts(v, weight).toLocaleString()} W (estimate)`
    if (k === 'broad' && height) return `${(v / height).toFixed(2)}x Height`
    if (TEST[k].lift && weight) return `${(v / weight).toFixed(2)}x Body Weight${k === 'dbbench' || k === 'dbrow' ? ' (one dumbbell)' : ''}`
    return null
  }
  return (
    <div className="gen-dim-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${name} Combine Report`} className="gen-wipe-up w-full max-w-md max-h-[92dvh] overflow-y-auto bg-slate-50 rounded-t-3xl sm:rounded-3xl pb-[calc(env(safe-area-inset-bottom)+16px)]" onClick={(e) => e.stopPropagation()}>
        <div className="bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-5">
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-200">
                {title} · {dates}
              </div>
              <div className="text-xl font-black mt-0.5">{name}</div>
              {(height || weight) && <div className="text-xs font-bold text-blue-100 mt-0.5">{[height && fmtValue('height', height), weight && fmtValue('weight', weight)].filter(Boolean).join(' · ')}</div>}
            </div>
            <CloseX onClick={onClose} tone="dark" />
          </div>
          <div className="mt-4 flex items-end gap-4">
            <div className="shrink-0">
              <div className="text-5xl font-black leading-none tabular-nums">{rep.score ?? '–'}</div>
              <div className="text-[11px] font-extrabold text-blue-200 mt-1">Combine Score</div>
            </div>
            <div className="flex-1 grid grid-cols-3 gap-2">
              {rep.cats.map((c) => (
                <div key={c.key} className="rounded-2xl bg-white/10 px-2 py-2 text-center">
                  <div className="text-lg font-black leading-none tabular-nums">{c.pct ?? '–'}</div>
                  <div className="text-[10px] font-extrabold text-blue-200 mt-1">{c.name}</div>
                </div>
              ))}
            </div>
          </div>
          <p className="text-[11px] font-semibold text-blue-100 mt-3">{rep.score == null ? `No total yet: ${rep.missing.join(' and ')} still ${rep.missing.length > 1 ? 'need' : 'needs'} scores.` : 'Best scores compared to the team. 50 is the middle of the team.'}</p>
        </div>

        <div className="p-4 space-y-3">
          {rep.focus && (
            <section className="rounded-3xl border border-amber-200 bg-amber-50 p-4">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">Biggest Room to Grow</div>
              <div className="text-base font-black text-slate-900 mt-0.5">{rep.focus.name}</div>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">{rep.focus.why}</p>
            </section>
          )}
          {rep.cats.map((c) => (
            <section key={c.key} className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-black text-slate-900">{c.name}</h3>
                {c.pct != null && <span className={`text-sm font-black tabular-nums ${scoreInk(c.pct)}`}>{c.pct}</span>}
              </div>
              {c.tests.length === 0 && <p className="text-xs font-semibold text-slate-400 py-2">Not Tested</p>}
              <ul className="divide-y divide-slate-100">
                {c.tests.map((r) => {
                  const k = r.test as TestKey
                  const t = TEST[k]
                  const retest = r.first_on != null && r.first_on !== r.tested_on
                  const was = retest ? r.first_value : last?.get(k)
                  const d = r.value != null && was != null ? +(r.value - was).toFixed(2) : null
                  const better = d != null && d !== 0 && (t.lower ? d < 0 : d > 0)
                  const on = open === k
                  return (
                    <li key={k}>
                      <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : k)} className="w-full py-2.5 text-left cursor-pointer">
                        <div className="flex items-center gap-2">
                          <span className="flex-1 min-w-0 text-[13px] font-extrabold text-slate-800">{t.name}</span>
                          {d != null && d !== 0 && <span className={`text-[11px] font-extrabold tabular-nums ${better ? 'text-emerald-600' : 'text-red-500'}`}>{better ? '▲' : '▼'} {Math.abs(d)}</span>}
                          <span className="text-sm font-black text-slate-900 tabular-nums">{r.value != null ? fmtValue(k, r.value) : 'Form Only'}</span>
                          <ChevronDown className={`w-4 h-4 text-slate-300 transition-transform ${on ? 'rotate-180' : ''}`} />
                        </div>
                        {r.pct != null && (
                          <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div className={`h-full rounded-full ${bar(r.pct)}`} style={{ width: `${Math.max(3, r.pct)}%` }} />
                          </div>
                        )}
                        <div className="mt-1 text-[11px] font-semibold text-slate-500">
                          {r.team_rank == null ? 'Working on form. Not ranked.' : `${rankText(r.team_rank, r.team_n)} on the team${r.class_rank != null && r.class_n > 1 ? ` · ${rankText(r.class_rank, r.class_n)} in class` : ''}`}
                        </div>
                      </button>
                      {on && (
                        <div className="pb-3 space-y-1 text-xs font-semibold text-slate-600">
                          {r.pct != null && <p className="font-extrabold text-slate-800">{ordinal(r.pct)} percentile on the team</p>}
                          {r.value != null && extra(k, r.value) && <p className="font-extrabold text-slate-800">{extra(k, r.value)}</p>}
                          <p>
                            {r.form_only ? 'Form checked' : 'Tested'} {day(r.tested_on)}
                            {was != null && `. ${retest ? `First test ${day(r.first_on as string)}` : 'Last combine'}: ${fmtValue(k, was)}`}
                          </p>
                          <p>{t.why}</p>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
