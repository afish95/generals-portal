'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import type { Rsvp } from '@/lib/rsvp'

export type RsvpPerson = { id: string; name: string; status: Rsvp | null; by?: boolean }

/**
 * Head coaches (Fisher, Kabza) answer for someone else: Going / Can't Go / Clear per person.
 * Saves straight to `coach_rsvps`; the database stamps `set_by` and only lets full coaches do this.
 */
export default function RsvpEditList({
  kind,
  refId,
  people,
  labels = ['Going', 'Can’t Go'],
  onChange,
}: {
  kind: 'event' | 'workout'
  refId: number
  people: RsvpPerson[]
  labels?: [string, string]
  onChange: (id: string, status: Rsvp | null) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const save = async (p: RsvpPerson, status: Rsvp | null) => {
    if (p.status === status) return
    const prev = p.status
    onChange(p.id, status) // shows right away; flips back if the save fails
    setError(null)
    const supabase = createClient()
    const { error: err } = status
      ? await supabase
          .from('coach_rsvps')
          .upsert({ user_id: p.id, kind, ref_id: refId, status, updated_at: new Date().toISOString() }, { onConflict: 'user_id,kind,ref_id' })
      : await supabase.from('coach_rsvps').delete().eq('user_id', p.id).eq('kind', kind).eq('ref_id', refId)
    if (err) {
      onChange(p.id, prev)
      setError(`Couldn’t save ${p.name.split(' ')[0]}: ${err.message}`)
    }
  }
  const btn = (on: boolean, tone: string) =>
    `h-8 px-2.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${on ? tone : 'bg-white text-slate-500 border border-slate-200'}`
  return (
    <div className="space-y-1 pt-1">
      {people.map((p) => (
        <div key={p.id} className="flex items-center gap-1.5">
          <span className="flex-1 min-w-0 text-[11px] font-bold text-slate-700 truncate">
            {p.name}
            {p.by && p.status && <span className="ml-1 text-[9px] font-bold text-slate-400">· set by coach</span>}
          </span>
          <button type="button" onClick={() => save(p, 'present')} aria-pressed={p.status === 'present'} className={btn(p.status === 'present', 'bg-emerald-600 text-white')}>
            {labels[0]}
          </button>
          <button type="button" onClick={() => save(p, 'absent')} aria-pressed={p.status === 'absent'} className={btn(p.status === 'absent', 'bg-red-600 text-white')}>
            {labels[1]}
          </button>
          <button
            type="button"
            onClick={() => save(p, null)}
            disabled={!p.status}
            aria-label={`Clear ${p.name}’s answer`}
            className="gen-hit w-8 h-8 rounded-lg text-slate-400 flex items-center justify-center cursor-pointer disabled:opacity-30"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
      {error && <p className="text-[11px] font-bold text-red-600">{error}</p>}
    </div>
  )
}
