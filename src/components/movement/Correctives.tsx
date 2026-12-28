'use client'

import { useEffect, useState } from 'react'
import { Check, ChevronRight, PlayCircle } from 'lucide-react'
import { Grow } from '@/components/motion'
import VideoEmbed, { DrillReveal } from '@/components/library/VideoEmbed'
import { MovementScreen } from '@/components/parts'
import { buzz } from '@/components/points/PointBurst'
import { SCREEN_COLS, isStability, retestIn, type Screen } from '@/lib/movement'
import { createClient } from '@/lib/supabase'
import { videoThumb } from '@/lib/video'
import { useDrillInfo } from './PlanBox'

export type CorrectivesState = ReturnType<typeof useCorrectives>
/** His approved Movement Screen drills and today's checks. Loaded once by the Day Plan, shown wherever they go. */
export function useCorrectives({ athleteId, day, on, interactive, preview, refreshKey = 0 }: { athleteId: string; day: string; on: boolean; interactive: boolean; /** a coach looking in: taps show, nothing saves */ preview: boolean; refreshKey?: number }) {
  const [screen, setScreen] = useState<Screen | null>(null)
  const [any, setAny] = useState<boolean | null>(null)
  const [done, setDone] = useState<Set<number>>(new Set())
  const [err, setErr] = useState(false)
  useEffect(() => {
    if (!on) return
    let off = false
    const sb = createClient()
    Promise.all([
      sb.from('movement_screens').select(SCREEN_COLS).eq('athlete_id', athleteId).order('created_at', { ascending: false }).limit(12),
      sb.from('movement_checks').select('drill_id, screen_id').eq('athlete_id', athleteId).eq('check_date', day),
    ]).then(([s, c]) => {
      if (off || s.error) return
      const all = (s.data as unknown as Screen[]) || []
      const x = all.find((y) => y.status === 'approved') ?? null
      setAny(all.some((y) => !isStability(y)))
      setScreen(x)
      setDone(new Set(((c.data as { drill_id: number; screen_id: number }[]) || []).filter((k) => k.screen_id === x?.id).map((k) => k.drill_id)))
    })
    return () => {
      off = true
    }
  }, [athleteId, day, refreshKey, on])
  // the plan starts the day it's approved
  const started = !!screen && !(screen.approved_at && new Date(`${day}T23:59:59`).getTime() < Date.parse(screen.approved_at))
  const plan = started ? screen!.plan ?? [] : []
  const info = useDrillInfo(plan)

  const flip = async (id: number, to?: boolean) => {
    if (!interactive || !screen) return
    const was = done.has(id)
    if (to === was) return
    const set = (v: boolean) =>
      setDone((d) => {
        const n = new Set(d)
        if (v) n.add(id)
        else n.delete(id)
        return n
      })
    set(!was)
    setErr(false)
    if (!was) buzz()
    if (preview) return
    const t = createClient().from('movement_checks')
    const { error } = was
      ? await t.delete().eq('athlete_id', athleteId).eq('screen_id', screen.id).eq('check_date', day).eq('drill_id', id)
      : await t.insert({ athlete_id: athleteId, screen_id: screen.id, check_date: day, drill_id: id })
    if (error && (error as { code?: string }).code !== '23505') {
      set(was)
      setErr(true)
    }
  }
  return { screen, any, plan, done, info, err, flip, interactive, due: !!screen && plan.length > 0 && retestIn(screen.created_at) <= 0 }
}

