'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, CloudOff, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { addDays, localDate } from '@/lib/training'
import { useCohorts, type CPlayer } from '@/components/stats/training/useCohorts'
import CombineReport, { scoreInk, span } from './CombineReport'
import { CATS, TEST, TESTS, bestRows, buildReport, fmtValue, parseEntry, rankPlayer, type Best, type Raw, type TestKey } from '@/lib/combine'

type Combine = { id: number; name: string; starts_on: string; ends_on: string; shared_at: string | null }
const keyOf = (a: string, t: string) => `${a}:${t}`

/** Every saved score (the database hands back 1,000 rows at a time) */
async function loadResults(): Promise<Raw[] | null> {
  const sb = createClient()
  const out = new Map<string, Raw>()
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await sb.from('combine_results').select('combine_id, athlete_id, test, value, form_only, tested_on').order('combine_id').order('athlete_id').order('test').order('tested_on').range(from, from + 999)
    if (error) return null
    const rows = (data as Raw[]) || []
    rows.forEach((r) => out.set(`${r.combine_id}:${keyOf(r.athlete_id, r.test)}:${r.tested_on}`, { ...r, value: r.value == null ? null : Number(r.value) }))
    if (rows.length < 1000) break
  }
  return [...out.values()]
}

/** Stats → Training → Generals Combine (coaches): start a combine, enter scores station by station, see the team's results */
export default function CoachCombine() {
  const { players } = useCohorts()
  const [list, setList] = useState<Combine[] | null>(null)
  const [all, setAll] = useState<Raw[]>([])
  const [openId, setOpenId] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)
  // A refresh never overwrites a score still on its way: it waits for saves, and reads again if one landed meanwhile
  const saving = useRef(new Set<Promise<unknown>>())
  const saves = useRef(0)
  const load = useCallback(async () => {
    const read = () => Promise.all([createClient().from('combines').select('id, name, starts_on, ends_on, shared_at').order('starts_on', { ascending: false }).order('id', { ascending: false }), loadResults()])
    let got: Awaited<ReturnType<typeof read>>
    let seen: number
    do {
      await Promise.allSettled([...saving.current])
      seen = saves.current
      got = await read()
    } while (saves.current !== seen)
    const [c, r] = got
    if (c.error || !r) setErr('Could not load the combine. Check your connection and try again.')
    else {
      setErr(null)
      setAll(r)
      setList(c.data as Combine[])
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const track = (p: Promise<unknown>) => {
    saves.current++
    saving.current.add(p)
    p.finally(() => saving.current.delete(p))
  }
  const combine = list?.find((c) => c.id === openId)
  if (err && !list)
    return (
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 text-center">
        <p className="text-sm font-bold text-slate-600">{err}</p>
        <button type="button" onClick={load} className="mt-3 px-4 py-2 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold cursor-pointer">Try Again</button>
      </div>
    )
  if (!list) return <div className="h-32 rounded-3xl bg-white border border-slate-200/90 animate-pulse" />
  if (combine) return <Session key={combine.id} combine={combine} older={list.filter((c) => c.starts_on < combine.starts_on || (c.starts_on === combine.starts_on && c.id < combine.id))} players={players} all={all} setAll={setAll} track={track} reload={load} onBack={() => setOpenId(null)} onGone={() => { setOpenId(null); load() }} />

  return (
    <div className="space-y-3">
      <StartCard
        onStart={async (name, from, to) => {
          const { data, error } = await createClient().from('combines').insert({ name, starts_on: from, ends_on: to }).select('id').single()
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
                    {span(c.starts_on, c.ends_on)} · {new Set(all.filter((r) => r.combine_id === c.id).map((r) => r.athlete_id)).size} players · {c.shared_at ? 'Shared' : 'Coaches Only'}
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
  const [name, setName] = useState('Winter Combine')
  const [from, setFrom] = useState(localDate())
  const [to, setTo] = useState(addDays(localDate(), 56))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  return (
    <section className="rounded-3xl bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-4 shadow-xs space-y-3">
      <div>
        <div className="text-lg font-black">New Combine</div>
        <p className="text-xs font-semibold text-blue-100 mt-0.5">{TESTS.length - 2} tests spread over as many lifts as you need. Best score counts.</p>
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

function Session({ combine, older, players, all, setAll, track, reload, onBack, onGone }: { combine: Combine; older: Combine[]; players: CPlayer[]; all: Raw[]; setAll: React.Dispatch<React.SetStateAction<Raw[]>>; track: (p: Promise<unknown>) => void; reload: () => Promise<void>; onBack: () => void; onGone: () => void }) {
  const [tab, setTab] = useState<'enter' | 'results'>('enter')
  const [year, setYear] = useState<number | null>(null)
  const [test, setTest] = useState<TestKey>('height')
  const [pick, setPick] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const years = useMemo(() => [...new Set(players.map((p) => p.grad_year).filter((y): y is number => !!y))].sort(), [players])
  // Test Player can be scored for practice but never counts in anyone's ranking
  const practice = useMemo(() => new Set(players.filter((p) => p.full_name === 'Test Player').map((p) => p.id)), [players])
  const classOf = useMemo(() => new Map(players.map((p) => [p.id, p.grad_year])), [players])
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
  const ranked = (id: string) => rankPlayer(best.filter((r) => r.athlete_id === id || !practice.has(r.athlete_id)), id, classOf)
  const player = players.find((p) => p.id === pick)

  const save = (athlete: string, t: TestKey, value: number | null, form: boolean) => {
    const p = write(athlete, t, value, form)
    track(p)
    return p
  }
  const write = async (athlete: string, t: TestKey, value: number | null, form: boolean): Promise<string | null> => {
    const sb = createClient()
    const gone = value == null && !form
    const { error } = gone
      ? await sb.from('combine_results').delete().eq('combine_id', combine.id).eq('athlete_id', athlete).eq('test', t).eq('tested_on', day)
      : await sb.from('combine_results').upsert({ combine_id: combine.id, athlete_id: athlete, test: t, value, form_only: form, tested_on: day, updated_at: new Date().toISOString() }, { onConflict: 'combine_id,athlete_id,test,tested_on' })
    if (error) return error.message
    setAll((a) => [...a.filter((r) => !(r.combine_id === combine.id && r.athlete_id === athlete && r.test === t && r.tested_on === day)), ...(gone ? [] : [{ combine_id: combine.id, athlete_id: athlete, test: t, value, form_only: form, tested_on: day }])])
    return null
  }
  const share = async () => {
    const on = !combine.shared_at
    if (!window.confirm(on ? 'Let every player see his own report?' : 'Hide the reports from players?')) return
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
            <div className="text-[11px] font-semibold text-slate-500">{span(combine.starts_on, combine.ends_on)} · {combine.shared_at ? 'Shared with Players' : 'Coaches Only'}</div>
          </div>
        </div>
        <div data-still className="grid grid-cols-2 p-1 rounded-2xl bg-slate-100">
          {(['enter', 'results'] as const).map((m) => (
            <button key={m} type="button" onClick={() => { setTab(m); reload() }} className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${tab === m ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
              {m === 'enter' ? 'Enter Scores' : 'Results'}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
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

      {tab === 'enter' ? (
        <Station key={day} test={test} setTest={(t) => { setTest(t); reload() }} players={shown} byKey={byKey} onDay={onDay} last={last} save={save} />
      ) : (
        <>
          <Results players={shown.filter((p) => !practice.has(p.id) || rows.some((r) => r.athlete_id === p.id))} ranked={ranked} onOpen={setPick} />
          {rows.length > 0 && (
            <button type="button" onClick={share} className={`w-full h-11 rounded-2xl text-sm font-black cursor-pointer ${combine.shared_at ? 'bg-white border border-slate-300 text-slate-700' : 'bg-[#1746b8] text-white'}`}>
              {combine.shared_at ? 'Hide from Players' : 'Share with Players'}
            </button>
          )}
          <button type="button" onClick={remove} className="w-full py-2 text-xs font-extrabold text-red-600 flex items-center justify-center gap-1.5 cursor-pointer"><Trash2 className="w-4 h-4" /> Delete Combine</button>
        </>
      )}
      {player && <CombineReport name={player.full_name} title={combine.name} dates={span(combine.starts_on, combine.ends_on)} rows={ranked(player.id)} last={lastFor(player.id)} onClose={() => setPick(null)} />}
    </div>
  )
}

function Station({ test, setTest, players, byKey, onDay, last, save }: { test: TestKey; setTest: (t: TestKey) => void; players: CPlayer[]; byKey: Map<string, Best>; onDay: Map<string, Raw>; last: Map<string, number>; save: (a: string, t: TestKey, v: number | null, form: boolean) => Promise<string | null> }) {
  const t = TEST[test]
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
        <div className="flex items-baseline gap-2">
          <h3 className="flex-1 text-base font-black text-slate-900">{t.name}</h3>
          <span className="text-xs font-extrabold text-slate-500 tabular-nums">{done(test)} of {players.length} tested</span>
        </div>
        <p className="text-xs font-semibold text-slate-500 mt-0.5">{t.how}</p>
        {t.lift && <p className="text-xs font-semibold text-slate-500 mt-1">New lifters: tap Form instead of testing heavy. Skip any lift that hurts.</p>}
        <ul className="mt-1.5 divide-y divide-slate-100">
          {players.map((p) => {
            const k = keyOf(p.id, test)
            return <Entry key={k} player={p} test={test} row={onDay.get(k)} best={byKey.get(k)} last={last.get(k)} save={save} />
          })}
        </ul>
      </section>
    </>
  )
}

/** One player's line at a station. Saves when the coach leaves the box or taps return, which jumps to the next player. */
function Entry({ player, test, row, best, last, save }: { player: CPlayer; test: TestKey; row?: Raw; best?: Best; last?: number; save: (a: string, t: TestKey, v: number | null, form: boolean) => Promise<string | null> }) {
  const t = TEST[test]
  const shown = row?.value == null ? '' : test === 'height' ? `${Math.floor(row.value / 12)}-${+(row.value % 12).toFixed(1)}` : String(row.value)
  const [text, setText] = useState<string | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'fail'>('idle')
  const [msg, setMsg] = useState<string | null>(null)
  const go = async (value: number | null, form: boolean) => {
    setState('busy')
    const e = await save(player.id, test, value, form)
    setState(e ? 'fail' : 'idle')
    setMsg(e ? 'Not saved' : null)
    if (!e) setText(null)
  }
  const commit = () => {
    if (text == null || text.trim() === shown) {
      setText(null)
      return setMsg(null)
    }
    if (!text.trim()) return void go(null, false)
    const r = parseEntry(test, text)
    if ('error' in r) return setMsg(r.error)
    go(r.value, false)
  }
  return (
    <li className="py-2 flex items-center gap-2">
      <div className="flex-1 min-w-0">
        <div className="text-sm font-extrabold text-slate-900 truncate">{player.full_name}</div>
        <div className={`text-[11px] font-semibold ${msg ? 'text-red-600' : 'text-slate-400'}`} role={msg ? 'alert' : undefined}>
          {msg ?? [player.grad_year, best?.value != null && best.tested_on !== row?.tested_on ? `${t.cat === 'body' ? 'Last' : 'Best'} ${fmtValue(test, best.value)}` : last != null && `Last Combine ${fmtValue(test, last)}`].filter(Boolean).join(' · ')}
        </div>
      </div>
      {t.lift && (
        <button type="button" disabled={state === 'busy'} aria-pressed={!!row?.form_only} onClick={() => go(null, !row?.form_only)} className={`h-10 px-2.5 rounded-xl text-[11px] font-extrabold cursor-pointer ${row?.form_only ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
          Form
        </button>
      )}
      <div className="relative w-24">
        <input
          data-entry
          aria-label={`${player.full_name} ${t.name}`}
          value={text ?? shown}
          placeholder={test === 'height' ? '5-10' : t.unit}
          inputMode={test === 'height' ? 'text' : test === 'chinups' ? 'numeric' : 'decimal'}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            const boxes = [...document.querySelectorAll<HTMLInputElement>('input[data-entry]')]
            const next = boxes[boxes.indexOf(e.currentTarget) + 1]
            if (next) next.focus()
            else e.currentTarget.blur()
          }}
          className={`w-full h-10 pl-3 pr-7 rounded-xl border text-base font-black tabular-nums ${msg ? 'border-red-400 bg-red-50' : row?.value != null && text == null ? 'border-emerald-300 bg-emerald-50' : 'border-slate-300 bg-white'}`}
        />
        <span className="absolute right-2 top-3">{state === 'fail' ? <CloudOff className="w-4 h-4 text-red-500" /> : row?.value != null && text == null ? <Check className="w-4 h-4 text-emerald-600" /> : null}</span>
      </div>
    </li>
  )
}

function Results({ players, ranked, onOpen }: { players: CPlayer[]; ranked: (id: string) => ReturnType<typeof rankPlayer>; onOpen: (id: string) => void }) {
  const rows = players
    .map((p) => {
      const r = ranked(p.id)
      return { p, n: r.filter((x) => TEST[x.test as TestKey].cat !== 'body').length, rep: buildReport(r) }
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => (b.rep.score ?? -1) - (a.rep.score ?? -1) || b.n - a.n || a.p.full_name.localeCompare(b.p.full_name))
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 px-4 py-3 shadow-xs">
      <div className="flex items-end gap-1 pb-1.5 border-b border-slate-100 text-[10px] font-extrabold text-slate-400">
        <span className="flex-1">Player</span>
        {CATS.map((c) => <span key={c.key} className="w-12 text-center">{c.name}</span>)}
        <span className="w-11 text-right">Score</span>
      </div>
      {!rows.length && <p className="text-xs font-semibold text-slate-500 py-3">No scores yet.</p>}
      <ul className="divide-y divide-slate-100">
        {rows.map(({ p, rep, n }) => (
          <li key={p.id}>
            <button type="button" onClick={() => onOpen(p.id)} className="w-full py-2.5 flex items-center gap-1 text-left cursor-pointer">
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-extrabold text-slate-900 truncate">{p.full_name}</span>
                <span className="block text-[11px] font-semibold text-slate-400">{[p.grad_year, `${n} of ${TESTS.length - 2} tests`].filter(Boolean).join(' · ')}</span>
              </span>
              {rep.cats.map((c) => <span key={c.key} className={`w-12 text-center text-sm font-extrabold tabular-nums ${c.pct == null ? 'text-slate-300' : scoreInk(c.pct)}`}>{c.pct ?? '–'}</span>)}
              <span className="w-11 text-right text-lg font-black text-slate-900 tabular-nums">{rep.score ?? '–'}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-[11px] font-semibold text-slate-400 pt-2">50 is the middle of the team. A test needs 5 players before it counts.</p>
    </section>
  )
}
