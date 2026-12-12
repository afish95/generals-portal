'use client'

import { useCallback, useEffect, useState } from 'react'
import { BellRing, Check, ChevronDown, ChevronRight, Trash2, X } from 'lucide-react'
import BullpenReportSheet from '@/components/bullpen/BullpenReportSheet'
import { createClient } from '@/lib/supabase'
import { localDate } from '@/lib/training'
import { notifyPlayers } from '@/lib/notify'
import TrainingTools from '@/components/training/TrainingTools'
import ToolRunnerSheet from '@/components/training/ToolRunnerSheet'
import { useCohorts } from './useCohorts'
import { useNotifyDefault } from '@/lib/notifyDefaults'
import { fmtScore, scoreColor } from '@/lib/bullpen'

type Sched = { workout_id: number; workout_date: string; script_id: number; title: string; notes: string | null; done: boolean }
type Pen = { total_pitches: number; strikes_count: number; intended_hits_count: number; batters_faced: number | null; aheads_count: number | null }
type ToolPlayer = Pen & { athlete_id: string; full_name: string; session_id: number | null }
const pct = (n: number, d: number | null | undefined) => (d ? Math.round((100 * n) / d) : 0)
/** Headline numbers for a finished bullpen: strike % + hit-zone % (or ahead % for at-bat games). */
const penLine = (s: Pen) =>
  s.batters_faced ? `${pct(s.aheads_count ?? 0, s.batters_faced)}% Ahead · ${s.total_pitches}P` : `${pct(s.strikes_count, s.total_pitches)}% K · ${pct(s.intended_hits_count, s.total_pitches)}% Zone · ${s.total_pitches}P`
const pretty = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00`)
  x.setDate(x.getDate() + n)
  return localDate(x)
}

/** Stats → Training → Tools (coaches): run any training tool live for a player, or schedule it on a day for them to do on their own */
export default function CoachTools({ initialPlayer = '' }: { initialPlayer?: string }) {
  const [mode, setMode] = useState<'player' | 'group'>('player')
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 p-1 rounded-2xl bg-white border border-slate-200 shadow-xs">
        {(['player', 'group'] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${mode === m ? 'bg-[#1746b8] text-white' : 'text-slate-500'}`}>
            {m === 'player' ? 'Player' : 'Group'}
          </button>
        ))}
      </div>
      {mode === 'player' ? <PlayerTools initial={initialPlayer} /> : <GroupTools />}
    </div>
  )
}

