'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { POWER_TIERS, SCORED, SIZED, TEST, WATTS_PER_INCH, buildReport, fmtValue, rankText, type Best, type Score, type TestKey } from '@/lib/combine'

const bar = (p: number) => (p >= 80 ? 'bg-emerald-500' : p >= 50 ? 'bg-[#1746b8]' : 'bg-amber-500')
export const scoreInk = (p: number) => (p >= 80 ? 'text-emerald-600' : p >= 50 ? 'text-[#1746b8]' : 'text-amber-600')
/** What the numbers and colors mean */
export function ScoreKey() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-slate-600">
      {([['bg-emerald-500', '80+'], ['bg-[#1746b8]', '50–79'], ['bg-amber-500', 'Under 50']] as const).map(([c, t]) => (
        <span key={t} className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded-full ${c}`} />{t}</span>
      ))}
      <span className="text-slate-500">50 = team average · 80 = better than about 80% of the team</span>
    </div>
  )
}
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
/** "Jan 6 – Feb 26" */
export const span = (a: string, b: string) => (a === b ? day(a) : `${day(a)} – ${day(b)}`)

type Props = { name: string; title: string; dates: string; best: Best[]; scores: Score[]; /** his best on each test in earlier combines */ last?: Map<string, number> }

/** The report in a pop-up (coaches) */
export default function CombineReport({ onClose, ...p }: Props & { onClose: () => void }) {
  return (
    <div className="gen-dim-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${p.name} Combine Report`} className="gen-wipe-up w-full max-w-md max-h-[92dvh] overflow-y-auto bg-slate-50 rounded-t-3xl sm:rounded-3xl p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]" onClick={(e) => e.stopPropagation()}>
        <ReportBody {...p} close={<CloseX onClick={onClose} tone="dark" />} />
      </div>
    </div>
  )
}

