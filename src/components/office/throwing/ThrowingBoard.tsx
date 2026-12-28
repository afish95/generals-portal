'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import LoadRetry from '@/components/LoadRetry'
import { MechViewer, MovementViewer } from '@/components/parts'
import { useScreen } from '@/lib/backNav'
import { MECH_SINCE, type Bucket, type MechResult } from '@/lib/mechanics'
import { AREA, SCREEN_COLS, draftPlan, isStability, readScreen, topTwo, type Screen } from '@/lib/movement'
import { INTENT_LABEL, type Intent } from '@/lib/programs'
import { callApi } from '@/lib/api'
import { createClient } from '@/lib/supabase'
import { suggest, type Board, type OwnDrill, type Placement, type Series, type Suggestion } from '@/lib/throwingBoard'
import { localDate } from '@/lib/training'
import BoardLists from './BoardLists'
import BoardSchedule from './BoardSchedule'
import MoveSheet from './MoveSheet'
import PlayerDay from './PlayerDay'

export type Person = { id: string; full_name: string }
export type ProgLite = { id: number; name: string; drills: string[]; items: OwnDrill[] }
type Check = { id: number; athlete_id: string; created_at: string; metrics: MechResult['metrics']; extras: MechResult['extras'] }
export type BoardData = {
  board: Board
  series: Series[]
  placed: Map<string, Placement>
  people: Person[]
  progs: Map<number, ProgLite>
  /** players with their own drill list: his copy of the group's series. Everywhere else his placement reads as the group itself. */
  own: Map<string, { series: number; items: OwnDrill[] }>
  checks: Map<string, Check>
  screens: Map<string, Screen>
  /** today's switches: player → effort */
  went: Map<string, Intent>
  /** last day of any other throwing program these players still have */
  busyUntil: string | null
}
export const DOT: Record<string, string> = { CoG: 'bg-violet-600', Block: 'bg-amber-600', Posture: 'bg-[#1746b8]', 'Arm Action': 'bg-emerald-600' }
export const card = 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs'

/** Puts him in the group, tells him, and says what went wrong if it didn't save. Staying in the same group keeps his own drills. */
export async function savePlacement(row: Placement, d: BoardData): Promise<string | null> {
  const mine = d.placed.get(row.athlete_id)?.series_id === row.series_id ? d.own.get(row.athlete_id)?.series : undefined
  const { data, error } = await createClient().from('throwing_placements').upsert({ ...row, series_id: mine ?? row.series_id, updated_at: new Date().toISOString() }).select('athlete_id')
  if (error || !data?.length) return error?.message || 'Not saved. Player View is read-only.'
  callApi('/api/mech-notify', { body: { group: row.athlete_id } }).catch(() => {})
  window.dispatchEvent(new Event('generals-unread-refresh'))
  return null
}

