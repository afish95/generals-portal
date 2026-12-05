'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Trash2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { localDate } from '@/lib/training'
import { notifyPlayers } from '@/lib/notify'
import TrainingTools from '@/components/training/TrainingTools'
import ToolRunnerSheet from '@/components/training/ToolRunnerSheet'
import { useCohorts } from './useCohorts'

type Sched = { workout_id: number; workout_date: string; script_id: number; title: string; notes: string | null; done: boolean }
const pretty = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00`)
  x.setDate(x.getDate() + n)
  return localDate(x)
}

/** Stats → Training → Tools (coaches): run any training tool live for a player, or schedule it on a day for them to do on their own */
export default function CoachTools() {
  const { players } = useCohorts()
  const [pid, setPid] = useState('')
  const [running, setRunning] = useState<{ scriptId: number; title: string } | null>(null)
  const [assigning, setAssigning] = useState<{ scriptId: number; title: string } | null>(null)
  const [key, setKey] = useState(0)
  const [sched, setSched] = useState<Sched[] | null>(null)
  const player = players.find((p) => p.id === pid)
  const first = player?.full_name.split(' ')[0] ?? ''
  // pitchers and two-ways first
  const sorted = [...players].sort((a, b) => Number(!['pitcher', 'two_way'].includes(a.position_group ?? '')) - Number(!['pitcher', 'two_way'].includes(b.position_group ?? '')) || a.full_name.localeCompare(b.full_name))

  const load = useCallback(() => {
    if (!pid) return setSched(null)
    createClient()
      .rpc('player_scheduled_tools', { p_athlete: pid })
      .then(({ data }) => setSched((data as Sched[]) || []))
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

      {pid && (
        <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Scheduled for {first}</div>
          {sched === null ? (
            <div className="h-10 rounded-xl bg-slate-50 animate-pulse" />
          ) : upcoming.length === 0 && recent.length === 0 ? (
            <p className="text-xs text-slate-500">Nothing scheduled. Tap Schedule on a tool below.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {[...upcoming, ...recent].map((s) => (
                <li key={s.workout_id} className="py-2 flex items-center gap-2.5">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${s.done ? 'bg-emerald-100 text-emerald-700' : s.workout_date < today ? 'bg-red-50 text-red-500' : 'bg-amber-100 text-amber-700'}`}>
                    {s.done ? <Check className="w-4 h-4" /> : s.workout_date < today ? <X className="w-4 h-4" /> : <span className="text-[10px] font-black">{new Date(`${s.workout_date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}</span>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 truncate">{s.title}</div>
                    <div className="text-[11px] font-semibold text-slate-500 truncate">
                      {pretty(s.workout_date)} · {s.done ? 'Done' : s.workout_date < today ? 'Missed' : s.workout_date === today ? 'Today' : 'Scheduled'}
                      {s.notes ? ` · ${s.notes}` : ''}
                    </div>
                  </div>
                  {!s.done && s.workout_date >= today && (
                    <button type="button" onClick={() => remove(s.workout_id)} aria-label="Remove" className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {pid && <TrainingTools key={pid} athleteId={pid} coach refreshKey={key} onStart={(scriptId, title) => setRunning({ scriptId, title: `${title} · ${player?.full_name ?? ''}` })} onAssign={(scriptId, title) => setAssigning({ scriptId, title })} />}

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

function AssignSheet({ name, title, onClose, onSave }: { name: string; title: string; onClose: () => void; onSave: (date: string, notes: string, notify: boolean) => Promise<string | null> }) {
  const today = localDate()
  const [date, setDate] = useState(addDays(today, 1))
  const [notes, setNotes] = useState('')
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const quick = [
    { label: 'Today', d: today },
    { label: 'Tomorrow', d: addDays(today, 1) },
    { label: new Date(`${addDays(today, 2)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }), d: addDays(today, 2) },
  ]
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Schedule for {name}</div>
            <div className="text-base font-black text-slate-900">{title}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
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
          disabled={busy || !date}
          onClick={async () => {
            setBusy(true)
            setErr(null)
            const e = await onSave(date, notes.trim(), notify)
            setBusy(false)
            if (e) setErr(e)
          }}
          className="w-full h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60"
        >
          {busy ? 'Saving…' : `Schedule for ${pretty(date)}`}
        </button>
      </div>
    </div>
  )
}
