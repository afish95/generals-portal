'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { armSlot, mean, newUnit, pitchInfo, SHOULDER_FT, SHOULDER_X_FT, type RPitch } from '@/lib/rapsodo'
import { useStaffPitches } from '@/components/arsenal/staffData'

type Arm = { type: string; n: number; velo: number | null; ivb: number; hb: number; stuff: number | null }
type Pitcher = { key: string; id: string | null; name: string; hand: 'R' | 'L'; rh: number; rs: number; arm: number | null; n: number; pitches: Arm[] }

const RANGES = [
  { key: '90', label: '90 Days', days: 90 },
  { key: '365', label: '12 Months', days: 365 },
  { key: 'all', label: 'All-Time', days: 0 },
] as const
const TYPES = [
  { key: 'fb', label: '4-Seam', types: ['Fastball', 'FourSeamFastball'] },
  { key: 'sl', label: 'Slider', types: ['Slider'] },
  { key: 'cb', label: 'Curve', types: ['CurveBall'] },
  { key: 'ch', label: 'Change', types: ['ChangeUp', 'Splitter'] },
  { key: 'mv', label: '2-Seam / Cutter', types: ['TwoSeamFastball', 'Sinker', 'Cutter'] },
  { key: 'all', label: 'All Pitches', types: [] as string[] },
]
const short = (n: string) => {
  const p = n.split(' ')
  return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : n
}
const chip = (on: boolean) => `shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${on ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`

