'use client'

// Arsenal Report: a pitcher's Rapsodo bullpens as one report. Inspired by Driveline, Tread, FanGraphs and Baseball Savant.

import { Fragment, useEffect, useMemo, useState } from 'react'
import { Check, Link2, Share } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { prettyDate } from '@/lib/training'
import SpinBall from './SpinBall'
import {
  arsenalStuff,
  armSlot,
  fastballSlot,
  newUnit,
  SHOULDER_FT,
  SHOULDER_X_FT,
  armAngle,
  calibrate,
  estimateBreak,
  clockLabel,
  handOf,
  insights,
  mean,
  maxOf,
  PITCH,
  PITCH_COLS,
  pitchInfo,
  sd,
  stuffColor,
  stuffOf,
  stuffPlus,
  summarize,
  xrv,
  xrvOf,
  ZONE,
  type RPitch,
  type TypeSummary,
} from '@/lib/rapsodo'

type Team = { k: string; pitch_type: string; n: number; velo: number; max_velo: number; ivb: number; hb: number; spin: number; eff: number; ext: number; stuff: number | null; rel_side: number }
type Scope = 'latest' | '30d' | 'all' | string

const card = 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs'
const h2 = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-500'
const f1 = (v: number | null | undefined, d = 1) => (v == null ? '–' : v.toFixed(d))

