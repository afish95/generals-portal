'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Dumbbell, Layers, Link2, PlayCircle, Search, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import type { PlanLink } from '@/lib/practicePlan'
import { DrillReveal } from '@/components/library/VideoEmbed'

type Opt = PlanLink & { sub?: string }
let cache: Promise<Opt[]> | null = null
/** Drills, progressions and workouts from the library (loaded once per page). */
function loadOptions(): Promise<Opt[]> {
  if (cache) return cache
  const sb = createClient()
  cache = Promise.all([
    sb.from('exercises').select('id, name, tags').neq('is_active', false).order('name'),
    sb.from('progressions').select('id, name').eq('is_active', true).order('name'),
    sb.from('workout_templates').select('id, name, kind').eq('is_active', true).order('name'),
  ]).then(([d, p, w]) => [
    ...((w.data as { id: number; name: string; kind: string }[]) || []).map((x) => ({ type: 'workout' as const, id: x.id, name: x.name, sub: 'Workout' })),
    ...((p.data as { id: number; name: string }[]) || []).map((x) => ({ type: 'progression' as const, id: x.id, name: x.name, sub: 'Progression' })),
    ...((d.data as { id: number; name: string; tags: string[] | null }[]) || []).map((x) => ({ type: 'drill' as const, id: x.id, name: x.name, sub: ['Drill', ...(x.tags || []).slice(0, 2)].join(' · ') })),
  ])
  cache.catch(() => (cache = null))
  return cache
}

const ICON = { drill: PlayCircle, progression: Layers, workout: Dumbbell }
const LABEL = { drill: 'Drill', progression: 'Progression', workout: 'Workout' }

/** Practice plan editor: attach drills, progressions or workouts to a block (search by name, same as the progression builder). */
export default function BlockLinks({ links, onChange }: { links: PlanLink[]; onChange: (l: PlanLink[]) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [opts, setOpts] = useState<Opt[] | null>(null)
  useEffect(() => {
    if (open && !opts) loadOptions().then(setOpts).catch(() => setOpts([]))
  }, [open, opts])
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!opts || t.length < 2) return []
    return opts.filter((o) => o.name.toLowerCase().includes(t) && !links.some((l) => l.type === o.type && l.id === o.id)).slice(0, 12)
  }, [opts, q, links])
  return (
    <div className="space-y-1.5">
      {links.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {links.map((l) => {
            const I = ICON[l.type]
            return (
              <span key={`${l.type}${l.id}`} className="inline-flex items-center gap-1 rounded-full bg-[#1746b8]/10 text-[#1746b8] pl-2 pr-1 py-1 text-[11px] font-extrabold">
                <I className="w-3.5 h-3.5" />
                {l.name}
                <button type="button" onClick={() => onChange(links.filter((x) => !(x.type === l.type && x.id === l.id)))} aria-label={`Remove ${l.name}`} className="gen-hit w-5 h-5 rounded-full hover:bg-[#1746b8]/15 flex items-center justify-center cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )
          })}
        </div>
      )}
      {open ? (
        <div className="rounded-xl border border-slate-200 p-2 space-y-1">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search drills, progressions, workouts…" className="flex-1 min-w-0 py-1.5 text-sm outline-none" />
            <button type="button" onClick={() => (setOpen(false), setQ(''))} className="text-xs font-extrabold text-slate-500 px-1 cursor-pointer">Done</button>
          </div>
          {opts === null && <div className="h-8 rounded-lg bg-slate-100 animate-pulse" />}
          {matches.map((o) => {
            const I = ICON[o.type]
            return (
              <button key={`${o.type}${o.id}`} type="button" onClick={() => (onChange([...links, { type: o.type, id: o.id, name: o.name }]), setQ(''))} className="w-full min-h-11 text-left px-2 rounded-lg hover:bg-slate-50 flex items-center gap-2 cursor-pointer">
                <I className="w-4 h-4 text-[#1746b8] shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-800 truncate">{o.name}</span>
                  <span className="block text-[10px] font-semibold text-slate-400 truncate">{o.sub}</span>
                </span>
              </button>
            )
          })}
          {opts && q.trim().length > 1 && matches.length === 0 && <p className="px-2 py-1 text-xs text-slate-400">No matches</p>}
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="min-h-9 px-2 text-xs font-extrabold text-[#1746b8] flex items-center gap-1.5 cursor-pointer">
          <Link2 className="w-4 h-4" /> Attach Drill, Progression or Workout
        </button>
      )}
    </div>
  )
}

