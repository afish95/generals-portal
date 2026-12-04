'use client'

// Arsenal Report: a pitcher's Rapsodo bullpens as one report. Inspired by Driveline, Tread, FanGraphs and Baseball Savant.

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { prettyDate } from '@/lib/training'
import SpinBall from './SpinBall'
import {
  arsenalStuff,
  clockLabel,
  HS_AVG_STUFF,
  handOf,
  insights,
  mean,
  maxOf,
  PITCH_COLS,
  pitchInfo,
  sd,
  stuffColor,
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

export default function ArsenalReport({ athleteId, name }: { athleteId: string; name: string }) {
  const [all, setAll] = useState<RPitch[] | null>(null)
  const [team, setTeam] = useState<Team[]>([])
  const [scope, setScope] = useState<Scope>('all')

  useEffect(() => {
    let cancelled = false
    const sb = createClient()
    ;(async () => {
      const out: RPitch[] = []
      for (let from = 0; ; from += 1000) {
        const { data } = await sb.from('rapsodo_pitches').select(PITCH_COLS).eq('athlete_id', athleteId).order('pitched_at').range(from, from + 999)
        const rows = ((data as RPitch[]) || []).map((r) => {
          const o = { ...r } as Record<string, unknown>
          for (const k of Object.keys(o)) if (typeof o[k] === 'string' && /^-?\d+(\.\d+)?$/.test(o[k] as string) && !['unique_id', 'spin_dir', 'player_name', 'pitch_type', 'session_date', 'pitched_at'].includes(k)) o[k] = Number(o[k])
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
  const arm = mean(ps.filter((p) => pitchInfo(p.pitch_type).fam === 'fb').map((p) => p.rel_height)) != null ? sum.find((s) => pitchInfo(s.type).fam === 'fb')?.arm ?? sum[0]?.arm : sum[0]?.arm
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
            <div className="text-[10px] font-bold text-blue-100 mt-1">Stuff+ · HS {HS_AVG_STUFF}</div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-4">
          {[
            ['FB Max', fbMax == null ? '–' : `${fbMax.toFixed(1)}`],
            ['Arm Angle', arm == null ? '–' : `${Math.round(arm)}°`],
            ['Pitches', String(sum.length)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-white/10 py-2 text-center">
              <div className="text-lg font-black leading-none">{v}</div>
              <div className="text-[10px] font-bold text-blue-100 mt-1">{k}</div>
            </div>
          ))}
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
          <div className="grid gap-4 md:grid-cols-2">
            <MovementPlot ps={ps} sum={sum} team={team} hand={hand} />
            <SpinLab sum={sum} />
            <ReleasePlot ps={ps} sum={sum} hand={hand} />
            <LocationMap ps={ps} sum={sum} hand={hand} />
          </div>
          <Insights sum={sum} ps={ps} hand={hand} />
          <Trends all={all} />
          <BullpenLog all={all} sessions={sessions} pick={sessions.includes(scope) ? scope : sessions[0]} />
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
    ['Str%', (s) => (s.strike == null ? '–' : `${Math.round(s.strike * 100)}`)],
  ]
  return (
    <section className={card}>
      <div className={h2}>Arsenal</div>
      <div className="overflow-x-auto -mx-4 px-4 mt-2">
        <table className="w-full text-xs min-w-[640px]">
          <thead>
            <tr className="text-[10px] font-extrabold uppercase text-slate-400">
              <th className="text-left py-1.5 sticky left-0 bg-white">Pitch</th>
              <th className="text-right">#</th>
              {cols.map(([k]) => (
                <th key={k} className="text-right px-1">{k}</th>
              ))}
              <th className="text-right">Stuff+</th>
            </tr>
          </thead>
          <tbody>
            {sum.map((s) => (
              <tr key={s.type} className="border-t border-slate-100">
                <td className="py-2 sticky left-0 bg-white pr-2"><Chip type={s.type} /></td>
                <td className="text-right font-bold text-slate-500">{s.n}</td>
                {cols.map(([k, fn]) => (
                  <td key={k} className="text-right px-1 font-bold text-slate-800 tabular-nums">{fn(s)}</td>
                ))}
                <td className="text-right">
                  <span className="inline-block min-w-9 px-1.5 py-0.5 rounded-lg text-white font-black text-center" style={{ background: stuffColor(s.stuff) }}>{s.stuff == null ? '–' : Math.round(s.stuff)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] font-semibold text-slate-400 mt-2">IVB / HB = induced vertical and horizontal break (in), pitcher’s view. Eff = spin efficiency. Axis = spin direction. Stuff+ from Rapsodo: 100 is average.</p>
    </section>
  )
}

// ---------------------------------------------------------------------------
function MovementPlot({ ps, sum, team, hand }: { ps: RPitch[]; sum: TypeSummary[]; team: Team[]; hand: 'R' | 'L' }) {
  const S = 300,
    R = 26
  const X = (hb: number) => S / 2 + (hb / R) * (S / 2 - 12)
  const Y = (ivb: number) => S / 2 - (ivb / R) * (S / 2 - 12)
  // Team average shapes for same-handed pitchers (anonymous)
  const ghosts = useMemo(() => {
    const same = team.filter((t) => (hand === 'R' ? t.rel_side >= 0 : t.rel_side < 0))
    const by = new Map<string, Team[]>()
    same.forEach((t) => by.set(t.pitch_type, [...(by.get(t.pitch_type) || []), t]))
    return [...by.entries()].map(([type, l]) => ({ type, ivb: mean(l.map((x) => x.ivb)) ?? 0, hb: mean(l.map((x) => x.hb)) ?? 0 }))
  }, [team, hand])
  const arm = sum.find((s) => pitchInfo(s.type).fam === 'fb')?.arm ?? null
  const armSide = hand === 'R' ? 1 : -1
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <div className={h2}>Movement</div>
        <div className="text-[10px] font-bold text-slate-400">Pitcher’s view · dashed = team avg</div>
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
        {ghosts.map((g) => (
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
        <text x={hand === 'R' ? S - 10 : 10} y={S - 14} textAnchor={hand === 'R' ? 'end' : 'start'} fontSize="10" fontWeight="800" fill="#64748b">Arm side →</text>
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
function SpinLab({ sum }: { sum: TypeSummary[] }) {
  const usable = sum.filter((s) => s.axis != null)
  const [type, setType] = useState(usable[0]?.type ?? '')
  const s = usable.find((x) => x.type === type) ?? usable[0]
  const [view, setView] = useState<'pitcher' | 'catcher'>('pitcher')
  const defaultSeams = (t: string) => (['TwoSeamFastball', 'Sinker', 'ChangeUp', 'Splitter'].includes(t) ? '2' : '4')
  const [seams, setSeams] = useState<'4' | '2' | null>(null)
  const [speed, setSpeed] = useState(1 / 40)
  if (!s) return null
  const seam = seams ?? defaultSeams(s.type)
  const gyro = s.eff == null ? null : (Math.acos(Math.min(1, s.eff / 100)) * 180) / Math.PI
  const ssw = s.axis != null && s.moveAxis != null ? Math.abs(((s.axis - s.moveAxis + 18) % 12) - 6) * 30 : null
  const seg = (on: boolean) => `px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'text-slate-500'}`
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
          <button key={x.type} type="button" onClick={() => { setType(x.type); setSeams(null) }} className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${x.type === s.type ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white'}`}>
            <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: pitchInfo(x.type).color }} />
            {pitchInfo(x.type).label}
          </button>
        ))}
      </div>
      <SpinBall spin={{ clock: s.axis!, eff: s.eff ?? 100, rpm: s.spin ?? 2000, color: pitchInfo(s.type).color }} view={view} seams={seam} speed={speed} size={240} />
      <div className="grid grid-cols-4 gap-1.5 mt-2 text-center">
        {[
          ['Spin', s.spin == null ? '–' : `${Math.round(s.spin)}`],
          ['Axis', clockLabel(s.axis)],
          ['Eff', s.eff == null ? '–' : `${Math.round(s.eff)}%`],
          ['Gyro', gyro == null ? '–' : `${Math.round(gyro)}°`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-slate-50 py-1.5">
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
      <p className="text-[10px] font-semibold text-slate-400 mt-2">
        Slowed way down. Colored line = spin axis; arrow = where spin pushes the ball (spin direction {clockLabel(s.axis)}). Gyro = the bullet-spin part that doesn’t move the ball.
        {ssw != null && ssw > 25 ? ` Movement runs ${Math.round(ssw)}° off the spin direction, a sign of seam-shifted wake.` : ''}
      </p>
    </section>
  )
}

// ---------------------------------------------------------------------------
function ReleasePlot({ ps, sum, hand }: { ps: RPitch[]; sum: TypeSummary[]; hand: 'R' | 'L' }) {
  const W = 300,
    H = 220
  const X = (side: number) => W / 2 + (side / 4) * (W / 2 - 14)
  const Y = (h: number) => H - 14 - ((h - 2) / 6) * (H - 28)
  const rh = sd(ps.map((p) => p.rel_height)),
    rs = sd(ps.map((p) => p.rel_side))
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <div className={h2}>Release Point</div>
        <div className="text-[10px] font-bold text-slate-400">Pitcher’s view · feet</div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full mt-2">
        {[3, 4, 5, 6, 7].map((h) => (
          <g key={h}>
            <line x1="14" y1={Y(h)} x2={W - 6} y2={Y(h)} stroke="#e2e8f0" />
            <text x="2" y={Y(h) + 3} fontSize="9" fill="#94a3b8">{h}</text>
          </g>
        ))}
        {[-3, -2, -1, 0, 1, 2, 3].map((s) => (
          <text key={s} x={X(s)} y={H - 2} textAnchor="middle" fontSize="9" fill="#94a3b8">{s}</text>
        ))}
        <rect x={X(-1)} y={Y(2) - 4} width={X(1) - X(-1)} height="6" rx="2" fill="#cbd5e1" />
        <line x1={X(0)} y1={Y(SHOULDER)} x2={X(0)} y2={Y(2)} stroke="#cbd5e1" strokeWidth="6" strokeLinecap="round" />
        <circle cx={X(0)} cy={Y(SHOULDER + 0.75)} r="9" fill="#cbd5e1" />
        {sum.map((s) =>
          s.relH == null || s.relS == null ? null : <line key={`a${s.type}`} x1={X(0) + (hand === 'R' ? 4 : -4)} y1={Y(SHOULDER)} x2={X(s.relS)} y2={Y(s.relH)} stroke={pitchInfo(s.type).color} strokeWidth="2" opacity="0.5" />
        )}
        {ps.map((p, i) => (p.rel_side == null || p.rel_height == null ? null : <circle key={i} cx={X(p.rel_side)} cy={Y(p.rel_height)} r="3" fill={pitchInfo(p.pitch_type).color} opacity="0.6" />))}
      </svg>
      <div className="grid grid-cols-3 gap-1.5 text-center mt-1">
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{f1(mean(ps.map((p) => p.rel_height)), 2)}</div><div className="text-[10px] font-bold text-slate-500">Height (ft)</div></div>
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{f1(mean(ps.map((p) => p.extension)), 2)}</div><div className="text-[10px] font-bold text-slate-500">Extension (ft)</div></div>
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{rh == null || rs == null ? '–' : `±${((rh + rs) * 6).toFixed(1)}″`}</div><div className="text-[10px] font-bold text-slate-500">Consistency</div></div>
      </div>
      <p className="text-[10px] font-semibold text-slate-400 mt-2">Arm angle is estimated from release height and side (shoulder ~{SHOULDER} ft). Tight dots = a repeatable release, which hides pitches better.</p>
    </section>
  )
}
const SHOULDER = 4.7

// ---------------------------------------------------------------------------
function LocationMap({ ps, sum, hand }: { ps: RPitch[]; sum: TypeSummary[]; hand: 'R' | 'L' }) {
  const [type, setType] = useState<string>(sum[0]?.type ?? '')
  const s = sum.find((x) => x.type === type) ?? sum[0]
  const fam = pitchInfo(s?.type ?? 'Fastball').fam
  const W = 260,
    H = 300
  // inches: side −18..18, height 6..54 (pitcher's view, as Rapsodo reports)
  const X = (x: number) => ((x + 18) / 36) * W
  const Y = (y: number) => H - ((y - 6) / 48) * H
  const cells: { x0: number; x1: number; y0: number; y1: number; v: number }[] = []
  const xs = [-18, -13.5, -ZONE.half, -ZONE.half / 3, ZONE.half / 3, ZONE.half, 13.5, 18]
  const ys = [6, 11, ZONE.bottom, 26, 34, ZONE.top, 49, 54]
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < ys.length - 1; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2,
        cy = (ys[j] + ys[j + 1]) / 2
      cells.push({ x0: xs[i], x1: xs[i + 1], y0: ys[j], y1: ys[j + 1], v: xrv(fam, cx, cy, hand) })
    }
  const col = (v: number) => {
    const t = Math.max(-1, Math.min(1, v / 1.6))
    return t >= 0 ? `rgba(210,45,73,${0.15 + 0.6 * t})` : `rgba(54,97,173,${0.15 + 0.6 * -t})`
  }
  const mine = ps.filter((p) => p.pitch_type === s?.type && p.zone_side != null && p.zone_height != null)
  const vals = mine.map((p) => xrvOf(p, hand)).filter((v): v is number => v != null)
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null
  const inZone = mine.filter((p) => Math.abs(p.zone_side!) <= ZONE.half && p.zone_height! >= ZONE.bottom && p.zone_height! <= ZONE.top).length
  return (
    <section className={card}>
      <div className="flex items-center justify-between">
        <div className={h2}>Location · xRV</div>
        <div className="text-[10px] font-bold text-slate-400">Estimated · red = good for you</div>
      </div>
      <div className="flex gap-1.5 overflow-x-auto py-2 -mx-1 px-1">
        {sum.map((x) => (
          <button key={x.type} type="button" onClick={() => setType(x.type)} className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer ${x.type === s?.type ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white'}`}>
            <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: pitchInfo(x.type).color }} />
            {pitchInfo(x.type).label}
          </button>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[260px] mx-auto block">
        {cells.map((c, i) => (
          <rect key={i} x={X(c.x0)} y={Y(c.y1)} width={X(c.x1) - X(c.x0)} height={Y(c.y0) - Y(c.y1)} fill={col(c.v)} stroke="#ffffff" strokeWidth="1" />
        ))}
        <rect x={X(-ZONE.half)} y={Y(ZONE.top)} width={X(ZONE.half) - X(-ZONE.half)} height={Y(ZONE.bottom) - Y(ZONE.top)} fill="none" stroke="#0f172a" strokeWidth="2" />
        {mine.map((p, i) => (
          <circle key={i} cx={X(Math.max(-17.5, Math.min(17.5, p.zone_side!)))} cy={Y(Math.max(6.5, Math.min(53.5, p.zone_height!)))} r="4" fill={pitchInfo(p.pitch_type).color} stroke="#0f172a" strokeWidth="1" opacity="0.85" />
        ))}
        <polygon points={`${X(-ZONE.half)},${H - 4} ${X(ZONE.half)},${H - 4} ${X(0)},${H}`} fill="#94a3b8" />
      </svg>
      <div className="grid grid-cols-3 gap-1.5 text-center mt-2">
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{avg == null ? '–' : `${avg >= 0 ? '+' : ''}${(avg * 100 / 100).toFixed(2)}`}</div><div className="text-[10px] font-bold text-slate-500">xRV / pitch</div></div>
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{mine.length ? `${Math.round((inZone / mine.length) * 100)}%` : '–'}</div><div className="text-[10px] font-bold text-slate-500">Zone %</div></div>
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="text-sm font-black">{s?.strike == null ? '–' : `${Math.round(s.strike * 100)}%`}</div><div className="text-[10px] font-bold text-slate-500">Strike %</div></div>
      </div>
      <p className="text-[10px] font-semibold text-slate-400 mt-2">Pitcher’s view. Colors show where this pitch type usually wins or loses (an estimate we’ll tune); dots are your pitches.</p>
    </section>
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
type TrendKey = 'velo' | 'max' | 'stuff' | 'ivb' | 'hb' | 'spin'
const TRENDS: { k: TrendKey; label: string }[] = [
  { k: 'velo', label: 'Avg Velo' },
  { k: 'max', label: 'Max Velo' },
  { k: 'stuff', label: 'Stuff+' },
  { k: 'ivb', label: 'IVB' },
  { k: 'hb', label: 'HB' },
  { k: 'spin', label: 'Spin' },
]
function Trends({ all }: { all: RPitch[] }) {
  const [k, setK] = useState<TrendKey>('velo')
  const dates = [...new Set(all.map((p) => p.session_date))].sort()
  const types = summarize(all).map((s) => s.type)
  const val = (l: RPitch[]) =>
    k === 'velo' ? mean(l.map((p) => p.velo)) : k === 'max' ? maxOf(l.map((p) => p.velo)) : k === 'stuff' ? mean(l.map((p) => p.stuff_plus)) : k === 'ivb' ? mean(l.map((p) => p.ivb)) : k === 'hb' ? mean(l.map((p) => p.hb)) : mean(l.map((p) => p.total_spin))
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
          <span className={`text-[11px] font-black ${delta >= 0 === (k !== 'hb') ? 'text-emerald-600' : 'text-red-500'}`}>
            {pitchInfo(fb.t).label} {delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(k === 'spin' || k === 'stuff' ? 0 : 1)}
          </span>
        )}
      </div>
      <div className="flex gap-1.5 overflow-x-auto py-2 -mx-1 px-1">
        {TRENDS.map((t) => (
          <button key={t.k} type="button" onClick={() => setK(t.k)} className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer ${k === t.k ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`}>{t.label}</button>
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
function BullpenLog({ all, sessions, pick }: { all: RPitch[]; sessions: string[]; pick: string }) {
  const [day, setDay] = useState(pick)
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
        <select value={day} onChange={(e) => setDay(e.target.value)} className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-bold">
          {sessions.map((s) => (
            <option key={s} value={s}>{prettyDate(s, { month: 'short', day: 'numeric', year: 'numeric' })}</option>
          ))}
        </select>
      </div>
      {fb.length >= 3 && (
        <div className="mt-2">
          <div className="text-[10px] font-bold text-slate-400">Fastball velo by pitch (fatigue check)</div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
            <polyline points={fb.map((p, i) => `${10 + (i / Math.max(1, fb.length - 1)) * (W - 20)},${8 + (1 - ((p.velo as number) - lo) / (hi - lo)) * (H - 16)}`).join(' ')} fill="none" stroke="#d22d49" strokeWidth="2" />
            <text x="10" y="10" fontSize="9" fill="#94a3b8">{hi.toFixed(0)}</text>
            <text x="10" y={H - 2} fontSize="9" fill="#94a3b8">{lo.toFixed(0)}</text>
          </svg>
        </div>
      )}
      <div className="overflow-x-auto -mx-4 px-4 mt-1">
        <table className="w-full text-[11px] min-w-[520px]">
          <thead>
            <tr className="text-[10px] font-extrabold uppercase text-slate-400">
              <th className="text-left py-1">#</th>
              <th className="text-left">Pitch</th>
              {['Velo', 'Spin', 'Eff', 'IVB', 'HB', 'Axis', 'Strike', 'Stuff+'].map((h) => (
                <th key={h} className="text-right px-1">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((p, i) => (
              <tr key={p.unique_id} className="border-t border-slate-100">
                <td className="py-1.5 font-bold text-slate-400">{i + 1}</td>
                <td><Chip type={p.pitch_type} /></td>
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
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
