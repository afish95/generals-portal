'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { METRICS, dayPoints, fmt, type MetricKey, type Metrics } from '@/lib/mechanics'
import { STATUS_COLS, portlandToday, teamStatus, type MRow, type NeedKind } from '@/lib/mechStatus'

const NEED_STYLE: Record<NeedKind, string> = {
  due: 'bg-blue-100 text-[#1746b8]',
  quality: 'bg-slate-200 text-slate-700',
  drop: 'bg-red-100 text-red-800',
  strength: 'bg-violet-100 text-violet-800',
  stuck: 'bg-amber-100 text-amber-800',
  flag: 'bg-orange-100 text-orange-800',
}

/** Lab values from the Aug 2025 Driveline motion-capture reports, for calibration */
const LAB: Record<string, Partial<Record<MetricKey, number>>> = {
  'cooper yudhishthu': { stride: 81, knee_ext: 16, torso_tilt_mer: 29, side_bend_mer: 17, cog_velo: 3.05, cog_pkh: 0.26 },
  'jake fisher': { stride: 82, knee_ext: 5, torso_tilt_mer: 25, side_bend_mer: 25, cog_velo: 3.07, cog_pkh: 0.37 },
  'jinki tomita': { stride: 87, knee_ext: 26, side_bend_mer: 20, torso_tilt_fp: -5, torso_tilt_mer: 35, cog_velo: 3.32, cog_pkh: 0 },
}
/** Stride and body speed moved to the lab's scale here (PR #255). Older checks would correct for errors that are already fixed. */
const LAB_SCALE_SINCE = '2026-12-23T04:52:00'
const CAL_KEYS: MetricKey[] = ['stride', 'knee_ext', 'torso_tilt_fp', 'torso_tilt_mer', 'cog_velo', 'cog_pkh']

/**
 * Coach view of the development engine: who needs you (retest due, real drop, C-quality, velo flat, stuck, new flag),
 * who's on track, who hasn't been checked, and calibration against Driveline reports.
 * Loads only the small columns (no skeletons) so it stays fast.
 */
