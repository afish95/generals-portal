'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { addDays, localDate } from '@/lib/training'
import { useCohorts, type CPlayer } from '@/components/stats/training/useCohorts'
import CombineReport, { ScoreKey, scoreInk, span } from './CombineReport'
import ScheduleList from './ScheduleList'
import ScoreEntry from './ScoreEntry'
import { GuideBody, TestTitle, WarmupInfo } from './TestGuide'
import { COMBINE_COLS, applyScore, keyOf, loadResults, loadScores, useSafeReads, writeScore, type Combine } from './useCombine'
import { CATS, SCORED, TEST, TESTS, bestRows, buildReport, draftSchedule, fmtValue, prettyDay, type Best, type Day, type Raw, type Score, type TestKey } from '@/lib/combine'

/** Stats → Training → Strength Combine (coaches): open a combine, see the 0-100 rankings, enter or confirm scores, change the schedule */
export default function CoachCombine() {
  const { players } = useCohorts()
  const [list, setList] = useState<Combine[] | null>(null)
  const [all, setAll] = useState<Raw[]>([])
  const [openId, setOpenId] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const { track, read } = useSafeReads()
  const load = useCallback(async () => {
    const [c, r] = await read(() => Promise.all([createClient().from('combines').select(COMBINE_COLS).order('starts_on', { ascending: false }).order('id', { ascending: false }), loadResults()]))
    if (c.error || !r) setErr('Could not load the combine. Check your connection and try again.')
    else {
      setErr(null)
      setAll(r)
      setList(c.data as Combine[])
    }
  }, [read])
  useEffect(() => {
    load()
  }, [load])

  const combine = list?.find((c) => c.id === openId)
  if (err && !list)
    return (
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 text-center">
        <p className="text-sm font-bold text-slate-600">{err}</p>
        <button type="button" onClick={load} className="mt-3 px-4 py-2 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold cursor-pointer">Try Again</button>
      </div>
    )
  if (!list) return <div className="h-32 rounded-3xl bg-white border border-slate-200/90 animate-pulse" />
  if (combine) return <Session key={combine.id} combine={combine} older={list.filter((c) => c.starts_on < combine.starts_on || (c.starts_on === combine.starts_on && c.id < combine.id))} players={players} all={all} setAll={setAll} track={track} read={read} reload={load} onBack={() => setOpenId(null)} onGone={() => { setOpenId(null); load() }} />

  return (
    <div className="space-y-3">
      <StartCard
        onStart={async (name, from, to) => {
          const { data, error } = await createClient().from('combines').insert({ name, starts_on: from, ends_on: to, shared_at: new Date().toISOString(), schedule: draftSchedule(from, to) }).select('id').single()
          if (error) return error.message
          await load()
          setOpenId((data as { id: number }).id)
          return null
        }}
      />
      <section className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Combines</div>
        {!list.length && <p className="text-xs font-semibold text-slate-500 py-2">None yet. The first one is your baseline.</p>}
        <ul className="divide-y divide-slate-100">
          {list.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setOpenId(c.id)} className="w-full py-3 flex items-center gap-2 text-left cursor-pointer">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-slate-900 truncate">{c.name}</div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {span(c.starts_on, c.ends_on)} · {new Set(all.filter((r) => r.combine_id === c.id).map((r) => r.athlete_id)).size} players · {c.shared_at ? 'Open to Players' : 'Coaches Only'}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function StartCard({ onStart }: { onStart: (name: string, from: string, to: string) => Promise<string | null> }) {
  const [name, setName] = useState('Strength Combine')
  const [from, setFrom] = useState(localDate() < '2027-01-03' ? '2027-01-03' : localDate())
  const [to, setTo] = useState(localDate() < '2027-01-03' ? '2027-01-31' : addDays(localDate(), 28))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  return (
    <section className="rounded-3xl bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-4 shadow-xs space-y-3">
      <div>
        <div className="text-lg font-black">New Combine</div>
        <p className="text-xs font-semibold text-blue-100 mt-0.5">{TESTS.length - 2} tests across your Sunday, Tuesday and Thursday lifts. Players log their own. Best score counts.</p>
      </div>
      <input aria-label="Combine name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="w-full h-11 px-3 rounded-xl bg-white text-slate-900 text-base font-bold" />
      <div className="grid grid-cols-2 gap-2">
        {([['First Day', from, setFrom], ['Last Day', to, setTo]] as const).map(([label, v, set]) => (
          <label key={label} className="block min-w-0">
            <span className="text-[11px] font-extrabold text-blue-200">{label}</span>
            <input type="date" value={v} onChange={(e) => set(e.target.value)} className="mt-1 w-full h-11 min-w-0 px-2 rounded-xl bg-white text-slate-900 text-base font-bold" />
          </label>
        ))}
      </div>
      {err && <p className="text-xs font-bold text-amber-200">{err}</p>}
      <button
        type="button"
        disabled={busy || !name.trim() || !from || !to || to < from}
        onClick={async () => {
          setBusy(true)
          setErr(await onStart(name.trim(), from, to))
          setBusy(false)
        }}
        className="w-full h-11 rounded-2xl bg-white text-[#1746b8] text-sm font-black cursor-pointer disabled:opacity-60"
      >
        {busy ? 'Starting…' : 'Start Combine'}
      </button>
    </section>
  )
}

function Session({ combine, older, players, all, setAll, track, read, reload, onBack, onGone }: { combine: Combine; older: Combine[]; players: CPlayer[]; all: Raw[]; setAll: React.Dispatch<React.SetStateAction<Raw[]>>; track: ReturnType<typeof useSafeReads>['track']; read: ReturnType<typeof useSafeReads>['read']; reload: () => Promise<void>; onBack: () => void; onGone: () => void }) {
  const [tab, setTab] = useState<'results' | 'enter' | 'schedule'>('results')
  const [scores, setScores] = useState<Score[]>([])
  const loadS = useCallback(async () => setScores(await read(() => loadScores(combine.id))), [read, combine.id])
  useEffect(() => {
    loadS()
  }, [loadS])
  const [year, setYear] = useState<number | null>(null)
  const [test, setTest] = useState<TestKey>('height')
  const [pick, setPick] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const years = useMemo(() => [...new Set(players.map((p) => p.grad_year).filter((y): y is number => !!y))].sort(), [players])
  // Test Player gets practice scores but the database never counts him in anyone else's
  const practice = useMemo(() => new Set(players.filter((p) => p.full_name === 'Test Player').map((p) => p.id)), [players])
  const rows = useMemo(() => all.filter((r) => r.combine_id === combine.id), [all, combine.id])
  const best = useMemo(() => bestRows(rows), [rows])
  const byKey = useMemo(() => new Map(best.map((r) => [keyOf(r.athlete_id, r.test), r])), [best])
  // The lift these scores belong to: today, or the first day if the combine hasn't started
  const [day, setDay] = useState(localDate() < combine.starts_on ? combine.starts_on : localDate() > combine.ends_on ? combine.ends_on : localDate())
  const onDay = useMemo(() => new Map(rows.filter((r) => r.tested_on === day).map((r) => [keyOf(r.athlete_id, r.test), r])), [rows, day])
  // each player's best on each test in the most recent earlier combine that had it
  const last = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of older) for (const r of bestRows(all.filter((x) => x.combine_id === c.id))) if (r.value != null && !m.has(keyOf(r.athlete_id, r.test))) m.set(keyOf(r.athlete_id, r.test), r.value)
    return m
  }, [older, all])
  const lastFor = (id: string) => new Map(TESTS.filter((t) => last.has(keyOf(id, t.key))).map((t) => [t.key as string, last.get(keyOf(id, t.key))!]))
  const shown = players.filter((p) => year == null || p.grad_year === year)
  const bestOf = (id: string) => best.filter((r) => r.athlete_id === id)
  const scoresOf = (id: string) => scores.filter((x) => x.athlete_id === id)
  const player = players.find((p) => p.id === pick)

  const save = (athlete: string, t: TestKey, value: number | null, form: boolean) =>
    track(
      writeScore(combine.id, athlete, t, day, value, form).then((e) => {
        if (!e) setAll((a) => applyScore(a, { combine_id: combine.id, athlete_id: athlete, test: t, value, form_only: form, tested_on: day, entered_by: 'me' }))
        return e
      }),
    )
  const share = async () => {
    const on = !combine.shared_at
    if (!window.confirm(on ? 'Open this to players? They can log their own scores and see their own report.' : 'Hide this from players? They can\'t log scores or see reports until you open it again.')) return
    const { error } = await createClient().from('combines').update({ shared_at: on ? new Date().toISOString() : null }).eq('id', combine.id)
    setErr(error?.message ?? null)
    if (!error) await reload()
  }
  const remove = async () => {
    if (!window.confirm(`Delete ${combine.name} and all ${rows.length} scores in it? This can't be undone.`)) return
    const { error } = await createClient().from('combines').delete().eq('id', combine.id)
    if (error) setErr(error.message)
    else onGone()
  }
  const chip = (on: boolean) => `shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`

  return (
    <div className="space-y-3">
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onBack} aria-label="All combines" className="gen-hit shrink-0 w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"><ChevronLeft className="w-5 h-5" /></button>
          <div className="flex-1 min-w-0">
            <div className="text-base font-black text-slate-900 truncate">{combine.name}</div>
            <div className="text-[11px] font-semibold text-slate-500">{span(combine.starts_on, combine.ends_on)} · {combine.shared_at ? 'Open to Players' : 'Coaches Only'}</div>
          </div>
        </div>
        <div data-still className="grid grid-cols-3 p-1 rounded-2xl bg-slate-100">
          {(['results', 'enter', 'schedule'] as const).map((m) => (
            <button key={m} type="button" onClick={() => { setTab(m); reload(); loadS() }} className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${tab === m ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
              {m === 'enter' ? 'Enter Scores' : m === 'results' ? 'Rankings' : 'Schedule'}
            </button>
          ))}
        </div>
        {tab !== 'schedule' && <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          <button type="button" onClick={() => setYear(null)} className={chip(year == null)}>All</button>
          {years.map((y) => <button key={y} type="button" onClick={() => setYear(y)} className={chip(year === y)}>{y}</button>)}
        </div>}
        {tab === 'enter' && (
          <label className="flex items-center gap-2">
            <span className="flex-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Scores From</span>
            <input type="date" value={day} min={combine.starts_on} max={combine.ends_on} onChange={(e) => e.target.value && setDay(e.target.value)} className="gen-field h-10 px-3 rounded-xl border border-slate-300 text-base font-bold" />
          </label>
        )}
        {err && <p className="text-xs font-bold text-red-600">{err}</p>}
      </section>

      {tab === 'enter' ? (
        <Station key={day} test={test} setTest={(t) => { setTest(t); reload() }} players={shown} byKey={byKey} onDay={onDay} last={last} save={save} />
      ) : tab === 'schedule' ? (
        <ScheduleEditor combine={combine} onSaved={reload} />
      ) : (
        <>
          <Results players={shown.filter((p) => !practice.has(p.id) || rows.some((r) => r.athlete_id === p.id))} bestOf={bestOf} scoresOf={scoresOf} onOpen={setPick} />
          <button type="button" onClick={share} className={`w-full h-11 rounded-2xl text-sm font-black cursor-pointer ${combine.shared_at ? 'bg-white border border-slate-300 text-slate-700' : 'bg-[#1746b8] text-white'}`}>
              {combine.shared_at ? 'Hide from Players' : 'Open to Players'}
          </button>
          <button type="button" onClick={remove} className="w-full py-2 text-xs font-extrabold text-red-600 flex items-center justify-center gap-1.5 cursor-pointer"><Trash2 className="w-4 h-4" /> Delete Combine</button>
        </>
      )}
      {player && <CombineReport athleteId={player.id} combineId={combine.id} grad={player.grad_year} position={player.position_group} name={player.full_name} title={combine.name} dates={span(combine.starts_on, combine.ends_on)} best={bestOf(player.id)} scores={scoresOf(player.id)} last={lastFor(player.id)} onClose={() => setPick(null)} />}
    </div>
  )
}

