'use client'

import { useScreen } from '@/lib/backNav'
import { useEffect, useMemo, useRef, useState } from 'react'
import BaseballIcon from '@/components/BaseballIcon'
import { CalendarDays, ChevronRight, Layers, Pause, Pencil, Play, Plus, Search, Square, Target, Trash2, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { inputClass, SectionLabel } from '@/components/ui'
import { isAlumGroup, type Exercise, type Group, type Profile, type Workout, type WorkoutItem } from '@/lib/training'
import type { Drill, Folder, Progression } from '@/lib/library'
import { KIND_INFO, type Program, type ProgramKind } from '@/lib/programs'
import WorkoutEditor from '@/components/office/WorkoutEditor'
import ProgressionSheet from '@/components/library/ProgressionSheet'
import ProgramSheet from '@/components/library/ProgramSheet'
import { catOf, SheetFrame, TagChip } from '@/components/office/roster/shared'
import { datesFor, patternText } from '@/components/library/AssignPanel'
import SendNotification from '@/components/SendNotification'
import { notifyPlayers } from '@/lib/notify'
import { useNotifyDefault } from '@/lib/notifyDefaults'

type Pattern = 'daily' | 'every_other' | 'weekdays'
type Kind = 'program' | 'progression'
type Row = {
  kind: Kind
  id: number
  itemId: number
  name: string
  groupId: number | null
  sources: number[] | null
  label: string
  start: string
  end: string
  status: 'active' | 'stopped'
  paused: boolean
  weeks?: number
  pattern?: Pattern
  weekdays?: number[]
  freq: string
}
type Item = { id: number; name: string; weeks?: number; kind?: string }
/** The live Throwing Board: one program for a whole group, run from the Throwing Board tab */
type LiveBoard = { id: number; name: string; group_id: number; week: string[]; paused: boolean }
type OneOff = { id: number; title: string; workout_date: string; group_id: number | null; paused: boolean }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s: string) => new Date(`${s}T12:00:00`)
const short = (s: string) => parse(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const day = (s: string) => parse(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const endOf = (start: string, weeks: number) => {
  const d = parse(start)
  d.setDate(d.getDate() + weeks * 7 - 1) // end = start + weeks×7 − 1
  return ymd(d)
}
const ISO_DOW = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const isAdhoc = (g?: Group) => !!g && catOf(g) === 'Workout' && g.name.includes(' · ')
const firstNames = (ids: string[], players: Profile[]) =>
  ids.map((id) => players.find((p) => p.id === id)?.full_name.split(' ')[0]).filter(Boolean).slice(0, 4).join(', ') + (ids.length > 4 ? ` +${ids.length - 4}` : '')

/** Coach Office → Training → Assignments: every program and progression in one list. Tap to change who, what days and dates. */
export default function AssignmentsTab({ exercises, onOpenLibrary }: { exercises: Exercise[]; onOpenLibrary: (sub: 'programs' | 'progressions' | 'board') => void }) {
  const today = ymd(new Date())
  const [rows, setRows] = useState<Row[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [players, setPlayers] = useState<Profile[]>([])
  const [members, setMembers] = useState<Record<number, string[]>>({})
  const [programs, setPrograms] = useState<Item[]>([])
  const [progressions, setProgressions] = useState<Item[]>([])
  const [oneOffs, setOneOffs] = useState<OneOff[]>([])
  const [boards, setBoards] = useState<LiveBoard[]>([])
  const [deleting, setDeleting] = useState(false)
  const [view, setView] = useScreen<'list' | 'players'>('office.assignview', 'list')
  const [past, setPast] = useState(false)
  const [find, setFind] = useState('')
  const [open, setOpen] = useState<Row | { kind: Kind; id: 0 } | null>(null)
  const [version, setVersion] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [editWorkout, setEditWorkout] = useState<{ workout: Workout; items: WorkoutItem[] } | null>(null)
  const [editItem, setEditItem] = useState<Row | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const openWorkout = async (id: number) => {
    const sb = createClient()
    const [w, it] = await Promise.all([sb.from('workouts').select('*').eq('id', id).single(), sb.from('workout_items').select('*').eq('workout_id', id)])
    if (w.data) setEditWorkout({ workout: w.data as Workout, items: (it.data as WorkoutItem[]) || [] })
  }

  useEffect(() => {
    const sb = createClient()
    Promise.all([
      sb.from('program_assignments').select('*').order('start_date', { ascending: false }),
      sb.from('progression_assignments').select('id, progression_id, group_id, target_label, pattern, weekdays, start_date, end_date, status, paused, source_group_ids').order('start_date', { ascending: false }),
      sb.from('programs').select('id, name, weeks, kind').order('name'),
      sb.from('progressions').select('id, name, is_active').order('name'),
      sb.from('program_days').select('program_id, week, dow'),
      sb.from('team_groups').select('*').order('sort_order').order('name'),
      sb.from('profiles').select('id, username, full_name, role, position_group, grad_year, is_active, is_demo, is_alumni').eq('role', 'player').eq('is_active', true).order('full_name'),
      sb.from('workouts').select('id, title, workout_date, group_id, paused').is('assignment_id', null).is('program_assignment_id', null).is('board_id', null).gte('workout_date', today).order('workout_date').limit(60),
      sb.from('throwing_boards').select('id, name, group_id, week, paused').eq('status', 'live'),
    ]).then(async ([pa, pr, pg, ps, pd, g, p, w, tb]) => {
      const live = (tb.data as LiveBoard[]) || []
      const progs = (pg.data as Item[]) || []
      const prls = ((ps.data as (Item & { is_active: boolean })[]) || [])
      const days = (pd.data as { program_id: number; week: number; dow: number }[]) || []
      const freqOf = (pid: number) => {
        const wk1 = days.filter((d) => d.program_id === pid && d.week === 1).map((d) => d.dow).sort()
        return wk1.length ? `${wk1.length}x / Week · ${wk1.map((d) => ISO_DOW[d]).join(' / ')}` : 'No days set'
      }
      const list: Row[] = [
        ...((pa.data as { id: number; program_id: number; group_id: number | null; target_label: string | null; start_date: string; weeks: number; status: 'active' | 'stopped'; paused: boolean; source_group_ids: number[] | null }[]) || []).map((a) => ({
          kind: 'program' as const,
          id: a.id,
          itemId: a.program_id,
          name: progs.find((x) => x.id === a.program_id)?.name || 'Program',
          groupId: a.group_id,
          sources: a.source_group_ids,
          label: a.target_label || '',
          start: a.start_date,
          end: endOf(a.start_date, a.weeks),
          status: a.status,
          paused: !!a.paused,
          weeks: a.weeks,
          freq: `${KIND_INFO[(progs.find((x) => x.id === a.program_id)?.kind || 'throwing') as ProgramKind].label} · ${freqOf(a.program_id)}`,
        })),
        ...((pr.data as { id: number; progression_id: number; group_id: number | null; target_label: string | null; pattern: Pattern; weekdays: number[]; start_date: string; end_date: string; status: 'active' | 'stopped'; paused: boolean; source_group_ids: number[] | null }[]) || []).map((a) => ({
          kind: 'progression' as const,
          id: a.id,
          itemId: a.progression_id,
          name: prls.find((x) => x.id === a.progression_id)?.name || 'Progression',
          groupId: a.group_id,
          sources: a.source_group_ids,
          label: a.target_label || '',
          start: a.start_date,
          end: a.end_date,
          status: a.status,
          paused: !!a.paused,
          pattern: a.pattern,
          weekdays: a.weekdays || [],
          freq: patternText(a.pattern, a.weekdays || []),
        })),
      ]
      const gids = [...new Set([...list.map((r) => r.groupId), ...live.map((b) => b.group_id)].filter((x): x is number => x != null))]
      const gm = gids.length ? await sb.from('group_members').select('group_id, athlete_id').in('group_id', gids) : { data: [] }
      const m: Record<number, string[]> = {}
      for (const r of (gm.data as { group_id: number; athlete_id: string }[]) || []) (m[r.group_id] ||= []).push(r.athlete_id)
      setRows(list)
      setPrograms(progs)
      setProgressions(prls.filter((x) => x.is_active))
      setGroups((g.data as Group[]) || [])
      setPlayers(((p.data as Profile[]) || []).filter((x) => !x.is_demo))
      setMembers(m)
      setBoards(live)
      setOneOffs((w.data as OneOff[]) || [])
      setLoaded(true)
    })
  }, [version, today])

  const isLive = (r: Row) => r.status === 'active' && r.end >= today
  const groupName = (id: number | null) => groups.find((g) => g.id === id)
  // Players an assignment reaches: active players in its group (coaches, demo and inactive people don't count);
  // a whole-program assignment reaches every current (non-alumni) player. Same rule as By Player.
  const playerIds = useMemo(() => new Set(players.map((p) => p.id)), [players])
  const reach = (r: Row) => (r.groupId == null ? players.filter((p) => !p.is_alumni).map((p) => p.id) : (members[r.groupId] || []).filter((id) => playerIds.has(id)))
  const whoText = (r: Row) => {
    const g = groupName(r.groupId)
    const n = reach(r).length
    const who = r.sources?.length ? r.sources.map((id) => groupName(id)?.name).filter(Boolean).join(' + ') : isAdhoc(g) ? r.label : r.groupId == null ? 'Whole Program' : g?.name || r.label
    return `${who} · ${n} player${n === 1 ? '' : 's'}`
  }
  const q = find.trim().toLowerCase()
  const shown = rows
    .filter((r) => (past ? !isLive(r) : isLive(r)))
    .filter((r) => !q || r.name.toLowerCase().includes(q) || whoText(r).toLowerCase().includes(q) || (r.groupId != null && (members[r.groupId] || []).some((id) => players.find((p) => p.id === id)?.full_name.toLowerCase().includes(q))))

  const byPlayer = useMemo(() => {
    const live = rows.filter((r) => r.status === 'active' && r.end >= today)
    return players
      .filter((p) => !q || p.full_name.toLowerCase().includes(q))
      .map((p) => ({ p, list: live.filter((r) => (r.groupId == null ? !p.is_alumni : (members[r.groupId] || []).includes(p.id))) }))
      // alumni: after the team, and only one you sent something to
      .filter((x) => !x.p.is_alumni || x.list.length)
      .sort((x, y) => Number(!!x.p.is_alumni) - Number(!!y.p.is_alumni))
  }, [rows, players, members, q, today])

  const oneOffByTitle = useMemo(() => {
    const out: { title: string; group: number | null; paused: boolean; dates: { date: string; id: number }[] }[] = []
    for (const w of oneOffs) {
      const hit = out.find((o) => o.title === w.title && o.group === w.group_id && o.paused === w.paused)
      if (hit) hit.dates.push({ date: w.workout_date, id: w.id })
      else out.push({ title: w.title, group: w.group_id, paused: w.paused, dates: [{ date: w.workout_date, id: w.id }] })
    }
    return out
  }, [oneOffs])

  const boardReach = (b: LiveBoard) => (members[b.group_id] || []).filter((id) => playerIds.has(id)).length
  const shownBoards = past ? [] : boards.filter((b) => !q || b.name.toLowerCase().includes(q) || (groupName(b.group_id)?.name || '').toLowerCase().includes(q) || (members[b.group_id] || []).some((id) => players.find((p) => p.id === id)?.full_name.toLowerCase().includes(q)))

  const finish = (error: { message: string } | null, ok: string) => {
    setDeleting(false)
    setNote(error ? error.message : ok)
    setVersion((v) => v + 1)
  }
  const removeRow = async (r: Row) => {
    if (!window.confirm(`Delete "${r.name}" for ${whoText(r)}? All its days come off. Workouts players already logged stay in their history.`)) return
    setDeleting(true)
    const { error } = await createClient().rpc(r.kind === 'program' ? 'stop_program_assignment' : 'stop_assignment', { p_assignment: r.id })
    finish(error, `${r.name} deleted`)
  }
  const removeBoard = async (b: LiveBoard) => {
    const n = boardReach(b)
    if (!window.confirm(`Stop "${b.name}" for ${n} player${n === 1 ? '' : 's'}? Every coming throwing day comes off their Day Plans. Logged days, groups and drill lists stay.`)) return
    setDeleting(true)
    const { error } = await createClient().rpc('stop_throwing_board', { p_board: b.id })
    finish(error, `${b.name} stopped`)
  }
  /** One-off workouts: deletes the days nobody has touched, keeps any day a player already logged */
  const removeOneOff = async (o: { title: string; dates: { date: string; id: number }[] }) => {
    if (!window.confirm(`Delete "${o.title}" (${o.dates.length} day${o.dates.length === 1 ? '' : 's'})? This can't be undone. Days players already logged are kept.`)) return
    setDeleting(true)
    const sb = createClient()
    const ids = o.dates.map((d) => d.id)
    const it = await sb.from('workout_items').select('id, workout_id').in('workout_id', ids)
    const items = (it.data as { id: number; workout_id: number }[]) || []
    const itemIds = items.map((x) => x.id)
    const none = Promise.resolve({ data: [], error: null })
    const [logs, pens, swaps, days, drills] = await Promise.all([
      itemIds.length ? sb.from('set_logs').select('workout_item_id').in('workout_item_id', itemIds) : none,
      sb.from('bullpen_sessions').select('workout_id').in('workout_id', ids),
      sb.from('workout_swaps').select('workout_id').in('workout_id', ids),
      sb.from('plan_checks').select('item_id').in('item_type', ['workout', 'rest', 'off_day']).in('item_id', ids),
      itemIds.length ? sb.from('plan_checks').select('item_id').eq('item_type', 'drill').in('item_id', itemIds) : none,
    ])
    // If any check fails, delete nothing: a player's log must never go with it.
    const bad = [it, logs, pens, swaps, days, drills].find((x) => x.error)
    if (bad) return finish({ message: 'Could not check for logs, so nothing was deleted. Try again.' }, '')
    const ofItem = new Map(items.map((x) => [x.id, x.workout_id]))
    const used = new Set<number | undefined>([
      ...((logs.data as { workout_item_id: number }[]) || []).map((x) => ofItem.get(x.workout_item_id)),
      ...((pens.data as { workout_id: number }[]) || []).map((x) => x.workout_id),
      ...((swaps.data as { workout_id: number }[]) || []).map((x) => x.workout_id),
      ...((days.data as { item_id: number }[]) || []).map((x) => x.item_id),
      ...((drills.data as { item_id: number }[]) || []).map((x) => ofItem.get(x.item_id)),
    ])
    const free = ids.filter((id) => !used.has(id))
    const { error } = free.length ? await sb.from('workouts').delete().in('id', free) : { error: null }
    const kept = ids.length - free.length
    finish(error, free.length ? `${o.title} deleted${kept ? ` · ${kept} logged day${kept === 1 ? '' : 's'} kept` : ''}` : 'Kept: players already logged it')
  }
  /** Pause hides it from players and parents while a coach works on it. Nothing is deleted. */
  const pause = async (kind: Kind | 'board' | 'workout', ids: number[], name: string, on: boolean) => {
    setDeleting(true)
    const { error } = await createClient().rpc('set_training_paused', { p_kind: kind, p_ids: ids, p_paused: on })
    finish(error, on ? `${name} paused. Players can't see it until you resume it.` : `${name} is back on for players`)
  }
  const PauseBtn = ({ name, paused, onClick }: { name: string; paused: boolean; onClick: () => void }) => (
    <button type="button" aria-label={`${paused ? 'Resume' : 'Pause'} ${name}`} title={paused ? 'Resume' : 'Pause'} disabled={deleting} onClick={onClick} className={`h-11 min-w-11 shrink-0 rounded-xl flex items-center justify-center gap-1 text-xs font-extrabold cursor-pointer disabled:opacity-40 ${paused ? 'px-2.5 bg-emerald-50 text-emerald-800' : 'text-slate-600 hover:bg-slate-100'}`}>
      {paused ? <><Play className="w-4 h-4" /><span className="hidden sm:inline">Resume</span></> : <Pause className="w-4 h-4" />}
    </button>
  )
  const PausedTag = () => <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-extrabold">Paused</span>
  const Trash = ({ label, onClick }: { label: string; onClick: () => void }) => (
    <button type="button" aria-label={label} title={label} disabled={deleting} onClick={onClick} className="w-11 h-11 mr-2 shrink-0 rounded-xl flex items-center justify-center text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-40">
      <Trash2 className="w-4 h-4" />
    </button>
  )

  const Badge = ({ kind }: { kind: Kind }) => (
    <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${kind === 'program' ? 'bg-sky-50 text-sky-600' : 'bg-indigo-50 text-indigo-600'}`}>
      {kind === 'program' ? <Target className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
    </span>
  )

  return (
    <div className="space-y-3">
      <div className="space-y-3 lg:space-y-0 lg:flex lg:flex-row-reverse lg:items-center lg:gap-3">
      <div className="flex gap-2 lg:flex-1">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search programs or players" className={`${inputClass} pl-9`} />
        </div>
        <NewButton onPick={(kind) => setOpen({ kind, id: 0 })} />
      </div>

      <div className="flex items-center gap-2">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 flex-1 lg:w-72">
          {(['list', 'players'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} className={`min-h-9 rounded-lg text-xs font-extrabold cursor-pointer ${view === v ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
              {v === 'list' ? 'By Assignment' : 'By Player'}
            </button>
          ))}
        </div>
        {view === 'list' && (
          <button type="button" onClick={() => setPast((x) => !x)} className={`px-3 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${past ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200'}`}>
            {past ? 'Past' : 'Active'}
          </button>
        )}
      </div>
      </div>

      {note && <p className="text-xs font-extrabold text-emerald-700 px-1">{note}</p>}
      {!loaded ? (
        <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />
      ) : view === 'list' ? (
        <>
          <section className={`bg-white rounded-3xl border border-slate-200 divide-y divide-slate-100 overflow-hidden ${shown.length + shownBoards.length > 1 ? 'gen-cols2' : ''}`}>
            {shown.length + shownBoards.length === 0 && <p className="p-5 text-sm text-slate-500">{past ? 'Nothing finished or stopped yet.' : 'Nothing assigned right now. Tap New to assign a program or progression.'}</p>}
            {shownBoards.map((b) => (
              <div key={`board${b.id}`} className="flex items-center">
                <button type="button" onClick={() => onOpenLibrary('board')} className="flex-1 min-w-0 text-left pl-4 pr-1 py-3 flex items-center gap-3 hover:bg-slate-50 cursor-pointer">
                  <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><BaseballIcon className="w-4 h-4" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-slate-900 line-clamp-2">{b.name}</div>
                    <div className="text-[11px] font-semibold text-slate-500 truncate flex items-center gap-1">{b.paused && <PausedTag />}<Users className="w-3 h-3 shrink-0" />{groupName(b.group_id)?.name || 'Group'} · {boardReach(b)} players</div>
                    <div className="text-[11px] font-semibold text-slate-400 truncate">Throwing Board · {b.week.filter((d) => d !== 'off').length}x / Week</div>
                  </div>
                  {!b.paused && <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />}
                </button>
                <PauseBtn name={b.name} paused={b.paused} onClick={() => pause('board', [b.id], b.name, !b.paused)} />
                <Trash label={`Stop ${b.name}`} onClick={() => removeBoard(b)} />
              </div>
            ))}
            {shown.map((r) => (
              <div key={`${r.kind}${r.id}`} className="flex items-center">
              <button type="button" onClick={() => setOpen(r)} className="flex-1 min-w-0 text-left pl-4 pr-1 py-3 flex items-center gap-3 hover:bg-slate-50 cursor-pointer">
                <Badge kind={r.kind} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold text-slate-900 line-clamp-2">{r.name}</div>
                  <div className="text-[11px] font-semibold text-slate-500 truncate flex items-center gap-1">{r.paused && isLive(r) && <PausedTag />}<Users className="w-3 h-3 shrink-0" />{whoText(r)}</div>
                  {isLive(r) && reach(r).length === 0 && (
                    <div className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">No players: active but nobody gets it</div>
                  )}
                  <div className="text-[11px] font-semibold text-slate-400 truncate">{r.freq} · {short(r.start)} – {short(r.end)}{r.status === 'stopped' ? ' · Stopped' : ''}</div>
                </div>
                {!(r.paused && isLive(r)) && <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />}
              </button>
              {isLive(r) && <PauseBtn name={r.name} paused={r.paused} onClick={() => pause(r.kind, [r.id], r.name, !r.paused)} />}
              {isLive(r) && <Trash label={`Delete ${r.name}`} onClick={() => removeRow(r)} />}
              </div>
            ))}
          </section>

          {!past && oneOffByTitle.length > 0 && (
            <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
              <SectionLabel>One-Off Workouts</SectionLabel>
              {oneOffByTitle.map((o) => (
                <div key={`${o.title}${o.group}${o.paused}`} className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><BaseballIcon className="w-4 h-4" /></span>
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => openWorkout(o.dates[0].id)} className="w-full text-left cursor-pointer">
                      <div className="text-sm font-extrabold text-slate-900 truncate flex items-center gap-1.5"><span className="truncate">{o.title}</span><Pencil className="w-3 h-3 shrink-0 text-slate-400" />{o.paused && <PausedTag />}</div>
                      <div className="text-[11px] font-semibold text-slate-500 truncate">{groupName(o.group)?.name || 'Everyone'}</div>
                    </button>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {o.dates.slice(0, 8).map((d) => (
                        <button key={d.id} type="button" onClick={() => openWorkout(d.id)} className="px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-extrabold text-slate-600 cursor-pointer">{day(d.date)}</button>
                      ))}
                      {o.dates.length > 8 && <span className="text-[10px] font-bold text-slate-400 self-center">+{o.dates.length - 8}</span>}
                    </div>
                  </div>
                  <PauseBtn name={o.title} paused={o.paused} onClick={() => pause('workout', o.dates.map((d) => d.id), o.title, !o.paused)} />
                  <Trash label={`Delete ${o.title}`} onClick={() => removeOneOff(o)} />
                </div>
              ))}
            </section>
          )}
        </>
      ) : (
        <section className="bg-white rounded-3xl border border-slate-200 divide-y divide-slate-100 overflow-hidden gen-cols3">
          {byPlayer.map(({ p, list }) => (
            <div key={p.id} className="px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-slate-900 flex-1 truncate">{p.full_name}</span>
                <span className="text-[10px] font-extrabold text-slate-400">{p.position_group || ''}</span>
              </div>
              {list.length === 0 && !boards.some((b) => members[b.group_id]?.includes(p.id)) ? (
                <p className="text-[11px] text-slate-400">Nothing assigned</p>
              ) : (
                <div className="flex flex-wrap gap-1 mt-1">
                  {boards.filter((b) => members[b.group_id]?.includes(p.id)).map((b) => (
                    <button key={`board${b.id}`} type="button" onClick={() => onOpenLibrary('board')} className="px-2 py-0.5 rounded-md text-[11px] font-extrabold cursor-pointer bg-amber-50 text-amber-800">{b.name}{b.paused ? ' · Paused' : ''}</button>
                  ))}
                  {list.map((r) => (
                    <button key={`${r.kind}${r.id}`} type="button" onClick={() => setOpen(r)} className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold cursor-pointer ${r.kind === 'program' ? 'bg-sky-50 text-sky-700' : 'bg-indigo-50 text-indigo-700'}`}>
                      {r.name}{r.paused ? ' · Paused' : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {open && (
        <AssignmentSheet
          row={open.id ? (open as Row) : null}
          kind={open.kind}
          programs={programs}
          progressions={progressions}
          groups={groups}
          players={players}
          members={members}
          onEditItem={() => setEditItem(open as Row)}
          onOpenLibrary={(s) => {
            setOpen(null)
            onOpenLibrary(s)
          }}
          onClose={(changed) => {
            setOpen(null)
            if (changed) setVersion((v) => v + 1)
          }}
        />
      )}

      {editWorkout && (
        <WorkoutEditor
          workout={editWorkout.workout}
          items={editWorkout.items}
          date={editWorkout.workout.workout_date}
          defaultGroupId={editWorkout.workout.group_id}
          defaultPhase={editWorkout.workout.phase || 'off_season'}
          groups={groups}
          exercises={exercises}
          onClose={() => setEditWorkout(null)}
          onSaved={() => {
            setEditWorkout(null)
            setNote('Workout saved')
            setVersion((v) => v + 1)
          }}
        />
      )}

      {editItem && (
        <ItemEditor
          row={editItem}
          onDone={(msg) => {
            setEditItem(null)
            if (msg) setNote(msg)
            setVersion((v) => v + 1)
          }}
        />
      )}
    </div>
  )
}

/** Edit the program or progression behind an assignment, then rebuild upcoming days for everyone on it. */
function ItemEditor({ row, onDone }: { row: Row; onDone: (msg: string | null) => void }) {
  const [prog, setProg] = useState<Progression | null>(null)
  const [program, setProgram] = useState<Program | null>(null)
  const [drills, setDrills] = useState<Drill[]>([])
  const [folders, setFolders] = useState<Folder[]>([])
  const [progOpts, setProgOpts] = useState<{ id: number; name: string }[]>([])
  const [changed, setChanged] = useState(false)
  const days = useRef(0)

  useEffect(() => {
    const sb = createClient()
    if (row.kind === 'progression') {
      Promise.all([
        sb.from('progressions').select('*').eq('id', row.itemId).single(),
        sb.from('exercises').select('*').order('name'),
        sb.from('library_folders').select('*').order('sort_order'),
      ]).then(([p, d, f]) => {
        setDrills(((d.data as Drill[]) || []).map((x) => ({ ...x, tags: x.tags || [] })))
        setFolders((f.data as Folder[]) || [])
        setProg(p.data as Progression)
      })
    } else {
      Promise.all([sb.from('programs').select('*').eq('id', row.itemId).single(), sb.from('progressions').select('id, name, is_active').order('name')]).then(([p, ps]) => {
        setProgOpts(((ps.data as { id: number; name: string; is_active: boolean }[]) || []).filter((x) => x.is_active).map(({ id, name }) => ({ id, name })))
        setProgram(p.data as Program)
      })
    }
  }, [row])

  const close = async () => {
    if (!changed) return onDone(null)
    // A progression updates everyone when it saves. A program pushes its edits here (days already used are kept).
    let n = days.current
    if (row.kind !== 'progression') {
      const sb = createClient()
      const { data } = await sb.from('program_assignments').select('id').eq('program_id', row.itemId).eq('status', 'active')
      for (const a of (data as { id: number }[]) || []) n += Number((await sb.rpc('refresh_program_assignment', { p_assignment: a.id })).data || 0)
    }
    onDone(`Saved · updated ${n} upcoming day${n === 1 ? '' : 's'}`)
  }

  if (row.kind === 'progression') {
    if (!prog) return <div className="fixed inset-0 z-50 bg-[#f3f5f9]" />
    return <ProgressionSheet progression={prog} drills={drills} folders={folders} quiet onClose={close} onChanged={(n) => { days.current = n || 0; setChanged(true) }} />
  }
  if (!program) return <div className="fixed inset-0 z-50 bg-[#f3f5f9]" />
  return <ProgramSheet program={program} progressions={progOpts} onClose={close} onChanged={() => setChanged(true)} />
}

function NewButton({ onPick }: { onPick: (k: Kind) => void }) {
  const [menu, setMenu] = useState(false)
  return (
    <div className="relative shrink-0">
      <button type="button" onClick={() => setMenu((m) => !m)} className="h-full px-4 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold flex items-center gap-1.5 cursor-pointer">
        <Plus className="w-4 h-4" /> New
      </button>
      {menu && (
        <div className="absolute right-0 top-full mt-1 z-20 w-48 bg-white rounded-2xl border border-slate-200 shadow-lg p-1">
          {(['program', 'progression'] as const).map((k) => (
            <button key={k} type="button" onClick={() => { setMenu(false); onPick(k) }} className="w-full text-left px-3 py-2 rounded-xl text-sm font-bold text-slate-800 hover:bg-slate-50 flex items-center gap-2 cursor-pointer">
              {k === 'program' ? <Target className="w-4 h-4 text-sky-600" /> : <Layers className="w-4 h-4 text-indigo-600" />}
              {k === 'program' ? 'Assign a Program' : 'Assign a Progression'}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function AssignmentSheet({
  row, kind, programs, progressions, groups, players, members, onClose, onOpenLibrary, onEditItem,
}: {
  row: Row | null
  kind: Kind
  programs: Item[]
  progressions: Item[]
  groups: Group[]
  players: Profile[]
  members: Record<number, string[]>
  onClose: (changed: boolean) => void
  onOpenLibrary: (sub: 'programs' | 'progressions') => void
  onEditItem: () => void
}) {
  const nextMon = new Date()
  nextMon.setDate(nextMon.getDate() + ((8 - nextMon.getDay()) % 7 || 7))
  const pickable = groups.filter((g) => !g.name.startsWith('Demo') && !isAdhoc(g) && !isAlumGroup(g))
  const curGroup = groups.find((g) => g.id === row?.groupId)
  const startPlayers = row?.groupId != null && isAdhoc(curGroup) && !row.sources?.length ? members[row.groupId] || [] : []
  const startGroups = row ? (row.sources?.length ? row.sources : !isAdhoc(curGroup) && row.groupId != null ? [row.groupId] : []) : []

  const [itemId, setItemId] = useState<number>(row?.itemId || 0)
  const [mode, setMode] = useState<'group' | 'players' | 'alumni'>(!startPlayers.length ? 'group' : startPlayers.every((id) => players.find((p) => p.id === id)?.is_alumni) ? 'alumni' : 'players')
  const [groupIds, setGroupIds] = useState<Set<number>>(new Set(startGroups))
  const [picked, setPicked] = useState<Set<string>>(new Set(startPlayers))
  const [findP, setFindP] = useState('')
  const [start, setStart] = useState(row?.start || ymd(nextMon))
  const [weeks, setWeeks] = useState(row?.weeks || 4)
  const [pattern, setPattern] = useState<Pattern>(row?.pattern || 'weekdays')
  const [weekdays, setWeekdays] = useState<number[]>(row?.weekdays?.length ? row.weekdays : [1, 3, 5])
  const [end, setEnd] = useState(row?.kind === 'progression' ? row.end : (() => { const d = parse(ymd(nextMon)); d.setDate(d.getDate() + 27); return ymd(d) })())
  const [notify, setNotify] = useNotifyDefault(row ? null : 'assignments', !row)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const items = kind === 'program' ? programs : progressions
  const itemName = items.find((x) => x.id === itemId)?.name || row?.name || ''
  const progEnd = endOf(start, weeks)
  const dates = kind === 'progression' ? datesFor(start, end, pattern, weekdays) : []
  const samePlayers = startPlayers.length === picked.size && startPlayers.every((id) => picked.has(id))
  const label = mode === 'group' ? groups.filter((g) => groupIds.has(g.id)).map((g) => g.name).join(' + ') : firstNames([...picked], players)
  const ready = !!itemId && (mode === 'group' ? groupIds.size > 0 : picked.size > 0) && (kind === 'program' || dates.length > 0)

  const save = async () => {
    if (!ready) return
    setBusy(true)
    setError(null)
    const sb = createClient()
    const keep = !!(mode !== 'group' && row && samePlayers)
    const pGroups = mode === 'group' ? [...groupIds] : []
    const pAthletes = mode !== 'group' && !keep ? [...picked] : []
    const pLabel = keep ? row!.label : label
    let res
    if (kind === 'program') {
      res = row
        ? await sb.rpc('update_program_assignment_v2', { p_assignment: row.id, p_groups: pGroups, p_athletes: pAthletes, p_label: pLabel, p_start: start, p_weeks: weeks, p_keep_group: keep })
        : await sb.rpc('assign_program_v2', { p_program: itemId, p_groups: pGroups, p_athletes: pAthletes, p_label: pLabel, p_start: start, p_weeks: weeks })
    } else {
      const args = { p_groups: pGroups, p_athletes: pAthletes, p_label: pLabel, p_pattern: pattern, p_weekdays: pattern === 'weekdays' ? weekdays : [], p_start: start, p_end: end, p_dates: dates }
      res = row
        ? await sb.rpc('update_progression_assignment_v2', { p_assignment: row.id, ...args, p_keep_group: keep })
        : await sb.rpc('assign_progression_v2', { p_progression: itemId, ...args })
    }
    if (res.error) {
      setBusy(false)
      return setError(res.error.message)
    }
    if (notify && !row?.paused) {
      const pGroup = pGroups.length === 1 ? pGroups[0] : null
      let recipients = pAthletes
      if (pGroups.length > 1) {
        const { data: gm } = await sb.from('group_members').select('athlete_id').in('group_id', pGroups)
        recipients = [...new Set(((gm as { athlete_id: string }[]) || []).map((m) => m.athlete_id))]
      } else if (keep && row?.groupId) recipients = members[row.groupId] || []
      await notifyPlayers({
        title: row ? `${itemName} updated` : itemName,
        body: kind === 'program' ? `${weeks} weeks · starts ${short(start)}` : `${patternText(pattern, weekdays)} · ${short(start)} – ${short(end)}`,
        url: '/',
        groupId: pGroup ?? undefined,
        recipientIds: pGroup ? undefined : recipients,
        kind: 'assignment',
      })
    }
    onClose(true)
  }

  const stop = async () => {
    if (!row || !window.confirm(`Stop "${row.name}" for ${row.label}? The assignment and all its days are deleted. Workouts players already logged stay in their history.`)) return
    setBusy(true)
    const { error: e } = await createClient().rpc(row.kind === 'program' ? 'stop_program_assignment' : 'stop_assignment', { p_assignment: row.id })
    if (e) {
      setBusy(false)
      return setError(e.message)
    }
    onClose(true)
  }

  // alumni are on their own list, never mixed in with the team
  const shownPlayers = players.filter((p) => !!p.is_alumni === (mode === 'alumni')).filter((p) => !findP || p.full_name.toLowerCase().includes(findP.toLowerCase()))

  return (
    <SheetFrame title={row ? row.name : kind === 'program' ? 'Assign a Program' : 'Assign a Progression'} subtitle={row ? row.paused ? 'Paused · players can’t see it' : 'Changes apply from today · logged days are kept' : undefined} onClose={() => onClose(false)}>
      <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
        <SectionLabel>What</SectionLabel>
        {row ? (
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-slate-900 flex-1">{row.name}</span>
            <button type="button" onClick={onEditItem} className="px-3 py-1.5 rounded-lg bg-blue-50 text-xs font-extrabold text-[#1746b8] flex items-center gap-1 cursor-pointer">
              <Pencil className="w-3 h-3" /> Edit Workout
            </button>
          </div>
        ) : (
          <select value={itemId} onChange={(e) => setItemId(Number(e.target.value))} className={inputClass}>
            <option value={0}>Pick a {kind}…</option>
            {items.map((x) => (
              <option key={x.id} value={x.id}>{x.name}{kind === 'program' && x.kind ? ` (${KIND_INFO[x.kind as ProgramKind].label})` : ''}</option>
            ))}
          </select>
        )}
        {row && <p className="text-[11px] font-semibold text-slate-500">{kind === 'program' ? `${row.freq} · Edit Workout changes the days, intent and drills` : 'Edit Workout changes the drills for every upcoming day'}</p>}
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
        <SectionLabel>Who</SectionLabel>
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100">
          {(['group', 'players', 'alumni'] as const).map((m) => (
            <button key={m} type="button" onClick={() => (setMode(m), m !== mode && setPicked(new Set()))} className={`py-2 rounded-lg text-xs font-extrabold cursor-pointer ${mode === m ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
              {m === 'group' ? 'Groups' : m === 'players' ? 'Pick Players' : 'Alumni'}
            </button>
          ))}
        </div>
        {mode === 'group' ? (
          <div className="flex flex-wrap gap-1.5">
            {pickable.map((g) => (
              <TagChip key={g.id} group={g} active={groupIds.has(g.id)} onClick={() => setGroupIds((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n })} />
            ))}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={findP} onChange={(e) => setFindP(e.target.value)} placeholder="Find players" className={`${inputClass} pl-9`} />
            </div>
            <div className="max-h-60 overflow-y-auto rounded-2xl border border-slate-200 p-1 grid grid-cols-1 sm:grid-cols-2">
              {shownPlayers.map((p) => (
                <label key={p.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={picked.has(p.id)}
                    onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n })}
                    className="w-4 h-4 accent-[#1746b8]"
                  />
                  <span className="text-sm font-semibold text-slate-800 truncate">{p.full_name}</span>
                </label>
              ))}
            </div>
            <p className="text-[11px] font-semibold text-slate-500">{picked.size} picked</p>
          </div>
        )}
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
        <SectionLabel>When</SectionLabel>
        {kind === 'program' ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-bold text-slate-500">
                Starts
                <input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} className={inputClass} />
              </label>
              <label className="text-[11px] font-bold text-slate-500">
                For
                <select value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} className={inputClass}>
                  {[...new Set([1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, weeks])].sort((a, b) => a - b).map((w) => (
                    <option key={w} value={w}>{w} week{w === 1 ? '' : 's'}</option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" />{short(start)} – {short(progEnd)}</p>
          </>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100">
              {([['daily', 'Every Day'], ['every_other', 'Every Other'], ['weekdays', 'Pick Days']] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setPattern(k)} className={`py-2 rounded-lg text-xs font-extrabold cursor-pointer ${pattern === k ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>{l}</button>
              ))}
            </div>
            {pattern === 'weekdays' && (
              <div className="grid grid-cols-7 gap-1">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))}
                    className={`py-2 rounded-lg text-[11px] font-extrabold cursor-pointer ${weekdays.includes(d) ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-500'}`}
                  >
                    {DOW[d]}
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-bold text-slate-500">
                Starts
                <input type="date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} className={inputClass} />
              </label>
              <label className="text-[11px] font-bold text-slate-500">
                Ends
                <input type="date" value={end} min={start} onChange={(e) => e.target.value && setEnd(e.target.value)} className={inputClass} />
              </label>
            </div>
            <p className="text-xs font-semibold text-slate-500">{dates.length} session{dates.length === 1 ? '' : 's'}</p>
          </>
        )}
      </section>

      {!row?.paused && <SendNotification checked={notify} onChange={setNotify} />}
      {error && <p className="text-xs font-bold text-red-600">{error}</p>}
      <button type="button" onClick={save} disabled={busy || !ready} className="w-full py-3 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold disabled:opacity-40 cursor-pointer">
        {busy ? 'Saving…' : row ? 'Save Changes' : label ? `Assign to ${label}` : 'Assign'}
      </button>
      {row && row.status === 'active' && row.end >= ymd(new Date()) && (
        <button type="button" onClick={stop} disabled={busy} className="w-full py-3 rounded-xl bg-red-50 text-red-700 text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
          <Square className="w-4 h-4" /> Delete Assignment
        </button>
      )}
    </SheetFrame>
  )
}
