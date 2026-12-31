'use client'

import { useBackClose } from '@/lib/backNav'
import { EditCard } from './DrillCardEdit'
import ProofCard from './ProofCard'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ChevronRight, Info, Play, X, Eye } from 'lucide-react'
import { hasGhost } from '@/lib/mechGhost'
import AvgShadow from './AvgShadow'
import { createClient } from '@/lib/supabase'
import { useDrillCards } from '@/lib/drillCards'
import { usePageLock } from '@/lib/usePageLock'
import VideoEmbed, { VideoThumb } from '@/components/library/VideoEmbed'
import { BUCKET_INFO, BUCKETS, CHECK_INFO, CHECKS, FLAG_INFO, METRIC_INFO, KEY_LEGEND, METRICS, bandsFor, flagsOn, fmt, fmtElite, flagImpact, mph1, mphAdded, mphLost, mphLoss, mphRange, mphShort, slotName, bucketResults, isFastball, type Importance, type MechResult, type MetricDef } from '@/lib/mechanics'
import { MOVE_FIXES, MOVE_TIPS, DRILL_CARDS, buildPlan, focusOf, needsRefilm, rankFixes, watchList, type DrillCard, type DrillKey, type Fix } from '@/lib/mechPlan'

const IMP: Record<Importance, string> = { High: 'bg-red-100 text-red-700', Med: 'bg-amber-100 text-amber-700', Low: 'bg-slate-200 text-slate-600' }
/** Small line icon for each measurement, like the original report card */
const ICON: Record<string, string> = {
  torso_tilt_fp: 'M7 17 L12 4 M12 4 m-1.6 0 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0',
  tilt_br: 'M6 17 L14 5',
  side_bend_fp: 'M7 5 L13 5 M10 5 L9 17',
  side_bend_mer: 'M6 6 L13 4 M9 5 L11 17',
  torso_tilt_mer: 'M5 16 L15 6',
  cog_pkh: 'M5 11 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 M8 11 L14 11 M11 8 L14 11 L11 14',
  coil: 'M4 15 L16 6',
  pelvis_tilt: 'M4 13 L16 9 M10 11 L10 16',
  shoulder_abd_fp: 'M4 15 L10 15 L16 8',
  hand_above: 'M10 17 L10 5 M6 9 L10 5 L14 9',
  layback: 'M4 6 L12 8 M12 8 L10 16',
  elbow_line: 'M4 12 L10 12 L16 12',
  cog_velo: 'M5 11 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 M8 11 L17 11 M14 8 L17 11 L14 14',
  tempo: 'M10 10 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M10 6 L10 10 L13 12',
  arm_slot: 'M4 16 L10 11 L16 4 M10 11 L16 11',
  hand_speed: 'M3 14 L11 8 M11 8 m0 0 a2 2 0 1 0 4 -2 a2 2 0 1 0 -4 2 M3 7 L7 7 M2 10.5 L6 10.5',
  stride_time: 'M10 10 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M10 6 L10 10 L13 12',
  fp_br: 'M10 10 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M10 6 L10 10 L13 12',
  drift: 'M4 10 L15 10 M12 7 L15 10 L12 13',
  hip_drop: 'M10 4 L10 15 M7 12 L10 15 L13 12',
  stride: 'M3 11 L17 11 M3 8 L3 14 M17 8 L17 14',
  knee_ext: 'M7 4 L12 11 L11 17',
  knee_fp: 'M7 4 L13 10 L8 17',
  stride_dir: 'M5 16 L15 6 M10 6 L15 6 L15 11',
  foot_flat: 'M4 15 L16 15 M5 15 L6 11 L11 11 L16 15',
}
const Icon = ({ k }: { k: string }) => (
  <svg viewBox="0 0 20 20" className="w-6 h-6 shrink-0 text-[#1746b8]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICON[k] || 'M10 10 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0'} />
  </svg>
)
const ZONE = { red: '#ef6a6a', yellow: '#f5c842', green: '#3ccb6c' }
/** The same three colors, dark enough to read as text on a light page */
const ZONE_INK = { red: '#b91c1c', yellow: '#92600a', green: '#047857' }
/** Banded bar with a marker: where he is, and where the 90 mph average sits */
function BandBar({ m, v, big = false }: { m: MetricDef; v: number | null | undefined; big?: boolean }) {
  const b = bandsFor(m, v)
  const n = (x: number) => (m.unit === ' m/s' ? x.toFixed(1) : `${Math.round(x)}${m.unit}`)
  return (
    <div role="img" aria-label={`${m.name}: ${fmt(m, v)}, 90 mph average ${fmtElite(m)}${b.color ? `, ${b.color}` : ''}`}>
      <div className={`relative flex gap-[3px] ${big ? 'h-2.5' : 'h-2'}`}>
        {b.zones.map((z, i) => (
          <span key={i} className={`${i === 0 ? 'rounded-l-full' : ''} ${i === b.zones.length - 1 ? 'rounded-r-full' : ''}`} style={{ flex: `${z.w} 1 0`, background: ZONE[z.color] }} />
        ))}
        {b.pct != null && <span className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white border-2 ${big ? 'w-2.5 h-6' : 'w-2 h-4.5'} border-slate-900`} style={{ left: `${Math.max(1.5, Math.min(98.5, b.pct))}%` }} />}
      </div>
      <div className={`relative h-4 mt-2 text-[11px] font-bold tabular-nums ${big ? 'text-slate-600' : 'text-slate-500'}`}>
        <span className="absolute left-0">{n(b.lo)}</span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap font-extrabold text-slate-700" style={{ left: `${b.avgPct}%` }}>
          90 mph avg {fmtElite(m)}
        </span>
        <span className="absolute right-0">{n(b.hi)}</span>
      </div>
    </div>
  )
}
/** The three numbers that held up best against the motion lab, first on the report */
const KEY_METRICS = ['stride', 'cog_velo', 'knee_ext'] as const
const KEY_NAME: Record<string, string> = { stride: 'Stride Length', cog_velo: 'Body Speed', knee_ext: 'Lead Knee Extension' }
type Lib = { id: number; name: string; video_url: string | null }

/** Find each drill's library entry (for its video) */
export async function libraryFor(keys: DrillKey[]): Promise<Map<DrillKey, Lib>> {
  const out = new Map<DrillKey, Lib>()
  const uniq = [...new Set(keys)]
  const want = uniq.flatMap((k) => (DRILL_CARDS[k] as DrillCard).lib)
  if (!want.length) return out
  const { data } = await createClient().from('exercises').select('id, name, video_url').in('name', want)
  const rows = (data as Lib[]) || []
  uniq.forEach((k) => {
    const hits = (DRILL_CARDS[k] as DrillCard).lib.map((w) => rows.find((r) => r.name === w)).filter((x): x is Lib => !!x)
    const hit = hits.find((h) => h.video_url) || hits[0]
    if (hit) out.set(k, hit)
  })
  return out
}


export default function MechReport({
  result,
  name,
  date,
  onReplay,
  onVelo,
  onAnother,
  todayN,
  onSave,
  saving = false,
  saved = false,
}: {
  result: MechResult
  name: string
  date: string
  onReplay?: () => void
  onVelo?: (mph: number | undefined) => void
  /** after saving: run the next pitch (same pitcher) */
  onAnother?: () => void
  /** checks saved today for this pitcher */
  todayN?: number
  onSave?: () => void
  saving?: boolean
  saved?: boolean
}) {
  const [mode, setMode] = useState<'simple' | 'details'>('simple')
  const [lib, setLib] = useState<Map<DrillKey, Lib>>(new Map())
  const [info, setInfo] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  /** the number whose picture is open */
  const [see, setSee] = useState<string | null>(null)
  const [drillsOpen, setDrillsOpen] = useState(false)
  const tog = (k: string) => setOpen(open === k ? null : k)
  const buckets = bucketResults(result.metrics)
  const focus = focusOf(result)
  const refilm = needsRefilm(result)
  const ordered = [...buckets].sort((a, b) => a.velo - b.velo)
  const flags = flagsOn(result)
  const fixes = useMemo(() => buildPlan(result), [result])
  const watch = useMemo(() => watchList(result), [result])
  const [allWatch, setAllWatch] = useState(false)

  useEffect(() => {
    let off = false
    libraryFor([...fixes.flatMap((f) => [...f.steps, ...(f.causes || []).flatMap((c) => c.steps)].map((x) => x.key)), ...watch.flatMap((w) => (w.drill ? [w.drill] : []))]).then((m) => !off && setLib(m))
    return () => {
      off = true
    }
  }, [fixes, watch])

  return (
    <div className="pb-6">
      <div className="bg-[#1746b8] text-white px-4 pt-2 pb-4">
        <div className="text-[11px] font-extrabold tracking-wider text-blue-200 uppercase">Report Card · {date}</div>
        <div className="flex items-center gap-2">
          <div className="text-xl font-black min-w-0 truncate">{name}</div>
          {result.extras.pitch_type && (
            <span className="shrink-0 px-2 py-0.5 rounded-full bg-white/20 text-xs font-black tabular-nums">
              {result.extras.pitch_type}
              {result.extras.velo ? ` · ${result.extras.velo.toFixed(1).replace('.0', '')} mph` : ''}
            </span>
          )}
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white text-slate-900 px-4 py-3">
          <div className="flex-1">
            <div className="text-[10px] font-extrabold tracking-wider text-slate-500">FOCUS · START HERE</div>
            <div className="text-xl font-black text-[#1746b8] leading-tight">{focus.fix ? focus.fix.title : 'On Track'}</div>
            {focus.bucket && <div className="text-xs font-bold text-slate-500">{focus.bucket}</div>}
          </div>
          <div className="text-right shrink-0">
            <div className="text-[10px] font-extrabold tracking-wider text-slate-500">VELO LEFT</div>
            <div className="text-xl font-black text-orange-700 tabular-nums">{mphLoss(focus.mph)} <span className="text-xs">mph</span></div>
          </div>
        </div>
        {(() => {
          const next = rankFixes(result).slice(1)
          return next.length ? (
            <div className="mt-1.5 px-1 text-[11px] font-bold text-blue-100">
              Then: {next.map((f) => `${f.title} −${mphShort(f.mph)}`).join(' · ')}
              {next.some((f) => mph1(f.mph) > focus.mph) && <span className="block font-semibold">Within 0.25 mph is a tie, so what happens first in the delivery goes first.</span>}
            </div>
          ) : null
        })()}
        {(() => {
          const total = mph1(buckets.filter((b) => b.measured).reduce((a, b) => a + b.mph, 0))
          const v = result.extras.velo
          const fb = isFastball(result.extras)
          return (
            <div className="mt-2 rounded-2xl bg-white/12 border border-white/20 px-4 py-3">
              {v ? (
                <div className="flex items-end gap-3">
                  <div>
                    <div className="text-[10px] font-extrabold tracking-wider text-blue-200">NOW</div>
                    <div className="text-2xl font-black tabular-nums">
                      {v.toFixed(1).replace('.0', '')} <span className="text-xs">mph</span>
                    </div>
                  </div>
                  {fb ? (
                    <>
                      <span className="pb-1.5 text-blue-200 font-black">→</span>
                      <div className="flex-1">
                        <div className="text-[10px] font-extrabold tracking-wider text-blue-200">TODAY’S CEILING</div>
                        <div className="text-2xl font-black tabular-nums">
                          ~{mph1(v + total).toFixed(1).replace('.0', '')} <span className="text-xs">mph</span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 pb-1 text-[11px] font-semibold text-blue-100">The velo ceiling is for fastballs. Check a fastball to see it.</div>
                  )}
                  {onVelo && (
                    <button type="button" onClick={() => onVelo(undefined)} className="pb-1 text-xs font-extrabold text-blue-200 underline cursor-pointer">
                      Edit
                    </button>
                  )}
                </div>
              ) : onVelo ? (
                <label className="flex items-center gap-3">
                  <span className="flex-1 text-sm font-extrabold">Pitch velo<span className="block text-[11px] font-semibold text-blue-200">Shows today’s ceiling</span></span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={30}
                    max={105}
                    step="0.1"
                    placeholder="mph"
                    aria-label="Pitch velo in mph"
                    onBlur={(e) => {
                      const n = Number(e.target.value)
                      if (n >= 30 && n <= 105) onVelo(n)
                    }}
                    className="w-24 h-11 rounded-xl bg-white text-slate-900 text-lg font-black text-center"
                  />
                </label>
              ) : (
                <div className="text-sm font-extrabold">All measured areas: {mphLoss(total)} mph</div>
              )}
              {v && fb ? <div className="mt-1.5 text-[13px] font-semibold text-white leading-snug">What your body could throw today if every mechanic hit the 90 mph average.</div> : null}
            </div>
          )
        })()}
        {result.extras.quality && (
          <div className="mt-2 flex items-start gap-2.5 rounded-2xl bg-white/12 border border-white/20 px-3.5 py-2.5">
            <span className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-base font-black ${result.extras.quality.grade === 'A' ? 'bg-emerald-400 text-emerald-950' : result.extras.quality.grade === 'B' ? 'bg-amber-300 text-amber-950' : 'bg-red-400 text-red-950'}`}>{result.extras.quality.grade}</span>
            <span className="flex-1 text-xs font-semibold text-blue-100 leading-snug">
              <span className="block text-sm font-extrabold text-white">
                Data Quality · {result.extras.quality.grade === 'C' ? 'won’t count toward trends' : 'counts toward trends'}
              </span>
              {result.extras.quality.notes.length ? result.extras.quality.notes.join(' · ') : 'Clean read: both videos, all measurements.'}
            </span>
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/15">
          {(['simple', 'details'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={`h-9 rounded-lg text-sm font-black cursor-pointer ${mode === m ? 'bg-white text-[#1746b8]' : 'text-white'}`}>
              {m === 'simple' ? 'Simple' : 'Details'}
            </button>
          ))}
        </div>
      </div>

      <div className="px-3.5 pt-3.5 space-y-3">
        {mode === 'simple' && (
          <section className="space-y-2" aria-label="Key numbers">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
              <span className="text-[11px] font-black tracking-wider text-slate-600">KEY NUMBERS</span>
              <span className="flex items-center gap-2.5 text-[10px] font-bold text-slate-600">
                {([['green', 'At avg +'], ['yellow', 'Up to 1 mph short'], ['red', '1+ short']] as const).map(([c, t]) => (
                  <span key={c} className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ background: ZONE[c] }} />
                    {t}
                  </span>
                ))}
              </span>
            </div>
            {KEY_METRICS.map((k) => {
              const m = METRICS.find((x) => x.key === k)!
              const v = result.metrics[k]
              const b = bandsFor(m, v)
              const [, num, unit] = /^(-?[\d.]+|–)(.*)$/.exec(fmt(m, v)) || ['', '–', '']
              return (
                <div key={k} className="border-t border-slate-300/70 px-1 pt-3 pb-1.5">
                  <div className="flex items-baseline justify-between gap-2 mb-2.5">
                    <span className="text-[15px] font-extrabold">{KEY_NAME[k]}</span>
                    <span className="text-3xl font-black tabular-nums leading-none" style={{ color: b.color ? ZONE_INK[b.color] : '#64748b' }}>
                      {num}
                      <span className="text-sm font-bold text-slate-600">{unit}</span>
                    </span>
                  </div>
                  {v == null ? <div className="text-xs font-semibold text-slate-600 pb-1">Not seen in this video</div> : <BandBar m={m} v={v} big />}
                </div>
              )
            })}
            {result.extras.arm_slot != null && (
              <div className="border-t border-slate-300/70 px-1 py-3 flex items-center justify-between gap-3">
                <span>
                  <span className="block text-[15px] font-extrabold">Arm Slot</span>
                  <span className="block text-[11px] font-semibold text-slate-600">{slotName(result.extras.arm_slot)} · shoulder to hand at release</span>
                </span>
                <span className="text-3xl font-black tabular-nums leading-none whitespace-nowrap">
                  {Math.round(result.extras.arm_slot)}
                  <span className="text-sm font-bold text-slate-600">°</span>
                </span>
              </div>
            )}
            {result.extras.hand_speed != null && (
              <div className="border-t border-slate-300/70 px-1 py-3 flex items-center justify-between gap-3">
                <span>
                  <span className="block text-[15px] font-extrabold">Peak Hand Speed</span>
                  <span className="block text-[11px] font-semibold text-slate-600">Side-view estimate, ±2 · compare to his own checks</span>
                </span>
                <span className="text-3xl font-black tabular-nums leading-none whitespace-nowrap">
                  {Math.round(result.extras.hand_speed)}
                  <span className="text-sm font-bold text-slate-600"> m/s</span>
                </span>
              </div>
            )}
          </section>
        )}
        <Spider scores={Object.fromEntries(buckets.filter((b) => b.measured).map((b) => [b.name, b.score]))} measured={METRICS.filter((m) => result.metrics[m.key] != null).length} />
        {buckets.some((b) => !b.measured) && (
          <section className="bg-white rounded-2xl px-3.5 py-3 space-y-1.5">
            <div className="text-[11px] font-black tracking-wider text-slate-600">NOT MEASURED THIS TIME</div>
            {buckets
              .filter((b) => !b.measured)
              .map((b) => (
                <div key={b.name} className="text-sm">
                  <span className="font-extrabold">{b.name}:</span> <span className="font-semibold text-slate-600">{result.extras.missing?.[b.name] || 'Not seen in the video.'}</span>
                </div>
              ))}
          </section>
        )}
        {flags.length > 0 && (
          <section className="bg-white rounded-2xl px-3.5 py-3">
            <div className="text-[11px] font-black tracking-wider text-slate-600">FLAGS</div>
            <div className="mt-1.5 divide-y divide-slate-100">
              {flags.map((f) => {
                const fi = FLAG_INFO[f.name]
                const k = `flag:${f.name}`
                const imp = flagImpact(f, result)
                const mph = imp.mph
                return (
                  <div key={f.name}>
                    <button type="button" aria-expanded={open === k} onClick={() => tog(k)} className="w-full flex items-center gap-2 py-2.5 text-left cursor-pointer">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${imp.level === 'big' ? 'bg-red-500' : imp.level === 'small' ? 'bg-amber-400' : 'bg-slate-300'}`} />
                      <span className="flex-1 min-w-0">
                        <span className={`block text-sm font-extrabold ${imp.level === 'big' ? 'text-red-800' : 'text-slate-900'}`}>
                          {f.name} <span className="font-bold text-slate-500">· {f.bucket}</span>
                        </span>
                        <span className="block text-[11px] font-bold text-slate-500">{imp.level === 'big' ? 'Big velo impact' : imp.level === 'small' ? 'Small velo impact' : 'Checkpoint · no mph'}</span>
                      </span>
                      {mph != null && mph >= 0.05 && <span className={`text-sm font-black tabular-nums ${imp.level === 'big' ? 'text-orange-700' : 'text-slate-600'}`}>−{mphShort(mph)}</span>}
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open === k ? 'rotate-180' : ''}`} />
                    </button>
                    {open === k && fi && (
                      <div className="pb-3 pl-4">
                        <p className="text-[13px] font-semibold text-slate-700 leading-snug pb-1">{fi.what}</p>
                        <Line k="You" v={fi.you(result)} />
                        <Line k="Goal" v={fi.goal} />
                        <Line k="Costing you" v={mph == null ? 'No mph estimate: it isn’t in the velo model, so treat it as a checkpoint.' : mph >= 0.05 ? `${mphRange(mph)[0].toUpperCase()}${mphRange(mph).slice(1)} (estimate)` : 'Under 0.1 mph'} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {mode === 'details' && (
          <>
            <section className="bg-white rounded-2xl px-3.5 py-2">
              <div className="flex gap-2.5 pt-1">
                <span className="w-[86px]" />
                <div className="flex-1 relative h-4 text-[10px] font-black tracking-wider text-slate-500">
                  <span className="absolute left-0">POOR</span>
                  <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">90 MPH AVG</span>
                </div>
                <span className="w-11" />
              </div>
              {ordered.map((b, i) => (
                <div key={b.name} className={`flex items-center gap-2.5 py-2.5 ${i < ordered.length - 1 ? 'border-b border-slate-100' : ''}`}>
                  <span className="w-[86px] text-sm font-extrabold leading-tight">
                    <span className={focus.bucket === b.name ? 'text-[#1746b8] font-black' : ''}>{b.name}</span>
                  </span>
                  <div className="flex-1 relative h-3 rounded-full bg-slate-100">
                    <div className="absolute right-1/2 top-0 bottom-0 rounded-l-full" style={{ width: `${Math.min(50, (b.mph / 3) * 50)}%`, background: focus.bucket === b.name ? '#f97316' : '#fdba74' }} />
                    <div className="absolute left-1/2 top-0 bottom-0 rounded-r-full bg-emerald-500" style={{ width: `${Math.min(50, (b.gain / 3) * 50)}%` }} />
                    <div className="absolute left-1/2 -top-1 w-0.5 h-5 bg-slate-900" />
                  </div>
                  <span className="w-11 text-right text-sm font-black tabular-nums leading-tight">
                    {!b.measured ? <span className="text-slate-400">–</span> : null}
                    {b.measured > 0 && (b.mph >= 0.05 || b.gain < 0.05) && <span className={`block ${b.mph >= 0.05 ? 'text-orange-700' : 'text-emerald-700'}`}>{mphLoss(b.mph)}</span>}
                    {b.measured > 0 && b.gain >= 0.05 && <span className="block text-emerald-700">+{mphShort(b.gain)}</span>}
                  </span>
                </div>
              ))}
            </section>

            {ordered.map((b) => (
              <section key={b.name}>
                <div className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-600 px-1 pb-1.5 pt-1 uppercase">
                  <span>{b.name}</span>
                  <button
                    type="button"
                    aria-label={`About ${b.name}`}
                    aria-expanded={info === b.name}
                    onClick={() => setInfo(info === b.name ? null : b.name)}
                    className={`w-6 h-6 -my-1 rounded-full flex items-center justify-center cursor-pointer ${info === b.name ? 'bg-[#1746b8] text-white' : 'text-[#1746b8]'}`}
                  >
                    <Info className="w-4 h-4" strokeWidth={2.4} />
                  </button>
                </div>
                {info === b.name && (
                  <div className="mb-2 rounded-2xl bg-blue-50 border border-blue-100 px-3.5 py-3 space-y-2 text-[13px] leading-snug text-slate-700">
                    <p>
                      <span className="font-black text-slate-900">What it is. </span>
                      {BUCKET_INFO[b.name].what}
                    </p>
                    <p>
                      <span className="font-black text-slate-900">Why it matters. </span>
                      {BUCKET_INFO[b.name].why}
                    </p>
                    <p>
                      <span className="font-black text-slate-900">How much for velo. </span>
                      {BUCKET_INFO[b.name].weight}
                    </p>
                    {b.name === 'CoG' && <MoveTips />}
                  </div>
                )}
                {flags.some((f) => f.bucket === b.name) && (
                  <div className="flex flex-wrap gap-1.5 px-1 pb-1.5">
                    {flags.filter((f) => f.bucket === b.name).map((f) => (
                      <span key={f.name} className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-800 text-[11px] font-extrabold">{f.name}</span>
                    ))}
                  </div>
                )}
                <div className="bg-white rounded-2xl px-3.5">
                  {METRICS.filter((m) => m.bucket === b.name).map((m, i, arr) => {
                    const v = result.metrics[m.key]
                    const l = mphLost(m, v)
                    const mi = METRIC_INFO[m.key]
                    const k = `m:${m.key}`
                    return (
                      <div key={m.key} className={i < arr.length - 1 ? 'border-b border-slate-100' : ''}>
                        <button type="button" aria-expanded={open === k} onClick={() => tog(k)} className="w-full flex items-center gap-2.5 py-2.5 text-left cursor-pointer">
                          <Icon k={m.key} />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-extrabold">
                              {m.name} <span className={`ml-1 px-1.5 py-px rounded-md text-[9px] font-black align-[2px] ${IMP[m.importance]}`}>{m.importance.toUpperCase()}</span>
                            </div>
                            <div className="text-[11px] font-semibold text-slate-500">{m.def}</div>
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="text-sm font-black">
                              {fmt(m, v)} <span className="text-[11px] font-bold text-slate-500">/ {fmtElite(m)}</span>
                            </div>
                            <div className={`text-xs font-black ${l == null ? 'text-slate-400' : l >= 0.25 ? 'text-orange-700' : l >= 0.05 ? 'text-slate-600' : 'text-emerald-700'}`}>{l == null ? (v == null ? 'Not seen' : 'Check Video') : l >= 0.05 ? `−${mphShort(l)}` : (mphAdded(m, v) ?? 0) >= 0.05 ? `+${mphShort(mphAdded(m, v)!)}` : '✓'}</div>
                          </div>
                          <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open === k ? 'rotate-180' : ''}`} />
                        </button>
                        {v != null && l != null && (
                          <div className="pl-[34px] pr-1 pb-2.5">
                            <BandBar m={m} v={v} />
                            {hasGhost(m.key) && result.skeleton?.side && <SeeIt on={see === m.key} onClick={() => setSee(see === m.key ? null : m.key)} />}
                          </div>
                        )}
                        {see === m.key && hasGhost(m.key) && <div className="pb-3"><AvgShadow k={m.key} result={result} /></div>}
                        {open === k && (
                          <div className="pb-3 pl-[34px]">
                            <Line k="Measuring" v={mi.how} />
                            <Line k="You" v={fmt(m, v)} />
                            <Line k="90 mph avg" v={fmtElite(m)} />
                            <Line k="Impact" v={`${m.importance} importance for velo${mi.rank ? ` · #${mi.rank} of 20 lab measurements` : ''} · ${perText(m)}`} />
                            <Line k="Costing you" v={l == null ? (v == null ? 'Not measured this time' : 'Not counted: this read isn’t believable. Check the video.') : l >= 0.05 ? `${mphRange(l)[0].toUpperCase()}${mphRange(l).slice(1)} (estimate)` : (mphAdded(m, v) ?? 0) >= 0.05 ? `Nothing. He’s about ${mphShort(mphAdded(m, v)!)} mph better than the 90 mph avg here, and that’s already in his velo.` : 'Nothing: at the 90 mph avg'} />
                            <Line k="Why" v={mi.why} />
                          </div>
                        )}
                      </div>
                    )
                  })}
                  {CHECKS.filter((c) => c.bucket === b.name).map((c) => {
                    const st = c.status(result)
                    const k = `c:${c.key}`
                    return (
                      <div key={c.key} className="border-t border-slate-100">
                        <button type="button" aria-expanded={open === k} onClick={() => tog(k)} className="w-full flex items-center gap-2.5 py-2.5 text-left cursor-pointer">
                          <Icon k={c.key} />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-extrabold">{c.name}</div>
                            <div className="text-[11px] font-semibold text-slate-500">{c.def}</div>
                            {c.frames?.(result) && <div className="text-[11px] font-bold text-[#1746b8] tabular-nums">{c.frames(result)}</div>}
                          </div>
                          <div className="text-right tabular-nums">
                            <div className="text-sm font-black">
                              {c.value(result)} {c.target !== 'Info' && <span className="text-[11px] font-bold text-slate-500">/ {c.target}</span>}
                            </div>
                            <div className={`text-xs font-black ${st == null ? 'text-slate-400' : st ? 'text-emerald-700' : 'text-orange-700'}`}>{st == null ? 'No mph' : st ? '✓' : '✕'}</div>
                          </div>
                          <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open === k ? 'rotate-180' : ''}`} />
                        </button>
                        {open === k && (
                          <div className="pb-3 pl-[34px]">
                            <Line k="Measuring" v={c.def} />
                            <Line k="You" v={c.value(result)} />
                            {c.frames?.(result) && <Line k="Frame Count" v={`${c.frames(result)}. Counted from real time between your marks, so Slo-Mo and regular clips count the same.`} />}
                            <Line k="Goal" v={c.target === 'Info' ? 'For reference' : c.target} />
                            <Line k="Impact" v="Not in the velo model, so no mph estimate. Use it as a checkpoint." />
                            <Line k="Why" v={CHECK_INFO[c.key] || c.def} />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
          </>
        )}

        {onReplay && (
          <button type="button" onClick={onReplay} className="w-full flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#0b1c4d] text-white text-left cursor-pointer">
            <span className="w-8 h-8 rounded-lg bg-[#1746b8] flex items-center justify-center">
              <Play className="w-4 h-4" fill="currentColor" />
            </span>
            <span className="flex-1 text-sm font-extrabold">Replay My Delivery</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        {refilm ? (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-3">
            <div className="text-[15px] font-extrabold text-amber-950">Re-Film First</div>
            <div className="text-[13px] font-semibold text-amber-900">This video isn’t clear enough to pick drills from.</div>
          </div>
        ) : fixes.length ? (
          <>
            <button type="button" onClick={() => setDrillsOpen(true)} className="w-full p-3.5 rounded-2xl bg-[#0b1c4d] text-white text-left cursor-pointer">
              <span className="flex items-center">
                <span className="flex-1 text-[15px] font-extrabold">Fix First: Your Drill Plan</span>
                <ChevronRight className="w-5 h-5" />
              </span>
              {fixes.slice(0, 3).map((f, i) => (
                <span key={f.id} className="flex items-center gap-2.5 mt-2.5">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${i ? 'bg-white/15' : 'bg-[#ffd447] text-[#0b1c4d]'}`}>{i + 1}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-extrabold leading-tight">{f.title}</span>
                    <span className="block text-xs font-semibold text-blue-200">Main Drill: {f.steps[0].card.name}</span>
                  </span>
                  <VideoThumb url={lib.get(f.steps[0].key)?.video_url} className="w-12 h-9 shrink-0" />
                </span>
              ))}
            </button>
            {drillsOpen && <DrillPlan fixes={fixes} lib={lib} onClose={() => setDrillsOpen(false)} />}
          </>
        ) : (
          <div className="rounded-2xl border-[1.5px] border-dashed border-slate-300 bg-white px-3.5 py-3 text-sm font-extrabold text-slate-600">No big velo leak on video. Strength and power may be your next step. Ask your coach.</div>
        )}

        {watch.length > 0 && (
          <section className="bg-white rounded-2xl px-3.5 pt-3 pb-1">
            <div className="text-[15px] font-extrabold">Watch</div>
            <div className="text-[11px] font-semibold text-slate-500">{fixes.length ? 'Your drill plan comes first.' : 'Small or uncertain.'}</div>
            <ul className="mt-1 divide-y divide-slate-100">
              {(allWatch ? watch : watch.slice(0, 3)).map((w) => {
                const d = w.drill && (DRILL_CARDS[w.drill] as DrillCard)
                return (
                  <li key={w.id} className="py-2.5">
                    <div className="flex items-baseline gap-2">
                      <span className="flex-1 text-sm font-extrabold">{w.name}</span>
                      {w.mph >= 0.05 && <span className="text-xs font-black tabular-nums text-slate-600">−{mphShort(w.mph)}</span>}
                      {!d && <span className="text-[11px] font-bold text-slate-500">{w.later ? 'Up Next' : 'Watch Only'}</span>}
                    </div>
                    <div className="text-xs font-semibold text-slate-600 leading-snug">{w.note}</div>
                    {d && <div className="mt-1 text-xs font-extrabold text-[#1746b8]">Easy Drill: {d.name}</div>}
                  </li>
                )
              })}
            </ul>
            {watch.length > 3 && (
              <button type="button" onClick={() => setAllWatch(!allWatch)} aria-expanded={allWatch} className="w-full py-2.5 border-t border-slate-100 text-[13px] font-extrabold text-[#1746b8] cursor-pointer">
                {allWatch ? 'Show Less' : `Show ${watch.length - 3} More`}
              </button>
            )}
          </section>
        )}

        {mode === 'details' && result.skeleton?.proof && <ProofCard proof={result.skeleton.proof} stride={result.metrics.stride} heightIn={result.height_in} away={result.extras.rubber?.away} />}

        {onSave && (
          <button type="button" onClick={onSave} disabled={saving || saved} data-saved={saved ? '' : undefined} className={`w-full h-12 rounded-2xl text-white text-[15px] font-extrabold cursor-pointer ${saved ? 'bg-emerald-600' : 'bg-[#1746b8]'} disabled:cursor-default`}>
            {saved ? 'Saved · Plan Sent to Coach ✓' : saving ? 'Saving…' : 'Save & Suggest Plan'}
          </button>
        )}
        {(saved || !onSave) && onAnother && (
          <button type="button" onClick={onAnother} className="w-full rounded-2xl bg-[#0b1c4d] text-white px-4 py-3 text-left cursor-pointer">
            <span className="block text-[15px] font-extrabold">Check Another Pitch</span>
            <span className="block text-xs font-semibold text-blue-200">
              {todayN ? `${todayN} pitch${todayN === 1 ? '' : 'es'} checked today` : 'Same pitcher, next pitch'} · 3 pitches gives a solid read (trends use the median)
            </span>
          </button>
        )}
        <p className="text-[10px] font-semibold text-slate-500 text-center px-2">You / 90 mph avg · mph good to about ±0.5 each · + is already in his velo, so it isn’t in the ceiling · velo left counts only the {METRICS.length} graded · rows without mph are checkpoints · {KEY_LEGEND}</p>
      </div>

    </div>
  )
}

/** Spider chart of estimated scores (100 = 90 mph avg) */
export function Spider({ scores, measured }: { scores: Record<string, number>; measured?: number }) {
  const axes: [string, number][] = [
    ['Arm Action', -90],
    ['Block', 0],
    ['Posture', 90],
    ['CoG', 180],
  ]
  const cx = 150
  const cy = 140
  const R = 100
  const lo = 70
  const hi = 130
  const r = (s: number) => ((Math.max(lo, Math.min(hi, s)) - lo) / (hi - lo)) * R
  const pt = (s: number, a: number) => [cx + r(s) * Math.cos((a * Math.PI) / 180), cy + r(s) * Math.sin((a * Math.PI) / 180)]
  const poly = (f: (n: string) => number) => axes.map(([n, a]) => pt(f(n), a).map((v) => v.toFixed(1)).join(',')).join(' ')
  return (
    <section className="bg-white rounded-2xl px-3.5 py-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-black tracking-wider text-slate-600">MECHANICS SCORE</span>
        <span className="flex gap-2.5 text-[11px] font-extrabold text-slate-600">
          <span>
            <span className="inline-block w-3.5 h-[3px] bg-[#1746b8] align-[3px]" /> You
          </span>
          <span>
            <span className="inline-block w-3.5 border-t-2 border-dashed border-amber-500 align-[3px]" /> 90 mph Avg
          </span>
        </span>
      </div>
      <svg viewBox="0 0 300 276" className="w-full max-w-[300px] mx-auto block" role="img" aria-label={`Spider chart of estimated scores: ${axes.map(([n]) => `${n} ${scores[n] ?? '–'}`).join(', ')}; elite is 100`}>
        {[80, 90, 100, 110, 120, 130].map((v) => (
          <polygon key={v} points={poly(() => v)} fill="none" stroke={v === 100 ? '#64748b' : '#e2e8f0'} strokeWidth={v === 100 ? 1.5 : 1} />
        ))}
        {axes.map(([n, a]) => {
          const [x, y] = pt(hi, a)
          return <line key={n} x1={cx} y1={cy} x2={x} y2={y} stroke="#e2e8f0" />
        })}
        <polygon points={poly(() => 100)} fill="none" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 4" />
        <text x={cx + 6} y={pt(100, -90)[1] - 4} fontSize="10" fontWeight="700" fill="#64748b">
          100
        </text>
        <polygon points={poly((n) => scores[n] ?? 100)} fill="#1746b8" fillOpacity={0.12} stroke="#1746b8" strokeWidth={2.5} />
        <text x={cx} y={cy - R - 10} textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f172a">Arm Action</text>
        <text x={cx + R + 6} y={cy + 4} fontSize="12" fontWeight="800" fill="#0f172a">Block</text>
        <text x={cx} y={cy + R + 20} textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f172a">Posture</text>
        <text x={cx - R - 6} y={cy + 4} textAnchor="end" fontSize="12" fontWeight="800" fill="#0f172a">CoG</text>
      </svg>
      <div className="grid grid-cols-4 gap-1.5 text-center">
        {BUCKETS.map((b) => (
          <div key={b.name}>
            <div className="text-lg font-black tabular-nums">{scores[b.name] ?? '–'}</div>
            <div className="text-[11px] font-extrabold text-slate-500">{b.name}</div>
          </div>
        ))}
      </div>
      <div className="text-[10px] font-semibold text-slate-500 text-center mt-1.5">100 = 90 mph avg · over 100 = better than the 90 mph avg · based on {measured ?? METRICS.length} of {METRICS.length} graded</div>
    </section>
  )
}

/** Label + value line inside an opened row */
function SeeIt({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-expanded={on} onClick={onClick} className={`mt-1.5 min-h-11 w-full rounded-xl text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${on ? 'bg-slate-200 text-slate-800' : 'bg-blue-50 text-[#1746b8]'}`}>
      <Eye className="w-4 h-4" /> {on ? 'Hide Picture' : 'See It vs 90 MPH Avg'}
    </button>
  )
}
/** Do and don't for the move down the mound */
function MoveTips() {
  const list = (title: string, items: string[], good: boolean) => (
    <div className="min-w-0">
      <div className={`text-[13px] font-black ${good ? 'text-emerald-800' : 'text-red-800'}`}>{title}</div>
      <ul className="mt-1 space-y-1">
        {items.map((t) => (
          <li key={t} className="flex gap-1.5 text-[13px] font-semibold leading-snug text-slate-800">
            <span aria-hidden="true" className={`font-black ${good ? 'text-emerald-600' : 'text-red-600'}`}>{good ? '✓' : '✕'}</span>
            <span className="min-w-0">{t}</span>
          </li>
        ))}
      </ul>
    </div>
  )
  return (
    <div>
      <div className="text-sm font-bold text-slate-900 mb-1.5">Moving Down the Mound</div>
      <div className="grid grid-cols-2 gap-3">
        {list('Hard Throwers Do', MOVE_TIPS.do, true)}
        {list('Hard Throwers Don’t', MOVE_TIPS.dont, false)}
      </div>
    </div>
  )
}
function Line({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-1">
      <span className="w-[92px] shrink-0 text-[11px] font-black tracking-wider text-slate-500 uppercase pt-px">{k}</span>
      <span className="flex-1 text-[13px] font-semibold text-slate-800 leading-snug">{v}</span>
    </div>
  )
}
const perText = (m: { per1: number; unit: string; dir: string }) =>
  m.unit === ' m/s' ? `${m.per1.toFixed(2)} m/s faster ≈ +1 mph` : m.unit === '%' ? `${m.per1}% of height more ≈ +1 mph` : `${Math.round(m.per1)}° ${m.dir === 'more' ? 'more' : 'closer to the 90 mph avg'} ≈ +1 mph`

/** Recommended drills: what to fix, in order, with a short progression for each (goal, how, cues, when to move on) */
function DrillPlan({ fixes, lib, onClose }: { fixes: Fix[]; lib: Map<DrillKey, Lib>; onClose: () => void }) {
  const [fix, setFix] = useState(0)
  // one drill open at a time, so only one video loads
  const [open, setOpen] = useState<number | null>(0)
  const [cause, setCause] = useState(0)
  /** Hip check before Roll-Ins: null = not answered */
  const [hip, setHip] = useState<'ok' | 'tight' | null>(null)
  const { card } = useDrillCards()
  const f = fixes[fix]
  const c0 = f.causes?.[cause]
  const all = c0?.steps ?? f.steps
  const gated = all.some((s) => s.card.hip)
  // Its own full page, with the report hidden behind it: as a sheet inside the report, iPhones showed a strip of the report below it
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  useBackClose(onClose)
  const steps = hip === 'tight' ? all.filter((s) => !s.card.hip).map((s, i) => ({ ...s, step: i === 0 ? 'Main Drill' : s.step })) : all
  return createPortal(
    <div ref={page} className="gen-page fixed inset-0 z-[85] bg-[#f2f2f7] text-slate-900 overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label="Your Drill Plan">
      <div className="w-full max-w-lg mx-auto">
        <div className="sticky top-0 z-10 bg-[#f2f2f7] px-4 pb-2" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
          <div className="flex items-center">
            <div className="flex-1 text-2xl font-bold tracking-tight">Your Drill Plan</div>
            <button type="button" aria-label="Close" onClick={onClose} className="w-9 h-9 rounded-full bg-[#e5e5ea] flex items-center justify-center cursor-pointer">
              <X className="w-[18px] h-[18px]" strokeWidth={2.5} />
            </button>
          </div>
          <div className="flex gap-2 mt-2 overflow-x-auto no-scrollbar" role="tablist">
            {fixes.map((x, i) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={i === fix}
                onClick={() => {
                  setFix(i)
                  setCause(0)
                  setOpen(0)
                }}
                className={`shrink-0 px-3 h-9 rounded-full text-[13px] font-bold cursor-pointer ${i === fix ? 'bg-[#1746b8] text-white' : 'bg-white text-slate-700'}`}
              >
                {i + 1}. {x.tab}
              </button>
            ))}
          </div>
        </div>
        <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-1 space-y-3">
          <section className="bg-white rounded-2xl p-4">
            <div className="text-xs font-bold text-[#1746b8]">{fix === 0 ? 'Start Here' : `Fix ${fix + 1}`} · {f.phase}</div>
            <div className="text-xl font-bold leading-tight">{f.title}</div>
            <ul className="mt-2 space-y-1">
              {f.misses.map((m) => (
                <li key={m} className="text-sm font-semibold text-slate-700">{m}</li>
              ))}
            </ul>
            <p className="text-[15px] text-slate-600 leading-relaxed mt-2">{f.why}</p>
            {f.note && <p className="text-sm font-semibold text-amber-900 bg-amber-50 rounded-xl px-3 py-2 mt-3">{f.note}</p>}
          </section>
          {MOVE_FIXES.includes(f.id) && (
            <section className="bg-white rounded-2xl p-4">
              <MoveTips />
            </section>
          )}
          {f.causes && (
            <section className="bg-white rounded-2xl p-4">
              <div className="text-sm font-bold text-slate-900">Find the Cause, in This Order</div>
              <div className="grid grid-cols-3 gap-1.5 mt-2" role="tablist" aria-label="Cause">
                {f.causes.map((x, i) => (
                  <button
                    key={x.id}
                    type="button"
                    role="tab"
                    aria-selected={i === cause}
                    onClick={() => {
                      setCause(i)
                      setOpen(0)
                    }}
                    className={`min-h-11 px-1.5 rounded-xl text-[13px] font-bold leading-tight cursor-pointer ${i === cause ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-700'}`}
                  >
                    {i + 1}. {x.name}
                    {x.on && <span className={`block text-[10px] font-extrabold ${i === cause ? 'text-blue-100' : 'text-orange-700'}`}>Seen on Video</span>}
                  </button>
                ))}
              </div>
              <p className="text-[15px] text-slate-700 leading-snug mt-2.5">{c0!.look}</p>
            </section>
          )}
          {gated && (
            <section className="bg-white rounded-2xl p-4">
              <div className="text-sm font-bold text-slate-900">Hip Check Before Roll-Ins</div>
              <p className="text-[15px] text-slate-700 leading-snug mt-0.5">Sit with your knees bent. Keep the back-leg knee still and swing that foot out to the side. Hold a phone level on the shin.</p>
              <div className="grid grid-cols-2 gap-2 mt-2.5">
                {([['ok', '25° or More'], ['tight', 'Under 25°']] as const).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={hip === k}
                    onClick={() => {
                      setHip(hip === k ? null : k)
                      setOpen(0)
                    }}
                    className={`h-11 rounded-xl text-sm font-bold cursor-pointer ${hip === k ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-700'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {hip === 'tight' && <p className="text-sm font-semibold text-amber-900 bg-amber-50 rounded-xl px-3 py-2 mt-2.5">Skip Roll-Ins for now. Start with the drill below and tell your coach.</p>}
            </section>
          )}
          {steps.map((st, i) => {
            const c = card(st.key)
            const v = lib.get(st.key)?.video_url
            const on = open === i
            return (
              <section key={`${f.id}-${st.key}`} className="bg-white rounded-2xl overflow-hidden">
                <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : i)} className="w-full flex items-center gap-3 p-3 text-left cursor-pointer">
                  <VideoThumb url={v} className="w-16 h-11 shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-bold text-slate-500">{st.step}</span>
                    <span className="block text-[17px] font-bold leading-tight">{c.name}</span>
                  </span>
                  <ChevronDown className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${on ? 'rotate-180' : ''}`} />
                </button>
                {on && (
                  <>
                    {v ? <VideoEmbed url={v} title={c.name} /> : <div className="aspect-video bg-slate-200 flex items-center justify-center text-sm font-semibold text-slate-500">Video coming soon</div>}
                    <div className="p-4 space-y-3 text-[15px] leading-relaxed text-slate-700">
                      <div>
                        <div className="text-sm font-bold text-slate-900">Goal</div>
                        {c.goal}
                      </div>
                      <div className="text-sm font-semibold text-[#1746b8]">{c.dose}</div>
                      <div>
                        <div className="text-sm font-bold text-slate-900">How To Do It</div>
                        <ol className="list-decimal pl-5 space-y-0.5">
                          {c.how.map((h) => (
                            <li key={h}>{h}</li>
                          ))}
                        </ol>
                      </div>
                      <div>
                        <div className="text-sm font-bold text-slate-900">Cue</div>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {c.cues.slice(0, 1).map((q) => (
                            <span key={q} className="px-2.5 py-1 rounded-lg bg-[#1746b8]/10 text-[#113694] text-sm font-bold">{q}</span>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm font-bold text-red-800">Watch Out For</div>
                        {c.miss}
                      </div>
                      {c.care && <p className="text-sm font-semibold text-amber-900 bg-amber-50 rounded-xl px-3 py-2">{c.care}</p>}
                      <EditCard k={st.key} />
                    </div>
                  </>
                )}
              </section>
            )
          })}
          <section className="bg-white rounded-2xl p-4">
            <div className="text-sm font-bold text-slate-900">Add the Next Drill When</div>
            <p className="text-[15px] text-slate-700 mt-0.5">It looks and feels right for two sessions in a row.</p>
            <div className="text-sm font-bold text-slate-900 mt-3">Goal for Your Next Check</div>
            <p className="text-[15px] text-slate-700 mt-0.5">{f.next}</p>
            <p className="text-sm text-slate-600 mt-3">Stop if your arm or hip hurts, and tell your coach.</p>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  )
}
