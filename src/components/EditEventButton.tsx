'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Pencil } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import CoachEdit from '@/components/CoachEdit'
import { EventSheet } from '@/components/office/ScheduleTab'
import { clearReadCache } from '@/lib/offline'
import type { Group } from '@/lib/training'
import type { ScheduleEvent } from '@/lib/schedule'

/** Fired after an event is saved or deleted from any screen, so every list showing events reloads. */
export const SCHEDULE_CHANGED = 'generals-schedule-changed'
/** Bumps whenever an event changes anywhere in the app (add it to a loader's effect deps). */
export function useScheduleVersion() {
  const [v, setV] = useState(0)
  useEffect(() => {
    const on = () => setV((n) => n + 1)
    window.addEventListener(SCHEDULE_CHANGED, on)
    return () => window.removeEventListener(SCHEDULE_CHANGED, on)
  }, [])
  return v
}

type Row = { key: string; first: ScheduleEvent; days: ScheduleEvent[] }

/**
 * Head coaches: "Edit Event" right where an event shows up. Opens the full event editor in place
 * (title, category, time, place, groups, game-day details, repeat; delete one day or the series).
 * Program Team Lifts (negative id) link to the lifting program. In Player View it falls back to the Coach Office link.
 */
export default function EditEventButton({ e, className = '', label }: { e: Pick<ScheduleEvent, 'id' | 'series_id'>; className?: string; label?: string }) {
  const { isCoach, viewAs } = useProfile()
  const [row, setRow] = useState<Row | null>(null)
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(false)
  if (e.id < 0) return <CoachEdit href="/office?tab=programs" label="Edit Lifting Program" className={className} />
  if (viewAs.active || !isCoach) return <CoachEdit href={`/office?tab=schedule&event=${e.id}`} label={label || 'Edit Event'} className={className} />
  if (viewAs.realProfile?.coach_access === 'staff') return null

  const open = async (ev: React.SyntheticEvent) => {
    ev.stopPropagation()
    ev.preventDefault()
    if (loading) return
    setLoading(true)
    const supabase = createClient()
    const { data: one } = await supabase.from('team_schedule').select('*').eq('id', e.id).maybeSingle()
    const first = one as ScheduleEvent | null
    if (!first) return setLoading(false)
    const [{ data: days }, { data: gs }] = await Promise.all([
      first.series_id ? supabase.from('team_schedule').select('*').eq('series_id', first.series_id).order('event_date') : Promise.resolve({ data: [first] }),
      supabase.from('team_groups').select('*').order('sort_order'),
    ])
    const list = ((days as ScheduleEvent[]) || [first])
    setGroups((gs as Group[]) || [])
    // the editor shows a series starting from its first day, like Coach Office → Schedule
    setRow({ key: first.series_id || String(first.id), first: list[0] || first, days: list })
    setLoading(false)
  }
  const done = () => {
    setRow(null)
    clearReadCache('team_schedule')
    window.dispatchEvent(new Event(SCHEDULE_CHANGED))
  }
  return (
    <>
      <button
        type="button"
        onClick={open}
        className={`gen-hit inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1746b8] cursor-pointer hover:underline ${className}`}
      >
        <Pencil className="w-3 h-3" /> {loading ? 'Opening…' : label || (e.series_id ? 'Edit Event · Repeat' : 'Edit Event')}
      </button>
      {/* portal: the editor is full screen, so it must not sit inside a dimmed or animated list row */}
      {row && createPortal(<EventSheet row={row} groups={groups} onClose={() => setRow(null)} onSaved={done} />, document.body)}
    </>
  )
}
