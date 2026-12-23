'use client'

import { useState } from 'react'
import { ChevronDown, Printer } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { POWER_TIERS, SCORED, SIZED, TEST, WATTS_PER_INCH, buildReport, plainName, fmtHeight, fmtValue, gainOf, rankText, third, thirdOf, type Best, type Report, type Score, type TestKey, type Third } from '@/lib/combine'
import HowScoresWork from './HowScoresWork'
import { ordinal } from '@/lib/rank'
import { localDate } from '@/lib/training'
import { useTrendLines, type Lines, type Pt } from './useTrendLines'

/** Green = top third of the program, no color = middle third, red = bottom third */
const BAR: Record<Third, string> = { top: 'bg-emerald-600', middle: 'bg-slate-400', bottom: 'bg-red-600' }
const INK: Record<Third, string> = { top: 'text-emerald-700', middle: 'text-slate-800', bottom: 'text-red-600' }
const THIRD = { top: ['Top Third', 'border-emerald-600 bg-emerald-600 text-white'], middle: ['Middle Third', 'border-slate-400 text-slate-700'], bottom: ['Bottom Third', 'border-red-600 bg-red-600 text-white'] } as const
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
/** "Jan 6 – Feb 26" */
export const span = (a: string, b: string) => (a === b ? day(a) : `${day(a)} – ${day(b)}`)

/** What the numbers and colors mean */
function ScoreKey() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-bold text-slate-600">
      {(['top', 'middle', 'bottom'] as const).map((k) => (
        <span key={k} className="flex items-center gap-1"><span className={`w-3 h-2.5 rounded-sm border ${THIRD[k][1]}`} />{THIRD[k][0]}</span>
      ))}
      <span className="text-slate-500">50 = program average · 80 = better than about 80% of the program</span>
    </div>
  )
}

export type ReportProps = { athleteId: string; combineId: number; name: string; grad: number | null; position: string | null; title: string; dates: string; best: Best[]; scores: Score[]; /** his best on each test in earlier combines */ last?: Map<string, number>; /** sample players bring their own velo and weight history */ lines?: Lines }

