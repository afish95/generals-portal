'use client'

import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { DrillReveal } from '@/components/library/VideoEmbed'
import { exercisesFor } from '@/lib/exerciseCache'
import { MECH_SINCE, type MechResult } from '@/lib/mechanics'
import { focusOf } from '@/lib/mechPlan'
import { MECH_LINK, draftPlan, readScreen, stepUp, swapsFor, topTwo, type PlanDrill, type Screen } from '@/lib/movement'
import { createClient } from '@/lib/supabase'
import type { Exercise } from '@/lib/training'

export function useDrillInfo(plan: PlanDrill[]) {
  const [map, setMap] = useState<Map<number, Exercise>>(new Map())
  const ids = plan.map((p) => p.id).join()
  useEffect(() => {
    if (!ids) return
    let off = false
    exercisesFor(ids.split(',').map(Number)).then((l) => !off && setMap(new Map(l.map((e) => [e.id, e]))))
    return () => {
      off = true
    }
  }, [ids])
  return map
}

/** Coach: his drafted drills. Swap any of them, then approve. Nothing reaches the player before that. */
export default function PlanBox({ screen, prev, onChange }: { screen: Screen; /** his last approved plan, to see if he's ready for harder drills */ prev?: Screen; onChange: () => void }) {
  const list = readScreen(screen.results, screen.throws)
  const [plan, setPlan] = useState<PlanDrill[]>(() => (screen.status === 'approved' ? screen.plan : draftPlan(list)))
  /** days he did his last plan; null while it loads */
  const [days, setDays] = useState<number | null>(screen.status === 'approved' || !prev ? 0 : null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [mech, setMech] = useState<{ bucket: string | null; mph: number } | null>(null)
  const info = useDrillInfo(plan)
  const live = screen.status === 'approved'
  const changed = live && JSON.stringify(plan) !== JSON.stringify(screen.plan)

  useEffect(() => {
    let off = false
    createClient()
      .from('mechanics_checks')
      .select('metrics, extras')
      .eq('athlete_id', screen.athlete_id)
      .gte('created_at', MECH_SINCE)
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data }) => {
        const c = (data as unknown as Pick<MechResult, 'metrics' | 'extras'>[] | null)?.[0]
        if (off || !c) return
        const f = focusOf({ metrics: c.metrics || {}, extras: c.extras || {} } as MechResult)
        setMech({ bucket: f.bucket, mph: f.mph })
      })
    return () => {
      off = true
    }
  }, [screen.athlete_id])

  const waiting = days == null
  useEffect(() => {
    if (!waiting || !prev) return
    let off = false
    createClient()
      .from('movement_checks')
      .select('check_date')
      .eq('athlete_id', screen.athlete_id)
      .eq('screen_id', prev.id)
      .then(({ data }) => {
        if (off) return
        const n = new Set(((data as { check_date: string }[] | null) || []).map((c) => c.check_date)).size
        setPlan(draftPlan(readScreen(screen.results, screen.throws), stepUp(prev, n)))
        setDays(n)
      })
    return () => {
      off = true
    }
  }, [waiting, prev, screen])

  const write = async (row: Record<string, unknown>) => {
    setBusy(true)
    setErr('')
    const { data, error } = await createClient().from('movement_screens').update(row).eq('id', screen.id).select('id')
    setBusy(false)
    if (error || !(data as unknown[] | null)?.length) return setErr(error?.message || 'Not saved. Player View is read-only.')
    onChange()
  }
  const swap = (n: number) => {
    const [to] = swapsFor(plan[n], plan)
    if (to) setPlan(plan.map((p, i) => (i === n ? to : p)))
  }
  const match = mech?.bucket && topTwo(list).some((l) => MECH_LINK[l.key].includes(mech.bucket!))
  if (waiting) return <div className="h-48 rounded-3xl bg-white/60 animate-pulse" />
  if (!plan.length) return <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs text-sm font-extrabold">{list.some((l) => l.level === 'hurt') ? 'No drills drafted. Look at the pain first.' : 'No corrective drills needed.'}</section>
  return (
    <section className="bg-white rounded-3xl border-2 border-[#1746b8] p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-black">Corrective Drills</h2>
        <span className={`rounded-lg text-[11px] font-black px-2 py-1 ${live ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{live ? 'Approved' : 'Draft'}</span>
      </div>
      {match && (
        <p className="mt-2 rounded-2xl bg-blue-50 text-[#113694] text-[13px] font-bold p-3 leading-snug">
          Lines up with his Mechanics Check focus: {mech!.bucket}
          {mech!.mph > 0 ? `, ${mech!.mph.toFixed(1)} mph` : ''}. If mobility improves and the video doesn&apos;t, it&apos;s a skill, not a physical limitation.
        </p>
      )}
      {!live && prev && plan.some((p) => prev.plan.some((x) => x.limit === p.limit)) && (
        <p className="mt-2 rounded-2xl bg-amber-50 text-amber-800 text-[13px] font-bold p-3 leading-snug">
          Still limited. He did his last drills on {days} day{days === 1 ? '' : 's'}{plan.some((p) => p.step === 2) ? ', so these are harder.' : ', so they stay the same.'}
        </p>
      )}
      <ul className="divide-y divide-slate-100 mt-1">
        {plan.map((p, n) => (
          <li key={p.id} className="flex items-start gap-2 py-2.5">
            <div className="flex-1 min-w-0">
              <DrillReveal name={p.name} videoUrl={info.get(p.id)?.video_url} notes={info.get(p.id)?.notes} />
              <div className="text-xs font-bold text-slate-500">
                {p.dose}
                {p.step === 2 && <span className="text-[#1746b8]"> · harder</span>}
                {info.size > 0 && !info.get(p.id)?.video_url && <span className="text-amber-700"> · needs a video</span>}
              </div>
            </div>
            {swapsFor(p, plan).length > 0 && (
              <button type="button" onClick={() => swap(n)} className="shrink-0 h-9 px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-extrabold flex items-center gap-1 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" /> Swap
              </button>
            )}
          </li>
        ))}
      </ul>
      {err && <p role="alert" className="text-sm font-bold text-red-700 mb-2">{err}</p>}
      {(!live || changed) && (
        <button type="button" disabled={busy} onClick={() => write({ status: 'approved', plan, approved_at: new Date().toISOString() })} className="w-full min-h-12 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer disabled:opacity-50">
          {live ? 'Save Plan' : 'Approve Plan'}
        </button>
      )}
      {live && !changed && (
        <button type="button" disabled={busy} onClick={() => write({ status: 'draft', plan: [], approved_at: null })} className="w-full min-h-11 rounded-2xl bg-slate-100 text-slate-700 text-sm font-extrabold cursor-pointer disabled:opacity-50">
          Take Off His Day Plan
        </button>
      )}
      <p className="text-xs font-bold text-slate-500 text-center mt-2">Shows on throwing and lifting days</p>
    </section>
  )
}