/** Stats → Training → Pitching Arsenals: every pitcher's release point, arm angle and pitch shapes on shared charts */
export default function StaffCompare({ who }: { /** Current Roster or All-Time (graduates and non-roster names) */ who: 'roster' | 'all' }) {
  const d = useStaffPitches()
  const [range, setRange] = useState<(typeof RANGES)[number]['key']>('all')
  const [type, setType] = useState('fb')
  const [sel, setSel] = useState<string | null>(null)
  const [lastWho, setLastWho] = useState(who)
  if (lastWho !== who) {
    setLastWho(who)
    setSel(null)
  }

  const pitchers: Pitcher[] = useMemo(() => {
    if (!d) return []
    const days = RANGES.find((r) => r.key === range)!.days
    const since = days ? new Date(Date.now() - days * 864e5).toISOString().slice(0, 10) : ''
    const by = new Map<string, RPitch[]>()
    d.rows.forEach((p) => {
      if (since && p.session_date < since) return
      if (who === 'roster' && !p.athlete_id) return
      const k = p.athlete_id ?? `name:${p.player_name.toLowerCase()}`
      by.set(k, [...(by.get(k) || []), p])
    })
    return [...by.entries()]
      .filter(([, l]) => l.length >= 15)
      .map(([k, l]) => {
        // release + arm angle from the newer Rapsodo unit when there are enough of its pitches (same rule as armSlot)
        const nu = l.filter(newUnit)
        const base = nu.length >= 10 ? nu : l
        const rh = mean(base.map((p) => p.rel_height)) ?? 0,
          rs = mean(base.map((p) => p.rel_side)) ?? 0
        const hand: 'R' | 'L' = rs >= 0 ? 'R' : 'L'
        const types = new Map<string, RPitch[]>()
        l.forEach((p) => types.set(p.pitch_type, [...(types.get(p.pitch_type) || []), p]))
        const pitches = [...types.entries()]
          .filter(([, t]) => t.length >= 3)
          .map(([t, ps]) => {
            const hb = mean(ps.map((p) => p.hb)),
              ivb = mean(ps.map((p) => p.ivb))
            return { type: t, n: ps.length, velo: mean(ps.map((p) => p.velo)), ivb: ivb ?? 0, hb: hb ?? 0, stuff: mean(ps.map((p) => p.stuff_plus)), ok: ivb != null && hb != null }
          })
          .filter((x) => x.ok)
          .sort((a, b) => b.n - a.n)
        const id = k.startsWith('name:') ? null : k
        return { key: k, id, name: id ? d.names.get(id) ?? l[0].player_name : l[0].player_name, hand, rh, rs, arm: armSlot(l), n: l.length, pitches }
      })
      .sort((a, b) => (b.arm ?? 0) - (a.arm ?? 0))
  }, [d, who, range])

  if (!d) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  const picked = pitchers.find((p) => p.key === sel) || null
  const tdef = TYPES.find((t) => t.key === type)!
  const dots = pitchers.flatMap((p) => p.pitches.filter((x) => type === 'all' || tdef.types.includes(x.type)).map((x) => ({ p, x })))

  // ---- release map (from behind, lefties mirrored) ----
  const RW = 340,
    RH = 300
  const RX = (v: number) => 28 + ((v + 4) / 8) * (RW - 34)
  const RY = (h: number) => RH - 14 - (h / 7.6) * (RH - 22)
  // ---- movement map (arm side right) ----
  const MW = 340,
    MH = 320
  // Fit the axes to the pitches shown (always keeping 0 in view), so tight clusters spread out
  const xs = dots.map((d) => d.x.hb),
    ys = dots.map((d) => d.x.ivb)
  const x0 = Math.min(-4, ...xs) - 4,
    x1 = Math.max(4, ...xs) + 6,
    y0 = Math.min(-4, ...ys) - 4,
    y1 = Math.max(4, ...ys) + 4
  const MX = (v: number) => 24 + ((v - x0) / (x1 - x0)) * (MW - 34)
  const MY = (v: number) => 8 + (1 - (v - y0) / (y1 - y0)) * (MH - 26)
  const gridX = [-20, -10, 10, 20].filter((v) => v > x0 && v < x1),
    gridY = [-20, -10, 10, 20].filter((v) => v > y0 && v < y1)
  const tap = (k: string) => setSel(sel === k ? null : k)

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">Staff Compare</h2>
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {RANGES.map((r) => (
          <button key={r.key} type="button" onClick={() => setRange(r.key)} className={chip(range === r.key)}>{r.label}</button>
        ))}
      </div>
      {!pitchers.length ? (
        <p className="text-xs text-slate-500">No pitchers with 15+ Rapsodo pitches in this range.</p>
      ) : (
        <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Shoulder and Ball at Release · Arm Angle</div>
            <svg viewBox={`0 0 ${RW} ${RH}`} className="w-full mt-1 rounded-2xl" style={{ background: '#eef6f8' }}>
              {[1, 2, 3, 4, 5, 6, 7].map((h) => (
                <g key={h}>
                  <line x1="26" x2={RW - 4} y1={RY(h)} y2={RY(h)} stroke="#dbe7ec" />
                  <text x="22" y={RY(h) + 3} fontSize="8" fill="#64748b" textAnchor="end">{h}</text>
                </g>
              ))}
              {[-3, -2, -1, 1, 2, 3].map((v) => (
                <g key={v}>
                  <line x1={RX(v)} x2={RX(v)} y1="6" y2={RY(0)} stroke="#dbe7ec" />
                  <text x={RX(v)} y={RH - 3} fontSize="8" fill="#64748b" textAnchor="middle">{Math.abs(v)}</text>
                </g>
              ))}
              {/* mound, then the center line */}
              <path d={`M ${RX(-4)} ${RY(0)} Q ${RX(0)} ${RY(0.55)} ${RX(4)} ${RY(0)} Z`} fill="#e2e8f0" />
              <text x={RX(0)} y={RY(0.12)} fontSize="7" fontWeight="700" fill="#94a3b8" textAnchor="middle">PITCHER PERSPECTIVE</text>
              <line x1={RX(0)} x2={RX(0)} y1="6" y2={RY(0.3)} stroke="#ffffff" strokeWidth="3" />
              <text x={RX(-3.9)} y="14" fontSize="8" fontWeight="800" fill="#7c3aed">LHP ←</text>
              <text x={RX(3.9)} y="14" fontSize="8" fontWeight="800" fill="#f08a24" textAnchor="end">→ RHP</text>
              {[...pitchers].sort((a, b) => (sel === a.key ? 1 : sel === b.key ? -1 : 0)).map((p) => {
                const on = sel === p.key,
                  dim = !!sel && !on
                const sgn = p.hand === 'R' ? 1 : -1
                const sx = RX(sgn * SHOULDER_X_FT),
                  sy = RY(SHOULDER_FT),
                  bx = RX(p.rs),
                  by = RY(p.rh)
                const last = p.name.split(' ').slice(-1)[0].toUpperCase()
                return (
                  <g key={p.key} onClick={() => tap(p.key)} className="cursor-pointer" opacity={dim ? 0.22 : 1}>
                    <line x1={sx} y1={sy} x2={bx} y2={by} stroke={on ? '#475569' : '#94a3b8'} strokeWidth={on ? 6 : 3.5} strokeLinecap="round" opacity={on ? 0.95 : 0.55} />
                    <rect x={sx - 4.5} y={sy - 4.5} width="9" height="9" transform={`rotate(${sgn * 20} ${sx} ${sy})`} fill="#3f8f99" stroke="#fff" strokeWidth="1" />
                    <circle cx={bx} cy={by} r="12" fill="transparent" />
                    <circle cx={bx} cy={by} r={on ? 6.5 : 5} fill={p.hand === 'L' ? '#a78bfa' : '#fdba74'} stroke={p.hand === 'L' ? '#7c3aed' : '#f08a24'} strokeWidth="1.5" />
                    {(on || !sel) && (
                      <text x={bx + sgn * 8} y={by - 6} fontSize="8.5" fontWeight="900" fill="#1e3a8a" textAnchor={p.hand === 'L' ? 'end' : 'start'}>
                        {last}
                        {on && p.arm != null ? ` ${Math.round(p.arm)}°` : ''}
                      </text>
                    )}
                  </g>
                )
              })}
              <text x="6" y={RY(3.5)} fontSize="7" fontWeight="800" fill="#64748b" transform={`rotate(-90 6 ${RY(3.5)})`} textAnchor="middle">FEET FROM GROUND</text>
            </svg>
            {/* arm angle cards, highest slot first */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar mt-2 pb-1">
              {pitchers.map((p) => {
                const on = sel === p.key
                const a = ((p.arm ?? 0) * Math.PI) / 180
                const sgn = p.hand === 'R' ? 1 : -1
                return (
                  <button key={p.key} type="button" onClick={() => tap(p.key)} className={`shrink-0 w-[88px] rounded-2xl border px-2 pt-1.5 pb-2 text-center cursor-pointer ${on ? 'border-[#1746b8] bg-blue-50' : 'border-amber-200 bg-white'}`}>
                    <div className="text-[11px] font-black text-slate-900 truncate">{short(p.name)}</div>
                    <div className="text-[9px] font-bold text-slate-400">{p.hand}HP</div>
                    <svg viewBox="0 0 60 40" className="w-full h-9">
                      <line x1="10" x2="50" y1="30" y2="30" stroke="#e2e8f0" />
                      <line x1="30" y1="30" x2={30 + sgn * Math.cos(a) * 22} y2={30 - Math.sin(a) * 22} stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
                      <rect x="27" y="27" width="6" height="6" fill="#3f8f99" />
                      <circle cx={30 + sgn * Math.cos(a) * 22} cy={30 - Math.sin(a) * 22} r="3" fill="#fff" stroke="#0f172a" strokeWidth="1.5" />
                    </svg>
                    <div className="text-[9px] font-bold text-slate-400 leading-none">ARM ANGLE</div>
                    <div className="text-base font-black text-slate-900 leading-tight">{p.arm == null ? '–' : `${Math.round(p.arm)}°`}</div>
                  </button>
                )
              })}
            </div>
            <p className="text-[10px] font-semibold text-slate-400">Pitcher’s view: righties release to the right of center, lefties to the left. Ball = average release point from Rapsodo; shoulder is estimated (about 4.7 ft up, a few inches to the arm side), so arm angles are estimates.</p>
          </div>

          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Arsenal Map · Avg Movement</div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-1.5">
              {TYPES.map((t) => (
                <button key={t.key} type="button" onClick={() => setType(t.key)} className={chip(type === t.key)}>{t.label}</button>
              ))}
            </div>
            <svg viewBox={`0 0 ${MW} ${MH}`} className="w-full">
              {gridX.map((v) => (
                <g key={`x${v}`}>
                  <line x1={MX(v)} x2={MX(v)} y1="6" y2={MH - 18} stroke="#eef2f7" />
                  <text x={MX(v)} y={MH - 4} fontSize="9" fill="#94a3b8" textAnchor="middle">{v}″</text>
                </g>
              ))}
              {gridY.map((v) => (
                <g key={`y${v}`}>
                  <line x1="22" x2={MW - 6} y1={MY(v)} y2={MY(v)} stroke="#eef2f7" />
                  <text x="2" y={MY(v) + 3} fontSize="9" fill="#94a3b8">{v}″</text>
                </g>
              ))}
              <line x1={MX(0)} x2={MX(0)} y1="6" y2={MH - 18} stroke="#cbd5e1" />
              <line x1="22" x2={MW - 6} y1={MY(0)} y2={MY(0)} stroke="#cbd5e1" />
              <text x={MW - 8} y={MY(0) - 5} fontSize="9" fontWeight="800" fill="#f08a24" textAnchor="end">RHP arm side →</text>
              <text x="26" y={MY(0) - 5} fontSize="9" fontWeight="800" fill="#7c3aed">← LHP arm side</text>
              <text x={MX(0) + 5} y="16" fontSize="9" fontWeight="800" fill="#94a3b8">↑ Ride (IVB)</text>
              {dots.map(({ p, x }) => {
                const on = sel === p.key
                const cx = MX(x.hb),
                  cy = MY(x.ivb)
                return (
                  <g key={`${p.key}-${x.type}`} onClick={() => tap(p.key)} className="cursor-pointer">
                    <circle cx={cx} cy={cy} r="11" fill="transparent" />
                    <circle cx={cx} cy={cy} r={on ? 7 : 5} fill={pitchInfo(x.type).color} stroke={on ? '#0f172a' : '#fff'} strokeWidth={on ? 2 : 1.5} opacity={sel && !on ? 0.25 : 0.95} />
                    {((type !== 'all' && !sel) || on) && (
                      <text x={cx + 7} y={cy + 3} fontSize="9" fontWeight="700" fill="#334155">{type === 'all' ? pitchInfo(x.type).label : short(p.name)}</text>
                    )}
                  </g>
                )
              })}
            </svg>
            {type === 'all' && (
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                {[...new Set(dots.map((x) => x.x.type))].map((t) => (
                  <span key={t} className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ background: pitchInfo(t).color }} />
                    {pitchInfo(t).label}
                  </span>
                ))}
              </div>
            )}
            <p className="text-[10px] font-semibold text-slate-400 mt-1">Pitcher’s view: lefties’ arm-side pitches break left, righties’ right. Each dot is one pitcher’s average for that pitch (3+ thrown). Tap a dot or name to highlight a pitcher in both charts.</p>
          </div>

          {picked ? (
            <div className="lg:col-span-2 rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-slate-900 truncate">{picked.name}</div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {picked.hand}HP · Arm {picked.arm == null ? '–' : `${Math.round(picked.arm)}°`} · Release {picked.rh.toFixed(1)} ft high, {Math.abs(picked.rs).toFixed(1)} ft wide · {picked.n} pitches
                  </div>
                </div>
                <Link href={`/arsenal?player=${encodeURIComponent(picked.id ?? `name:${picked.name}`)}`} className="shrink-0 px-2.5 py-1.5 rounded-xl bg-[#1746b8] text-white text-[11px] font-extrabold">Arsenal Report ›</Link>
              </div>
              <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-3 gap-y-0.5 text-[11px] tabular-nums">
                <div className="text-[10px] font-extrabold uppercase text-slate-400">Pitch</div>
                <div className="text-[10px] font-extrabold uppercase text-slate-400 text-right">Velo</div>
                <div className="text-[10px] font-extrabold uppercase text-slate-400 text-right">IVB</div>
                <div className="text-[10px] font-extrabold uppercase text-slate-400 text-right">HB</div>
                <div className="text-[10px] font-extrabold uppercase text-slate-400 text-right">Stuff+</div>
                {picked.pitches.map((x) => (
                  <div key={x.type} className="contents">
                    <div className="font-extrabold text-slate-800 flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: pitchInfo(x.type).color }} />{pitchInfo(x.type).label}</div>
                    <div className="text-right font-bold">{x.velo == null ? '–' : x.velo.toFixed(1)}</div>
                    <div className="text-right font-bold">{x.ivb.toFixed(1)}</div>
                    <div className="text-right font-bold">{x.hb.toFixed(1)}</div>
                    <div className="text-right font-bold">{x.stuff == null ? '–' : Math.round(x.stuff)}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {pitchers.map((p) => (
                <button key={p.key} type="button" onClick={() => setSel(p.key)} className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-100 text-slate-600 cursor-pointer">
                  {short(p.name)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