export async function loadBoard(): Promise<BoardData | null> {
  const sb = createClient()
  const { data: b, error } = await sb.from('throwing_boards').select('*').order('id').limit(1).maybeSingle()
  if (error) throw error
  if (!b) return null
  const board = b as Board
  const today = localDate()
  const { data: gm, error: e0 } = await sb.from('group_members').select('athlete_id').eq('group_id', board.group_id)
  if (e0) throw e0
  const ids = ((gm as { athlete_id: string }[]) || []).map((g) => g.athlete_id)
  const [se, pl, pp, pr, mc, ms, td, other] = await Promise.all([
    sb.from('throwing_series').select('*').eq('board_id', board.id).order('sort'),
    sb.from('throwing_placements').select('board_id, athlete_id, series_id, why, check_id').eq('board_id', board.id),
    sb.from('profiles').select('id, full_name, is_active, is_alumni').in('id', ids).eq('role', 'player').order('full_name'),
    sb.from('progressions').select('id, name, is_active, progression_items(position, block, reps, exercise_id, exercises(name))'),
    sb.from('mechanics_checks').select('id, athlete_id, created_at, metrics, extras').in('athlete_id', ids).gte('created_at', MECH_SINCE).order('created_at', { ascending: false }).limit(500),
    sb.from('movement_screens').select(SCREEN_COLS).in('athlete_id', ids).order('created_at', { ascending: false }).limit(300),
    sb.from('workouts').select('id, intent, workout_swaps(athlete_id, intent)').eq('board_id', board.id).eq('workout_date', today),
    sb.from('workouts').select('workout_date').eq('group_id', board.group_id).eq('program_kind', 'throwing').is('board_id', null).gte('workout_date', today).order('workout_date', { ascending: false }).limit(1),
  ])
  const bad = [se, pl, pp, pr, mc, ms].find((x) => x.error)
  if (bad?.error) throw bad.error
  const latest = <T extends { athlete_id: string }>(rows: T[]) => {
    const m = new Map<string, T>()
    rows.forEach((r) => !m.has(r.athlete_id) && m.set(r.athlete_id, r))
    return m
  }
  type P = { id: number; name: string; is_active: boolean; progression_items: { position: number; block: string | null; reps: string | null; exercise_id: number | null; exercises: { name: string } | null }[] }
  const lite = (p: P): ProgLite => {
    const items = [...p.progression_items].sort((x, y) => x.position - y.position).flatMap((i) => (i.exercises && i.exercise_id ? [{ exercise_id: i.exercise_id, name: i.exercises.name, block: i.block, reps: i.reps }] : []))
    return { id: p.id, name: p.name, items, drills: items.map((i) => i.name) }
  }
  const all = (pr.data as unknown as P[]) || []
  const series = (se.data as Series[]) || []
  const copies = new Map(series.filter((s) => s.parent_id).map((s) => [s.id, s]))
  const spots = (pl.data as Placement[]) || []
  const own: BoardData['own'] = new Map()
  for (const x of spots) {
    const c = copies.get(x.series_id)
    const p = c && all.find((y) => y.id === c.progression_id)
    if (c && p) own.set(x.athlete_id, { series: c.id, items: lite(p).items })
  }
  return {
    board,
    series: series.filter((s) => !s.parent_id),
    own,
    placed: new Map(spots.map((p) => [p.athlete_id, { ...p, series_id: copies.get(p.series_id)?.parent_id ?? p.series_id }])),
    people: ((pp.data as (Person & { is_active: boolean; is_alumni: boolean | null })[]) || []).filter((p) => p.is_active && !p.is_alumni),
    progs: new Map(all.filter((p) => p.is_active).map((p) => [p.id, lite(p)])),
    checks: latest((mc.data as unknown as Check[]) || []),
    screens: latest(((ms.data as unknown as Screen[]) || []).filter((s) => !isStability(s))),
    went: new Map(((td.data as unknown as { workout_swaps: { athlete_id: string; intent: Intent }[] }[]) || []).flatMap((w) => w.workout_swaps.map((s) => [s.athlete_id, s.intent] as const))),
    busyUntil: (other.data as { workout_date: string }[] | null)?.[0]?.workout_date ?? null,
  }
}

type New = { p: Person; title: string; line: string; go: () => void; look: () => void; act: string; call: boolean }