/** The report in a pop-up (coaches) */
export default function CombineReport({ onClose, ...p }: ReportProps & { onClose: () => void }) {
  return (
    <div className="gen-dim-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${p.name} Combine Report`} className="gen-wipe-up w-full max-w-md max-h-[92dvh] overflow-y-auto bg-slate-50 rounded-t-3xl sm:rounded-3xl p-4 pb-[calc(env(safe-area-inset-bottom)+16px)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-end mb-2"><CloseX onClick={onClose} className="bg-white" /></div>
        <ReportCard {...p} />
      </div>
    </div>
  )
}

/** The combine report card. `page` = one printed letter page; otherwise the same sections stacked for a phone. */
export function ReportCard({ page = false, ...p }: ReportProps & { page?: boolean }) {
  const rep = buildReport(p.best, p.scores)
  const logged = useTrendLines(p.lines ? null : p.athleteId, p.position, localDate())
  const lines = p.lines ?? logged
  const val = (k: TestKey) => p.best.find((r) => r.test === k)?.value ?? null
  const tested = rep.ranked
  const top = tested.filter((t) => third(t.s!.team_rank, t.s!.team_n) === 'top').length
  const low = tested.filter((t) => third(t.s!.team_rank, t.s!.team_n) === 'bottom').length
  const size = [p.grad && `Class of ${p.grad}`, val('height') && fmtHeight(val('height')!), val('weight') && `${val('weight')} lb`].filter(Boolean).join(' · ')
  const gains = rep.cats
    .flatMap((c) => c.tests)
    .flatMap((r) => {
      const retest = r.first_on != null && r.first_on !== r.tested_on
      const from = retest ? r.first_value : p.last?.get(r.test)
      return r.value != null && from != null ? [{ r, from, since: retest ? `since ${day(r.first_on!)}` : page ? 'since last' : 'since last combine', g: gainOf(r.test, from, r.value, r.size) }] : []
    })
  const big = gains.filter((x) => x.g.d > 0).sort((a, b) => b.g.pct - a.g.pct)[0]
  const [first, worst] = [tested[0], tested.length > 1 ? tested[tested.length - 1] : undefined]
  const standing = (t?: (typeof tested)[number]) => (t ? `${fmtValue(t.test, t.value!)} · ${rankText(t.s!.team_rank, t.s!.team_n)}` : 'Shows up as scores come in')
  const total = rep.total?.score != null ? rep.total : null
  const wrap = page ? '' : 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs'

  return (
    <div className={page ? 'relative flex flex-col h-full gap-[7px] text-slate-900' : 'space-y-3 text-slate-900'}>
      <header className={`relative overflow-hidden ${page ? 'border-b-4 border-[#1746b8] pb-2' : wrap}`}>
        <div className={`relative ${page ? 'flex items-end gap-4' : ''}`}>
          <div className={`flex-1 min-w-0 flex items-center ${page ? 'gap-4' : 'flex-row-reverse gap-3'}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/g-primary.png" alt="Generals logo" className={`shrink-0 w-auto ${page ? 'h-[92px]' : 'h-[72px]'}`} />
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-black text-[#1746b8]">Generals Baseball</div>
            <h2 className={`pc-head leading-none ${page ? `whitespace-nowrap ${p.name.length > 21 ? 'text-[24px]' : p.name.length > 15 ? 'text-[30px]' : 'text-[38px]'}` : 'text-[32px]'} text-[#0b1c4d]`}>{p.name}</h2>
            <div className="mt-1 text-[13px] font-bold text-slate-700">{size}</div>
            <div className="text-[12px] font-semibold text-slate-600">{tested.length ? <>Top third in <b className="text-slate-900">{top} of {tested.length}</b> tests, bottom third in <b className="text-slate-900">{low}</b></> : 'Rankings start once 5 players have done a test'}</div>
          </div>
          </div>
          <div className={page ? 'text-right' : 'mt-3'}>
            <div className="text-[13px] font-black text-[#0b1c4d]">{p.title} Report Card <span className="font-semibold text-slate-500">{p.dates}</span></div>
            <div className={`mt-1.5 grid grid-cols-3 gap-2 ${page ? 'w-[270px] ml-auto' : ''}`}>
              <RankBox label="Strength Score" big={total ? String(total.score) : '–'} sub={total ? 'out of 100' : `${rep.done} of ${SCORED} tests`} dark />
              <RankBox label="Program" big={total ? `#${total.team_rank}` : '–'} sub={total ? `of ${total.team_n}` : 'not yet'} />
              <RankBox label="Class" big={total?.class_rank ? `#${total.class_rank}` : '–'} sub={total?.class_rank ? `of ${total.class_n}` : 'not yet'} />
            </div>
          </div>
        </div>
        {!total && <p className="relative mt-1.5 text-[11px] font-semibold text-slate-500">The total shows up once {rep.missing.length ? rep.missing.join(' and ') : 'enough teammates'} {rep.missing.length > 1 ? 'have scores' : rep.missing.length ? 'has a score' : 'finish'}.</p>}
      </header>

      <div className={`grid gap-2 ${page ? 'grid-cols-3' : 'grid-cols-1'}`}>
        <Callout tone="border-emerald-600 bg-emerald-50 text-emerald-800" label="Your Best Test" big={first ? plainName(first.test) : '–'} sub={standing(first)} />
        <Callout tone="border-[#1746b8] bg-blue-50 text-[#0b1c4d]" label="Biggest Gain" big={big ? plainName(big.r.test) : '–'} sub={big ? `${fmtValue(big.r.test, big.from)} → ${fmtValue(big.r.test, big.r.value!)} (${big.g.text}) ${big.since}` : 'Retest to see your gains'} />
        <Callout tone="border-red-600 bg-red-50 text-red-700" label="Needs Improvement" big={worst ? plainName(worst.test) : '–'} sub={standing(worst)} />
      </div>

      <section className={wrap}>
        <Head title="Where You Stand" sub="your best on each test vs. the team" page={page} />
        <div className={page ? 'mt-0.5' : 'mt-1.5'}><ScoreKey /></div>
        {rep.cats.map((c) => (
          <div key={c.key} className={page ? 'mt-px' : 'mt-5'}>
            <div className={`border-b-2 border-slate-200 ${page ? `${COLS} items-baseline leading-[1.25]` : 'flex items-baseline gap-2 pb-1.5'}`}>
              <h4 className={`pc-head leading-none text-[#1746b8] ${page ? 'text-[19px]' : 'text-[28px]'}`}>{c.name}</h4>
              <span className="text-[11px] font-bold text-slate-500">{c.weight}% of score</span>
              {page && <Zones />}
              {page && <span />}
              <span className={`ml-auto font-black tabular-nums ${page ? 'text-[17px] leading-none' : 'text-[24px] leading-none'} ${c.s && c.score != null ? INK[thirdOf(c.s)!] : 'text-slate-400'}`}>{c.score ?? '–'}</span>
            </div>
            {c.tests.length ? c.tests.map((r) => <Row key={r.test} r={r} page={page} />) : <p className="py-1.5 text-[12px] font-semibold text-slate-500">Not Tested</p>}
          </div>
        ))}
      </section>

      <section data-progress className={page ? 'flex-1 min-h-0' : ''}>
        <div className={page ? '' : 'px-1 pt-2'}><Head title="Your Progress" sub="how your numbers have moved" page={page} /></div>
        <div className={`mt-1.5 grid gap-2 ${page ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <Panel title="Peak Power" right={rep.power?.score != null ? `${rankText(rep.power.team_rank, rep.power.team_n)} on the team` : 'watts'}><PeakPower rep={rep} page={page} jumped={val('vertical') != null} /></Panel>
          <Panel title="Test Gains" right="first → best">
            {gains.length ? (
              <ul className="divide-y divide-slate-100">
                {[...gains].sort((a, b) => b.g.pct - a.g.pct).slice(0, page ? 5 : 12).map(({ r, from, g }) => (
                  <li key={r.test} className={`flex items-center gap-2 text-[12px] ${page ? 'py-[3px]' : 'py-1.5'}`}>
                    <span className="flex-1 min-w-0 truncate font-extrabold">{plainName(r.test)}</span>
                    <span className="tabular-nums text-slate-600">{fmtValue(r.test, from).replace(/ .*/, '')} → <b className="text-slate-900">{fmtValue(r.test, r.value!)}</b></span>
                    <span className={`shrink-0 min-w-[5.2rem] text-center px-1.5 rounded-full text-[11px] font-extrabold ${g.d > 0 ? 'bg-emerald-100 text-emerald-800' : g.d < 0 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'}`}>{g.d === 0 ? 'Same' : g.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Retest any time this month and your gains show up here.</Empty>
            )}
          </Panel>
          <Panel title={lines?.velo.label ?? 'Velo'} right={lines?.velo.pts.length ? `Best ${Math.max(...lines.velo.pts.map((x) => x.v))} mph` : ''}>
            <Line pts={lines?.velo.pts} color="#0b1c4d" page={page} empty="Log your velo in Training and it shows up here." />
          </Panel>
          <Panel title="Body Weight" right={lines && lines.weight.length > 1 ? `${lines.weight[lines.weight.length - 1].v - lines.weight[0].v >= 0 ? '+' : ''}${+(lines.weight[lines.weight.length - 1].v - lines.weight[0].v).toFixed(1)} lb since ${day(lines.weight[0].day)}` : ''}>
            <Line pts={lines?.weight} color="#475569" page={page} empty="Log your weekly weigh-in and it shows up here." />
          </Panel>
        </div>
      </section>

      {page ? (
        <section className="h-[50px] shrink-0 rounded-xl border-2 border-[#1746b8] px-3 py-1.5 text-[12px] font-black text-[#0b1c4d]">My Goals / Coach Notes</section>
      ) : (
        <>
        <HowScoresWork />
        <a href={`/combine-print?combine=${p.combineId}&athlete=${p.athleteId}`} className="h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-black flex items-center justify-center gap-2">
          <Printer className="w-4 h-4" /> Print 1-Page Report
        </a>
        </>
      )}
    </div>
  )
}

const Head = ({ title, sub, page }: { title: string; sub: string; page: boolean }) => (
  <div className={page ? 'flex items-baseline gap-2' : ''}>
    <h3 className={`pc-head text-[#0b1c4d] leading-none ${page ? 'text-[21px]' : 'text-[23px]'}`}>{title}</h3>
    <span className="text-[12px] font-semibold text-slate-500">{sub}</span>
  </div>
)
const RankBox = ({ label, big, sub, dark }: { label: string; big: string; sub: string; dark?: boolean }) => (
  <div className={`rounded-xl border-2 border-[#1746b8] px-1 py-1.5 text-center ${dark ? 'bg-gradient-to-b from-[#1746b8] to-[#0b1c4d] text-white' : 'bg-white text-[#0b1c4d]'}`}>
    <div className="text-[10px] font-extrabold whitespace-nowrap">{label}</div>
    <div className="pc-head text-[27px] leading-none mt-0.5 tabular-nums">{big}</div>
    <div className={`text-[10px] font-semibold mt-0.5 ${dark ? 'text-blue-100' : 'text-slate-600'}`}>{sub}</div>
  </div>
)
const Callout = ({ tone, label, big, sub }: { tone: string; label: string; big: string; sub: string }) => (
  <div className={`rounded-xl border-l-[6px] px-3 py-1.5 ${tone}`}>
    <div className="text-[11px] font-black">{label}</div>
    <div className="pc-head text-[19px] leading-tight text-[#0b1c4d]">{big}</div>
    <div className="text-[11px] font-semibold text-slate-700">{sub}</div>
  </div>
)
const Panel = ({ title, right, children }: { title: string; right?: string; children: React.ReactNode }) => (
  <div className="rounded-xl border border-slate-300 bg-white px-3 py-1.5">
    <div className="flex items-baseline justify-between gap-2">
      <h4 className="text-[13px] font-black text-[#0b1c4d]">{title}</h4>
      <span className="text-[11px] font-bold text-slate-500">{right}</span>
    </div>
    {children}
  </div>
)
const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-3 text-[12px] font-semibold text-slate-500">{children}</p>

/** Printed page columns: test, result, bar, score, rank */
const COLS = 'grid grid-cols-[148px_160px_1fr_24px_178px] gap-2.5'
/** What each part of the 0-100 bar means */
const Zones = () => (
  <span className="flex justify-between text-[10px] font-black leading-none opacity-70" aria-hidden="true">
    <span className="flex-1 text-left text-red-600">POOR</span>
    <span className="flex-1 text-center text-slate-600">AVG</span>
    <span className="flex-1 text-right text-emerald-700">ELITE</span>
  </span>
)

function Track({ score, at }: { score: number; at: Third }) {
  return (
    <span className="relative block h-2.5 rounded-full bg-slate-200 overflow-hidden">
      <span className={`block h-full rounded-full ${BAR[at]}`} style={{ width: `${Math.max(3, score)}%` }} />
      <span className="absolute inset-y-0 left-1/2 w-[2px] bg-[#0b1c4d]" />
    </span>
  )
}

function Row({ r, page }: { r: Report['cats'][number]['tests'][number]; page: boolean }) {
  const [open, setOpen] = useState(false)
  const t = TEST[r.test]
  const sc = r.s?.score ?? null
  const rel = r.rel != null ? `${r.rel.toFixed(2)}x ${SIZED[r.test] === 'weight' ? 'Body Weight' : 'Height'}` : null
  const note = r.form_only ? 'Working on form. Not scored.' : SIZED[r.test] && r.rel == null ? `Add ${SIZED[r.test] === 'weight' ? 'body weight' : 'height'} to score this.` : sc == null ? 'Scores once 5 players have tested.' : null
  const at = thirdOf(r.s) ?? 'middle'
  const pill = sc != null ? THIRD[at] : null
  const cls = r.s?.class_rank != null && r.s.class_n > 1 ? `${rankText(r.s.class_rank, r.s.class_n)} in class` : ''
  if (page)
    return (
      <div className={`${COLS} items-center h-[25px] border-b border-slate-200`}>
        <div className="leading-[1.1]">
          <div className="text-[12px] font-extrabold">{plainName(r.test)}</div>
          <div className="text-[9.5px] font-semibold text-slate-500">{r.form_only ? 'Form checked' : 'Tested'} {day(r.tested_on)}</div>
        </div>
        <div className="flex items-baseline gap-1.5 whitespace-nowrap"><span className="pc-head text-[16px] tabular-nums" style={{ textTransform: 'none' }}>{r.value != null ? fmtValue(r.test, r.value) : 'Form'}</span>{rel && <span className="text-[10px] font-extrabold text-[#1746b8]">{rel}</span>}</div>
        {sc != null && r.s ? (
          <>
            <Track score={sc} at={at} />
            <span className={`text-right text-[14px] font-black tabular-nums ${INK[at]}`}>{sc}</span>
            <div className="text-right leading-none">
              <div className="text-[10.5px] font-semibold"><b className={`text-[12.5px] ${INK[at]}`}>{ordinal(r.s.team_rank)}</b> of {r.s.team_n} in program</div>
              <div className="mt-[1px] text-[9px] font-semibold text-slate-500">{pill && <span className={`mr-1 px-1.5 rounded-full border font-extrabold ${pill[1]}`}>{pill[0]}</span>}{cls}</div>
            </div>
          </>
        ) : (
          <span className="col-span-3 text-[11px] font-semibold text-slate-500">{note}</span>
        )}
      </div>
    )
  return (
    <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="block w-full py-2.5 text-left border-b border-slate-100 last:border-0 cursor-pointer">
      <span className="flex items-start gap-2">
        <span className="flex-1 min-w-0">
          <span className="block text-[13px] font-extrabold">{plainName(r.test)}</span>
          <span className="block text-[11px] font-semibold text-slate-500">{r.form_only ? 'Form checked' : 'Tested'} {day(r.tested_on)}</span>
        </span>
        <span className="text-right">
          <span className="block text-[15px] font-black tabular-nums">{r.value != null ? fmtValue(r.test, r.value) : 'Form Only'}</span>
          {rel && <span className="block text-[11px] font-extrabold text-[#1746b8]">{rel}</span>}
        </span>
        <ChevronDown className={`w-4 h-4 mt-0.5 text-slate-300 transition-transform ${open ? 'rotate-180' : ''}`} />
      </span>
      {sc != null && r.s ? (
        <>
          <span className="mt-2 flex items-end gap-2"><span className="flex-1"><Zones /><span className="block mt-1"><Track score={sc} at={at} /></span></span><span className={`w-7 text-right text-sm leading-none font-black tabular-nums ${INK[at]}`}>{sc}</span></span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] font-semibold text-slate-600">
            {pill && <span className={`px-1.5 py-px rounded-full border font-extrabold ${pill[1]}`}>{pill[0]}</span>}
            {rankText(r.s.team_rank, r.s.team_n)} in program{cls && ` · ${cls}`}
          </span>
        </>
      ) : (
        <span className="mt-1 block text-[11px] font-semibold text-slate-500">{note}</span>
      )}
      {open && <span className="mt-1.5 block text-xs font-semibold text-slate-600">{t.why}</span>}
    </button>
  )
}

/** Always on the report: estimated jump power, and what pitchers with that much power throw. */
function PeakPower({ rep, page, jumped }: { rep: Report; page: boolean; jumped: boolean }) {
  const w = rep.watts
  if (w == null) return <Empty>{jumped ? 'Add your body weight to see your power.' : 'Log your vertical jump and body weight to see your power.'}</Empty>
  const at = POWER_TIERS.filter((t) => w >= t.from).length - 1
  const next = POWER_TIERS[at + 1]
  const inches = next ? Math.ceil(((next.from - w) / WATTS_PER_INCH) * 2) / 2 : null
  return (
    <>
      <div className="flex items-end justify-between">
        <span className="pc-head text-[27px] leading-none text-[#1746b8] tabular-nums">{w.toLocaleString()} W</span>
        <span className="text-right text-[11px] font-bold text-slate-600">Avg fastball at this power <b className="text-[15px] text-slate-900">{POWER_TIERS[at].mph} mph</b></span>
      </div>
      <ul className={page ? 'mt-0.5 leading-[1.3]' : 'mt-2 space-y-1'}>
        {POWER_TIERS.map((t, i) => (
          <li key={t.label} className={`flex items-center gap-2 text-[11px] font-extrabold tabular-nums ${i === at ? 'text-[#1746b8]' : 'text-slate-500'}`}>
            <span className="w-[5.6rem] shrink-0 whitespace-nowrap">{t.label} W</span>
            <span className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden"><span className={`block h-full rounded-full ${i === at ? 'bg-[#1746b8]' : 'bg-slate-400'}`} style={{ width: `${t.mph}%` }} /></span>
            <span className="w-14 text-right">{t.mph} mph</span>
          </li>
        ))}
      </ul>
      <p className={`mt-1 font-semibold text-slate-600 ${page ? 'text-[9.5px] leading-tight' : 'text-xs'}`}>
        {next && inches != null && inches <= 6 ? `About ${inches} more ${inches === 1 ? 'inch' : 'inches'} of vertical reaches ${next.from.toLocaleString()} W. ` : ''}
        {page ? 'Estimated from vertical and body weight. +1,000 W went with about +4.7 mph in 57 pitchers: a trend, not a promise.' : 'Estimated from vertical and body weight. In 57 pitchers, 1,000 W more went with about 4.7 mph. It\'s a trend, not a promise, and it matters less once you throw 84 or harder.'}
      </p>
    </>
  )
}

/** A small line chart with every point labeled. The best velo or latest weight is filled in. */
function Line({ pts, color, page, empty }: { pts?: Pt[]; color: string; page: boolean; empty: string }) {
  if (!pts) return <div className="h-20" />
  if (!pts.length) return <Empty>{empty}</Empty>
  const [W, H] = [340, page ? 68 : 130]
  const v = pts.map((x) => x.v)
  const [lo, hi] = [Math.min(...v), Math.max(...v)]
  const x = (i: number) => (pts.length === 1 ? W / 2 : 26 + (i * (W - 52)) / (pts.length - 1))
  const y = (n: number) => (hi === lo ? H / 2 : H - (page ? 22 : 28) - ((n - lo) / (hi - lo)) * (H - (page ? 40 : 52)))
  const mark = v.lastIndexOf(hi)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={pts.map((q) => `${day(q.day)}: ${q.v}`).join(', ')}>
      {pts.map((q, i) => <line key={`g${q.day}`} x1={x(i)} x2={x(i)} y1={18} y2={H - 16} stroke="#e2e8f0" />)}
      <polyline points={pts.map((q, i) => `${x(i)},${y(q.v)}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
      {pts.map((q, i) => (
        <g key={q.day}>
          <circle cx={x(i)} cy={y(q.v)} r="4" fill={i === mark ? color : '#fff'} stroke={color} strokeWidth="2.2" />
          <text x={x(i)} y={y(q.v) - 8} textAnchor="middle" fontSize="11" fontWeight={i === mark ? 800 : 600} fill="#0f172a">{q.v}</text>
          <text x={x(i)} y={H - 3} textAnchor="middle" fontSize="10" fill="#64748b">{day(q.day)}</text>
        </g>
      ))}
    </svg>
  )
}
