'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { MECH_SINCE, METRICS, MDC, dayPoints, fmt, fmtElite, mphLoss, mphShort, trendOf, type MechResult, type Metrics } from '@/lib/mechanics'

type Row = { created_at: string; metrics: Metrics; extras: MechResult['extras'] }
const short = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

const STATUS = {
  up: { label: 'Real gain', cls: 'bg-emerald-100 text-emerald-800' },
  down: { label: 'Real drop', cls: 'bg-red-100 text-red-800' },
  watch: { label: 'Moved · confirm next check', cls: 'bg-amber-100 text-amber-800' },
  flat: { label: 'Within phone error', cls: 'bg-slate-100 text-slate-600' },
  wait: { label: 'Needs 2 days', cls: 'bg-slate-100 text-slate-500' },
}

/** Progress across saved checks: one point per day (median of that day's A/B pitches), real change only when it beats phone error twice */
export default function MechProgress({ athleteId }: { athleteId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  useEffect(() => {
    createClient()
      .from('mechanics_checks')
      .select('created_at, metrics, extras')
      .eq('athlete_id', athleteId)
      .gte('created_at', MECH_SINCE)
      .order('created_at')
      .limit(300)
      .then(({ data }) => setRows((data as Row[]) || []))
  }, [athleteId])
  const pts = useMemo(() => dayPoints(rows || []), [rows])
  if (!rows) return null
  const excluded = rows.filter((r) => r.extras?.quality?.grade === 'C').length
  const first = pts[0]
  const last = pts[pts.length - 1]
  return (
    <section className="mx-3.5 mt-3.5 bg-white rounded-2xl p-3.5">
      <div className="flex items-baseline gap-2">
        <div className="flex-1 text-[11px] font-black tracking-wider text-slate-600">PROGRESS</div>
        <div className="text-[11px] font-bold text-slate-500">
          {rows.length} pitch{rows.length === 1 ? '' : 'es'} · {pts.length} day{pts.length === 1 ? '' : 's'}
          {excluded ? ` · ${excluded} C-grade left out` : ''}
        </div>
      </div>
      {pts.length < 2 ? (
        <p className="mt-2 text-sm font-semibold text-slate-600">Trends start after checks on 2 different days. Check 3 pitches each time: each day uses the median.</p>
      ) : (
        <>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <div className="text-[10px] font-black text-slate-500">VELO LEFT · MEASURED</div>
              <div className="text-lg font-black tabular-nums">
                {mphLoss(first.mph)} → {mphLoss(last.mph)}
              </div>
              <div className={`text-[11px] font-extrabold ${first.mph - last.mph >= 0.5 ? 'text-emerald-700' : first.mph - last.mph <= -0.5 ? 'text-red-700' : 'text-slate-500'}`}>
                {first.mph - last.mph >= 0.5 ? `▲ ${mphShort(first.mph - last.mph)} mph won back` : first.mph - last.mph <= -0.5 ? `▼ ${mphShort(last.mph - first.mph)} mph lost` : 'About the same'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2">
              <div className="text-[10px] font-black text-slate-500">PITCH VELO</div>
              <div className="text-lg font-black tabular-nums">{first.velo && last.velo ? `${first.velo} → ${last.velo}` : last.velo ?? '–'}</div>
              <div className="text-[11px] font-extrabold text-slate-500">{first.velo && last.velo ? `${last.velo - first.velo >= 0 ? '▲' : '▼'} ${Math.abs(last.velo - first.velo).toFixed(1)} mph` : 'Log velo with each check'}</div>
            </div>
          </div>
          <div className="mt-2.5 divide-y divide-slate-100">
            {METRICS.map((m) => {
              const tr = trendOf(m, pts)
              if (!tr.vals.length) return null
              const st = STATUS[tr.status]
              const lo = Math.min(...tr.vals.map((x) => x.v), m.elite)
              const hi = Math.max(...tr.vals.map((x) => x.v), m.elite)
              const y = (v: number) => 22 - ((v - lo) / (hi - lo || 1)) * 20
              const x = (k: number) => (tr.vals.length === 1 ? 30 : 2 + (k / (tr.vals.length - 1)) * 56)
              return (
                <div key={m.key} className="flex items-center gap-2.5 py-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-extrabold leading-tight">{m.name}</div>
                    <span className={`inline-block mt-0.5 px-1.5 py-px rounded-md text-[10px] font-black ${st.cls}`}>{st.label}</span>
                  </div>
                  <svg viewBox="0 0 60 24" className="w-16 h-6 shrink-0" aria-hidden="true">
                    <line x1="0" x2="60" y1={y(m.elite)} y2={y(m.elite)} stroke="#f59e0b" strokeDasharray="3 2" strokeWidth="1" />
                    <polyline points={tr.vals.map((p, k) => `${x(k)},${y(p.v)}`).join(' ')} fill="none" stroke="#1746b8" strokeWidth="1.8" strokeLinejoin="round" />
                    {tr.vals.map((p, k) => (
                      <circle key={k} cx={x(k)} cy={y(p.v)} r="1.8" fill="#1746b8" />
                    ))}
                  </svg>
                  <div className="w-[74px] text-right tabular-nums">
                    <div className="text-sm font-black">{fmt(m, tr.vals[tr.vals.length - 1].v)}</div>
                    <div className="text-[10px] font-bold text-slate-500">
                      {tr.mph != null && Math.abs(tr.mph) >= 0.25 ? `${tr.mph > 0 ? '+' : '−'}${mphShort(Math.abs(tr.mph))} mph` : `avg ${fmtElite(m)}`}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          <p className="mt-1.5 text-[10px] font-semibold text-slate-500">
            {short(first.day)} → {short(last.day)} · Real gain/drop = beats phone error (±{MDC.stride}% stride, ±{MDC.knee_ext}° angles, ±{MDC.cog_velo} m/s body speed) on the last 2 days · dashed = 90 mph avg
          </p>
        </>
      )}
    </section>
  )
}