/** Inside the throwing program, above Pre-Throw: same look as the drills under it */
export function CorrectivesInline({ c, athleteId, athleteName, onSaved }: { c: CorrectivesState; athleteId: string; athleteName: string; onSaved: () => void }) {
  const [screening, setScreening] = useState(false)
  if (c.any == null) return null
  const head = <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Correctives</div>
  // his last screen called for no drills
  if (c.screen && !c.screen.plan.length) return null
  if (!c.plan.length)
    return (
      <div className="space-y-1.5">
        {head}
        {c.any ? (
          <p className="text-xs font-bold text-slate-600">Your Movement Screen is in. Drills show here once Coach approves them.</p>
        ) : (
          <button type="button" disabled={!c.interactive} onClick={() => setScreening(true)} className="w-full min-h-11 px-3 rounded-xl bg-blue-50 text-[#113694] text-[13px] font-extrabold flex items-center justify-between gap-2 text-left cursor-pointer disabled:cursor-default">
            Do Your Movement Screen
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        )}
        {screening && <MovementScreen athleteId={athleteId} athleteName={athleteName} onClose={() => setScreening(false)} onSaved={onSaved} />}
      </div>
    )
  return (
    <div className="space-y-1.5">
      {head}
      <ul className="space-y-1.5">
        {c.plan.map((p, i) => {
          const on = c.done.has(p.id)
          return (
            <li key={p.id} className="flex items-start gap-2">
              <span className="w-7 h-6 rounded-md bg-amber-50 text-amber-700 text-[10px] font-extrabold flex items-center justify-center shrink-0">{String.fromCharCode(65 + i)}</span>
              <DrillReveal compact className="flex-1 min-w-0 pt-0.5" name={p.name} videoUrl={c.info.get(p.id)?.video_url} notes={c.info.get(p.id)?.notes} meta={p.dose} />
              <button type="button" role="checkbox" aria-checked={on} aria-label={`${p.name} done`} disabled={!c.interactive} onClick={() => c.flip(p.id)} className={`gen-hit shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center cursor-pointer disabled:cursor-default ${on ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 bg-white'}`}>
                {on && <Check className="w-3.5 h-3.5" strokeWidth={3.5} />}
              </button>
            </li>
          )
        })}
      </ul>
      {c.err && <p role="alert" className="text-xs font-bold text-red-700">Not saved. Check your signal and tap again.</p>}
      {c.due && <p className="text-xs font-extrabold text-amber-700">Retest due: Training &gt; Tools &gt; Movement Screen</p>}
    </div>
  )
}

/** On a day he only lifts: his drills above the Day Plan */
export default function Correctives({ c, before }: { c: CorrectivesState; /** null: nothing else that day (alumni) */ before: 'Throw' | 'Lift' | null }) {
  const { plan, done, info, err, flip, due, interactive } = c
  const [open, setOpen] = useState<number | null>(null)
  if (!plan.length) return null
  const n = plan.filter((p) => done.has(p.id)).length
  return (
    <section data-save-pulse className="bg-white rounded-3xl border-2 border-[#1746b8] p-4 mb-3 shadow-xs text-slate-900">
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">{before ? `Before You ${before} · ` : ''}{plan.length + 1} Min</div>
          <h2 className="text-lg font-black leading-tight">Your Correctives</h2>
        </div>
        <span className={`rounded-lg text-xs font-black px-2.5 py-1 ${n === plan.length ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-50 text-[#1746b8]'}`}>
          {n} of {plan.length}
        </span>
      </div>
      <ul className="divide-y divide-slate-100 mt-1">
        {plan.map((p) => {
          const url = info.get(p.id)?.video_url
          const img = videoThumb(url)?.img
          const on = done.has(p.id)
          return (
            <li key={p.id}>
              <div className="flex items-center gap-3 py-2.5">
                <button type="button" disabled={!url} onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id} className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer disabled:cursor-default">
                  <span className="relative w-[60px] h-11 shrink-0 rounded-xl overflow-hidden bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] bg-cover bg-center flex items-center justify-center" style={img ? { backgroundImage: `linear-gradient(#0b1c4d66,#0b1c4d66),url("${img}")` } : undefined}>
                    {url && <PlayCircle className="w-6 h-6 text-[#ffd447]" aria-label="Has video" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-black leading-tight">{p.name}</span>
                    <span className="block text-xs font-bold text-slate-500 mt-0.5">{p.dose}</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={`${p.name} done`}
                  disabled={!interactive}
                  onClick={() => flip(p.id)}
                  className={`gen-hit shrink-0 w-9 h-9 rounded-full border-[3px] flex items-center justify-center cursor-pointer disabled:cursor-default ${on ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 bg-white'}`}
                >
                  {on && <Check className="w-5 h-5" strokeWidth={3.5} />}
                </button>
              </div>
              {open === p.id && url && (
                <Grow>
                  <div className="pb-3">
                    <VideoEmbed url={url} title={p.name} />
                  </div>
                </Grow>
              )}
            </li>
          )
        })}
      </ul>
      {err && <p role="alert" className="text-xs font-bold text-red-700">Not saved. Check your signal and tap again.</p>}
      {due && <p className="text-xs font-extrabold text-amber-700 pt-2 border-t border-slate-100">Retest due: Training &gt; Tools &gt; Movement Screen</p>}
    </section>
  )
}
