'use client'

import { useEffect, useState } from 'react'
import { Bell, ChevronDown } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { notifyPlayers } from '@/lib/notify'
import { prettyDate } from '@/lib/training'
import { Grow } from '@/components/motion'
import { PlayerName } from '@/components/player/PlayerCardHost'
import type { ScheduleEvent } from '@/lib/schedule'
import type { Rsvp } from '@/lib/rsvp'

type P = { id: string; full_name: string; grad_year: number | null }
export type RollCall = { going: P[]; out: P[]; none: P[] }

/** Who's invited to an event: whole-program events = every active player with a login (not alumni); group events = players in those groups. */
export async function loadRollCall(e: Pick<ScheduleEvent, 'id' | 'group_ids'>): Promise<RollCall> {
  const supabase = createClient()
  const groups = e.group_ids?.length ? e.group_ids : null
  const [{ data: pl }, { data: gm }, { data: rv }] = await Promise.all([
    supabase.from('profiles').select('id, full_name, grad_year, is_alumni').eq('role', 'player').eq('is_active', true).eq('has_login', true).order('full_name'),
    groups ? supabase.from('group_members').select('athlete_id').in('group_id', groups) : Promise.resolve({ data: null }),
    supabase.from('coach_rsvps').select('user_id, status').eq('kind', 'event').eq('ref_id', e.id),
  ])
  const inGroup = groups ? new Set(((gm as { athlete_id: string }[]) || []).map((m) => m.athlete_id)) : null
  const st = new Map(((rv as { user_id: string; status: Rsvp }[]) || []).map((r) => [r.user_id, r.status]))
  const invited = ((pl as (P & { is_alumni?: boolean })[]) || []).filter((p) => !p.is_alumni && (!inGroup || inGroup.has(p.id) || st.has(p.id)))
  return {
    going: invited.filter((p) => st.get(p.id) === 'present'),
    out: invited.filter((p) => st.get(p.id) === 'absent'),
    none: invited.filter((p) => !st.has(p.id)),
  }
}

/** For coaches: players' RSVPs for one event (Going / Can't Go / No Reply) with names and a Nudge for No Reply. */
export default function PlayerRollCall({ e, startOpen = false }: { e: ScheduleEvent; startOpen?: boolean }) {
  const [rc, setRc] = useState<RollCall | null>(null)
  const [open, setOpen] = useState(startOpen)
  const [nudged, setNudged] = useState<string | null>(null)
  useEffect(() => {
    let off = false
    loadRollCall(e).then((r) => !off && setRc(r))
    return () => {
      off = true
    }
  }, [e.id, e.group_ids])
  if (!rc) return <div className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-400">Loading RSVPs…</div>
  const total = rc.going.length + rc.out.length + rc.none.length
  if (!total) return null
  const future = e.event_date >= new Date().toISOString().slice(0, 10)
  const nudge = async () => {
    const res = await notifyPlayers({
      title: `RSVP: ${e.title}`,
      body: `${prettyDate(e.event_date, { weekday: 'short', month: 'short', day: 'numeric' })}${e.start_time ? ` · ${e.start_time}` : ''}. Tap to say if you’re going.`,
      url: '/calendar',
      recipientIds: rc.none.map((p) => p.id),
    })
    setNudged(res.ok ? `Reminded ${rc.none.length}` : 'Couldn’t send')
  }
  const rows: [string, string, P[]][] = [
    ['Going', 'text-emerald-700', rc.going],
    ['Can’t Go', 'text-red-600', rc.out],
    ['No Reply', 'text-slate-400', rc.none],
  ]
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 space-y-1">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Players</span>
          <span className="text-[11px] font-extrabold text-emerald-700">{rc.going.length} Going</span>
          <span className="text-[11px] font-extrabold text-red-600">{rc.out.length} Out</span>
          <span className="text-[11px] font-extrabold text-slate-400">{rc.none.length} No Reply</span>
          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {future && rc.none.length > 0 && (
          <button type="button" onClick={nudge} disabled={!!nudged} className="gen-hit text-[10px] font-extrabold text-[#1746b8] flex items-center gap-0.5 cursor-pointer disabled:text-slate-400">
            <Bell className="w-3 h-3" /> {nudged || 'Nudge'}
          </button>
        )}
      </div>
      {/* response bar */}
      <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden flex">
        <div className="bg-emerald-500" style={{ width: `${(100 * rc.going.length) / total}%` }} />
        <div className="bg-red-500" style={{ width: `${(100 * rc.out.length) / total}%` }} />
      </div>
      {open && (
        <Grow>
          <div className="space-y-1 pt-1">
            {rows.map(([label, cls, list]) =>
              list.length ? (
                <div key={label} className="text-[11px] font-bold text-slate-600 leading-relaxed">
                  <span className={`font-extrabold ${cls}`}>
                    {label} {list.length}:
                  </span>{' '}
                  {list.map((p, i) => (
                    <span key={p.id}>
                      {i > 0 && ', '}
                      <PlayerName id={p.id} name={p.full_name} />
                    </span>
                  ))}
                </div>
              ) : null
            )}
          </div>
        </Grow>
      )}
    </div>
  )
}
