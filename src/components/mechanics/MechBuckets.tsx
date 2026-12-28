'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { BUCKETS, MECH_SINCE, type MechResult } from '@/lib/mechanics'
import { DRILL_CARDS, buildPlan, focusOf, planDrills } from '@/lib/mechPlan'

type Row = { athlete_id: string; created_at: string; bucket: string | null; ceiling_mph: number | null; drills: { name: string }[] }
const DOT: Record<string, string> = { Posture: 'bg-[#1746b8]', 'Arm Action': 'bg-emerald-500', CoG: 'bg-violet-500', Block: 'bg-amber-500' }

/** Coach Office → Player Plans: everyone's latest Mechanics Check bucket. Tap a player to review the suggested (draft) plan. */
export default function MechBuckets({ names, onOpen }: { names: Map<string, string>; onOpen: (athleteId: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  useEffect(() => {
    let off = false
    createClient()
      .from('mechanics_checks')
      .select('athlete_id, created_at, metrics, extras')
      .gte('created_at', MECH_SINCE)
      .order('created_at', { ascending: false })
      .limit(500)
      .then(({ data }) => !off && setRows(
          // worked out from the numbers, not what was saved, so it always matches the report
          ((data as unknown as (Pick<MechResult, 'metrics' | 'extras'> & { athlete_id: string; created_at: string })[]) || []).map((c) => {
            const r = { metrics: c.metrics || {}, extras: c.extras || {} } as MechResult
            const f = focusOf(r)
            return { athlete_id: c.athlete_id, created_at: c.created_at, bucket: f.bucket, ceiling_mph: f.mph, drills: planDrills(buildPlan(r)).map((k) => ({ name: DRILL_CARDS[k].name })) }
          })
        ))
    return () => {
      off = true
    }
  }, [])
  const latest = useMemo(() => {
    const m = new Map<string, Row>()
    ;(rows || []).forEach((r) => !m.has(r.athlete_id) && names.has(r.athlete_id) && m.set(r.athlete_id, r))
    return [...m.values()]
  }, [rows, names])
  if (!rows || !latest.length) return null
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3">
      <div className="flex items-baseline justify-between">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Mechanics Buckets</div>
        <div className="text-[11px] font-bold text-slate-500">{latest.length} checked · tap to review the suggested plan</div>
      </div>
      <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 xl:grid-cols-3 lg:gap-3 lg:items-start">
      {[...BUCKETS, { name: 'Elite', velo: 0, ae: 0 }].map((b) => {
        const who = latest.filter((r) => (r.bucket || 'Elite') === b.name).sort((x, y) => Number(y.ceiling_mph ?? 0) - Number(x.ceiling_mph ?? 0))
        if (!who.length) return null
        const drills = [...new Set(who.flatMap((r) => (r.drills || []).map((d) => d.name)))]
        return (
          <div key={b.name} className="rounded-2xl border border-slate-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <span className={`w-2.5 h-2.5 rounded-full ${DOT[b.name] || 'bg-slate-400'}`} />
              <span className="flex-1 text-[15px] font-black">
                {b.name === 'Elite' ? 'On Track' : b.name}
              </span>
              <span className="text-xs font-extrabold text-slate-500">{who.length}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {who.map((r) => (
                <button key={r.athlete_id} type="button" onClick={() => onOpen(r.athlete_id)} className="px-2.5 py-1.5 rounded-full bg-slate-100 text-[13px] font-bold cursor-pointer">
                  {names.get(r.athlete_id)} {r.bucket && <b className="text-orange-700">−{Number(r.ceiling_mph ?? 0).toFixed(1)}</b>}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {drills.length ? (
                drills.map((d) => (
                  <span key={d} className="px-2 py-1 rounded-lg bg-[#0b1c4d] text-white text-[11px] font-extrabold">
                    ▶ {d}
                  </span>
                ))
              ) : b.name !== 'Elite' ? (
                <span className="px-2 py-1 rounded-lg border-[1.5px] border-dashed border-slate-300 text-[11px] font-extrabold text-slate-600">Coach Assigns</span>
              ) : null}
            </div>
          </div>
        )
      })}
      </div>
    </section>
  )
}