/** Coach Office → Training → Throwing Board: who is in which drill group, the week, and the drills */
export default function ThrowingBoard() {
  const [tab, setTab] = useScreen<'groups' | 'schedule' | 'lists'>('office.board', 'groups', { under: 'groups' })
  const [d, setD] = useState<BoardData | null | undefined>(undefined)
  const [bad, setBad] = useState(false)
  const [key, setKey] = useState(0)
  const [move, setMove] = useState<{ p: Person; tip: Suggestion | null } | null>(null)
  const [day, setDay] = useState<Person | null>(null)
  const [mech, setMech] = useState<Person | null>(null)
  const [screen, setScreen] = useState<Person | null>(null)
  const [err, setErr] = useState('')
  const reload = useCallback(() => setKey((k) => k + 1), [])
  useEffect(() => {
    let off = false
    loadBoard().then(
      (x) => !off && (setD(x), setBad(false)),
      () => !off && setBad(true)
    )
    return () => {
      off = true
    }
  }, [key])

  const [resuming, setResuming] = useState(false)
  const resume = async () => {
    if (!d) return
    setResuming(true)
    const { error } = await createClient().rpc('set_training_paused', { p_kind: 'board', p_ids: [d.board.id], p_paused: false })
    setResuming(false)
    setErr(error ? error.message : '')
    reload()
  }

  const place = async (p: Person, s: Series, why: string | null) => {
    if (!d) return
    setErr('')
    const row = { board_id: d.board.id, athlete_id: p.id, series_id: s.id, why, check_id: d.checks.get(p.id)?.id ?? null }
    const { placed: old, own: had } = d
    const own = new Map(had)
    if (old.get(p.id)?.series_id !== s.id) own.delete(p.id)
    setD({ ...d, own, placed: new Map(old).set(p.id, row) })
    setMove(null)
    const bad = await savePlacement(row, d)
    if (bad) {
      setD((x) => x && { ...x, placed: old, own: had })
      setErr(bad)
    }
  }

  const news = useMemo(() => {
    if (!d) return []
    const out: New[] = []
    for (const p of d.people) {
      const c = d.checks.get(p.id)
      const at = d.placed.get(p.id)
      const tip = c && at?.check_id !== c.id ? suggest({ metrics: c.metrics || {}, extras: c.extras || {} } as MechResult) : null
      const now = d.series.find((s) => s.id === at?.series_id)
      const to = tip && d.series.find((s) => s.area === tip.area)
      // same group, same reason: nothing to decide
      if (tip && to && !(now?.id === to.id && (tip.call || at?.why === tip.why)))
        out.push({ p, title: d.progs.get(to.progression_id)?.name ?? `Improve ${tip.area}`, line: [tip.why, tip.call].filter(Boolean).join('. '), act: tip.call ? 'You Pick' : 'Approve', call: !!tip.call, go: () => (tip.call ? setMove({ p, tip }) : place(p, to, tip.why)), look: () => setMech(p) })
      const s = d.screens.get(p.id)
      if (s?.status === 'draft') {
        const list = readScreen(s.results, s.throws)
        if (draftPlan(list).length) out.push({ p, title: `Improve ${[...new Set(topTwo(list).map((l) => AREA[l.key]))].join(' + ')}`, line: 'Movement Screen: approve his correctives', act: 'Review', call: true, go: () => setScreen(p), look: () => setScreen(p) })
      }
    }
    return out
  }, [d])

  if (bad) return <LoadRetry onRetry={reload} />
  if (d === undefined) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  if (!d) return <p className={card}>No throwing board yet.</p>
  const { board, series, placed, people, progs } = d
  const std = series.find((s) => !s.area)
  const inGroup = (s: Series) => people.filter((p) => (placed.get(p.id)?.series_id ?? std?.id) === s.id)

  return (
    <div className="space-y-3 text-slate-900">
      <div data-still role="tablist" className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 lg:max-w-md">
        {([['groups', 'Groups'], ['schedule', 'Schedule'], ['lists', 'Drill Lists']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-11 rounded-xl text-[13px] font-extrabold cursor-pointer ${tab === k ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-600'}`}>
            {l}
          </button>
        ))}
      </div>
      {board.status === 'live' && board.paused && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 pl-4 pr-2 py-2 flex items-center gap-2">
          <span className="flex-1 text-[13px] font-extrabold text-amber-900">Paused. Players can&rsquo;t see it.</span>
          <button type="button" disabled={resuming} onClick={resume} className="min-h-11 px-4 rounded-xl bg-emerald-700 text-white text-[13px] font-extrabold cursor-pointer disabled:opacity-50">Resume</button>
        </div>
      )}
      {err && <p role="alert" className="text-sm font-bold text-red-700">{err}</p>}

      {tab === 'groups' && (
        <>
          {board.status === 'draft' && (
            <button type="button" onClick={() => setTab('schedule')} className="w-full rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-center gap-2 text-left cursor-pointer">
              <span className="flex-1 text-[13px] font-extrabold text-amber-900">Not started. Players don&rsquo;t see any of this yet.</span>
              <ChevronRight className="w-4 h-4 text-amber-900" />
            </button>
          )}
          {news.length > 0 && (
            <section className="rounded-3xl bg-[#0b1c4d] text-white p-4 shadow-xs">
              <h2 className="text-sm font-black text-[#ffd447]">New Test Results</h2>
              <ul className="divide-y divide-white/15 lg:divide-y-0 lg:grid lg:grid-cols-2 xl:grid-cols-3 lg:gap-3 lg:mt-3 lg:[&>li]:rounded-2xl lg:[&>li]:bg-white/8 lg:[&>li]:px-3.5">
                {news.map((n) => (
                  <li key={n.p.id + n.title} className="flex items-center gap-3 py-2.5">
                    <button type="button" onClick={n.look} className="flex-1 min-w-0 text-left cursor-pointer">
                      <span className="block text-[13px] font-bold text-slate-300">{n.p.full_name}</span>
                      <span className="block text-[15px] font-black leading-tight mt-0.5">{n.title}</span>
                      <span className="block text-[13px] font-semibold text-slate-300 leading-snug mt-0.5">{n.line}</span>
                    </button>
                    <button type="button" onClick={n.go} className={`shrink-0 min-h-11 px-4 rounded-xl text-sm font-black cursor-pointer ${n.call ? 'bg-white text-[#0b1c4d]' : 'bg-[#ffd447] text-[#0b1c4d]'}`}>{n.act}</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="space-y-3 lg:space-y-0 lg:columns-2 min-[1400px]:columns-3 lg:gap-3 lg:[&>*]:break-inside-avoid lg:[&>*]:mb-3">
          {series.map((s) => {
            const list = inGroup(s)
            const g = progs.get(s.progression_id)
            return (
              <section key={s.id} className={card}>
                <div className="flex items-center gap-2.5">
                  <span aria-hidden className={`w-3 h-3 rounded-full shrink-0 ${DOT[s.area ?? ''] ?? 'bg-slate-400'}`} />
                  <h2 className="flex-1 min-w-0 text-lg font-black leading-tight">{g?.name ?? 'Series'}</h2>
                  <span className="text-[15px] font-black text-slate-600">{list.length}</span>
                </div>
                <p className="text-[13px] font-semibold text-slate-600 leading-snug mt-1">{g?.drills.join(', ')}</p>
                {list.length > 0 && (
                  <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
                    {list.map((p) => {
                      const at = placed.get(p.id)
                      const went = d.went.get(p.id)
                      return (
                        <li key={p.id} className="flex items-center gap-2">
                          <button type="button" onClick={() => setDay(p)} className="flex-1 min-w-0 min-h-14 py-2 text-left cursor-pointer">
                            <span className="flex flex-wrap items-baseline gap-x-2">
                              <span className="text-base font-extrabold leading-tight">{p.full_name}</span>
                              {d.own.has(p.id) && <span className="text-xs font-extrabold text-[#1746b8]">His Own Drills</span>}
                              {went && <span className="text-xs font-extrabold text-amber-800">Went {INTENT_LABEL[went]} Today</span>}
                            </span>
                            <span className="block text-[13px] font-semibold text-slate-600 leading-snug mt-0.5">{at?.why || (at ? 'Your pick' : d.checks.has(p.id) ? 'Not placed yet' : 'No Mechanics Check yet')}</span>
                          </button>
                          <button type="button" aria-label={`Move ${p.full_name}`} onClick={() => setMove({ p, tip: null })} className="shrink-0 min-h-11 px-4 rounded-xl bg-blue-50 text-[#113694] text-sm font-extrabold cursor-pointer">Move</button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}
          </div>
        </>
      )}
      {tab === 'schedule' && <BoardSchedule d={d} onChanged={reload} />}
      {tab === 'lists' && <BoardLists d={d} onChanged={reload} />}

      {move && <MoveSheet d={d} p={move.p} tip={move.tip} onPick={(s, why) => place(move.p, s, why)} onClose={() => setMove(null)} />}
      {day && <PlayerDay d={d} p={day} onChanged={reload} onMove={() => (setDay(null), setMove({ p: day, tip: null }))} onMech={d.checks.has(day.id) ? () => setMech(day) : undefined} onScreen={d.screens.has(day.id) ? () => setScreen(day) : undefined} onClose={() => setDay(null)} />}
      {mech && <MechViewer athleteId={mech.id} athleteName={mech.full_name} onClose={() => (setMech(null), reload())} />}
      {screen && <MovementViewer coach athleteId={screen.id} athleteName={screen.full_name} onClose={() => setScreen(null)} onChange={reload} />}
    </div>
  )
}
export type { Bucket }
