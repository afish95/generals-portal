'use client'

import { Check, X } from 'lucide-react'
import { useProfile } from '@/components/shell/AppShell'
import { Morph } from '@/components/motion'
import { rsvpable, useMyRsvps, type Rsvp } from '@/lib/rsvp'
import type { ScheduleEvent } from '@/lib/schedule'

/** "Are you going?" Going / Can't Go for a future game, practice or program event. Players and coaches; not parents, alumni or previews. */
export default function RsvpButtons({ e, compact }: { e: ScheduleEvent; compact?: boolean }) {
  const { profile, isParent, viewAs } = useProfile()
  const canAnswer = rsvpable(e) && !isParent && !viewAs.active && !profile.is_alumni && profile.role !== 'parent'
  const { get, set } = useMyRsvps(canAnswer ? profile.id : null)
  if (!canAnswer) return null
  const v = get(e.id)
  const btn = (s: Rsvp) => {
    const on = v === s
    const tone = s === 'present' ? (on ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-emerald-700 border-emerald-200') : on ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-600 border-red-200'
    return (
      <button
        type="button"
        onClick={(ev) => {
          ev.stopPropagation()
          set(e.id, s)
        }}
        aria-pressed={on}
        className={`flex-1 ${compact ? 'min-h-9' : 'min-h-11'} rounded-xl border-2 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer ${tone}`}
      >
        <Morph state={`${s}-${on}`}>{s === 'present' ? <Check className="w-4 h-4" strokeWidth={3} /> : <X className="w-4 h-4" strokeWidth={3} />}</Morph>
        {s === 'present' ? 'Going' : 'Can’t Go'}
      </button>
    )
  }
  return (
    <div className="space-y-1">
      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">{v ? 'Your RSVP' : 'Are You Going?'}</div>
      <div className="flex gap-2">
        {btn('present')}
        {btn('absent')}
      </div>
    </div>
  )
}