function PlayerTools({ initial = '' }: { initial?: string }) {
  const { players } = useCohorts()
  const [pid, setPid] = useState(initial)
  const [running, setRunning] = useState<{ scriptId: number; title: string } | null>(null)
  const [assigning, setAssigning] = useState<{ scriptId: number; title: string } | null>(null)
  const [key, setKey] = useState(0)
  const [sched, setSched] = useState<Sched[] | null>(null)
  const player = players.find((p) => p.id === pid)
  const first = player?.full_name.split(' ')[0] ?? ''
  // pitchers and two-ways first
  const sorted = [...players].sort((a, b) => Number(!['pitcher', 'two_way'].includes(a.position_group ?? '')) - Number(!['pitcher', 'two_way'].includes(b.position_group ?? '')) || a.full_name.localeCompare(b.full_name))

  const [pens, setPens] = useState<Map<string, Pen & { id: number }>>(new Map())
  const [report, setReport] = useState<number | null>(null)
  const load = useCallback(() => {
    if (!pid) return setSched(null)
    const sb = createClient()
    Promise.all([
      sb.rpc('player_scheduled_tools', { p_athlete: pid }),
      sb.from('bullpen_sessions').select('id, script_id, session_date, total_pitches, strikes_count, intended_hits_count, batters_faced, aheads_count').eq('player_id', pid).gte('session_date', addDays(localDate(), -15)).order('created_at', { ascending: false }),
    ]).then(([r, b]) => {
      const m = new Map<string, Pen & { id: number }>()
      for (const x of (b.data as (Pen & { id: number; script_id: number; session_date: string })[]) || []) if (!m.has(`${x.script_id}:${x.session_date}`)) m.set(`${x.script_id}:${x.session_date}`, x)
      setPens(m)
      setSched((r.data as Sched[]) || [])
    })
  }, [pid])
  useEffect(load, [load, key])

  const remove = async (id: number) => {
    await createClient().from('workouts').delete().eq('id', id)
    setKey((k) => k + 1)
  }
  const today = localDate()
  const upcoming = (sched || []).filter((s) => s.workout_date >= today)
  const recent = (sched || []).filter((s) => s.workout_date < today).reverse()

  return (
    <div className="space-y-3">
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs">
        <label htmlFor="tools-player" className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Player</label>
        <select id="tools-player" value={pid} onChange={(e) => setPid(e.target.value)} className="mt-1.5 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold bg-white">
          <option value="">Choose a player…</option>
          {sorted.map((p) => (
            <option key={p.id} value={p.id}>{p.full_name}</option>
          ))}
        </select>
        {!pid && <p className="text-xs text-slate-500 mt-1.5">Live sessions save to the player’s profile. Scheduled tools show in their Day Plan and check off when they finish.</p>}
      </section>

      {!pid && <TeamRecentSessions onPlayer={setPid} />}

      {pid && (
        <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Scheduled for {first}</div>
          {sched === null ? (
            <div className="h-10 rounded-xl bg-slate-50 animate-pulse" />
          ) : upcoming.length === 0 && recent.length === 0 ? (
            <p className="text-xs text-slate-500">Nothing scheduled. Tap Schedule on a tool below.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {[...upcoming, ...recent].map((s) => {
                const pen = s.done ? pens.get(`${s.script_id}:${s.workout_date}`) : undefined
                return (
                <li key={s.workout_id} className="py-2 flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${s.done ? 'bg-emerald-100 text-emerald-700' : s.workout_date < today ? 'bg-red-50 text-red-500' : 'bg-amber-100 text-amber-700'}`}>
                    {s.done ? <Check className="w-4 h-4" /> : s.workout_date < today ? <X className="w-4 h-4" /> : <span className="text-[10px] font-black">{new Date(`${s.workout_date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}</span>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 truncate">{s.title}</div>
                    <div className="text-[11px] font-semibold text-slate-500 truncate">
                      {pretty(s.workout_date)} · {pen ? penLine(pen) : s.done ? 'Done' : s.workout_date < today ? 'Missed' : s.workout_date === today ? 'Today' : 'Scheduled'}
                      {s.notes ? ` · ${s.notes}` : ''}
                    </div>
                  </div>
                  {pen && (
                    <button type="button" onClick={() => setReport(pen.id)} className="cursor-pointer shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold flex items-center gap-0.5">
                      Report <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {!s.done && s.workout_date >= today && (
                    <button type="button" onClick={() => remove(s.workout_id)} aria-label="Remove" className="gen-hit w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {pid && <TeamRecentSessions key={`rs${pid}${key}`} playerId={pid} />}
      {pid && <TrainingTools key={pid} athleteId={pid} coach refreshKey={key} onStart={(scriptId, title) => setRunning({ scriptId, title: `${title} · ${player?.full_name ?? ''}` })} onAssign={(scriptId, title) => setAssigning({ scriptId, title })} />}

      {report != null && <BullpenReportSheet sessionId={report} onClose={() => setReport(null)} />}
      {running && pid && <ToolRunnerSheet playerId={pid} scriptId={running.scriptId} title={running.title} onClose={() => setRunning(null)} onSaved={() => setKey((k) => k + 1)} />}
      {assigning && player && (
        <AssignSheet
          name={player.full_name}
          title={assigning.title}
          onClose={() => setAssigning(null)}
          onSave={async (date, notes, notify) => {
            const { error } = await createClient().rpc('assign_training_tool', { p_athlete: player.id, p_script: assigning.scriptId, p_date: date, p_notes: notes || null })
            if (error) return error.message
            if (notify) await notifyPlayers({ title: assigning.title, body: `${pretty(date)}${notes ? ` · ${notes}` : ''}`, url: '/training', recipientIds: [player.id], kind: 'workout' }).catch(() => null)
            setAssigning(null)
            setKey((k) => k + 1)
            return null
          }}
        />
      )}
    </div>
  )
}

function AssignSheet({ name, title, onClose, onSave, groups }: { name: string; title: string; onClose: () => void; onSave: (date: string, notes: string, notify: boolean, groupIds: number[]) => Promise<string | null>; /** Group mode: pick one or more groups */ groups?: Grp[] }) {
  const [picked, setPicked] = useState<number[]>([])
  const today = localDate()
  const [date, setDate] = useState(addDays(today, 1))
  const [notes, setNotes] = useState('')
  const [notify, setNotify] = useNotifyDefault('tools', true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const quick = [
    { label: 'Today', d: today },
    { label: 'Tomorrow', d: addDays(today, 1) },
    { label: new Date(`${addDays(today, 2)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }), d: addDays(today, 2) },
  ]
  return (
    <div className="gen-dim-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div className="gen-wipe-up w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{name ? `Schedule for ${name}` : 'Schedule for a Group'}</div>
            <div className="text-base font-black text-slate-900">{title}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="gen-hit w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        {groups && (
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Groups</div>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {groups.map((g) => {
                const on = picked.includes(g.id)
                return (
                  <button key={g.id} type="button" onClick={() => setPicked(on ? picked.filter((x) => x !== g.id) : [...picked, g.id])} className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                    {g.name} <span className={on ? 'text-blue-200' : 'text-slate-400'}>{g.n}</span>
                  </button>
                )
              })}
            </div>
            {picked.length > 0 && <p className="text-[11px] font-semibold text-slate-500 mt-1">{picked.length === 1 ? 'Follows the group: players added later get it too.' : `${new Set(groups.filter((g) => picked.includes(g.id)).flatMap((g) => g.ids)).size} players, each gets it once.`}</p>}
          </div>
        )}
        <div className="flex gap-1.5">
          {quick.map((q) => (
            <button key={q.d} type="button" onClick={() => setDate(q.d)} className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${date === q.d ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>{q.label}</button>
          ))}
        </div>
        <label className="block">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Day</span>
          <input type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold gen-field" />
        </label>
        <label className="block">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Note (optional)</span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="FB only, 25 pitches" className="mt-1 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm gen-field" />
        </label>
        <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Send Notification
        </label>
        {err && <p className="text-xs font-bold text-red-600">{err}</p>}
        <button
          type="button"
          disabled={busy || !date || (!!groups && !picked.length)}
          onClick={async () => {
            setBusy(true)
            setErr(null)
            if (groups && !picked.length) return setErr('Pick a group')
            const e = await onSave(date, notes.trim(), notify, picked)
            setBusy(false)
            if (e) setErr(e)
          }}
          className="w-full h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60"
        >
          {busy ? 'Saving…' : `Schedule for ${pretty(date)}${groups && picked.length ? ` · ${new Set(groups.filter((g) => picked.includes(g.id)).flatMap((g) => g.ids)).size} players` : ''}`}
        </button>
      </div>
    </div>
  )
}

type Grp = { id: number; name: string; category: string; n: number; ids: string[] }
type TeamSched = { workout_id: number; workout_date: string; title: string; notes: string | null; group_name: string; group_category: string; players: number; done: number }
type Script = { id: number; title: string; category: string; pitch_count: number; description: string | null }
const GROUP_CATS = ['Team', 'Position', 'Trip', 'Status', 'Custom']
/** Workout groups made for one-off picks are named "<tool> · <who> · <time>": show just who */
const who = (r: TeamSched) => (r.group_category === 'Workout' ? r.group_name.split(' · ')[1] ?? r.group_name : r.group_name)

/** Group mode: schedule a tool for one or more groups, and see everything scheduled with done counts */
function GroupTools() {
  const [groups, setGroups] = useState<Grp[] | null>(null)
  const [scripts, setScripts] = useState<Script[]>([])
  const [rows, setRows] = useState<TeamSched[] | null>(null)
  const [assigning, setAssigning] = useState<Script | null>(null)
  const [key, setKey] = useState(0)
  const [open, setOpen] = useState<number | null>(null)
  useEffect(() => {
    const sb = createClient()
    Promise.all([
      sb.from('team_groups').select('id, name, category, sort_order').in('category', GROUP_CATS).order('sort_order'),
      sb.from('group_members').select('group_id, athlete_id'),
      sb.from('profiles').select('id').eq('role', 'player').eq('is_active', true),
      sb.from('bullpen_scripts').select('id, title, category, pitch_count, description').eq('is_active', true).order('sort_order'),
    ]).then(([g, m, p, sc]) => {
      const active = new Set(((p.data as { id: string }[]) || []).map((x) => x.id))
      const mem = ((m.data as { group_id: number; athlete_id: string }[]) || []).filter((x) => active.has(x.athlete_id))
      setGroups(
        ((g.data as { id: number; name: string; category: string }[]) || [])
          .map((x) => {
            const ids = mem.filter((y) => y.group_id === x.id).map((y) => y.athlete_id)
            return { ...x, ids, n: ids.length }
          })
          .filter((x) => x.n > 0)
      )
      setScripts((sc.data as Script[]) || [])
    })
  }, [])
  useEffect(() => {
    createClient()
      .rpc('scheduled_tools')
      .then(({ data }) => setRows((data as TeamSched[]) || []))
  }, [key])
  const today = localDate()
  const upcoming = (rows || []).filter((r) => r.workout_date >= today)
  const recent = (rows || []).filter((r) => r.workout_date < today).reverse()
  const remove = async (id: number) => {
    await createClient().from('workouts').delete().eq('id', id)
    setKey((k) => k + 1)
  }
  return (
    <div className="space-y-3">
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Schedule a Tool</div>
        <ul className="space-y-2">
          {scripts.map((t) => (
            <li key={t.id} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">{t.category} · {t.pitch_count} pitches</div>
                <div className="text-sm font-extrabold text-slate-900">{t.title}</div>
              </div>
              <button type="button" disabled={!groups} onClick={() => setAssigning(t)} className="shrink-0 px-3 py-2 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60">Schedule</button>
            </li>
          ))}
        </ul>
      </section>
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Scheduled Tools</div>
        {rows === null ? (
          <div className="h-10 rounded-xl bg-slate-50 animate-pulse" />
        ) : !upcoming.length && !recent.length ? (
          <p className="text-xs text-slate-500">Nothing scheduled in the last two weeks or coming up.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {[...upcoming, ...recent].map((r) => {
              const past = r.workout_date < today
              const all = r.players > 0 && r.done >= r.players
              return (
                <li key={r.workout_id} className="py-2">
                  <div className="flex items-center gap-2.5">
                  <button type="button" onClick={() => setOpen(open === r.workout_id ? null : r.workout_id)} className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer">
                  <div className={`w-9 h-9 rounded-xl flex flex-col items-center justify-center shrink-0 leading-none ${all ? 'bg-emerald-100 text-emerald-700' : past ? 'bg-slate-100 text-slate-500' : 'bg-amber-100 text-amber-700'}`}>
                    <span className="text-[9px] font-extrabold uppercase">{new Date(`${r.workout_date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}</span>
                    <span className="text-xs font-black">{Number(r.workout_date.slice(8))}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 truncate">{r.title}</div>
                    <div className="text-[11px] font-semibold text-slate-500 truncate">{who(r)}{r.notes ? ` · ${r.notes}` : ''}</div>
                  </div>
                  <div className={`shrink-0 text-right text-xs font-black tabular-nums ${all ? 'text-emerald-600' : 'text-slate-700'}`}>
                    {r.done}/{r.players}
                    <div className="text-[9px] font-bold text-slate-400">Done</div>
                  </div>
                  <ChevronDown className={`w-4 h-4 shrink-0 text-slate-300 transition-transform ${open === r.workout_id ? 'rotate-180' : ''}`} />
                  </button>
                  {!past && r.done === 0 && (
                    <button type="button" onClick={() => remove(r.workout_id)} aria-label="Remove" className="gen-hit w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  </div>
                  {open === r.workout_id && <ToolPlayers workoutId={r.workout_id} title={r.title} canNudge={r.workout_date === today} />}
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <TeamRecentSessions />
      {assigning && groups && (
        <AssignSheet
          name=""
          title={assigning.title}
          groups={groups}
          onClose={() => setAssigning(null)}
          onSave={async (date, notes, notify, groupIds) => {
            const { error } = await createClient().rpc('assign_training_tool_groups', { p_groups: groupIds, p_script: assigning.id, p_date: date, p_notes: notes || null })
            if (error) return error.message
            if (notify) {
              const ids = [...new Set(groups.filter((g) => groupIds.includes(g.id)).flatMap((g) => g.ids))]
              await notifyPlayers({ title: assigning.title, body: `${pretty(date)}${notes ? ` · ${notes}` : ''}`, url: '/training', recipientIds: ids, kind: 'workout' }).catch(() => null)
            }
            setAssigning(null)
            setKey((k) => k + 1)
            return null
          }}
        />
      )}
    </div>
  )
}

/** Who has / hasn't finished a scheduled tool. Done players open their bullpen report; Not Yet can be nudged. */
function ToolPlayers({ workoutId, title, canNudge }: { workoutId: number; title: string; canNudge: boolean }) {
  const [list, setList] = useState<ToolPlayer[] | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [report, setReport] = useState<number | null>(null)
  useEffect(() => {
    createClient()
      .rpc('scheduled_tool_players', { p_workout: workoutId })
      .then(({ data }) => setList((data as ToolPlayer[]) || []))
  }, [workoutId])
  if (!list) return <div className="mt-2 h-16 rounded-xl bg-slate-50 animate-pulse" />
  const done = list.filter((p) => p.session_id != null)
  const notYet = list.filter((p) => p.session_id == null)
  const nudge = async () => {
    if (!window.confirm(`Remind ${notYet.length} player${notYet.length === 1 ? '' : 's'} to finish ${title}?`)) return
    const res = await notifyPlayers({ title, body: 'Still on your plan for today. Knock it out!', url: '/', recipientIds: notYet.map((p) => p.athlete_id) })
    setSent(res.ok ? `Reminder sent to ${notYet.length}` : res.error || 'Could not send')
  }
  return (
    <div className="mt-2 ml-11 space-y-2.5">
      {report != null && <BullpenReportSheet sessionId={report} onClose={() => setReport(null)} />}
      <div>
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Done · {done.length}</div>
        {done.length === 0 ? (
          <p className="text-xs text-slate-500">Nobody yet.</p>
        ) : (
          <ul className="space-y-1">
            {done.map((p) => (
              <li key={p.athlete_id}>
                <button type="button" onClick={() => setReport(p.session_id!)} className="w-full text-left cursor-pointer flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="flex-1 min-w-0 truncate text-xs font-extrabold text-slate-900">{p.full_name}</span>
                  <span className="text-[11px] font-bold text-emerald-700 tabular-nums">{penLine(p)}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-emerald-600" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {notYet.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="flex-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Not Yet · {notYet.length}</div>
            {canNudge && !sent && (
              <button type="button" onClick={nudge} className="px-2 py-0.5 rounded-lg bg-[#1746b8] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer">
                <BellRing className="w-3 h-3" /> Nudge
              </button>
            )}
            {sent && <span className="text-[11px] font-bold text-emerald-700">{sent}</span>}
          </div>
          <div className="flex flex-wrap gap-1">
            {notYet.map((p) => (
              <span key={p.athlete_id} className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-slate-700">{p.full_name}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

type TeamSess = { id: number; player_id: string; script_id: number | null; session_title: string | null; session_date: string; created_at: string; total_pitches: number; strikes_count: number; batters_faced: number | null; aheads_count: number | null; avg_miss: number | null; bullpen_score: number | null }

/** Every player's latest training-tool sessions, newest first; tap for the full report. */
function TeamRecentSessions({ onPlayer, playerId }: { onPlayer?: (id: string) => void; playerId?: string }) {
  const [rows, setRows] = useState<(TeamSess & { name: string })[] | null>(null)
  const [n, setN] = useState(15)
  const [report, setReport] = useState<number | null>(null)
  useEffect(() => {
    const sb = createClient()
    let q = sb.from('bullpen_sessions')
      .select('id, player_id, script_id, session_title, session_date, created_at, total_pitches, strikes_count, batters_faced, aheads_count, avg_miss, bullpen_score')
      .order('created_at', { ascending: false })
      .limit(100)
    if (playerId) q = q.eq('player_id', playerId)
    q.then(async ({ data }) => {
        const list = (data as TeamSess[]) || []
        const ids = [...new Set(list.map((x) => x.player_id))]
        const { data: ps } = ids.length ? await sb.from('profiles').select('id, full_name').in('id', ids) : { data: [] }
        const names = new Map(((ps as { id: string; full_name: string }[]) || []).map((p) => [p.id, p.full_name]))
        setRows(list.filter((x) => names.has(x.player_id)).map((x) => ({ ...x, name: names.get(x.player_id)! })))
      })
  }, [playerId])
  if (playerId && rows && rows.length === 0) return null
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs">
      {report != null && <BullpenReportSheet sessionId={report} onClose={() => setReport(null)} />}
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">{playerId ? 'Recent Sessions' : 'Recent Sessions · Team'}</div>
      {rows === null ? (
        <div className="h-16 rounded-xl bg-slate-50 animate-pulse" />
      ) : rows.length === 0 ? (
        <p className="text-xs text-slate-500">No sessions yet.</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {rows.slice(0, n).map((s) => {
              const score = s.bullpen_score == null ? null : Number(s.bullpen_score)
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => setReport(s.id)} className="w-full flex items-center gap-3 py-2.5 text-left cursor-pointer">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 truncate">{playerId ? s.session_title || 'Bullpen' : s.name}</div>
                      <div className="text-[11px] font-semibold text-slate-500 truncate tabular-nums">
                        {pretty(s.session_date)}{playerId ? '' : ` · ${s.session_title || 'Bullpen'}`} · {s.total_pitches}P ·{' '}
                        {s.batters_faced ? `${pct(s.aheads_count ?? 0, s.batters_faced)}% Ahead` : `${pct(s.strikes_count, s.total_pitches)}% K${s.avg_miss != null ? ` · ${Number(s.avg_miss).toFixed(1)}″ miss` : ''}`}
                      </div>
                    </div>
                    {score != null && <span className={`text-lg font-black tabular-nums ${scoreColor(score)}`}>{fmtScore(score)}</span>}
                    <ChevronRight className="w-4 h-4 text-slate-300" />
                  </button>
                </li>
              )
            })}
          </ul>
          {rows.length > n && (
            <button type="button" onClick={() => setN(n + 20)} className="w-full mt-1 py-2 rounded-xl bg-slate-50 text-xs font-extrabold text-[#1746b8] cursor-pointer">Show More</button>
          )}
          {onPlayer && <p className="text-[10px] text-slate-400 mt-1.5">Pick a player above to run or schedule a tool for him.</p>}
        </>
      )}
    </section>
  )
}