/** One player's report. Coaches and the player see the same thing. */
export function ReportBody({ name, title, dates, best, scores, last, close }: Props & { close?: React.ReactNode }) {
  const [open, setOpen] = useState<string | null>(null)
  const rep = buildReport(best, scores)
  const val = (k: string) => best.find((r) => r.test === k)?.value ?? null
  const height = val('height')
  const weight = val('weight')
  return (
    <div className="space-y-3">
        <div className="rounded-3xl bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-5">
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-200">
                {title} · {dates}
              </div>
              <div className="text-xl font-black mt-0.5">{name}</div>
              {(height || weight) && <div className="text-xs font-bold text-blue-100 mt-0.5">{[height && fmtValue('height', height), weight && fmtValue('weight', weight)].filter(Boolean).join(' · ')}</div>}
            </div>
            {close}
          </div>
          <div className="mt-4 flex items-end gap-4">
            <div className="shrink-0">
              <div className="text-5xl font-black leading-none tabular-nums">{rep.score ?? '–'}</div>
              <div className="text-[11px] font-extrabold text-blue-200 mt-1">Strength Score</div>
            </div>
            <div className="flex-1 grid grid-cols-3 gap-2">
              {rep.cats.map((c) => (
                <div key={c.key} className="rounded-2xl bg-white/10 px-2 py-2 text-center">
                  <div className="text-lg font-black leading-none tabular-nums">{c.score ?? '–'}</div>
                  <div className="text-[10px] font-extrabold text-blue-200 mt-1">{c.name} {c.weight}%</div>
                </div>
              ))}
            </div>
          </div>
          <p className="text-[11px] font-semibold text-blue-100 mt-3">
            {rep.done} of {SCORED} tests done.{' '}
            {rep.score != null && rep.total ? `${rankText(rep.total.team_rank, rep.total.team_n)} on the team${rep.total.class_rank != null && rep.total.class_n > 1 ? `, ${rankText(rep.total.class_rank, rep.total.class_n)} in class` : ''}. Scores move as teammates test.` : `Your total shows up once ${rep.missing.length ? rep.missing.join(' and ') : 'enough teammates'} ${rep.missing.length > 1 ? 'have scores' : rep.missing.length ? 'has a score' : 'finish'}.`}
          </p>
        </div>
          <ScoreKey />
          <PeakPower watts={rep.watts} rank={rep.power} jumped={best.some((r) => r.test === 'vertical' && r.value != null)} />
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
                {c.score != null && <span className={`text-sm font-black tabular-nums ${scoreInk(c.score)}`}>{c.score}</span>}
              </div>
              {c.tests.length === 0 && <p className="text-xs font-semibold text-slate-400 py-2">Not Tested</p>}
              <ul className="divide-y divide-slate-100">
                {c.tests.map((r) => {
                  const k = r.test
                  const sc = r.s?.score ?? null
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
                          <span className="text-right text-sm font-black text-slate-900 tabular-nums">
                            {r.value != null ? fmtValue(k, r.value) : 'Form Only'}
                            {r.rel != null && <span className="block text-[11px] font-extrabold text-[#1746b8]">{r.rel.toFixed(2)}x {SIZED[k] === 'weight' ? 'Body Weight' : 'Height'}</span>}
                          </span>
                          <ChevronDown className={`w-4 h-4 text-slate-300 transition-transform ${on ? 'rotate-180' : ''}`} />
                        </div>
                        {sc != null && (
                          <div className="mt-1 flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div className={`h-full rounded-full ${bar(sc)}`} style={{ width: `${Math.max(3, sc)}%` }} />
                            </div>
                            <span className={`w-6 text-right text-xs font-black tabular-nums ${scoreInk(sc)}`}>{sc}</span>
                          </div>
                        )}
                        <div className="mt-1 text-[11px] font-semibold text-slate-500">
                          {r.form_only ? 'Working on form. Not scored.' : SIZED[k] && r.rel == null ? `Add your ${SIZED[k] === 'weight' ? 'body weight' : 'height'} to score this.` : sc == null || !r.s ? 'Scores once 5 players have tested.' : `${rankText(r.s.team_rank, r.s.team_n)} on the team${r.s.class_rank != null && r.s.class_n > 1 ? ` · ${rankText(r.s.class_rank, r.s.class_n)} in class` : ''}`}
                        </div>
                      </button>
                      {on && (
                        <div className="pb-3 space-y-1 text-xs font-semibold text-slate-600">
                          {SIZED[k] && r.rel != null && <p className="font-extrabold text-slate-800">{SIZED[k] === 'weight' ? `Scored pound for pound: ${r.rel.toFixed(2)} lb lifted per pound of body weight.` : `Scored for height: ${r.rel.toFixed(2)} times your height.`}</p>}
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
  )
}

/** Always on the report: estimated jump power, and what pitchers with that much power throw. */
function PeakPower({ watts, rank, jumped }: { watts: number | null; rank: Score | null; jumped: boolean }) {
  const at = watts == null ? -1 : POWER_TIERS.filter((t) => watts >= t.from).length - 1
  const next = POWER_TIERS[at + 1]
  const inches = watts != null && next ? Math.ceil(((next.from - watts) / WATTS_PER_INCH) * 2) / 2 : null
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900">Peak Power</h3>
          <div className="text-3xl font-black text-[#1746b8] leading-none mt-1 tabular-nums">{watts == null ? '–' : watts.toLocaleString()}{watts != null && <span className="text-base"> W</span>}</div>
        </div>
        {watts != null && (
          <div className="text-right">
            <div className="text-[11px] font-extrabold text-slate-500">Avg Fastball at This Power</div>
            <div className="text-xl font-black text-slate-900 tabular-nums">{POWER_TIERS[at].mph} mph</div>
          </div>
        )}
      </div>
      {watts == null ? (
        <p className="mt-2 text-xs font-semibold text-slate-600">{jumped ? 'Add your body weight to see your power.' : 'Log your vertical jump and body weight to see your power.'}</p>
      ) : (
        <>
          <p className="mt-1.5 text-xs font-semibold text-slate-500">Estimated from your vertical and body weight.{rank?.score != null ? ` ${rankText(rank.team_rank, rank.team_n)} on the team.` : ''}</p>
          <div className="mt-3 flex text-[11px] font-extrabold text-slate-500"><span className="w-24">Watts</span><span>Average Fastball</span></div>
          <ul className="mt-1 space-y-1.5">
            {POWER_TIERS.map((t, i) => (
              <li key={t.label} className={`flex items-center gap-2 text-xs font-extrabold tabular-nums ${i === at ? 'text-[#1746b8]' : 'text-slate-500'}`}>
                <span className="w-[5.5rem] shrink-0">{t.label}</span>
                <span className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden"><span className={`block h-full rounded-full ${i === at ? 'bg-[#1746b8]' : 'bg-slate-300'}`} style={{ width: `${t.mph}%` }} /></span>
                <span className="w-9 text-right">{t.mph}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs font-semibold text-slate-700">
            {next && inches != null && inches <= 6 ? `About ${inches} more ${inches === 1 ? 'inch' : 'inches'} on your vertical gets you to ${next.from.toLocaleString()}\u00a0W. ` : ''}
            In a group of 57 pitchers, every extra 1,000&nbsp;W went with about 4.7 mph more. It&apos;s a trend, not a promise, and it matters less once you throw 84 or harder.
          </p>
        </>
      )}
    </section>
  )
}