/** Planned practice: each attached item; drills play their video, progressions and workouts open to their drills. */
export function BlockLinksView({ links }: { links: PlanLink[] }) {
  return (
    <div className="mt-1 space-y-1">
      {links.map((l) => (
        <LinkRow key={`${l.type}${l.id}`} link={l} />
      ))}
    </div>
  )
}

function LinkRow({ link }: { link: PlanLink }) {
  const [open, setOpen] = useState(false)
  const [drill, setDrill] = useState<{ name: string; video_url: string | null; notes: string | null } | null>(null)
  const [drills, setDrills] = useState<{ name: string; rx: string; video_url: string | null; notes: string | null }[] | null>(null)
  useEffect(() => {
    if (!open) return
    const sb = createClient()
    if (link.type === 'drill' && !drill) {
      sb.from('exercises').select('name, video_url, notes').eq('id', link.id).maybeSingle().then(({ data }) => setDrill((data as typeof drill) || { name: link.name, video_url: null, notes: null }))
    }
    if (link.type !== 'drill' && !drills) {
      const progIds =
        link.type === 'progression'
          ? Promise.resolve([link.id])
          : sb.from('workout_template_items').select('progression_id').eq('template_id', link.id).order('position').then(({ data }) => ((data as { progression_id: number }[]) || []).map((x) => x.progression_id))
      progIds.then(async (ids) => {
        if (!ids.length) return setDrills([])
        const { data } = await sb.from('progression_items').select('progression_id, position, block, label, sets, reps, seconds, exercise:exercises(name, video_url, notes)').in('progression_id', ids).order('position')
        const rows = (data as unknown as { progression_id: number; block: string | null; label: string | null; sets: string | null; reps: string | null; seconds: string | null; exercise: { name: string; video_url: string | null; notes: string | null } | null }[]) || []
        rows.sort((a, b) => ids.indexOf(a.progression_id) - ids.indexOf(b.progression_id))
        setDrills(rows.map((r) => ({ name: r.exercise?.name || r.label || 'Drill', rx: [r.sets && r.reps ? `${r.sets}×${r.reps}` : r.reps || r.sets, r.seconds && `${r.seconds}s`].filter(Boolean).join(' '), video_url: r.exercise?.video_url ?? null, notes: r.exercise?.notes ?? null })))
      })
    }
  }, [open, link, drill, drills])
  const I = ICON[link.type]
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full min-h-9 px-2 flex items-center gap-2 text-left cursor-pointer">
        <I className="w-4 h-4 text-[#1746b8] shrink-0" />
        <span className="flex-1 min-w-0 truncate text-[11px] font-extrabold text-slate-800">{link.name}</span>
        <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">{LABEL[link.type]}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-2 pb-2">
          {link.type === 'drill' ? (
            drill ? <DrillReveal compact name={drill.name} videoUrl={drill.video_url} notes={drill.notes} /> : <div className="h-6 rounded bg-slate-100 animate-pulse" />
          ) : drills === null ? (
            <div className="h-6 rounded bg-slate-100 animate-pulse" />
          ) : drills.length === 0 ? (
            <p className="text-[11px] text-slate-400">No drills yet</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {drills.map((d, i) => (
                <DrillReveal key={i} compact name={d.name} videoUrl={d.video_url} notes={d.notes} meta={d.rx || undefined} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
