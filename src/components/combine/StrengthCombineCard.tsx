'use client'

import { useBackClose } from '@/lib/backNav'
import { slideTab } from '@/lib/tabSlide'
import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { usePageLock } from '@/lib/usePageLock'
import { createPortal } from 'react-dom'
import { createClient } from '@/lib/supabase'
import { localDate } from '@/lib/training'
import { CloseX } from '@/components/ui'
import { SCORED, TEST, TESTS, CATS, bestRows, buildReport, prettyDay, thirdOf, type Raw, type Score, type TestKey } from '@/lib/combine'
import { ReportCard, span } from './CombineReport'
import StrengthBoard, { type BoardRow } from './StrengthBoard'
import ScoreEntry from './ScoreEntry'
import { JumpTest } from '@/components/parts'
import type { Lines } from './useTrendLines'
import { COMBINE_COLS, applyScore, loadBoard, loadResults, loadScores, useSafeReads, writeScore, type Combine } from './useCombine'

/** Same colors as the rankings: green = top third of the program, clear = middle, red = bottom */
const TILE = { top: 'bg-emerald-600', middle: 'bg-white/10', bottom: 'bg-red-600' } as const
type Tab = 'enter' | 'report' | 'board'
const TABS: { key: Tab; label: string }[] = [
  { key: 'enter', label: 'Enter' },
  { key: 'report', label: 'My Report' },
  { key: 'board', label: 'Rankings' },
]

/** Training → Overview (players): log his own combine tests and see his 0-100 Strength Score. Hidden until a coach opens a combine. */
export type Demo = { combines: Combine[]; rows: Raw[]; scores: Score[]; board: BoardRow[]; lines?: Lines; save: (t: TestKey, day: string, v: number | null, form: boolean) => Promise<string | null> }
export default function StrengthCombineCard({ athleteId, name, grad, position, demo }: { athleteId: string; name: string; grad: number | null; position: string | null; /** the sample combine: made-up data, nothing loaded or saved */ demo?: Demo }) {
  const [listDb, setList] = useState<Combine[]>([])
  const [allDb, setAll] = useState<Raw[]>([])
  const [scoresDb, setScores] = useState<Score[]>([])
  const list = demo?.combines ?? listDb
  const all = demo?.rows ?? allDb
  const scores = demo?.scores ?? scoresDb
  const [open, setOpen] = useState<Tab | null>(null)
  const { track, read } = useSafeReads()
  // the sample is finished, so show it as it looked on its last day
  const today = demo ? demo.combines[0]?.ends_on ?? localDate() : localDate()
  const isDemo = !!demo
  const load = useCallback(async () => {
    if (isDemo) return
    const got = await read(async () => {
      const { data } = await createClient().from('combines').select(COMBINE_COLS).not('shared_at', 'is', null).order('starts_on', { ascending: false }).order('id', { ascending: false })
      const combines = (data as Combine[]) || []
      const [r, s] = combines.length ? await Promise.all([loadResults(athleteId), loadScores(combines[0].id, athleteId)]) : [[], []]
      return { combines, r, s }
    })
    setList(got.combines)
    if (got.r) setAll(got.r)
    setScores(got.s)
  }, [athleteId, read, isDemo])
  useEffect(() => {
    load()
  }, [load])

  const combine = list[0]
  const mine = useMemo(() => all.filter((r) => r.combine_id === combine?.id), [all, combine])
  const best = useMemo(() => bestRows(mine), [mine])
  const last = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of list.slice(1)) for (const r of bestRows(all.filter((x) => x.combine_id === c.id))) if (r.value != null && !m.has(r.test)) m.set(r.test, r.value)
    return m
  }, [list, all])
  if (!combine) return null

  const rep = buildReport(best, scores)
  const live = today >= combine.starts_on && today <= combine.ends_on
  const save = (test: TestKey, day: string, value: number | null, form: boolean) =>
    demo ? demo.save(test, day, value, form) : track(
      writeScore(combine.id, athleteId, test, day, value, form).then((e) => {
        if (!e) setAll((a) => applyScore(a, { combine_id: combine.id, athlete_id: athleteId, test, value, form_only: form, tested_on: day, entered_by: athleteId }))
        return e
      }),
    )
  return (
    <section className="rounded-3xl bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-5 shadow-xs">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-black">{combine.name}</h2>
          <div className="text-[11px] font-extrabold text-blue-200">{span(combine.starts_on, combine.ends_on)} · {rep.done} of {SCORED} tests done</div>
        </div>
        <div className="text-right">
          <div className="text-4xl font-black leading-none tabular-nums">{rep.score ?? '–'}</div>
          <div className="text-[10px] font-extrabold text-blue-200 mt-1">Strength Score</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {rep.cats.map((c) => (
          <div key={c.key} className={`rounded-2xl px-3 py-2 ${TILE[thirdOf(c.s) ?? 'middle']}`}>
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[11px] font-extrabold text-white">{c.name}</span>
              <span className="text-base font-black tabular-nums">{c.score ?? '–'}</span>
            </div>
            <div className="mt-1 h-1 rounded-full bg-white/25 overflow-hidden"><div className="h-full rounded-full bg-white" style={{ width: `${c.score ?? 0}%` }} /></div>
          </div>
        ))}
      </div>
      {today < combine.starts_on && <p className="mt-3 text-xs font-bold text-blue-50">Opens {prettyDay(combine.starts_on)}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setOpen(live ? 'enter' : 'report')} className="flex-1 h-11 rounded-2xl bg-white text-[#1746b8] text-sm font-black cursor-pointer">{live ? 'Enter Scores' : 'My Report'}</button>
        {live && <button type="button" onClick={() => setOpen('report')} className="flex-1 h-11 rounded-2xl border-[1.5px] border-white/50 text-white text-sm font-extrabold cursor-pointer">My Report</button>}
      </div>
      {open && <Sheet combine={combine} name={name} tab={open} setTab={(t) => { setOpen(t); load() }} live={live} today={today} mine={mine} athleteId={athleteId} save={save} onClose={() => { setOpen(null); load() }} report={<ReportCard athleteId={athleteId} combineId={combine.id} grad={grad} position={position} name={name} title={combine.name} dates={span(combine.starts_on, combine.ends_on)} best={best} scores={scores} last={last} lines={demo?.lines} />} demoBoard={demo?.board} best={best} last={last} />}
    </section>
  )
}

