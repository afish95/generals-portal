'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { lastUser } from '@/lib/offline'
import { prettyDate } from '@/lib/training'
import { ATTENDANCE, type AttendanceStatus } from '@/lib/wellness'
import type { ScheduleEvent } from '@/lib/schedule'

type P = { id: string; full_name: string; grad_year: number | null }

/** Staff coaches take player attendance for a practice (same records as Coach Office → Attendance → Practice). */
export default function PlayerAttendanceSheet({ e, onClose }: { e: ScheduleEvent; onClose: () => void }) {
  useBackClose(onClose)
  const [players, setPlayers] = useState<P[] | null>(null)
  const [marks, setMarks] = useState<Map<string, AttendanceStatus>>(new Map())
  const [error, setError] = useState<string | null>(null)
  const date = e.event_date

  useEffect(() => {
    const supabase = createClient()
    ;(async () => {
      const [{ data: ps }, { data: gm }, { data: att }] = await Promise.all([
        supabase.from('profiles').select('id, full_name, grad_year').eq('role', 'player').eq('is_active', true).eq('is_alumni', false).order('full_name'),
        e.group_ids?.length ? supabase.from('group_members').select('athlete_id').in('group_id', e.group_ids) : Promise.resolve({ data: null }),
        supabase.from('attendance').select('athlete_id, status').eq('attend_date', date),
      ])
      const on = gm ? new Set((gm as { athlete_id: string }[]).map((m) => m.athlete_id)) : null
      setPlayers(((ps as P[]) || []).filter((p) => !on || on.has(p.id)))
      setMarks(new Map(((att as { athlete_id: string; status: AttendanceStatus }[]) || []).map((a) => [a.athlete_id, a.status])))
    })()
  }, [date, e.group_ids])

  const set = async (id: string, status: AttendanceStatus) => {
    const supabase = createClient()
    const cur = marks.get(id)
    setError(null)
    if (cur === status) {
      setMarks((m) => {
        const n = new Map(m)
        n.delete(id)
        return n
      })
      const { error: err } = await supabase.from('attendance').delete().eq('attend_date', date).eq('athlete_id', id)
      if (err) setError('Couldn’t save. Try again.')
      return
    }
    setMarks((m) => new Map(m).set(id, status))
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { error: err } = await supabase
      .from('attendance')
      .upsert({ attend_date: date, athlete_id: id, status, recorded_by: user?.id ?? lastUser(), updated_at: new Date().toISOString() }, { onConflict: 'attend_date,athlete_id' })
    if (err) setError('Couldn’t save. Try again.')
  }

  const allPresent = async () => {
    for (const p of players || []) if (!marks.has(p.id)) await set(p.id, 'present')
  }
  const counts = ATTENDANCE.map((s) => ({ ...s, n: [...marks.values()].filter((v) => v === s.key).length }))

  return (
    <div className="gen-wipe-up fixed inset-0 z-50 bg-[#f3f5f9] overflow-y-auto" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="sticky top-0 z-10 bg-[#1746b8] text-white px-4 py-3 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200">Player Attendance</div>
          <div className="text-base font-black truncate">
            {e.title} · {prettyDate(date, { weekday: 'short', month: 'short', day: 'numeric' })}
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="gen-hit w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="max-w-xl mx-auto p-4 space-y-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
        <div className="flex items-center gap-2 flex-wrap">
          {counts.map((c) => (
            <span key={c.key} className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-extrabold text-slate-700 tabular-nums">
              {c.label} {c.n}
            </span>
          ))}
          <button type="button" onClick={allPresent} className="ml-auto px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer">
            Mark Rest Present
          </button>
        </div>
        {error && <p className="text-xs font-bold text-red-600">{error}</p>}
        {!players ? (
          <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />
        ) : (
          <ul className="space-y-2">
            {players.map((p) => (
              <li key={p.id} className="bg-white rounded-2xl border border-slate-200 p-3">
                <div className="text-sm font-extrabold text-slate-900">
                  {p.full_name} {p.grad_year && <span className="text-[11px] font-bold text-slate-400">’{String(p.grad_year).slice(2)}</span>}
                </div>
                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {ATTENDANCE.map((s) => (
                    <button key={s.key} type="button" onClick={() => set(p.id, s.key)} className={`py-2 rounded-xl text-[11px] font-extrabold cursor-pointer ${marks.get(p.id) === s.key ? s.on : 'bg-slate-100 text-slate-500'}`}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