export default function MechEngine({ pitchers, onOpen }: { pitchers: { id: string; full_name: string }[]; onOpen: (id: string) => void }) {
  const [rows, setRows] = useState<MRow[] | null>(null)
  const [showOk, setShowOk] = useState(false)
  const [showCal, setShowCal] = useState(false)
  useEffect(() => {
    const since = new Date(Date.now() - 200 * 86400000).toISOString()
    createClient()
      .from('mechanics_checks')
      .select(STATUS_COLS)
      .gte('created_at', since)
      .order('created_at')
      .limit(3000)
      .then(({ data }) => setRows((data as MRow[]) || []))
  }, [])
  const today = portlandToday()
  const status = useMemo(() => teamStatus(rows || [], today), [rows, today])
  const name = useMemo(() => new Map(pitchers.map((p) => [p.id, p.full_name])), [pitchers])
  if (!rows) return <div className="h-28 rounded-3xl bg-white/70 animate-pulse" />
  const mine = status.filter((s) => name.has(s.athleteId))
  const need = mine.filter((s) => s.needs.length).sort((a, b) => b.needs.length - a.needs.length || a.daysLeft - b.daysLeft)
  const ok = mine.filter((s) => !s.needs.length).sort((a, b) => a.daysLeft - b.daysLeft)
  const never = pitchers.filter((p) => !status.some((s) => s.athleteId === p.id))

  return (
    <div className="space-y-3">
      <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="flex items-baseline px-4 pt-3.5 pb-2">
          <h3 className="flex-1 text-[15px] font-black">Needs You</h3>
          <span className="text-xs font-extrabold text-slate-500">
            {need.length} · {ok.length} on track{never.length ? ` · ${never.length} not checked` : ''}
          </span>
        </div>
        {!need.length ? (
          <p className="px-4 pb-4 text-sm font-semibold text-slate-600">Nothing needs you. Every checked pitcher is on track.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {need.map((s) => (
              <li key={s.athleteId}>
                <button type="button" onClick={() => onOpen(s.athleteId)} className="w-full text-left px-4 py-3 cursor-pointer">
                  <div className="flex items-baseline gap-2">
                    <span className="flex-1 text-sm font-extrabold">{name.get(s.athleteId)}</span>
                    <span className="text-[11px] font-bold text-slate-500">{s.focus ? `Focus ${s.focus}` : 'On target'}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {s.needs.map((n) => (
                      <span key={n.kind} className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${NEED_STYLE[n.kind]}`}>
                        {n.text}
                      </span>
                    ))}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => setShowOk(!showOk)} aria-expanded={showOk} className="w-full flex items-center gap-2 px-4 py-3 border-t border-slate-100 text-left cursor-pointer">
          <span className="flex-1 text-[13px] font-extrabold text-emerald-700">On Track · {ok.length}</span>
          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showOk ? 'rotate-180' : ''}`} />
        </button>
        {showOk && (
          <ul className="px-4 pb-3 space-y-1.5">
            {ok.map((s) => (
              <li key={s.athleteId}>
                <button type="button" onClick={() => onOpen(s.athleteId)} className="w-full flex items-baseline gap-2 text-left cursor-pointer">
                  <span className="flex-1 text-[13px] font-bold">{name.get(s.athleteId)}</span>
                  <span className="text-[11px] font-semibold text-slate-500">Retest in {s.daysLeft} day{s.daysLeft === 1 ? '' : 's'}</span>
                </button>
              </li>
            ))}
            {never.length > 0 && <li className="pt-1 text-[11px] font-semibold text-slate-500">Not checked yet: {never.map((p) => p.full_name.split(' ')[0]).join(', ')}</li>}
          </ul>
        )}
      </section>

      <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
        <button type="button" onClick={() => setShowCal(!showCal)} aria-expanded={showCal} className="w-full flex items-center gap-2 px-4 py-3.5 text-left cursor-pointer">
          <span className="flex-1">
            <span className="block text-[15px] font-black">Calibrate vs. Driveline</span>
            <span className="block text-xs font-semibold text-slate-500">Film pitchers with lab reports, then save the correction</span>
          </span>
          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showCal ? 'rotate-180' : ''}`} />
        </button>
        {showCal && <Calibrate rows={rows} />}
      </section>
    </div>
  )
}

/** Lab (Driveline) minus phone (latest day median) for each calibration pitcher, averaged into offsets */
function Calibrate({ rows }: { rows: MRow[] }) {
  const [people, setPeople] = useState<{ id: string; full_name: string }[]>([])
  const [saved, setSaved] = useState<{ offsets: Partial<Record<MetricKey, number>>; updated_at?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    const sb = createClient()
    sb.from('profiles')
      .select('id, full_name')
      .eq('role', 'player')
      .then(({ data }) => setPeople(((data as { id: string; full_name: string }[]) || []).filter((p) => LAB[p.full_name.toLowerCase()])))
    sb.from('mech_calibration')
      .select('offsets, updated_at')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => setSaved((data as typeof saved) || { offsets: {} }))
  }, [])
  // phone values without any calibration already applied
  const entries = people.map((p) => {
    const mine = rows.filter((r) => r.athlete_id === p.id && r.created_at >= LAB_SCALE_SINCE)
    const raw = mine.map((r) => {
      const m: Metrics = { ...r.metrics }
      Object.entries(r.extras?.cal || {}).forEach(([k, o]) => {
        const key = k as MetricKey
        if (m[key] != null && o) m[key] = (m[key] as number) - o
      })
      return { ...r, metrics: m }
    })
    const pts = dayPoints(raw)
    return { p, lab: LAB[p.full_name.toLowerCase()], phone: pts.length ? pts[pts.length - 1].metrics : null }
  })
  const offsets: Partial<Record<MetricKey, number>> = {}
  CAL_KEYS.forEach((k) => {
    const d = entries.filter((e) => e.phone?.[k] != null && e.lab[k] != null).map((e) => (e.lab[k] as number) - (e.phone![k] as number))
    if (d.length) offsets[k] = Math.round((d.reduce((a, b) => a + b, 0) / d.length) * 100) / 100
  })
  const filmed = entries.filter((e) => e.phone)
  const save = async (o: Partial<Record<MetricKey, number>>) => {
    setBusy(true)
    setMsg(null)
    const { data: u } = await createClient().auth.getUser()
    const { error } = await createClient()
      .from('mech_calibration')
      .upsert({ id: 1, offsets: o, source: filmed.map((e) => ({ athlete: e.p.full_name, lab: e.lab, phone: e.phone })), updated_at: new Date().toISOString(), updated_by: u.user?.id })
    setBusy(false)
    if (error) setMsg(error.message)
    else setSaved({ offsets: o, updated_at: new Date().toISOString() })
  }
  const name = (k: MetricKey) => METRICS.find((m) => m.key === k)?.name || k
  return (
    <div className="px-4 pb-4 space-y-3">
      <p className="text-[13px] font-semibold text-slate-600 leading-snug">
        Film each pitcher below the normal way (3 pitches). The app compares their phone numbers to their Driveline lab numbers and corrects every future check by the average difference.
      </p>
      <ul className="space-y-1.5">
        {entries.map((e) => (
          <li key={e.p.id} className="flex items-baseline gap-2 text-[13px]">
            <span className="flex-1 font-extrabold">{e.p.full_name}</span>
            <span className={`text-xs font-bold ${e.phone ? 'text-emerald-700' : 'text-slate-400'}`}>{e.phone ? 'Filmed ✓' : 'Not filmed yet'}</span>
          </li>
        ))}
        {!entries.length && <li className="text-sm text-slate-500">No players with lab reports found.</li>}
      </ul>
      {filmed.length > 0 && (
        <div className="rounded-2xl bg-slate-50 divide-y divide-slate-200/70">
          {CAL_KEYS.filter((k) => offsets[k] != null).map((k) => {
            const m = METRICS.find((x) => x.key === k)!
            return (
              <div key={k} className="flex items-baseline gap-2 px-3 py-2 text-[13px]">
                <span className="flex-1 font-bold">{name(k)}</span>
                <span className="font-black tabular-nums">
                  {(offsets[k] as number) > 0 ? '+' : ''}
                  {fmt(m, offsets[k]).replace('–', '0')}
                </span>
              </div>
            )
          })}
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={busy || !filmed.length} onClick={() => save(offsets)} className="flex-1 h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer disabled:opacity-40">
          {busy ? 'Saving…' : 'Save Calibration'}
        </button>
        {saved && Object.keys(saved.offsets || {}).length > 0 && (
          <button type="button" disabled={busy} onClick={() => save({})} className="h-11 px-4 rounded-2xl border border-slate-300 text-sm font-extrabold text-slate-700 cursor-pointer">
            Turn Off
          </button>
        )}
      </div>
      <p className="text-[11px] font-semibold text-slate-500">
        {saved && Object.keys(saved.offsets || {}).length
          ? `In use since ${new Date(saved.updated_at || '').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${Object.keys(saved.offsets).length} measurements corrected. Older checks keep their numbers.`
          : 'No calibration in use yet.'}
        {msg ? ` ${msg}` : ''}
      </p>
    </div>
  )
}