export default function ArsenalReport({ athleteId, name, canEdit = false }: { athleteId: string; name: string; canEdit?: boolean }) {
  const [all, setAll] = useState<RPitch[] | null>(null)
  const [team, setTeam] = useState<Team[]>([])
  const [scope, setScope] = useState<Scope>('all')

  useEffect(() => {
    let cancelled = false
    const sb = createClient()
    ;(async () => {
      const out: RPitch[] = []
      for (let from = 0; ; from += 1000) {
        // "name:<Rapsodo name>" = a pitcher not on the roster (no account), matched by name
        const base = sb.from('rapsodo_pitches').select(PITCH_COLS)
        const q = athleteId.startsWith('name:') ? base.is('athlete_id', null).ilike('player_name', athleteId.slice(5).replace(/[%_\\]/g, (c) => `\\${c}`)) : base.eq('athlete_id', athleteId)
        const { data } = await q.order('pitched_at').range(from, from + 999)
        const rows = ((data as RPitch[]) || []).map((r) => {
          const o = { ...r } as Record<string, unknown>
          for (const k of Object.keys(o)) if (typeof o[k] === 'string' && /^-?\d+(\.\d+)?$/.test(o[k] as string) && !['unique_id', 'spin_dir', 'player_name', 'pitch_type', 'session_date', 'pitched_at'].includes(k)) o[k] = Number(o[k])
          o.stuff_plus = stuffOf(o as RPitch)
          return o as RPitch
        })
        out.push(...rows)
        if (!data || data.length < 1000) break
      }
      const { data: t } = await sb.rpc('rapsodo_team', { p_since: '2000-01-01' })
      if (cancelled) return
      setAll(out)
      setTeam(((t as Team[]) || []).map((x) => ({ ...x, n: Number(x.n), velo: Number(x.velo), ivb: Number(x.ivb), hb: Number(x.hb), rel_side: Number(x.rel_side), stuff: x.stuff == null ? null : Number(x.stuff) })))
    })()
    return () => {
      cancelled = true
    }
  }, [athleteId])

  const sessions = useMemo(() => [...new Set((all || []).map((p) => p.session_date))].sort().reverse(), [all])
  const ps = useMemo(() => {
    if (!all) return []
    if (scope === 'all') return all
    if (scope === 'latest') return all.filter((p) => p.session_date === sessions[0])
    if (scope === '30d') {
      const cut = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)
      return all.filter((p) => p.session_date >= cut)
    }
    return all.filter((p) => p.session_date === scope)
  }, [all, scope, sessions])
  const sum = useMemo(() => summarize(ps), [ps])
  const hand = useMemo(() => handOf(all || []), [all])

  if (!all) return <div className="h-72 rounded-3xl bg-white/60 animate-pulse" />
  if (!all.length)
    return (
      <section className={card}>
        <p className="text-sm font-bold text-slate-700">No Rapsodo bullpens yet.</p>
        <p className="text-xs text-slate-500 mt-1">Once a coach imports your Rapsodo pitches, your Arsenal Report shows up here.</p>
      </section>
    )

  const stuff = arsenalStuff(sum)
  const fbMax = maxOf(ps.filter((p) => pitchInfo(p.pitch_type).fam === 'fb').map((p) => p.velo))
  const best = [...sum].filter((s) => s.stuff != null && s.n >= 3).sort((a, b) => (b.stuff ?? 0) - (a.stuff ?? 0))[0]
  const scopeLabel = scope === 'all' ? 'All-Time' : scope === 'latest' ? `Latest pen · ${prettyDate(sessions[0], { month: 'short', day: 'numeric', year: 'numeric' })}` : scope === '30d' ? 'Last 30 days' : prettyDate(scope, { month: 'short', day: 'numeric', year: 'numeric' })

  return (
    <div className="space-y-4">
      {/* hero */}
      <section className="rounded-3xl p-5 text-white shadow-sm bg-gradient-to-br from-[#0b1530] to-[#1746b8]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200">Arsenal Report · {hand}HP</div>
            <div className="text-2xl font-black tracking-tight truncate">{name}</div>
            <div className="text-[11px] font-semibold text-blue-100">
              {ps.length} pitches · {new Set(ps.map((p) => p.session_date)).size} {new Set(ps.map((p) => p.session_date)).size === 1 ? 'bullpen' : 'bullpens'} · {scopeLabel}
            </div>
          </div>
          <div className="text-center shrink-0">
            <div className="w-16 h-16 rounded-full border-[6px] flex items-center justify-center text-xl font-black" style={{ borderColor: stuffColor(stuff) }}>
              {stuff == null ? '–' : Math.round(stuff)}
            </div>
            <div className="text-[10px] font-bold text-blue-100 mt-1">Stuff+ · HS avg 100</div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-4">
          <div className="rounded-2xl bg-white/10 py-2 text-center">
            <div className="text-lg font-black leading-none">{ps.length}</div>
            <div className="text-[10px] font-bold text-blue-100 mt-1"># of Pitches</div>
          </div>
          <div className="rounded-2xl bg-white/10 py-2 text-center px-1">
            <div className="text-lg font-black leading-none truncate">{best ? pitchInfo(best.type).label : '–'}</div>
            <div className="text-[10px] font-bold text-blue-100 mt-1">{best ? `Best Pitch · ${Math.round(best.stuff!)}` : 'Best Pitch'}</div>
          </div>
          <div className="rounded-2xl bg-white/10 py-2 text-center">
            <div className="text-lg font-black leading-none">{fbMax == null ? '–' : fbMax.toFixed(1)}</div>
            <div className="text-[10px] font-bold text-blue-100 mt-1">Max Velo</div>
          </div>
        </div>
      </section>

      {/* scope */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {(
          [
            ['latest', 'Latest Pen'],
            ['30d', 'Last 30 Days'],
            ['all', 'All-Time'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setScope(k)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer border ${scope === k ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
            {l}
          </button>
        ))}
        <select value={sessions.includes(scope) ? scope : ''} onChange={(e) => e.target.value && setScope(e.target.value)} className="shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold border border-slate-200 bg-white text-slate-600" aria-label="Pick a bullpen">
          <option value="">Pick a Bullpen…</option>
          {sessions.map((s) => (
            <option key={s} value={s}>{prettyDate(s, { month: 'short', day: 'numeric', year: 'numeric' })} · {all.filter((p) => p.session_date === s).length} pitches</option>
          ))}
        </select>
      </div>

      {ps.length === 0 ? (
        <section className={card}><p className="text-xs text-slate-500">No pitches in this range.</p></section>
      ) : (
        <>
          <ArsenalTable sum={sum} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0">
            <MovementPlot ps={ps} sum={sum} team={team} hand={hand} />
            <SpinLab sum={sum} />
            <ReleasePlot ps={ps} sum={sum} hand={hand} />
            <LocationMap ps={ps} sum={sum} hand={hand} />
          </div>
          <Insights sum={sum} ps={ps} hand={hand} />
          <MlbComps sum={sum} ps={ps} hand={hand} />
          <Trends all={all} />
          <BullpenLog
            all={all}
            sessions={sessions}
            pick={sessions.includes(scope) ? scope : sessions[0]}
            hand={hand}
            onEdit={canEdit ? (uid, next) => setAll((l) => (l || []).flatMap((x) => (x.unique_id !== uid ? [x] : next ? [next] : []))) : undefined}
          />
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
function Chip({ type }: { type: string }) {
  const p = pitchInfo(type)
  return (
    <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-900">
      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} />
      {p.label}
    </span>
  )
}

function ArsenalTable({ sum }: { sum: TypeSummary[] }) {
  const slot = fastballSlot(sum, [])
  const cols: [string, (s: TypeSummary) => string][] = [
    ['Use', (s) => `${Math.round(s.usage * 100)}%`],
    ['Velo', (s) => f1(s.velo)],
    ['Max', (s) => f1(s.maxVelo)],
    ['IVB', (s) => f1(s.ivb)],
    ['HB', (s) => f1(s.hb)],
    ['Spin', (s) => (s.spin == null ? '–' : String(Math.round(s.spin)))],
    ['Eff', (s) => (s.eff == null ? '–' : `${Math.round(s.eff)}%`)],
    ['Axis', (s) => clockLabel(s.axis)],
    ['Rel H', (s) => f1(s.relH)],
    ['Ext', (s) => f1(s.ext)],
    ['Arm', (s) => (s.arm == null ? '–' : `${Math.round(s.arm)}°`)],
    ['Str%', (s) => (s.strike == null ? '–' : `${Math.round(s.strike * 100)}`)],
  ]
  return (
    <section className={card}>
      <div className={h2}>Arsenal</div>
      <div className="overflow-x-auto -mx-4 px-4 mt-2">
        <table className="w-full text-xs min-w-[680px]">
          <thead>
            <tr className="text-[10px] font-extrabold uppercase text-slate-400">
              <th className="text-left py-1.5 sticky left-0 bg-white min-w-[92px]">Pitch</th>
              <th className="text-right pl-2">#</th>
              {cols.map(([k]) => (
                <th key={k} className="text-right px-1">{k}</th>
              ))}
              <th className="text-right">Stuff+</th>
            </tr>
          </thead>
          <tbody>
            {sum.map((s) => (
              <tr key={s.type} className="border-t border-slate-100">
                <td className="py-2 sticky left-0 bg-white pr-2 min-w-[92px] whitespace-nowrap"><Chip type={s.type} /></td>
                <td className="text-right font-bold text-slate-500 pl-2">{s.n}</td>
                {cols.map(([k, fn]) => (
                  <td key={k} className="text-right px-1 font-bold text-slate-800 tabular-nums">
                    {k === 'Arm' && slot != null && s.arm != null && pitchInfo(s.type).fam !== 'fb' && Math.abs(s.arm - slot) >= 5 ? (
                      <span className={`px-1 rounded ${Math.abs(s.arm - slot) >= 10 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`} title={`${Math.round(Math.abs(s.arm - slot))}° off the fastball slot`}>{fn(s)}</span>
                    ) : (
                      fn(s)
                    )}
                  </td>
                ))}
                <td className="text-right">
                  <span className="inline-block min-w-9 px-1.5 py-0.5 rounded-lg text-white font-black text-center" style={{ background: stuffColor(s.stuff) }}>{s.stuff == null ? '–' : Math.round(s.stuff)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] font-semibold text-slate-400 mt-2">IVB / HB = induced vertical and horizontal break (in), pitcher’s view. Eff = spin efficiency. Axis = spin direction. Arm = arm angle (estimated from release; amber/red = 5°/10°+ off the fastball slot). Stuff+ (Rapsodo, rescaled): 100 = average high school pitcher.</p>
    </section>
  )
}

// ---------------------------------------------------------------------------
function MovementPlot({ ps, sum, team, hand }: { ps: RPitch[]; sum: TypeSummary[]; team: Team[]; hand: 'R' | 'L' }) {
  const S = 300,
    R = 26
  const X = (hb: number) => S / 2 + (hb / R) * (S / 2 - 12)
  const Y = (ivb: number) => S / 2 - (ivb / R) * (S / 2 - 12)
  // Staff average shapes (anonymous): every pitcher's break turned to arm side, averaged, then drawn on this pitcher's arm side (mirrored for lefties)
  const [showStaff, setShowStaff] = useState(() => {
    try {
      return localStorage.getItem('generals.arsenalStaffAvg') !== '0'
    } catch {
      return true
    }
  })
  const toggleStaff = (on: boolean) => {
    setShowStaff(on)
    try {
      localStorage.setItem('generals.arsenalStaffAvg', on ? '1' : '0')
    } catch {}
  }
  const ghosts = useMemo(() => {
    const by = new Map<string, { ivb: number; arm: number }[]>()
    team.forEach((t) => by.set(t.pitch_type, [...(by.get(t.pitch_type) || []), { ivb: t.ivb, arm: t.rel_side < 0 ? -t.hb : t.hb }]))
    return [...by.entries()].map(([type, l]) => ({ type, ivb: mean(l.map((x) => x.ivb)) ?? 0, hb: (hand === 'R' ? 1 : -1) * (mean(l.map((x) => x.arm)) ?? 0) }))
  }, [team, hand])
  const arm = armSlot(ps)
  const armSide = hand === 'R' ? 1 : -1
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <div className={h2}>Movement</div>
        <label className="text-[10px] font-bold text-slate-500 flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showStaff} onChange={(e) => toggleStaff(e.target.checked)} />
          Staff Avg <span className="text-slate-400">(dashed{hand === 'L' ? ', mirrored' : ''})</span>
        </label>
      </div>
      <svg viewBox={`0 0 ${S} ${S}`} className="w-full mt-2">
        {[-20, -10, 10, 20].map((v) => (
          <g key={v}>
            <line x1={X(v)} y1="8" x2={X(v)} y2={S - 8} stroke="#e2e8f0" />
            <line x1="8" y1={Y(v)} x2={S - 8} y2={Y(v)} stroke="#e2e8f0" />
            <text x={X(v)} y={S - 2} textAnchor="middle" fontSize="9" fill="#94a3b8">{v}</text>
            <text x="2" y={Y(v) + 3} fontSize="9" fill="#94a3b8">{v}</text>
          </g>
        ))}
        <line x1={S / 2} y1="8" x2={S / 2} y2={S - 8} stroke="#94a3b8" />
        <line x1="8" y1={S / 2} x2={S - 8} y2={S / 2} stroke="#94a3b8" />
        {arm != null && (
          <g>
            <line x1={S / 2} y1={S / 2} x2={S / 2 + armSide * Math.cos((arm * Math.PI) / 180) * 140} y2={S / 2 - Math.sin((arm * Math.PI) / 180) * 140} stroke="#64748b" strokeDasharray="5 4" strokeWidth="1.5" />
            <text x={S / 2 + armSide * Math.cos((arm * Math.PI) / 180) * 122} y={S / 2 - Math.sin((arm * Math.PI) / 180) * 122 - 6} textAnchor="middle" fontSize="10" fontWeight="800" fill="#64748b">{Math.round(arm)}° arm</text>
          </g>
        )}
        {showStaff && ghosts.map((g) => (
          <ellipse key={g.type} cx={X(g.hb)} cy={Y(g.ivb)} rx="14" ry="11" fill="none" stroke={pitchInfo(g.type).color} strokeWidth="2" strokeDasharray="4 3" opacity="0.7" />
        ))}
        {ps.map((p, i) => (p.ivb == null || p.hb == null ? null : <circle key={i} cx={X(p.hb)} cy={Y(p.ivb)} r="3" fill={pitchInfo(p.pitch_type).color} opacity="0.55" />))}
        {sum.map((s) =>
          s.ivb == null || s.hb == null ? null : (
            <g key={s.type}>
              <ellipse cx={X(s.hb)} cy={Y(s.ivb)} rx={Math.max(6, ((s.hbSd ?? 2) / R) * (S / 2))} ry={Math.max(6, ((s.ivbSd ?? 2) / R) * (S / 2))} fill={pitchInfo(s.type).color} fillOpacity="0.18" stroke={pitchInfo(s.type).color} strokeWidth="2" />
              <circle cx={X(s.hb)} cy={Y(s.ivb)} r="6" fill={pitchInfo(s.type).color} stroke="#0f172a" strokeWidth="1.5" />
            </g>
          )
        )}
        <text x={hand === 'R' ? S - 10 : 10} y={S - 14} textAnchor={hand === 'R' ? 'end' : 'start'} fontSize="10" fontWeight="800" fill="#64748b">{hand === 'R' ? 'Arm side →' : '← Arm side'}</text>
      </svg>
      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
        {sum.map((s) => (
          <span key={s.type} className="text-[11px]"><Chip type={s.type} /></span>
        ))}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
/** gyro: signed degrees (Rapsodo's Gyro Degree); kept in step with efficiency (eff ≈ cos gyro) when either slider moves */
type Adj = { clock: number; eff: number; spin: number; velo: number; gyro: number }
function SpinLab({ sum }: { sum: TypeSummary[] }) {
  const usable = sum.filter((s) => s.axis != null)
  const [type, setType] = useState(usable[0]?.type ?? '')
  const s = usable.find((x) => x.type === type) ?? usable[0]
  const [view, setView] = useState<'pitcher' | 'catcher'>('pitcher')
  const defaultSeams = (t: string) => (['TwoSeamFastball', 'Sinker', 'ChangeUp', 'Splitter'].includes(t) ? '2' : '4')
  const [seams, setSeams] = useState<'4' | '2' | null>(null)
  const [speed, setSpeed] = useState(1 / 40)
  const [adj, setAdj] = useState<Adj | null>(null)
  if (!s) return null
  const effGyro = (e: number) => (Math.acos(Math.max(0, Math.min(1, e / 100))) * 180) / Math.PI
  const actual: Adj = { clock: s.axis ?? 12, eff: s.eff ?? 100, spin: s.spin ?? 2000, velo: s.velo ?? 75, gyro: s.gyro ?? effGyro(s.eff ?? 100) }
  const cur = adj ?? actual
  const c = calibrate(s)
  const est = estimateBreak(cur.clock, cur.eff, cur.spin, cur.velo, c)
  const stuffNow = s.stuff
  const stuffEst = stuffPlus(s.type, cur.velo, est.ivb, est.hb, s.ext, s.relH, cur.eff)
  // shift by the model's gap on the real pitch so Reset-state numbers line up with the table
  const stuffBase = stuffPlus(s.type, actual.velo, estimateBreak(actual.clock, actual.eff, actual.spin, actual.velo, c).ivb, estimateBreak(actual.clock, actual.eff, actual.spin, actual.velo, c).hb, s.ext, s.relH, actual.eff)
  const stuffWhatIf = stuffEst == null ? null : stuffNow != null && stuffBase != null ? Math.max(0, Math.min(200, stuffNow + (stuffEst - stuffBase))) : stuffEst
  const seam = seams ?? defaultSeams(s.type)
  const gyro = Math.abs(cur.gyro)
  const gSign = cur.gyro < 0 ? -1 : 1
  const ssw = s.axis != null && s.moveAxis != null ? Math.abs(((s.axis - s.moveAxis + 18) % 12) - 6) * 30 : null
  const seg = (on: boolean) => `px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'text-slate-500'}`
  const color = pitchInfo(s.type).color
  const slider = (label: string, k: keyof Adj, min: number, max: number, step: number, show: string) => (
    <label className="block">
      <div className="flex justify-between text-[10px] font-extrabold text-slate-500"><span>{label}</span><span className="text-slate-900">{show}</span></div>
      <input type="range" min={min} max={max} step={step} value={cur[k]} onChange={(e) => setAdj({ ...cur, [k]: Number(e.target.value) })} className="w-full accent-[#1746b8]" />
    </label>
  )
  const d = (v: number, a: number | null) => (a == null ? '' : `${v - a >= 0 ? '+' : ''}${(v - a).toFixed(1)}`)
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <div className={h2}>Spin Lab</div>
        <div className="flex p-0.5 rounded-xl bg-slate-100">
          <button type="button" onClick={() => setView('pitcher')} className={seg(view === 'pitcher')}>Pitcher</button>
          <button type="button" onClick={() => setView('catcher')} className={seg(view === 'catcher')}>Catcher</button>
        </div>
      </div>
      <div className="flex gap-1.5 overflow-x-auto py-2 -mx-1 px-1">
        {usable.map((x) => (
          <button key={x.type} type="button" onClick={() => { setType(x.type); setSeams(null); setAdj(null) }} className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${x.type === s.type ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white'}`}>
            <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: pitchInfo(x.type).color }} />
            {pitchInfo(x.type).label}
          </button>
        ))}
      </div>
      <SpinBall spin={{ clock: cur.clock, eff: cur.eff, rpm: cur.spin, color, gyro: cur.gyro }} view={view} seams={seam} speed={speed} size={230} />
      <div className="grid grid-cols-4 gap-1.5 mt-2 text-center">
        {[
          ['Spin', `${Math.round(cur.spin)}`],
          ['Axis', clockLabel(cur.clock)],
          ['Eff', `${Math.round(cur.eff)}%`],
          ['Gyro', `${Math.round(cur.gyro)}°`],
        ].map(([k, v]) => (
          <div key={k} className={`rounded-xl py-1.5 ${adj ? 'bg-amber-50' : 'bg-slate-50'}`}>
            <div className="text-sm font-black text-slate-900">{v}</div>
            <div className="text-[10px] font-bold text-slate-500">{k}</div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 mt-2">
        <div className="flex p-0.5 rounded-xl bg-slate-100">
          <button type="button" onClick={() => setSeams('4')} className={seg(seam === '4')}>4-Seam</button>
          <button type="button" onClick={() => setSeams('2')} className={seg(seam === '2')}>2-Seam</button>
        </div>
        <label className="flex-1 flex items-center gap-2 text-[10px] font-bold text-slate-500">
          Speed
          <input type="range" min={0.005} max={0.08} step={0.005} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="flex-1 accent-[#1746b8]" />
        </label>
      </div>

      {/* What-if: change the spin and see the break */}
      <div className="mt-3 rounded-2xl border border-slate-200 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-extrabold text-slate-900">What If… <span className="font-semibold text-slate-400">change spin, see the break</span></div>
          {adj ? (
            <button type="button" onClick={() => setAdj(null)} className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-extrabold cursor-pointer">Reset</button>
          ) : (
            <button type="button" onClick={() => setAdj({ ...actual })} className="px-2.5 py-1 rounded-lg bg-[#1746b8] text-white text-[11px] font-extrabold cursor-pointer">Adjust</button>
          )}
        </div>
        {adj && (
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            <label className="block">
              <div className="flex justify-between text-[10px] font-extrabold text-slate-500"><span>Efficiency</span><span className="text-slate-900">{Math.round(cur.eff)}%</span></div>
              <input type="range" min={0} max={100} step={0.1} value={cur.eff} onChange={(e) => { const v = Number(e.target.value); setAdj({ ...cur, eff: v, gyro: gSign * effGyro(v) }) }} className="w-full accent-[#1746b8]" />
            </label>
            {/* Gyro degree is the other side of efficiency: efficiency ≈ cos(gyro). Moving either moves both. */}
            <label className="block">
              <div className="flex justify-between text-[10px] font-extrabold text-slate-500"><span>Gyro Degree</span><span className="text-slate-900">{Math.round(gyro)}°</span></div>
              <input
                type="range"
                min={0}
                max={90}
                step={1}
                value={Math.round(gyro)}
                onChange={(e) => { const g = Number(e.target.value); setAdj({ ...cur, gyro: gSign * g, eff: Math.round(Math.cos((g * Math.PI) / 180) * 1000) / 10 }) }}
                className="w-full accent-[#1746b8]"
              />
            </label>
            {slider('Spin Axis', 'clock', 0.25, 12, 0.25, clockLabel(cur.clock))}
            {slider('Spin Rate', 'spin', 500, 3200, 10, `${Math.round(cur.spin)} rpm`)}
            <div className="col-span-2">{slider('Velo', 'velo', 50, 95, 0.5, `${cur.velo.toFixed(1)} mph`)}</div>
          </div>
        )}
        <div className="flex items-center gap-3">
          <BreakPlot actual={{ ivb: s.ivb, hb: s.hb }} est={adj ? est : null} color={color} />
          <div className="flex-1 grid grid-cols-2 gap-1.5 text-center">
            <div className="col-span-2 rounded-xl py-1.5 text-white" style={{ background: stuffColor(adj ? stuffWhatIf : stuffNow) }}>
              <div className="text-base font-black leading-tight">{(adj ? stuffWhatIf : stuffNow) == null ? '–' : Math.round((adj ? stuffWhatIf : stuffNow) as number)}</div>
              <div className="text-[10px] font-bold opacity-90">{adj ? 'Est. Stuff+' : 'Stuff+'}{adj && stuffWhatIf != null && stuffNow != null ? ` · ${stuffWhatIf - stuffNow >= 0 ? '+' : ''}${Math.round(stuffWhatIf - stuffNow)}` : ''}</div>
            </div>
            <div className="rounded-xl bg-slate-50 py-1.5">
              <div className="text-sm font-black">{adj ? est.ivb.toFixed(1) : f1(s.ivb)}</div>
              <div className="text-[10px] font-bold text-slate-500">{adj ? 'Est. IVB' : 'IVB'}</div>
              {adj && <div className="text-[10px] font-black text-amber-600">{d(est.ivb, s.ivb)}</div>}
            </div>
            <div className="rounded-xl bg-slate-50 py-1.5">
              <div className="text-sm font-black">{adj ? est.hb.toFixed(1) : f1(s.hb)}</div>
              <div className="text-[10px] font-bold text-slate-500">{adj ? 'Est. HB' : 'HB'}</div>
              {adj && <div className="text-[10px] font-black text-amber-600">{d(est.hb, s.hb)}</div>}
            </div>
          </div>
        </div>
        {adj && <p className="text-[10px] font-semibold text-slate-400">Estimate: break grows with spin × efficiency and shrinks with velo; more gyro = less efficiency = less break. Pointed along the spin axis (tuned to this pitch’s real numbers). Real pitches can differ (seam effects).</p>}
      </div>

      <p className="text-[10px] font-semibold text-slate-400 mt-2">
        Slowed way down. Colored line = spin axis; arrow = where spin pushes the ball. Gyro = the bullet-spin part that doesn’t move the ball.
        {ssw != null && ssw > 25 ? ` This pitch moves ${Math.round(ssw)}° off its spin direction, a sign of seam-shifted wake.` : ''}
      </p>
    </section>
  )
}

/** Small IVB × HB plot: actual (ring) vs what-if estimate (filled) */
function BreakPlot({ actual, est, color }: { actual: { ivb: number | null; hb: number | null }; est: { ivb: number; hb: number } | null; color: string }) {
  const S = 110,
    R = 25
  const P = (hb: number, ivb: number) => [S / 2 + (hb / R) * (S / 2 - 6), S / 2 - (ivb / R) * (S / 2 - 6)]
  const a = actual.ivb != null && actual.hb != null ? P(actual.hb, actual.ivb) : null
  const e = est ? P(est.hb, est.ivb) : null
  return (
    <svg viewBox={`0 0 ${S} ${S}`} width={S} height={S} className="shrink-0">
      <rect x="0.5" y="0.5" width={S - 1} height={S - 1} rx="10" fill="#f8fafc" stroke="#e2e8f0" />
      <line x1={S / 2} y1="6" x2={S / 2} y2={S - 6} stroke="#cbd5e1" />
      <line x1="6" y1={S / 2} x2={S - 6} y2={S / 2} stroke="#cbd5e1" />
      {a && <circle cx={a[0]} cy={a[1]} r="6" fill="none" stroke={color} strokeWidth="2.5" />}
      {a && e && <line x1={a[0]} y1={a[1]} x2={e[0]} y2={e[1]} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="3 2" />}
      {e && <circle cx={e[0]} cy={e[1]} r="6" fill={color} stroke="#0f172a" strokeWidth="1.5" />}
      <text x={S - 8} y={S - 8} textAnchor="end" fontSize="8" fill="#94a3b8">HB</text>
      <text x="8" y="14" fontSize="8" fill="#94a3b8">IVB</text>
    </svg>
  )
}

// ---------------------------------------------------------------------------
type View = 'pitcher' | 'catcher'
function ViewToggle({ view, setView }: { view: View; setView: (v: View) => void }) {
  const seg = (on: boolean) => `px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'text-slate-500'}`
  return (
    <div className="flex p-0.5 rounded-xl bg-slate-100">
      <button type="button" onClick={() => setView('pitcher')} className={seg(view === 'pitcher')}>Pitcher</button>
      <button type="button" onClick={() => setView('catcher')} className={seg(view === 'catcher')}>Catcher</button>
    </div>
  )
}

/** Release point on the mound: from behind (pitcher), from the plate (catcher) or from the side (extension) */
function ReleasePlot({ ps, sum, hand }: { ps: RPitch[]; sum: TypeSummary[]; hand: 'R' | 'L' }) {
  const [view, setView] = useState<View | 'side'>('pitcher')
  const arm = armSlot(ps)
  const sgn = hand === 'R' ? 1 : -1
  const nu = ps.filter(newUnit)
  const base = nu.length >= 10 ? nu : ps
  const relH = mean(base.map((p) => p.rel_height)),
    relS = mean(base.map((p) => p.rel_side))
  const W = 320,
    H = 250
  const m = view === 'catcher' ? -1 : 1
  const X = (side: number) => W / 2 + ((m * side) / 4.2) * (W / 2 - 8)
  const Y = (h: number) => H - 22 - (h / 7.2) * (H - 34)
  const rh = sd(ps.map((p) => p.rel_height)),
    rs = sd(ps.map((p) => p.rel_side))
  // Side view: only real extension readings (older Rapsodo unit reported ~1.8 ft)
  const ext = ps.filter((p) => p.extension != null && p.extension >= 4 && p.extension <= 8.5 && p.rel_height != null)
  const SX = (e: number) => 46 + (e / 8) * (W - 70)
  const extAvg = mean(ext.map((p) => p.extension))
  const extSd = sd(ext.map((p) => p.extension))
  const seg = (on: boolean) => `px-2 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'text-slate-500'}`
  const grid = [2, 4, 6].map((h) => (
    <g key={h}>
      <line x1="20" y1={Y(h)} x2={W - 6} y2={Y(h)} stroke="#eef2f7" />
      <text x="4" y={Y(h) + 3} fontSize="9" fill="#94a3b8">{h} ft</text>
    </g>
  ))
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <div className={h2}>Release Point</div>
        <div className="flex p-0.5 rounded-xl bg-slate-100">
          <button type="button" onClick={() => setView('pitcher')} className={seg(view === 'pitcher')}>Pitcher</button>
          <button type="button" onClick={() => setView('catcher')} className={seg(view === 'catcher')}>Catcher</button>
          <button type="button" onClick={() => setView('side')} className={seg(view === 'side')}>Side</button>
        </div>
      </div>
      {view === 'side' ? (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full mt-2">
          {grid}
          {[2, 4, 6, 8].map((e) => (
            <text key={e} x={SX(e)} y={H - 2} textAnchor="middle" fontSize="8" fill="#ffffff" opacity="0.9">{e} ft</text>
          ))}
          {/* mound from the side: flat table, then the slope toward home */}
          <path d={`M 0 ${Y(0.83)} L ${SX(0.5)} ${Y(0.83)} L ${W} ${Y(0.83 - 7.5 / 12)} L ${W} ${H} L 0 ${H} Z`} fill="#c98b5a" />
          <path d={`M 0 ${Y(0.83)} L ${SX(0.5)} ${Y(0.83)} L ${W} ${Y(0.83 - 7.5 / 12)}`} fill="none" stroke="#a9693b" strokeWidth="2" />
          <rect x={SX(0) - 9} y={Y(0.83) - 4} width="18" height="4" rx="1" fill="#ffffff" stroke="#cbd5e1" />
          <line x1={SX(0)} y1={Y(0.83) - 4} x2={SX(0)} y2={10} stroke="#64748b" strokeWidth="1.5" strokeDasharray="4 4" />
          <text x={SX(0) + 4} y="16" fontSize="9" fontWeight="800" fill="#94a3b8">Rubber</text>
          <text x={W - 8} y="16" textAnchor="end" fontSize="9" fontWeight="800" fill="#94a3b8">Home →</text>
          {extAvg != null && <line x1={SX(extAvg)} y1={Y(0.6)} x2={SX(extAvg)} y2={22} stroke="#1746b8" strokeWidth="1" strokeDasharray="2 3" opacity="0.6" />}
          {ext.map((p, i) => (
            <circle key={i} cx={SX(p.extension!)} cy={Y(p.rel_height!)} r="3.4" fill={pitchInfo(p.pitch_type).color} stroke="#0f172a" strokeWidth="0.6" opacity="0.85" />
          ))}
          {!ext.length && <text x={W / 2} y={H / 2 - 20} textAnchor="middle" fontSize="11" fontWeight="700" fill="#64748b">No extension readings in this range</text>}
        </svg>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full mt-2">
          {grid}
          {[-3, -2, -1, 1, 2, 3].map((x) => (
            <text key={x} x={X(x)} y={H - 2} textAnchor="middle" fontSize="8" fill="#ffffff" opacity="0.85">{Math.abs(x)} ft</text>
          ))}
          {/* mound + rubber */}
          <path d={`M 0 ${H - 10} Q ${W / 2} ${Y(0.9)} ${W} ${H - 10} L ${W} ${H} L 0 ${H} Z`} fill="#c98b5a" />
          <path d={`M 0 ${H - 10} Q ${W / 2} ${Y(0.9)} ${W} ${H - 10}`} fill="none" stroke="#a9693b" strokeWidth="2" />
          <rect x={X(-1) < X(1) ? X(-1) : X(1)} y={Y(0.62)} width={Math.abs(X(1) - X(-1))} height="6" rx="1.5" fill="#ffffff" stroke="#cbd5e1" />
          {/* center of the rubber, straight up */}
          <line x1={X(0)} y1={Y(0.62)} x2={X(0)} y2={10} stroke="#64748b" strokeWidth="1.5" strokeDasharray="4 4" />
          <text x={X(hand === 'R' ? 3.6 : -3.6)} y="16" textAnchor="middle" fontSize="9" fontWeight="800" fill="#94a3b8">Arm side</text>
          {/* arm angle, Savant style: estimated shoulder → average release (thick = all pitches, thin = each pitch type) */}
          {sum.filter((t) => t.n >= 3 && t.relH != null && t.relS != null).map((t) => (
            <line key={`a${t.type}`} x1={X(sgn * SHOULDER_X_FT)} y1={Y(SHOULDER_FT)} x2={X(t.relS!)} y2={Y(t.relH!)} stroke={pitchInfo(t.type).color} strokeWidth="1.5" opacity="0.7" />
          ))}
          {ps.map((p, i) => (p.rel_side == null || p.rel_height == null ? null : <circle key={i} cx={X(p.rel_side)} cy={Y(p.rel_height)} r="3.4" fill={pitchInfo(p.pitch_type).color} stroke="#0f172a" strokeWidth="0.6" opacity="0.85" />))}
          {relH != null && relS != null && (
            <g>
              <line x1={X(sgn * SHOULDER_X_FT)} y1={Y(SHOULDER_FT)} x2={X(relS)} y2={Y(relH)} stroke="#475569" strokeWidth="5" strokeLinecap="round" opacity="0.55" />
              <rect x={X(sgn * SHOULDER_X_FT) - 5} y={Y(SHOULDER_FT) - 5} width="10" height="10" transform={`rotate(${sgn * m * 20} ${X(sgn * SHOULDER_X_FT)} ${Y(SHOULDER_FT)})`} fill="#3f8f99" stroke="#fff" strokeWidth="1" />
              {arm != null && (
                <text x={(X(sgn * SHOULDER_X_FT) + X(relS)) / 2 + (sgn * m > 0 ? 6 : -6)} y={(Y(SHOULDER_FT) + Y(relH)) / 2 - 6} fontSize="12" fontWeight="900" fill="#1e3a8a" stroke="#fff" strokeWidth="3" paintOrder="stroke" textAnchor={sgn * m > 0 ? 'start' : 'end'}>{Math.round(arm)}°</text>
              )}
            </g>
          )}
        </svg>
      )}
      <div className="grid grid-cols-4 gap-1.5 text-center mt-1">
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{arm == null ? '–' : `${Math.round(arm)}°`}</div><div className="text-[10px] font-bold text-slate-500">Arm Angle</div></div>
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{f1(mean(ps.map((p) => p.rel_height)), 2)}</div><div className="text-[10px] font-bold text-slate-500">Height (ft)</div></div>
        {view === 'side' ? (
          <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{f1(extAvg, 2)}</div><div className="text-[10px] font-bold text-slate-500">Extension (ft)</div></div>
        ) : (
          <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{f1(mean(ps.map((p) => p.rel_side)), 2)}</div><div className="text-[10px] font-bold text-slate-500">Side (ft)</div></div>
        )}
        <div className="rounded-xl bg-slate-50 py-1.5">
          <div className="text-sm font-black">{view === 'side' ? (extSd == null ? '–' : `±${(extSd * 12).toFixed(1)}″`) : rh == null || rs == null ? '–' : `±${((rh + rs) * 6).toFixed(1)}″`}</div>
          <div className="text-[10px] font-bold text-slate-500">{view === 'side' ? 'Ext. Consistency' : 'Consistency'}</div>
        </div>
      </div>
      <p className="text-[10px] font-semibold text-slate-400 mt-2">
        {view === 'side'
          ? 'From the side: how far in front of the rubber each pitch was let go. More extension = the ball gets on the hitter sooner. Older Rapsodo readings (before Nov 2025) have no usable extension.'
          : `${view === 'pitcher' ? 'Standing behind the pitcher.' : 'Looking out from behind the plate.'} Dashed line = center of the rubber. Square = estimated shoulder; thick line = arm angle for these pitches, thin lines = each pitch type. Tight dots = a repeatable release.`}
      </p>
    </section>
  )
}

// ---------------------------------------------------------------------------
/** Strike zone from the pitcher's view with home plate, estimated xRV colors and pitch dots */
function ZonePlot({ pitches, fam, hand, highlight, width = 260, view = 'pitcher' }: { pitches: RPitch[]; fam: 'fb' | 'brk' | 'off'; hand: 'R' | 'L'; highlight?: RPitch | null; width?: number; view?: View }) {
  const W = 260,
    H = 330
  // inches: side −18..18, height 0..54
  const m = view === 'catcher' ? -1 : 1
  const X = (x: number) => ((m * x + 18) / 36) * W
  const Y = (y: number) => H - 6 - (y / 54) * (H - 12)
  const xs = [-18, -13.5, -ZONE.half, -ZONE.half / 3, ZONE.half / 3, ZONE.half, 13.5, 18]
  const ys = [6, 11, ZONE.bottom, 26, 34, ZONE.top, 49, 54]
  const col = (v: number) => {
    const t = Math.max(-1, Math.min(1, v / 1.6))
    return t >= 0 ? `rgba(210,45,73,${0.15 + 0.6 * t})` : `rgba(54,97,173,${0.15 + 0.6 * -t})`
  }
  const dot = (p: RPitch, big: boolean) => (
    <circle cx={X(Math.max(-17.5, Math.min(17.5, p.zone_side!)))} cy={Y(Math.max(6.5, Math.min(53.5, p.zone_height!)))} r={big ? 7 : 4} fill={pitchInfo(p.pitch_type).color} stroke="#0f172a" strokeWidth={big ? 2.5 : 1} opacity={highlight && !big ? 0.35 : 0.9} />
  )
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width, maxWidth: '100%' }} className="mx-auto block">
      {xs.slice(0, -1).map((x0, i) =>
        ys.slice(0, -1).map((y0, j) => (
          <rect key={`${i}-${j}`} x={Math.min(X(x0), X(xs[i + 1]))} y={Y(ys[j + 1])} width={Math.abs(X(xs[i + 1]) - X(x0))} height={Y(y0) - Y(ys[j + 1])} fill={col(xrv(fam, (x0 + xs[i + 1]) / 2, (y0 + ys[j + 1]) / 2, hand))} stroke="#ffffff" strokeWidth="1" />
        ))
      )}
      <rect x={Math.min(X(-ZONE.half), X(ZONE.half))} y={Y(ZONE.top)} width={Math.abs(X(ZONE.half) - X(-ZONE.half))} height={Y(ZONE.bottom) - Y(ZONE.top)} fill="none" stroke="#0f172a" strokeWidth="2" />
      {/* dirt + home plate */}
      <rect x="0" y={Y(5.2)} width={W} height={H - Y(5.2)} fill="#c98b5a" opacity="0.35" />
      <polygon points={view === 'catcher' ? `${X(-8.5)},${Y(3.8)} ${X(8.5)},${Y(3.8)} ${X(8.5)},${Y(2.2)} ${X(0)},${Y(0.6)} ${X(-8.5)},${Y(2.2)}` : `${X(-8.5)},${Y(0.6)} ${X(8.5)},${Y(0.6)} ${X(8.5)},${Y(2.2)} ${X(0)},${Y(3.8)} ${X(-8.5)},${Y(2.2)}`} fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" strokeLinejoin="round" />
      {pitches.filter((p) => p !== highlight && p.zone_side != null && p.zone_height != null).map((p, i) => <g key={i}>{dot(p, false)}</g>)}
      {highlight && highlight.zone_side != null && highlight.zone_height != null && dot(highlight, true)}
    </svg>
  )
}

function LocationMap({ ps, sum, hand }: { ps: RPitch[]; sum: TypeSummary[]; hand: 'R' | 'L' }) {
  const [type, setType] = useState<string>(sum[0]?.type ?? '')
  const [view, setView] = useState<View>('pitcher')
  const s = sum.find((x) => x.type === type) ?? sum[0]
  const fam = pitchInfo(s?.type ?? 'Fastball').fam
  const mine = ps.filter((p) => p.pitch_type === s?.type && p.zone_side != null && p.zone_height != null)
  const vals = mine.map((p) => xrvOf(p, hand)).filter((v): v is number => v != null)
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null
  const inZone = mine.filter((p) => Math.abs(p.zone_side!) <= ZONE.half && p.zone_height! >= ZONE.bottom && p.zone_height! <= ZONE.top).length
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <div className={h2}>Location · xRV</div>
        <ViewToggle view={view} setView={setView} />
      </div>
      <div className="flex gap-1.5 overflow-x-auto py-2 -mx-1 px-1">
        {sum.map((x) => (
          <button key={x.type} type="button" onClick={() => setType(x.type)} className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${x.type === s?.type ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white'}`}>
            <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: pitchInfo(x.type).color }} />
            {pitchInfo(x.type).label}
          </button>
        ))}
      </div>
      <ZonePlot pitches={mine} fam={fam} hand={hand} view={view} />
      <div className="grid grid-cols-3 gap-1.5 text-center mt-2">
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{avg == null ? '–' : `${avg >= 0 ? '+' : ''}${avg.toFixed(2)}`}</div><div className="text-[10px] font-bold text-slate-500">xRV / pitch</div></div>
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{mine.length ? `${Math.round((inZone / mine.length) * 100)}%` : '–'}</div><div className="text-[10px] font-bold text-slate-500">Zone %</div></div>
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{s?.strike == null ? '–' : `${Math.round(s.strike * 100)}%`}</div><div className="text-[10px] font-bold text-slate-500">Strike %</div></div>
      </div>
      <p className="text-[10px] font-semibold text-slate-400 mt-2">{view === 'pitcher' ? 'Pitcher’s view, looking in at home plate.' : 'Catcher’s view, looking out at the pitcher.'} Red = good for the pitcher. Colors show where this pitch type usually wins or loses (an estimate we’ll tune); dots are your pitches.</p>
    </section>
  )
}

/** Small movement plot: a bullpen's pitches faded, one pitch highlighted */
function MiniMovement({ pitches, highlight }: { pitches: RPitch[]; highlight: RPitch }) {
  const S = 150,
    R = 26
  const P = (hb: number, ivb: number) => [S / 2 + (hb / R) * (S / 2 - 6), S / 2 - (ivb / R) * (S / 2 - 6)]
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[160px] mx-auto block">
      <rect x="0.5" y="0.5" width={S - 1} height={S - 1} rx="10" fill="#f8fafc" stroke="#e2e8f0" />
      <line x1={S / 2} y1="6" x2={S / 2} y2={S - 6} stroke="#cbd5e1" />
      <line x1="6" y1={S / 2} x2={S - 6} y2={S / 2} stroke="#cbd5e1" />
      {pitches.map((p, i) => {
        if (p.ivb == null || p.hb == null || p === highlight) return null
        const [x, y] = P(p.hb, p.ivb)
        return <circle key={i} cx={x} cy={y} r="3" fill={pitchInfo(p.pitch_type).color} opacity="0.3" />
      })}
      {highlight.ivb != null && highlight.hb != null && (() => {
        const [x, y] = P(highlight.hb, highlight.ivb)
        return <circle cx={x} cy={y} r="7" fill={pitchInfo(highlight.pitch_type).color} stroke="#0f172a" strokeWidth="2.5" />
      })()}
      <text x={S - 8} y={S - 8} textAnchor="end" fontSize="9" fill="#94a3b8">HB</text>
      <text x="8" y="15" fontSize="9" fill="#94a3b8">IVB</text>
    </svg>
  )
}

// ---------------------------------------------------------------------------
function Insights({ sum, ps, hand }: { sum: TypeSummary[]; ps: RPitch[]; hand: 'R' | 'L' }) {
  const list = insights(sum, ps, hand)
  if (!list.length) return null
  return (
    <section className="rounded-3xl p-4 bg-[#0b1530] text-white">
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">What Your Arsenal Says</div>
      <ul className="mt-2 space-y-1.5">
        {list.map((t, i) => (
          <li key={i} className="text-xs font-semibold leading-relaxed flex gap-2"><span className="text-amber-300">•</span><span>{t}</span></li>
        ))}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------------------
type TrendKey = 'velo' | 'max' | 'stuff' | 'ivb' | 'hb' | 'spin' | 'arm'
const TRENDS: { k: TrendKey; label: string }[] = [
  { k: 'velo', label: 'Avg Velo' },
  { k: 'max', label: 'Max Velo' },
  { k: 'stuff', label: 'Stuff+' },
  { k: 'ivb', label: 'IVB' },
  { k: 'hb', label: 'HB' },
  { k: 'spin', label: 'Spin' },
  { k: 'arm', label: 'Arm Angle' },
]
function Trends({ all }: { all: RPitch[] }) {
  const [k, setK] = useState<TrendKey>('velo')
  const dates = [...new Set(all.map((p) => p.session_date))].sort()
  const types = summarize(all).map((s) => s.type)
  const val = (l: RPitch[]) =>
    k === 'velo' ? mean(l.map((p) => p.velo)) : k === 'max' ? maxOf(l.map((p) => p.velo)) : k === 'stuff' ? mean(l.map((p) => p.stuff_plus)) : k === 'ivb' ? mean(l.map((p) => p.ivb)) : k === 'hb' ? mean(l.map((p) => p.hb)) : k === 'arm' ? armSlot(l) : mean(l.map((p) => p.total_spin))
  const series = types.map((t) => ({ t, pts: dates.map((d) => val(all.filter((p) => p.pitch_type === t && p.session_date === d))) }))
  const allV = series.flatMap((s) => s.pts).filter((v): v is number => v != null)
  if (dates.length < 2 || !allV.length)
    return (
      <section className={card}>
        <div className={h2}>Trends</div>
        <p className="text-xs text-slate-500 mt-2">Trends show up after two or more bullpens.</p>
      </section>
    )
  const lo = Math.min(...allV),
    hi = Math.max(...allV)
  const pad = (hi - lo) * 0.12 || 1
  const W = 320,
    H = 170
  const X = (i: number) => 26 + (i / (dates.length - 1)) * (W - 36)
  const Y = (v: number) => 10 + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * (H - 34)
  const fb = series.find((s) => s.t === 'Fastball') ?? series[0]
  const fbPts = fb.pts.filter((v): v is number => v != null)
  const delta = fbPts.length >= 2 ? fbPts[fbPts.length - 1] - fbPts[0] : null
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <div className={h2}>Trends by Bullpen</div>
        {delta != null && (
          <span className={`text-[11px] font-black ${k === 'arm' ? 'text-slate-500' : delta >= 0 === (k !== 'hb') ? 'text-emerald-600' : 'text-red-500'}`}>
            {pitchInfo(fb.t).label} {delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(k === 'spin' || k === 'stuff' ? 0 : 1)}{k === 'arm' ? '°' : ''}
          </span>
        )}
      </div>
      <div className="flex gap-1.5 overflow-x-auto py-2 -mx-1 px-1">
        {TRENDS.map((t) => (
          <button key={t.k} type="button" onClick={() => setK(t.k)} className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer ${k === t.k ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`}>{t.label}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 mb-1">
        {types.map((t) => (
          <span key={t} className="text-[11px]"><Chip type={t} /></span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        {[0, 0.5, 1].map((f) => {
          const v = lo - pad + f * (hi - lo + 2 * pad)
          return (
            <g key={f}>
              <line x1="26" y1={Y(v)} x2={W - 10} y2={Y(v)} stroke="#e2e8f0" />
              <text x="2" y={Y(v) + 3} fontSize="9" fill="#94a3b8">{k === 'spin' || k === 'stuff' ? Math.round(v) : v.toFixed(1)}</text>
            </g>
          )
        })}
        {series.map((s) => {
          const pts = s.pts.map((v, i) => (v == null ? null : `${X(i)},${Y(v)}`)).filter(Boolean)
          return (
            <g key={s.t}>
              {pts.length > 1 && <polyline points={pts.join(' ')} fill="none" stroke={pitchInfo(s.t).color} strokeWidth="2.5" strokeLinejoin="round" />}
              {s.pts.map((v, i) => (v == null ? null : <circle key={i} cx={X(i)} cy={Y(v)} r="3.5" fill={pitchInfo(s.t).color} stroke="#0f172a" strokeWidth="1" />))}
            </g>
          )
        })}
        {dates.map((d, i) =>
          i === 0 || i === dates.length - 1 || dates.length <= 6 ? (
            <text key={d} x={X(i)} y={H - 4} textAnchor="middle" fontSize="9" fill="#94a3b8">{prettyDate(d, { month: 'short', year: '2-digit' })}</text>
          ) : null
        )}
      </svg>
    </section>
  )
}

// ---------------------------------------------------------------------------
function BullpenLog({ all, sessions, pick, hand, onEdit }: { all: RPitch[]; sessions: string[]; pick: string; hand: 'R' | 'L'; onEdit?: (uid: string, next: RPitch | null) => void }) {
  const [day, setDay] = useState(pick)
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => setDay(pick), [pick])
  const list = all.filter((p) => p.session_date === day)
  const fb = list.filter((p) => pitchInfo(p.pitch_type).fam === 'fb' && p.velo != null)
  const W = 320,
    H = 80
  const vs = fb.map((p) => p.velo as number)
  const lo = Math.min(...vs) - 1,
    hi = Math.max(...vs) + 1
  return (
    <section className={card}>
      <div className="flex items-center justify-between gap-2">
        <div className={h2}>Bullpen Breakdown</div>
        <select value={day} onChange={(e) => { setDay(e.target.value); setOpen(null) }} className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-bold">
          {sessions.map((s) => (
            <option key={s} value={s}>{prettyDate(s, { month: 'short', day: 'numeric', year: 'numeric' })}</option>
          ))}
        </select>
      </div>
      {fb.length >= 3 && (
        <div className="mt-2">
          <div className="text-[10px] font-bold text-slate-400">Fastball velo by pitch (fatigue check) · tap a pitch below to see it</div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
            <polyline points={fb.map((p, i) => `${10 + (i / Math.max(1, fb.length - 1)) * (W - 20)},${8 + (1 - ((p.velo as number) - lo) / (hi - lo)) * (H - 16)}`).join(' ')} fill="none" stroke="#d22d49" strokeWidth="2" />
            <text x="10" y="10" fontSize="9" fill="#94a3b8">{hi.toFixed(0)}</text>
            <text x="10" y={H - 2} fontSize="9" fill="#94a3b8">{lo.toFixed(0)}</text>
          </svg>
        </div>
      )}
      <div className="overflow-x-auto -mx-4 pr-4 mt-1">
        <table className="w-full text-[11px] min-w-[536px]">
          <thead>
            <tr className="text-[10px] font-extrabold uppercase text-slate-400">
              <th className="text-left py-1 pl-4 pr-2 sticky left-0 z-10 bg-white">Pitch</th>
              {['Velo', 'Spin', 'Eff', 'IVB', 'HB', 'Axis', 'Strike', 'Stuff+'].map((h) => (
                <th key={h} className="text-right px-1">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((p, i) => (
              <Fragment key={p.unique_id}>
              <tr onClick={() => setOpen(open === p.unique_id ? null : p.unique_id)} className={`border-t border-slate-100 cursor-pointer ${open === p.unique_id ? 'bg-blue-50' : 'hover:bg-slate-50'}`}>
                <td className={`py-1.5 pl-4 pr-2 sticky left-0 z-10 whitespace-nowrap shadow-[1px_0_0_#f1f5f9] ${open === p.unique_id ? 'bg-blue-50' : 'bg-white'}`}>
                  <span className="inline-block w-5 font-bold text-slate-400">{i + 1}</span>
                  <Chip type={p.pitch_type} />
                </td>
                <td className="text-right px-1 font-bold tabular-nums">{f1(p.velo)}</td>
                <td className="text-right px-1 tabular-nums">{p.total_spin == null ? '–' : Math.round(p.total_spin)}</td>
                <td className="text-right px-1 tabular-nums">{p.spin_eff == null ? '–' : `${Math.round(p.spin_eff)}%`}</td>
                <td className="text-right px-1 tabular-nums">{f1(p.ivb)}</td>
                <td className="text-right px-1 tabular-nums">{f1(p.hb)}</td>
                <td className="text-right px-1 tabular-nums">{p.spin_dir || clockLabel(p.spin_axis)}</td>
                <td className="text-right px-1">{p.is_strike == null ? '–' : p.is_strike ? '✓' : '·'}</td>
                <td className="text-right px-1">
                  {p.stuff_plus == null ? '–' : <span className="inline-block min-w-8 px-1 rounded text-white font-black text-center" style={{ background: stuffColor(p.stuff_plus) }}>{Math.round(p.stuff_plus)}</span>}
                </td>
              </tr>
              {open === p.unique_id && (
                <tr>
                  <td colSpan={9} className="p-0">
                    <PitchDetail p={p} n={i + 1} session={list} hand={hand} onEdit={onEdit} onGone={() => setOpen(null)} />
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** One pitch, opened from the Bullpen Breakdown: its spin, movement and location */
function PitchDetail({ p, n, session, hand, onEdit, onGone }: { p: RPitch; n: number; session: RPitch[]; hand: 'R' | 'L'; onEdit?: (uid: string, next: RPitch | null) => void; onGone: () => void }) {
  const info = pitchInfo(p.pitch_type)
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const retag = async (t: string) => {
    if (!onEdit || t === p.pitch_type) return
    setBusy(true)
    setErr(null)
    const { error } = await createClient().from('rapsodo_pitches').update({ pitch_type: t }).eq('unique_id', p.unique_id)
    setBusy(false)
    if (error) return setErr(error.message)
    const next = { ...p, pitch_type: t }
    onEdit(p.unique_id, { ...next, stuff_plus: stuffOf(next) })
  }
  const remove = async () => {
    if (!onEdit) return
    setBusy(true)
    setErr(null)
    const { error } = await createClient().from('rapsodo_pitches').delete().eq('unique_id', p.unique_id)
    setBusy(false)
    if (error) return setErr(error.message)
    onGone()
    onEdit(p.unique_id, null)
  }
  return (
    <div className="sticky left-0 bg-slate-50 border-y border-slate-200 px-3 py-3 space-y-2" style={{ width: 'min(100%, calc(100vw - 3rem))', maxWidth: 560 }}>
      <div className="flex items-center justify-between">
        <div className="text-xs font-black text-slate-900">Pitch {n} · <Chip type={p.pitch_type} /> · {f1(p.velo)} mph</div>
        <div className="text-[10px] font-bold text-slate-500">{p.total_spin == null ? '' : `${Math.round(p.total_spin)} rpm`} · {p.spin_dir || clockLabel(p.spin_axis)} · {p.spin_eff == null ? '' : `${Math.round(p.spin_eff)}%`}</div>
      </div>
      <div className="grid grid-cols-3 gap-2 items-center">
        <div>
          {p.spin_axis != null ? (
            <SpinBall spin={{ clock: p.spin_axis, eff: p.spin_eff ?? 100, rpm: p.total_spin ?? 2000, color: info.color, gyro: p.gyro }} view="pitcher" seams={['TwoSeamFastball', 'Sinker', 'ChangeUp', 'Splitter'].includes(p.pitch_type) ? '2' : '4'} speed={1 / 40} size={104} />
          ) : (
            <div className="text-[10px] text-slate-400 text-center">No spin data</div>
          )}
          <div className="text-[10px] font-bold text-slate-500 text-center mt-1">Spin</div>
        </div>
        <div>
          <MiniMovement pitches={session} highlight={p} />
          <div className="text-[10px] font-bold text-slate-500 text-center mt-1">IVB {f1(p.ivb)} · HB {f1(p.hb)}</div>
        </div>
        <div>
          <ZonePlot pitches={session} fam={info.fam} hand={hand} highlight={p} width={104} />
          <div className="text-[10px] font-bold text-slate-500 text-center mt-1">{p.is_strike == null ? 'Location' : p.is_strike ? 'Strike' : 'Ball'}</div>
        </div>
      </div>
      {onEdit && (
        <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
          <label className="text-[10px] font-extrabold uppercase text-slate-400">Pitch Type</label>
          <select value={p.pitch_type} disabled={busy} onChange={(e) => retag(e.target.value)} className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-extrabold">
            {[...new Set([p.pitch_type, ...Object.keys(PITCH)])].map((t) => (
              <option key={t} value={t}>{pitchInfo(t).label}</option>
            ))}
          </select>
          <div className="flex-1" />
          {sure ? (
            <>
              <button type="button" disabled={busy} onClick={() => setSure(false)} className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-extrabold cursor-pointer">Keep</button>
              <button type="button" disabled={busy} onClick={remove} className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-extrabold cursor-pointer">Delete Pitch {n}</button>
            </>
          ) : (
            <button type="button" disabled={busy} onClick={() => setSure(true)} className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-600 text-[11px] font-extrabold cursor-pointer">Delete</button>
          )}
        </div>
      )}
      {err && <p className="text-[11px] font-bold text-red-600">{err}</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
type MlbPitch = { id: number; name: string; team: string; hand: string; pt: string; velo: number; ivb: number; hb: number; n: number; /** that pitch's arm angle */ arm: number | null; armAll?: number | null }
const SAVANT_TYPES: Record<string, string[]> = {
  Fastball: ['FF'],
  FourSeamFastball: ['FF'],
  TwoSeamFastball: ['SI'],
  Sinker: ['SI'],
  Cutter: ['FC'],
  Slider: ['SL', 'ST'],
  CurveBall: ['CU', 'KC'],
  ChangeUp: ['CH'],
  Splitter: ['FS'],
}
const SAVANT_NAME: Record<string, string> = { FF: '4-Seam', SI: 'Sinker', FC: 'Cutter', SL: 'Slider', ST: 'Sweeper', CU: 'Curveball', KC: 'Knuckle Curve', CH: 'Changeup', FS: 'Splitter' }
let mlbCache: Promise<{ year: number; pitches: MlbPitch[] } | null> | null = null
const loadMlb = () =>
  (mlbCache ??= fetch('/api/mlb-arsenals')
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null))

type SlotMode = 'fb' | 'pitch' | 'avg'
const SLOT_KEY = 'generals.compSlot'
const SLOT_LABEL: Record<SlotMode, string> = { fb: 'Fastball Slot', pitch: 'This Pitch’s Slot', avg: 'Arsenal Avg Slot' }
/** Closest MLB pitches by shape (IVB, arm-side HB), arm angle and (off-speed) speed gap off the fastball */
function MlbComps({ sum, ps, hand }: { sum: TypeSummary[]; ps: RPitch[]; hand: 'R' | 'L' }) {
  const [data, setData] = useState<{ year: number; pitches: MlbPitch[] } | null | undefined>(undefined)
  const [pick, setPick] = useState<string | null>(null)
  const [play, setPlay] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    loadMlb().then((d) => live && setData(d))
    return () => {
      live = false
    }
  }, [])
  const myFb = sum.find((s) => pitchInfo(s.type).fam === 'fb')
  const myArm = fastballSlot(sum, ps)
  const avgArm = useMemo(() => armSlot(ps), [ps])
  // Which arm slot to comp on: the fastball slot, each pitch's own slot, or the whole arsenal's average (remembered per device)
  const [slotMode, setSlotModeState] = useState<SlotMode>('fb')
  useEffect(() => {
    try {
      const v = localStorage.getItem(SLOT_KEY) as SlotMode | null
      if (v && v in SLOT_LABEL) setSlotModeState(v)
    } catch {}
  }, [])
  const setSlotMode = (m: SlotMode) => {
    setSlotModeState(m)
    try {
      localStorage.setItem(SLOT_KEY, m)
    } catch {}
  }
  const slotFor = (s: TypeSummary) => (slotMode === 'pitch' ? s.arm ?? myArm : slotMode === 'avg' ? avgArm : myArm)
  const comps = useMemo(() => {
    if (!data) return []
    const mine = data.pitches.filter((p) => p.hand === hand && p.n >= 100)
    const fbVelo = new Map<number, number>()
    mine.filter((p) => p.pt === 'FF' || p.pt === 'SI').forEach((p) => fbVelo.set(p.id, Math.max(fbVelo.get(p.id) ?? 0, p.velo)))
    return sum
      .filter((s) => s.n >= 3 && s.ivb != null && s.hb != null && SAVANT_TYPES[s.type])
      .map((s) => {
        const isFb = pitchInfo(s.type).fam === 'fb'
        const hbArm = hand === 'R' ? s.hb! : -s.hb!
        const gap = !isFb && myFb?.velo != null && s.velo != null ? myFb.velo - s.velo : null
        // Fastball / arsenal-average slot vs MLB pitchers' overall slot; a pitch's own slot vs MLB arm angle on that pitch type
        const slot = slotFor(s)
        const mlbArm = (p: MlbPitch) => (slotMode === 'pitch' ? p.arm ?? p.armAll : p.armAll ?? p.arm)
        const list = mine
          .filter((p) => SAVANT_TYPES[s.type].includes(p.pt))
          .map((p) => {
            const g = fbVelo.has(p.id) ? fbVelo.get(p.id)! - p.velo : null
            const d2 =
              ((p.ivb - s.ivb!) / 2) ** 2 +
              ((p.hb - hbArm) / 2) ** 2 +
              (slot != null && mlbArm(p) != null ? ((mlbArm(p)! - slot) / 7) ** 2 : 1.5) +
              (gap != null && g != null ? ((g - gap) / 2.5) ** 2 : 0)
            return { p, d2, match: Math.round(100 * Math.exp(-d2 / 8)) }
          })
          .sort((a, b) => a.d2 - b.d2)
          .slice(0, 3)
        return { s, hbArm, list }
      })
      .filter((c) => c.list.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, sum, hand, myFb, myArm, avgArm, slotMode])
  // Pitcher who shows up most (and closest) across the whole arsenal
  const overall = useMemo(() => {
    const score = new Map<number, { name: string; team: string; hits: number; match: number }>()
    comps.forEach((c) => c.list.forEach(({ p, match }) => {
      const o = score.get(p.id) ?? { name: p.name, team: p.team, hits: 0, match: 0 }
      o.hits++
      o.match += match
      score.set(p.id, o)
    }))
    return [...score.values()].filter((o) => o.hits >= 2).sort((a, b) => b.hits - a.hits || b.match - a.match)[0] ?? null
  }, [comps])
  const watch = (id: number, pt: string) =>
    `https://baseballsavant.mlb.com/statcast_search?hfPT=${pt}%7C&hfSea=${data?.year ?? ''}%7C&player_type=pitcher&pitchers_lookup%5B%5D=${id}&type=details&min_pitches=0&min_results=0&group_by=name&sort_col=pitches&sort_order=desc#results`
  if (data === undefined) return <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />
  if (!data || !comps.length)
    return (
      <section className={card}>
        <div className={h2}>MLB Comps</div>
        <p className="text-xs text-slate-500 mt-2">{data ? 'Not enough pitches with movement data to find comps.' : 'Baseball Savant didn’t answer. Try again later.'}</p>
      </section>
    )
  const open = pick ?? comps[0].s.type
  const c = comps.find((x) => x.s.type === open) ?? comps[0]
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <div className={h2}>MLB Comps</div>
        <div className="text-[10px] font-bold text-slate-400">Baseball Savant · {data.year} · {hand}HP</div>
      </div>
      {overall && (
        <div className="mt-2 rounded-2xl bg-slate-900 text-white px-3 py-2 flex items-center gap-2">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Closest Arsenal</div>
          <div className="flex-1 text-sm font-black truncate">{overall.name} <span className="text-[11px] font-bold text-slate-400">{overall.team}</span></div>
          <div className="text-[10px] font-bold text-slate-300">{overall.hits} of {comps.length} pitches</div>
        </div>
      )}
      <div className="mt-2 flex items-center gap-1.5 flex-wrap">
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Comp On</span>
        {(Object.keys(SLOT_LABEL) as SlotMode[]).map((m) => (
          <button key={m} type="button" onClick={() => setSlotMode(m)} className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${slotMode === m ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
            {SLOT_LABEL[m]}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5 overflow-x-auto py-2 -mx-1 px-1">
        {comps.map((x) => (
          <button key={x.s.type} type="button" onClick={() => (setPick(x.s.type), setPlay(null))} className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${x.s.type === c.s.type ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white'}`}>
            <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: pitchInfo(x.s.type).color }} />
            {pitchInfo(x.s.type).label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-3 gap-y-1 items-center text-[11px]">
        <div className="text-[10px] font-extrabold uppercase text-slate-400">Pitcher</div>
        <div className="text-[10px] font-extrabold uppercase text-slate-400 text-right">Velo</div>
        <div className="text-[10px] font-extrabold uppercase text-slate-400 text-right">IVB</div>
        <div className="text-[10px] font-extrabold uppercase text-slate-400 text-right">HB</div>
        <div className="text-[10px] font-extrabold uppercase text-slate-400 text-right">Slot</div>
        <div className="font-black text-[#1746b8] truncate">You</div>
        <div className="text-right font-black tabular-nums">{f1(c.s.velo)}</div>
        <div className="text-right font-black tabular-nums">{f1(c.s.ivb)}</div>
        <div className="text-right font-black tabular-nums">{f1(c.hbArm)}</div>
        <div className="text-right font-black tabular-nums">{slotFor(c.s) == null ? '–' : `${Math.round(slotFor(c.s)!)}°`}</div>
      </div>
      {myArm != null && c.s.arm != null && pitchInfo(c.s.type).fam !== 'fb' && Math.abs(c.s.arm - myArm) >= 5 && (
        <div className={`mt-2 rounded-xl px-3 py-2 text-[11px] font-bold ${Math.abs(c.s.arm - myArm) >= 10 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>
          ⚠ Your {pitchInfo(c.s.type).label.toLowerCase()} comes out at {Math.round(c.s.arm)}°, {Math.round(Math.abs(c.s.arm - myArm))}° {c.s.arm < myArm ? 'below' : 'above'} your fastball slot ({Math.round(myArm)}°). MLB arms stay within about 2°. {slotMode === 'pitch' ? 'These comps match the slot it really comes out of.' : slotMode === 'avg' ? `These comps use your arsenal average slot (${avgArm != null ? Math.round(avgArm) : '–'}°).` : 'These comps show it thrown from your fastball slot.'}
        </div>
      )}
      <div className="mt-2 space-y-1.5">
        {c.list.map(({ p, match }) => (
          <div key={`${p.id}-${p.pt}`} className="rounded-2xl border border-slate-200 px-3 py-2">
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-extrabold text-slate-900 truncate">{p.name} <span className="text-[10px] font-bold text-slate-400">{p.team} · {SAVANT_NAME[p.pt] ?? p.pt}</span></div>
              </div>
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full text-white" style={{ background: match >= 80 ? '#16a34a' : match >= 60 ? '#65a30d' : match >= 40 ? '#ca8a04' : '#94a3b8' }}>{match}% Match</span>
            </div>
            <div className="flex items-center gap-3 mt-1 text-[11px] tabular-nums text-slate-600">
              <span><b className="text-slate-900">{p.velo.toFixed(1)}</b> mph</span>
              <span>IVB <b className="text-slate-900">{p.ivb.toFixed(1)}</b></span>
              <span>HB <b className="text-slate-900">{p.hb.toFixed(1)}</b></span>
              <span>Arm <b className="text-slate-900">{(p.armAll ?? p.arm) == null ? '–' : `${Math.round((p.armAll ?? p.arm)!)}°`}</b></span>
              <button type="button" onClick={() => setPlay(play === `${p.id}-${p.pt}` ? null : `${p.id}-${p.pt}`)} className="ml-auto px-2 py-0.5 rounded-lg bg-[#1746b8] text-white text-[11px] font-extrabold cursor-pointer">
                {play === `${p.id}-${p.pt}` ? 'Close' : '▶ Watch'}
              </button>
            </div>
            {play === `${p.id}-${p.pt}` && <MlbClip id={p.id} pt={p.pt} year={data.year} name={p.name} search={watch(p.id, p.pt)} />}
          </div>
        ))}
      </div>
      <p className="text-[10px] font-semibold text-slate-400 mt-2">
        Matched on shape (IVB and arm-side HB), arm angle{c.s.type !== myFb?.type ? ' and the speed gap off the fastball' : ''}, not raw velo. Arm = slot: your fastball arm angle (estimated from release) vs their overall arm angle (Savant), so these show this pitch thrown from your slot. Watch plays a recent MLB strike or whiff with that pitch.
      </p>
    </section>
  )
}

type Clip = { mp4: string | null; page: string | null; search: string; date?: string; desc?: string; velo?: number | null; more?: boolean }
const clipCache = new Map<string, Promise<Clip | null>>()
/** Plays an MLB clip of this pitcher throwing this pitch (from Baseball Savant), right in the app */
function MlbClip({ id, pt, year, name, search }: { id: number; pt: string; year: number; name: string; search: string }) {
  const [n, setN] = useState(0)
  const [clip, setClip] = useState<Clip | null | undefined>(undefined)
  const [broken, setBroken] = useState(false)
  const [copied, setCopied] = useState(false)
  const canShare = typeof navigator !== 'undefined' && !!navigator.share
  useEffect(() => {
    let live = true
    setClip(undefined)
    setCopied(false)
    setBroken(false)
    const k = `${id}-${pt}-${year}-${n}`
    if (!clipCache.has(k)) clipCache.set(k, fetch(`/api/mlb-video?id=${id}&pt=${pt}&year=${year}&n=${n}`).then((r) => (r.ok ? r.json() : null)).catch(() => null))
    clipCache.get(k)!.then((c) => live && setClip(c))
    return () => {
      live = false
    }
  }, [id, pt, year, n])
  // Direct video link: paste it into Video Breakdown → Compare
  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const t = document.createElement('textarea')
      t.value = url
      document.body.appendChild(t)
      t.select()
      document.execCommand('copy')
      t.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  const btn = 'px-2 py-1 rounded-lg bg-slate-100 text-[11px] font-extrabold text-slate-700 cursor-pointer disabled:opacity-40'
  const nav = (
    <div className="flex items-center gap-1.5 mt-1.5">
      <button type="button" disabled={n === 0 || clip === undefined} onClick={() => setN(n - 1)} className={btn}>‹ Previous</button>
      <span className="text-[10px] font-bold text-slate-400">Clip {n + 1}</span>
      <button type="button" disabled={clip === undefined || (clip != null && !clip.mp4)} onClick={() => setN(n + 1)} className={btn}>Another Clip ›</button>
      {clip?.mp4 && (
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={() => copyLink(clip.mp4!)} aria-label="Copy Video Link" className={`${btn} inline-flex items-center gap-1 ${copied ? '!bg-emerald-100 !text-emerald-700' : ''}`}>
            {copied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy Link'}
          </button>
          {canShare && (
            <button type="button" onClick={() => navigator.share({ title: `${name} ${SAVANT_NAME[pt] ?? pt}`, url: clip.mp4! }).catch(() => {})} aria-label="Share Video" className={`${btn} inline-flex items-center`}>
              <Share className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  )
  if (clip === undefined)
    return (
      <div className="mt-2">
        <div className="aspect-video rounded-xl bg-slate-900/90 flex items-center justify-center text-[11px] font-bold text-slate-300 animate-pulse">Finding a clip…</div>
        {nav}
      </div>
    )
  const out = clip?.page || clip?.search || search
  return (
    <div className="mt-2">
      {clip?.mp4 && !broken ? (
        <video key={clip.mp4} src={clip.mp4} controls autoPlay muted playsInline preload="auto" onError={() => setBroken(true)} className="w-full aspect-video rounded-xl bg-black" title={`${name} ${SAVANT_NAME[pt] ?? pt}`} />
      ) : (
        <div className="rounded-xl bg-slate-100 px-3 py-3 text-[11px] font-semibold text-slate-600">{clip && !clip.mp4 && n > 0 ? 'No more clips found for this pitch.' : 'Couldn’t play this clip in the app.'}</div>
      )}
      <div className="flex items-center justify-between mt-1 text-[10px] font-bold text-slate-400">
        <span>{clip?.date ? `${prettyDate(clip.date, { month: 'short', day: 'numeric', year: 'numeric' })} · ${clip.desc ?? ''}${clip.velo ? ` · ${clip.velo.toFixed(1)} mph` : ''}` : ''}</span>
        <a href={out} target="_blank" rel="noopener noreferrer" className="text-[#1746b8]">Open on Savant ↗</a>
      </div>
      {nav}
    </div>
  )
}
