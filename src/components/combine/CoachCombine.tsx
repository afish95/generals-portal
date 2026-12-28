'use client'

import { useScreen } from '@/lib/backNav'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { SAMPLE_COMBINES, SAMPLE_PLAYERS, isSample, sampleLines, sampleRows, sampleScores } from '@/lib/combineSample'
import { GUEST, isGuest, isTest, testFirst } from '@/lib/guest'
import StrengthCombineCard from './StrengthCombineCard'
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { addDays, localDate } from '@/lib/training'
import { useCohorts, type CPlayer } from '@/components/stats/training/useCohorts'
import StrengthBoard, { type BoardRow } from './StrengthBoard'
import CombineReport, { span } from './CombineReport'
import ScoreEntry from './ScoreEntry'
import { JumpTest } from '@/components/parts'
import { GuideBody, TestTitle, WarmupInfo } from './TestGuide'
import { COMBINE_COLS, applyScore, keyOf, loadResults, loadScores, useSafeReads, writeScore, type Combine } from './useCombine'
import { CATS, SCORED, TEST, TESTS, bestRows, buildReport, fmtValue, thirdOf, type Best, type Raw, type Score, type TestKey } from '@/lib/combine'

/** Stats → Training → Strength Combine (coaches): open a combine, see the 0-100 rankings, enter or confirm scores */
export default function CoachCombine() {
  const { players } = useCohorts()
  const [list, setList] = useState<Combine[] | null>(null)
  const [all, setAll] = useState<Raw[]>([])
  const [openId, setOpenId] = useScreen<number | null>('combine.open', null, { under: null })
  // the sample combine lives only on this screen: changes reset when you leave it
  const [sample, setSample] = useState<{ list: Combine[]; rows: Raw[] }>(() => ({ list: SAMPLE_COMBINES, rows: sampleRows() }))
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
  const demo = sample.list.find((c) => c.id === openId)
  if (demo)
    return (
      <Session
        key={demo.id}
        combine={demo}
        older={sample.list.filter((c) => c.starts_on < demo.starts_on)}
        players={SAMPLE_PLAYERS}
        all={sample.rows}
        setAll={(f) => setSample((s) => ({ ...s, rows: typeof f === 'function' ? f(s.rows) : f }))}
        track={track}
        read={read}
        patch={async (p) => { setSample((s) => ({ ...s, list: s.list.map((c) => (c.id === demo.id ? { ...c, ...p } : c)) })); return null }}
        reload={async () => {}}
        onBack={() => { setOpenId(null); setSample({ list: SAMPLE_COMBINES, rows: sampleRows() }) }}
        onGone={() => setOpenId(null)}
      />
    )
  if (err && !list)
    return (
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 text-center">
        <p className="text-sm font-bold text-slate-600">{err}</p>
        <button type="button" onClick={load} className="mt-3 px-4 py-2 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold cursor-pointer">Try Again</button>
      </div>
    )
  if (!list) return <div className="h-32 rounded-3xl bg-white border border-slate-200/90 animate-pulse" />
  if (combine) return <Session key={combine.id} combine={combine} older={list.filter((c) => c.starts_on < combine.starts_on || (c.starts_on === combine.starts_on && c.id < combine.id))} players={players} all={all} setAll={setAll} track={track} read={read} patch={async (p) => (await createClient().from('combines').update(p).eq('id', combine.id)).error?.message ?? null} reload={load} onBack={() => setOpenId(null)} onGone={() => { setOpenId(null); load() }} />

  return (
    <div className="space-y-3">
      <StartCard
        onStart={async (name, from, to) => {
          const { data, error } = await createClient().from('combines').insert({ name, starts_on: from, ends_on: to, shared_at: new Date().toISOString() }).select('id').single()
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
      <section className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="flex-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Sample</span>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">Fake Players</span>
        </div>
        <p className="mt-0.5 text-xs font-semibold text-slate-500">See how a finished combine looks with 60 made-up players. Only coaches see it, and nothing you change is saved.</p>
        <ul className="divide-y divide-slate-100">
          {SAMPLE_COMBINES.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setOpenId(c.id)} className="w-full py-3 flex items-center gap-2 text-left cursor-pointer">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-slate-900 truncate">{c.name}</div>
                  <div className="text-[11px] font-semibold text-slate-500">{span(c.starts_on, c.ends_on)} · {new Set(sample.rows.filter((r) => r.combine_id === c.id).map((r) => r.athlete_id)).size} players</div>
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
  const [from, setFrom] = useState(localDate())
  const [to, setTo] = useState(addDays(localDate(), 56))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  return (
    <section className="rounded-3xl bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-4 lg:p-5 shadow-xs space-y-3 xl:space-y-0 xl:grid xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_170px] xl:gap-3 xl:items-end">
      <div className="xl:col-span-3">
        <div className="text-lg font-black">New Combine</div>
        <p className="text-xs font-semibold text-blue-100 mt-0.5">{TESTS.length - 2} tests over as many days as you need. Players log their own. Best score counts. Starting it opens it to players.</p>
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
      {err && <p className="xl:col-span-3 xl:order-last text-xs font-bold text-amber-200">{err}</p>}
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

function Session({ combine, older, players: roster, all: saved, setAll, track, read, patch, reload, onBack, onGone }: { /** change the combine itself: dates, open to players, names */ patch: (p: Partial<Combine>) => Promise<string | null>; combine: Combine; older: Combine[]; players: CPlayer[]; all: Raw[]; setAll: React.Dispatch<React.SetStateAction<Raw[]>>; track: ReturnType<typeof useSafeReads>['track']; read: ReturnType<typeof useSafeReads>['read']; reload: () => Promise<void>; onBack: () => void; onGone: () => void }) {
  const [tab, setTab] = useScreen<'results' | 'enter' | 'player'>('combine.tab', 'results')
  const demo = isSample(combine.id)
  // A guest's scores live on this screen only: graded against the team, never saved, never counted
  const [guestRows, setGuestRows] = useState<Raw[]>([])
  const players = useMemo(() => (demo ? roster : [GUEST, ...testFirst(roster).rest, ...roster.filter(isTest)]), [demo, roster])
  const all = useMemo(() => (guestRows.length ? [...saved, ...guestRows] : saved), [saved, guestRows])
  const [scoresDb, setScores] = useState<Score[]>([])
  const demoScores = useMemo(() => (demo ? sampleScores(all, combine.id) : null), [demo, all, combine.id])
  const guestScores = useMemo(() => {
    if (!guestRows.length) return []
    const skip = new Set(roster.filter(isTest).map((p) => p.id))
    return sampleScores(all.filter((r) => !skip.has(r.athlete_id)), combine.id, [GUEST, ...roster]).filter((s) => isGuest(s.athlete_id))
  }, [guestRows, all, roster, combine.id])
  const scores = demoScores ?? [...scoresDb, ...guestScores]
  const loadS = useCallback(async () => {
    if (!demo) setScores(await read(() => loadScores(combine.id)))
  }, [read, combine.id, demo])
  useEffect(() => {
    loadS()
  }, [loadS])
  const [year, setYear] = useState<number | null>(null)
  const [test, setTest] = useState<TestKey>('height')
  const [pick, setPick] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const years = useMemo(() => [...new Set(players.map((p) => p.grad_year).filter((y): y is number => !!y))].sort(), [players])
  // Test Player and a guest get practice scores but never count in anyone else's
  const practice = useMemo(() => new Set(players.filter((p) => isTest(p) || isGuest(p.id)).map((p) => p.id)), [players])
  const rows = useMemo(() => all.filter((r) => r.combine_id === combine.id), [all, combine.id])
  const best = useMemo(() => bestRows(rows), [rows])
  const byKey = useMemo(() => new Map(best.map((r) => [keyOf(r.athlete_id, r.test), r])), [best])
  // The lift these scores belong to: today, or the first day if the combine hasn't started
  const [day, setDay] = useState(demo ? (combine.id === -1 ? '2026-11-10' : '2026-09-15') : localDate() < combine.starts_on ? combine.starts_on : localDate() > combine.ends_on ? combine.ends_on : localDate())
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

  const save = (athlete: string, t: TestKey, value: number | null, form: boolean) => {
    if (isGuest(athlete)) {
      setGuestRows((a) => applyScore(a, { combine_id: combine.id, athlete_id: athlete, test: t, value, form_only: form, tested_on: day, entered_by: 'me' }))
      return Promise.resolve(null)
    }
    return track(
      (demo ? Promise.resolve(null) : writeScore(combine.id, athlete, t, day, value, form)).then((e) => {
        if (!e) setAll((a) => applyScore(a, { combine_id: combine.id, athlete_id: athlete, test: t, value, form_only: form, tested_on: day, entered_by: 'me' }))
        return e
      }),
    )
  }
  const share = async () => {
    const on = !combine.shared_at
    if (!window.confirm(on ? 'Open this to players? They can log their own scores, see their own report and see the rankings.' : 'Hide this from players? They can\'t log scores or see reports until you open it again.')) return
    const error = await patch({ shared_at: on ? new Date().toISOString() : null })
    setErr(error)
    if (!error) await reload()
  }
  const moveEnd = async (d: string) => {
    if (!d || d < combine.starts_on || d === combine.ends_on) return
    const error = await patch({ ends_on: d })
    setErr(error)
    if (!error) await reload()
  }
  const showNames = async () => {
    const on = !combine.all_names
    if (!window.confirm(on ? 'Show every name on the rankings players see, including players under 50?' : 'Hide the names of players under 50 from their teammates?')) return
    const error = await patch({ all_names: on })
    setErr(error)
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
        {demo && <p className="rounded-2xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-bold text-amber-900">Sample with made-up players. Try anything: it goes back to normal when you leave.</p>}
        <div data-still className={`grid p-1 rounded-2xl bg-slate-100 ${demo ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {(demo ? (['results', 'enter', 'player'] as const) : (['results', 'enter'] as const)).map((m) => (
            <button key={m} type="button" onClick={() => { setTab(m); reload(); loadS() }} className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${tab === m ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
              {m === 'enter' ? 'Enter Scores' : m === 'player' ? 'Player View' : 'Rankings'}
            </button>
          ))}
        </div>
        <div className={`gap-1.5 overflow-x-auto no-scrollbar ${tab === 'player' ? 'hidden' : 'flex'}`}>
          <button type="button" onClick={() => setYear(null)} className={chip(year == null)}>All</button>
          {years.map((y) => <button key={y} type="button" onClick={() => setYear(y)} className={chip(year === y)}>{y}</button>)}
        </div>
        {tab === 'enter' && (
          <label className="flex items-center gap-2">
            <span className="flex-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Scores From</span>
            <input type="date" value={day} min={combine.starts_on} max={combine.ends_on} onChange={(e) => e.target.value && setDay(e.target.value)} className="gen-field h-10 px-3 rounded-xl border border-slate-300 text-base font-bold" />
          </label>
        )}
        {err && <p className="text-xs font-bold text-red-600">{err}</p>}
      </section>

      {tab === 'player' ? (
        <PlayerView combine={combine} older={older} players={players} all={all} setAll={setAll} scores={scores} />
      ) : tab === 'enter' ? (
        <Station key={day} name={combine.name} day={day} test={test} setTest={(t) => { setTest(t); reload() }} players={shown} byKey={byKey} onDay={onDay} last={last} save={save} />
      ) : (
        <>
          <Results year={year} players={shown.filter((p) => !practice.has(p.id) || rows.some((r) => r.athlete_id === p.id))} bestOf={bestOf} scoresOf={scoresOf} onOpen={setPick} />
          <button type="button" onClick={share} className={`w-full h-11 rounded-2xl text-sm font-black cursor-pointer ${combine.shared_at ? 'bg-white border border-slate-300 text-slate-700' : 'bg-[#1746b8] text-white'}`}>
              {combine.shared_at ? 'Hide from Players' : 'Open to Players'}
          </button>
          <button type="button" onClick={showNames} className="w-full h-11 rounded-2xl text-sm font-extrabold cursor-pointer bg-white border border-slate-300 text-slate-700">{combine.all_names ? 'Hide Names Under 50 from Players' : 'Show Players Every Name'}</button>
          <label className="h-11 px-4 rounded-2xl bg-white border border-slate-300 flex items-center gap-2 text-sm font-extrabold text-slate-700">
            <span className="flex-1">Last Day to Log</span>
            <input type="date" value={combine.ends_on} min={combine.starts_on} onChange={(e) => moveEnd(e.target.value)} className="gen-field h-8 px-2 rounded-lg border border-slate-300 text-base font-bold" />
          </label>
          {!demo && <button type="button" onClick={remove} className="w-full py-2 text-xs font-extrabold text-red-600 flex items-center justify-center gap-1.5 cursor-pointer"><Trash2 className="w-4 h-4" /> Delete Combine</button>}
        </>
      )}
      {player && <CombineReport athleteId={player.id} combineId={combine.id} grad={player.grad_year} position={player.position_group} name={player.full_name} title={combine.name} dates={span(combine.starts_on, combine.ends_on)} best={bestOf(player.id)} scores={scoresOf(player.id)} last={lastFor(player.id)} lines={demo ? sampleLines(player.id) : undefined} onClose={() => setPick(null)} />}
    </div>
  )
}

/** Sample only: the card, entry sheet, report and rankings exactly as one player sees them on his Training page */
function PlayerView({ combine, older, players, all, setAll, scores }: { combine: Combine; older: Combine[]; players: CPlayer[]; all: Raw[]; setAll: React.Dispatch<React.SetStateAction<Raw[]>>; scores: Score[] }) {
  const [id, setId] = useState(() => players.find((p) => p.full_name === 'Nolan Brandt')?.id ?? players[0].id)
  const p = players.find((x) => x.id === id)!
  const of = (a: string, k: string) => scores.find((s) => s.athlete_id === a && s.key === k)
  const board: BoardRow[] = players
    .filter((x) => of(x.id, 'total')?.score != null)
    .map((x) => {
      const s = (k: string) => of(x.id, k)
      const total = s('total')!
      return { key: x.id, rank: total.team_rank, name: x.id === id || combine.all_names || (total.score as number) >= 50 ? x.full_name : null, grad: x.grad_year, total: total.score, power: s('power')?.score ?? null, lifts: s('lifts')?.score ?? null, speed: s('speed')?.score ?? null, at: { total: thirdOf(total), power: thirdOf(s('power')), lifts: thirdOf(s('lifts')), speed: thirdOf(s('speed')) }, me: x.id === id }
    })
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
  return (
    <>
      <label className="h-12 px-4 rounded-2xl bg-white border border-slate-300 flex items-center gap-2 text-sm font-extrabold text-slate-700">
        <span>See It As</span>
        <select value={id} onChange={(e) => setId(e.target.value)} className="flex-1 min-w-0 h-9 bg-transparent text-right text-base font-bold cursor-pointer">
          {players.map((x) => <option key={x.id} value={x.id}>{x.full_name} · {x.grad_year}</option>)}
        </select>
      </label>
      {combine.shared_at ? (
        <StrengthCombineCard
          key={id}
          athleteId={p.id}
          name={p.full_name}
          grad={p.grad_year}
          position={p.position_group}
          demo={{
            combines: [combine, ...older],
            rows: all.filter((r) => r.athlete_id === id),
            scores: scores.filter((s) => s.athlete_id === id),
            board,
            lines: sampleLines(id),
            save: async (test, day, value, form) => {
              setAll((a) => applyScore(a, { combine_id: combine.id, athlete_id: id, test, value, form_only: form, tested_on: day, entered_by: id }))
              return null
            },
          }}
        />
      ) : (
        <p className="bg-white rounded-3xl border border-slate-200/90 p-5 text-sm font-bold text-slate-600">Players see nothing while it&apos;s hidden. Turn it back on under Rankings → Open to Players.</p>
      )}
      <p className="px-1 text-xs font-semibold text-slate-500">This card sits on his Training page while a combine is open. Tap its buttons to log scores, see his report and see the rankings.</p>
    </>
  )
}

function Station({ name, day, test, setTest, players, byKey, onDay, last, save }: { name: string; day: string; test: TestKey; setTest: (t: TestKey) => void; players: CPlayer[]; byKey: Map<string, Best>; onDay: Map<string, Raw>; last: Map<string, number>; save: (a: string, t: TestKey, v: number | null, form: boolean) => Promise<string | null> }) {
  const t = TEST[test]
  const [guide, setGuide] = useState<TestKey | null>(null)
  const [film, setFilm] = useState<CPlayer | null>(null)
  const team = players.filter((p) => !isGuest(p.id))
  const done = (k: TestKey) => team.filter((p) => byKey.has(keyOf(p.id, k))).length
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
                    {x.short} {n > 0 && <span className={on ? 'text-blue-200' : n === team.length ? 'text-emerald-600' : 'text-slate-400'}>{n}</span>}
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
          <span className="text-xs font-extrabold text-slate-500 tabular-nums">{done(test)} of {team.length} tested</span>
        </div>
        <p className="text-xs font-semibold text-slate-500 mt-0.5">{t.how}</p>
        {guide === test && <GuideBody test={test} how={false} />}
        {t.lift && <p className="text-xs font-semibold text-slate-500 mt-1">New lifters learn the lift before they test it. Skip any lift that hurts. Confirm locks a score the player typed.</p>}
        <ul className="mt-1.5 divide-y divide-slate-100">
          {players.map((p) => {
            const k = keyOf(p.id, test)
            const row = onDay.get(k)
            return (
              <li key={k}>
                <ScoreEntry film={test === 'vertical' ? () => setFilm(p) : undefined} title={p.full_name} sub={isGuest(p.id) ? 'Not saved' : isTest(p) ? 'Only you see it' : p.grad_year ? String(p.grad_year) : null} test={test} row={row} best={byKey.get(k)} last={last.get(k)} confirm={row && row.entered_by === p.id ? () => save(p.id, test, row.value, false) : undefined} onSave={(v) => save(p.id, test, v, false)} />
              </li>
            )
          })}
        </ul>
      </section>
      {film && <JumpTest athleteId={film.id} athleteName={film.full_name} log={{ name, day, current: onDay.get(keyOf(film.id, 'vertical'))?.value ?? null, save: (v) => save(film.id, 'vertical', v, false) }} onClose={() => setFilm(null)} />}
    </>
  )
}

function Results({ year, players, bestOf, scoresOf, onOpen }: { year: number | null; players: CPlayer[]; bestOf: (id: string) => Best[]; scoresOf: (id: string) => Score[]; onOpen: (id: string) => void }) {
  const rows: BoardRow[] = players
    .map((p) => {
      const rep = buildReport(bestOf(p.id), scoresOf(p.id))
      // a number the player typed himself that sits at the very top of the team is worth a look
      const check = rep.ranked.filter((t) => t.entered_by === p.id && (t.s?.score ?? 0) >= 97)
      const cat = (k: string) => rep.cats.find((c) => c.key === k)?.score ?? null
      const at = (k: string) => thirdOf(rep.cats.find((c) => c.key === k)?.s)
      return {
        done: rep.done,
        row: {
          key: p.id,
          rank: rep.score == null || isGuest(p.id) ? null : year == null ? rep.total!.team_rank : rep.total!.class_rank,
          name: p.full_name,
          grad: p.grad_year,
          total: rep.score,
          power: cat('power'),
          lifts: cat('lifts'),
          speed: cat('speed'),
          at: { total: thirdOf(rep.total), power: at('power'), lifts: at('lifts'), speed: at('speed') },
          sub: `${rep.done}/${SCORED} tests${isGuest(p.id) ? ' · Not saved' : ''}`,
          note: check.length ? `Double-check: ${check.map((t) => `${TEST[t.test].short} ${fmtValue(t.test, t.value as number)}`).join(', ')}` : null,
        },
      }
    })
    .filter((x) => x.done > 0)
    .sort((a, b) => (a.row.rank ?? 999) - (b.row.rank ?? 999) || b.done - a.done || a.row.name.localeCompare(b.row.name))
    .map((x) => x.row)
  const n = rows.filter((r) => r.total != null && !isGuest(r.key)).length
  return <StrengthBoard title="Strength Rankings" sub={`${year ? `Class of ${year}` : 'Whole program'} · ${n} ranked`} rows={rows} onOpen={onOpen} />
}