function Station({ test, setTest, players, byKey, onDay, last, save }: { test: TestKey; setTest: (t: TestKey) => void; players: CPlayer[]; byKey: Map<string, Best>; onDay: Map<string, Raw>; last: Map<string, number>; save: (a: string, t: TestKey, v: number | null, form: boolean) => Promise<string | null> }) {
  const t = TEST[test]
  const [guide, setGuide] = useState<TestKey | null>(null)
  const done = (k: TestKey) => players.filter((p) => byKey.has(keyOf(p.id, k))).length
  const groups = [{ key: 'body', name: 'Size' }, ...CATS]
  return (
    <>
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2.5">
        {groups.map((g) => (
          <div key={g.key} className="flex items-start gap-2">
            <div className="w-16 shrink-0 pt-1.5 text-[11px] font-extrabold text-slate-400">{g.name}</div>
            <div className="flex flex-wrap gap-1.5">
              {TESTS.filter((x) => x.cat === g.key).map((x) => {
                const n = done(x.key)
                const on = x.key === test
                return (
                  <button key={x.key} type="button" onClick={() => setTest(x.key)} aria-pressed={on} className={`px-2.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                    {x.short} {n > 0 && <span className={on ? 'text-blue-200' : n === players.length ? 'text-emerald-600' : 'text-slate-400'}>{n}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>
      <section className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2">
          <h3 className="flex-1 flex items-center gap-0.5 text-base font-black text-slate-900"><TestTitle test={test} open={guide === test} onToggle={() => setGuide(guide === test ? null : test)} className="text-base" /><WarmupInfo key={test} test={test} /></h3>
          <span className="text-xs font-extrabold text-slate-500 tabular-nums">{done(test)} of {players.length} tested</span>
        </div>
        <p className="text-xs font-semibold text-slate-500 mt-0.5">{t.how}</p>
        {guide === test && <GuideBody test={test} how={false} />}
        {t.lift && <p className="text-xs font-semibold text-slate-500 mt-1">New lifters: tap Form instead of testing heavy. Skip any lift that hurts. Confirm locks a score the player typed.</p>}
        <ul className="mt-1.5 divide-y divide-slate-100">
          {players.map((p) => {
            const k = keyOf(p.id, test)
            const row = onDay.get(k)
            return (
              <li key={k}>
                <ScoreEntry title={p.full_name} sub={p.grad_year ? String(p.grad_year) : null} test={test} row={row} best={byKey.get(k)} last={last.get(k)} confirm={row && row.entered_by === p.id ? () => save(p.id, test, row.value, row.form_only) : undefined} onSave={(v, f) => save(p.id, test, v, f)} />
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}

const COL = { power: 'Power', lifts: 'Strength', speed: 'Speed' }
function Results({ players, bestOf, scoresOf, onOpen }: { players: CPlayer[]; bestOf: (id: string) => Best[]; scoresOf: (id: string) => Score[]; onOpen: (id: string) => void }) {
  const rows = players
    .map((p) => {
      const best = bestOf(p.id)
      const rep = buildReport(best, scoresOf(p.id))
      // a number the player typed himself that sits at the very top of the team is worth a look
      const check = rep.cats.flatMap((c) => c.tests).filter((t) => t.entered_by === p.id && t.value != null && (t.s?.score ?? 0) >= 97)
      return { p, rep, check }
    })
    .filter((x) => x.rep.done > 0)
    .sort((a, b) => (b.rep.score ?? -1) - (a.rep.score ?? -1) || (a.rep.total?.team_rank ?? 999) - (b.rep.total?.team_rank ?? 999) || b.rep.done - a.rep.done || a.p.full_name.localeCompare(b.p.full_name))
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
      <div className="flex items-end gap-1 pb-1.5 border-b border-slate-100 text-[10px] font-extrabold text-slate-500">
        <span className="w-6">#</span>
        <span className="flex-1">Player</span>
        {CATS.map((c) => <span key={c.key} className="w-12 text-center">{COL[c.key]}<br />{c.weight}%</span>)}
        <span className="w-11 text-right">Score</span>
      </div>
      {!rows.length && <p className="text-xs font-semibold text-slate-500 py-3">No scores yet. A test starts scoring once 5 players have done it.</p>}
      <ul className="divide-y divide-slate-100">
        {rows.map(({ p, rep, check }, i) => (
          <li key={p.id}>
            <button type="button" onClick={() => onOpen(p.id)} className="w-full py-2.5 flex items-center gap-1 text-left cursor-pointer">
              <span className="w-6 text-xs font-black text-slate-400 tabular-nums">{rep.score == null ? '–' : i + 1}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-extrabold leading-tight text-slate-900 break-words">{p.full_name}</span>
                <span className="block text-[11px] font-semibold text-slate-500">{[p.grad_year, `${rep.done}/${SCORED} tests`].filter(Boolean).join(' · ')}</span>
                {check.length > 0 && <span className="block text-[11px] font-bold text-[#1746b8]">Double-check: {check.map((t) => `${TEST[t.test].short} ${fmtValue(t.test, t.value as number)}`).join(', ')}</span>}
              </span>
              {rep.cats.map((c) => <span key={c.key} className={`w-12 text-center text-sm font-extrabold tabular-nums ${c.score == null ? 'text-slate-300' : scoreInk(c.score)}`}>{c.score ?? '–'}</span>)}
              <span className={`w-11 text-right text-xl font-black tabular-nums ${rep.score == null ? 'text-slate-300' : scoreInk(rep.score)}`}>{rep.score ?? '–'}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="pt-3 border-t border-slate-100"><ScoreKey /></div>
    </section>
  )
}

/** Move tests between lift days, change notes, or run the combine longer */
function ScheduleEditor({ combine, onSaved }: { combine: Combine; onSaved: () => Promise<void> }) {
  const [edit, setEdit] = useState(false)
  const [days, setDays] = useState<Day[]>(combine.schedule)
  const [end, setEnd] = useState(combine.ends_on)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const missing = TESTS.filter((t) => !days.some((d) => d.tests.includes(t.key)))
  const patch = (i: number, p: Partial<Day>) => setDays((x) => x.map((d, j) => (j === i ? { ...d, ...p } : d)))
  if (!edit)
    return (
      <section className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
        <ScheduleList days={combine.schedule} today={localDate()} />
        <button type="button" onClick={() => { setDays(combine.schedule); setEnd(combine.ends_on); setEdit(true) }} className="mt-2 w-full h-11 rounded-2xl bg-white border border-slate-300 text-slate-700 text-sm font-extrabold cursor-pointer">Edit Schedule</button>
      </section>
    )
  return (
    <div className="space-y-3">
      <section className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
        <label className="flex items-center gap-2">
          <span className="flex-1 text-sm font-extrabold text-slate-900">Last Day</span>
          <input type="date" value={end} min={combine.starts_on} onChange={(e) => e.target.value && setEnd(e.target.value)} className="gen-field h-10 px-3 rounded-xl border border-slate-300 text-base font-bold" />
        </label>
      </section>
      {days.map((d, i) => (
        <section key={i} className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-sm font-black text-slate-900">{prettyDay(d.date)}</span>
            <input aria-label="Day" type="date" value={d.date} min={combine.starts_on} max={end} onChange={(e) => e.target.value && patch(i, { date: e.target.value })} className="gen-field h-9 px-2 rounded-xl border border-slate-300 text-base font-bold" />
            <button type="button" aria-label={`Remove ${prettyDay(d.date)}`} onClick={() => setDays((x) => x.filter((_, j) => j !== i))} className="gen-hit w-8 h-8 rounded-lg text-slate-400 flex items-center justify-center cursor-pointer"><Trash2 className="w-4 h-4" /></button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TESTS.map((t) => {
              const on = d.tests.includes(t.key)
              return <button key={t.key} type="button" aria-pressed={on} onClick={() => patch(i, { tests: on ? d.tests.filter((x) => x !== t.key) : [...d.tests, t.key] })} className={`px-2.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>{t.short}</button>
            })}
          </div>
          <input aria-label="Note" value={d.note ?? ''} maxLength={140} placeholder="Note" onChange={(e) => patch(i, { note: e.target.value })} className="gen-field w-full h-10 px-3 rounded-xl border border-slate-300 text-base" />
        </section>
      ))}
      <button type="button" onClick={() => setDays((x) => [...x, { date: end, tests: [], note: '' }])} className="w-full h-11 rounded-2xl bg-white border border-slate-300 text-slate-700 text-sm font-extrabold cursor-pointer">Add a Day</button>
      {missing.length > 0 && <p className="text-xs font-bold text-amber-700">Not on the schedule: {missing.map((t) => t.short).join(', ')}</p>}
      {err && <p className="text-xs font-bold text-red-600">{err}</p>}
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          const { error } = await createClient().from('combines').update({ ends_on: end, schedule: [...days].sort((a, b) => a.date.localeCompare(b.date)) }).eq('id', combine.id)
          setErr(error?.message ?? null)
          if (!error) {
            await onSaved()
            setEdit(false)
          }
          setBusy(false)
        }}
        className="w-full h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer disabled:opacity-60"
      >
        {busy ? 'Saving…' : 'Save Schedule'}
      </button>
    </div>
  )
}