function Sheet({ demoBoard, combine, name, tab, setTab, live, today, mine, best, last, athleteId, save, report, onClose }: { demoBoard?: BoardRow[]; combine: Combine; name: string; tab: Tab; setTab: (t: Tab) => void; live: boolean; today: string; mine: Raw[]; best: ReturnType<typeof bestRows>; last: Map<string, number>; athleteId: string; save: (t: TestKey, day: string, v: number | null, form: boolean) => Promise<string | null>; report: React.ReactNode; onClose: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  useBackClose(onClose)
  const [day, setDay] = useState(today)
  const [film, setFilm] = useState(false)
  const [boardDb, setBoard] = useState<BoardRow[] | null>(null)
  const board = demoBoard ?? boardDb
  useEffect(() => {
    if (tab === 'board' && combine.id > 0) loadBoard(combine.id).then(setBoard)
  }, [tab, combine.id])
  const groups = [
    ...[{ key: 'body', name: 'Size' }, ...CATS].map((g) => ({ key: g.key, name: g.name, tests: TESTS.filter((t) => t.cat === g.key) })),
  ].filter((g) => g.tests.length)
  return createPortal(
    <div ref={page} role="dialog" aria-modal="true" aria-label={`${name} ${combine.name}`} className="gen-page fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-100 text-slate-900">
      <div className="max-w-xl mx-auto px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <div className="sticky top-0 z-10 bg-slate-100 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 min-w-0 text-xl font-black truncate">{combine.name}</h2>
            <CloseX onClick={onClose} className="bg-white" />
          </div>
          <div data-still className="flex gap-1 p-1 rounded-2xl bg-white border border-slate-200">
            {TABS.map((t) => (
              <button key={t.key} type="button" onClick={() => slideTab(TABS.map((x) => x.key), tab, t.key, setTab)} className={`flex-1 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${tab === t.key ? 'bg-[#1746b8] text-white' : 'text-slate-500'}`}>{t.label}</button>
            ))}
          </div>
        </div>
        {tab === 'report' && report}
        {tab === 'board' && (board ? <StrengthBoard title="Strength Rankings" sub={`${span(combine.starts_on, combine.ends_on)} · ${board.length} players`} rows={board} /> : <div className="h-64 rounded-3xl bg-white animate-pulse" />)}
        {tab === 'enter' && !live && <p className="bg-white rounded-3xl border border-slate-200/90 p-5 text-sm font-bold text-slate-600">{today < combine.starts_on ? `Opens ${prettyDay(combine.starts_on)}.` : 'This combine is finished.'}</p>}
        {tab === 'enter' && live && (
          <div className="space-y-3">
            <section className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
              <label className="flex items-center gap-2">
                <span className="flex-1 text-sm font-extrabold">Day You Tested</span>
                <input type="date" value={day} min={combine.starts_on} max={today} onChange={(e) => e.target.value >= combine.starts_on && e.target.value <= today && setDay(e.target.value)} className="gen-field h-10 px-3 rounded-xl border border-slate-300 text-base font-bold" />
              </label>
              <p className="text-xs font-semibold text-slate-500 mt-2">Log only clean reps with a partner or coach watching. New to a lift? Learn it with a coach before you test it. Tap a test for its video and cues, and the i for your 3RM warm-up. Skip anything that hurts and tell a coach.</p>
            </section>
            {!(['height', 'weight'] as const).every((k) => best.some((r) => r.test === k)) && <p className="rounded-2xl bg-blue-50 px-4 py-3 text-xs font-bold text-[#113694]">Log your height and weight first. Lifts are scored by body weight and the broad jump by height.</p>}
            {groups.map((g) => (
              <section key={g.key} className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
                <h3 className="text-sm font-black">{g.name}</h3>
                <ul className="divide-y divide-slate-100">
                  {g.tests.map((t) => {
                    const row = mine.find((r) => r.test === t.key && r.tested_on === day)
                    return (
                      <li key={`${t.key}-${day}`}>
                        <ScoreEntry guide film={t.key === 'vertical' ? () => setFilm(true) : undefined} filmOnly={t.key === 'vertical'} bodyWeight={best.find((r) => r.test === 'weight')?.value} title={t.name} test={t.key} row={row} best={best.find((r) => r.test === t.key)} last={last.get(t.key)} locked={!!row?.entered_by && row.entered_by !== athleteId} onSave={(v) => save(t.key, day, v, false)} />
                        
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
      {film && <JumpTest athleteId={athleteId} athleteName={name} log={{ name: combine.name, day, current: mine.find((r) => r.test === 'vertical' && r.tested_on === day)?.value ?? null, save: (v) => save('vertical', day, v, false) }} onClose={() => setFilm(false)} />}
    </div>,
    document.body,
  )
}
