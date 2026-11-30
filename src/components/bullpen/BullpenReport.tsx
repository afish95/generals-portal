'use client'

import {
  HIT_TARGET_IN,
  PAR,
  byType,
  fmt1,
  fmtPct,
  fmtScore,
  missDir,
  pitchCode,
  pitchColor,
  pitchName,
  r1,
  scoreColor,
  scoreWord,
  summarize,
  zoneMisses,
  type Summary,
  type ZPitch,
} from '@/lib/bullpen'
import { Mitt } from './ZoneCanvas'

const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'

/** Big golf-style score: avg miss vs PAR 20". */
export function ScoreHero({ s, avgMiss, compact = false }: { s: number | null; avgMiss: number | null; compact?: boolean }) {
  return (
    <div className={`${card} flex items-center gap-4`}>
      <div className="flex-1 text-center">
        <div className={h}>Bullpen Score</div>
        <div className={`${compact ? 'text-4xl' : 'text-6xl'} font-black tracking-tight tabular-nums ${scoreColor(s)}`}>{fmtScore(s)}</div>
        <div className={`text-xs font-extrabold ${scoreColor(s)}`}>{scoreWord(s)}</div>
      </div>
      <div className="w-32 rounded-2xl overflow-hidden border border-slate-200 text-xs font-bold">
        <div className="flex justify-between px-3 py-2 bg-slate-50">
          <span className="text-slate-500">Par</span>
          <span className="tabular-nums">{PAR}.0&Prime;</span>
        </div>
        <div className="flex justify-between px-3 py-2 bg-slate-800 text-white">
          <span>Your Avg</span>
          <span className="tabular-nums">{fmt1(avgMiss, '″')}</span>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-3 py-2.5">
      <div className="text-lg font-black text-slate-900 tabular-nums leading-tight">{value}</div>
      <div className="text-[10px] font-bold text-slate-500">{label}</div>
    </div>
  )
}

/** Miss scatter: x = horizontal miss, y = vertical miss (inches), mitt at 0,0. */
function MissPlot({ points, range, labels = false, size = 'md' }: { points: { x: number; y: number; code: string; label?: string; tip: string }[]; range: number; labels?: boolean; size?: 'sm' | 'md' }) {
  const pad = range * 0.16
  const vb = `${-range - pad} ${-range - pad / 2} ${2 * range + pad * 1.5} ${2 * range + pad * 1.6}`
  const ticks = [-range, -range / 2, 0, range / 2, range]
  const fs = range / 11
  return (
    <svg viewBox={vb} className="w-full" role="img" aria-label="Miss plot">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={t} x2={t} y1={-range} y2={range} stroke={t === 0 ? '#64748b' : '#e2e8f0'} strokeWidth={range / (t === 0 ? 120 : 200)} />
          <line y1={t} y2={t} x1={-range} x2={range} stroke={t === 0 ? '#64748b' : '#e2e8f0'} strokeWidth={range / (t === 0 ? 120 : 200)} />
          <text x={t} y={range + fs * 1.3} textAnchor="middle" fontSize={fs} fill="#94a3b8">{t}</text>
          <text x={-range - fs * 0.4} y={-t + fs * 0.35} textAnchor="end" fontSize={fs} fill="#94a3b8">{t}</text>
        </g>
      ))}
      <Mitt x={0} y={0} scale={range / 22} opacity={0.3} />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={Math.max(-range, Math.min(range, p.x))} cy={-Math.max(-range, Math.min(range, p.y))} r={range / (size === 'sm' ? 16 : 18)} fill={pitchColor(p.code)} stroke="#fff" strokeWidth={range / 120}>
            <title>{p.tip}</title>
          </circle>
          {labels && p.label && (
            <text x={Math.max(-range, Math.min(range, p.x))} y={-Math.max(-range, Math.min(range, p.y)) - range / 12} textAnchor="middle" fontSize={fs} fontWeight={800} fill="#334155">
              {p.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}

/** Heat color for an average miss (inches): green inside the 12" target, red past par. */
function heat(v: number | undefined) {
  if (v == null) return { bg: '#f1f5f9', fg: '#94a3b8' }
  if (v <= 6) return { bg: '#16a34a', fg: '#fff' }
  if (v <= HIT_TARGET_IN) return { bg: '#86efac', fg: '#14532d' }
  if (v <= PAR) return { bg: '#fca5a5', fg: '#7f1d1d' }
  return { bg: '#dc2626', fg: '#fff' }
}

function ZoneHeat({ ps }: { ps: ZPitch[] }) {
  const zm = zoneMisses(ps)
  const cell = (z: number, cls: string) => {
    const v = zm.get(z)
    const c = heat(v?.avg)
    return (
      <div key={z} className={`flex items-center justify-center text-xs font-extrabold tabular-nums rounded-md ${cls}`} style={{ background: c.bg, color: c.fg }} title={v ? `Zone ${z}: ${r1(v.avg)}″ avg miss, ${v.n} pitches` : `Zone ${z}: no pitches`}>
        {v ? r1(v.avg).toFixed(1) : '–'}
      </div>
    )
  }
  return (
    <div className="max-w-[240px] mx-auto">
      <div className="grid gap-1" style={{ gridTemplateColumns: '1fr 1.3fr 1.3fr 1.3fr 1fr', gridTemplateRows: '30px 44px 44px 44px 30px' }}>
        {cell(10, 'col-span-5')}
        {cell(12, 'row-span-3')}
        {[1, 2, 3].map((z) => cell(z, ''))}
        {cell(13, 'row-span-3')}
        {[4, 5, 6, 7, 8, 9].map((z) => cell(z, ''))}
        {cell(11, 'col-span-5')}
      </div>
      <svg viewBox="-10 0 20 4" className="w-20 mx-auto mt-2"><path d="M -8.5 0.5 L 8.5 0.5 L 8.5 2 L 0 3.6 L -8.5 2 Z" fill="#e2e8f0" stroke="#334155" strokeWidth="0.4" /></svg>
      <div className="flex justify-center gap-2 mt-2 text-[9px] font-bold text-slate-500">
        {[
          ['≤6″', 3],
          ['≤12″', 9],
          ['≤20″', 15],
          ['20″+', 30],
        ].map(([l, v]) => (
          <span key={l as string} className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: heat(v as number).bg }} />
            {l}
          </span>
        ))}
      </div>
    </div>
  )
}

function Legend({ codes }: { codes: string[] }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-bold text-slate-600">
      {codes.map((c) => (
        <span key={c} className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: pitchColor(c) }} />
          {pitchName(c)}
        </span>
      ))}
    </div>
  )
}

/** Vertical bars by pitch number. */
function Bars({ ps, value, unit, ref20 }: { ps: ZPitch[]; value: (p: ZPitch) => number | null; unit: string; ref20?: number }) {
  const rows = ps.map((p) => ({ p, v: value(p) })).filter((r): r is { p: ZPitch; v: number } => r.v != null)
  if (!rows.length) return <p className="text-xs text-slate-400 font-semibold">No data yet.</p>
  const max = Math.max(...rows.map((r) => r.v), ref20 ?? 0) * 1.1
  const min = unit === 'mph' ? Math.max(0, Math.min(...rows.map((r) => r.v)) - 5) : 0
  const W = 100
  const H = 40
  const bw = W / rows.length
  const y = (v: number) => H - ((v - min) / (max - min)) * H
  return (
    <svg viewBox={`-6 -3 ${W + 8} ${H + 9}`} className="w-full" role="img" aria-label={`${unit} by pitch`}>
      {ref20 != null && (
        <g>
          <line x1={0} x2={W} y1={y(ref20)} y2={y(ref20)} stroke="#94a3b8" strokeWidth="0.25" strokeDasharray="1 0.8" />
          <text x={W} y={y(ref20) - 0.8} textAnchor="end" fontSize="2.4" fill="#64748b" fontWeight={700}>Par {ref20}″</text>
        </g>
      )}
      {rows.map(({ p, v }, i) => (
        <g key={p.pitch_number}>
          <rect x={i * bw + bw * 0.12} width={bw * 0.76} y={y(v)} height={Math.max(0.3, H - y(v))} rx={Math.min(1, bw * 0.2)} fill={pitchColor(p.pitch_type)}>
            <title>{`Pitch ${p.pitch_number} · ${pitchName(p.pitch_type)} · ${r1(v)} ${unit}`}</title>
          </rect>
          {rows.length <= 30 && (
            <text x={i * bw + bw / 2} y={H + 3.2} textAnchor="middle" fontSize="2.2" fill="#94a3b8">{p.pitch_number}</text>
          )}
        </g>
      ))}
      <line x1={0} x2={W} y1={H} y2={H} stroke="#cbd5e1" strokeWidth="0.25" />
    </svg>
  )
}

export function TypeTable({ rows, total }: { rows: Summary[]; total: Summary }) {
  const cols: [string, (s: Summary) => string][] = [
    ['#', (s) => String(s.n)],
    ['Strike %', (s) => fmtPct(s.strikePct)],
    ['Avg Velo', (s) => fmt1(s.avgVelo)],
    ['Avg Miss', (s) => fmt1(s.avgMiss, '″')],
    ['Median', (s) => fmt1(s.medianMiss, '″')],
    ['Horiz', (s) => fmt1(s.avgX)],
    ['Vert', (s) => fmt1(s.avgY)],
    ['Accuracy', (s) => fmtPct(s.accuracyPct)],
    ['Common Miss', (s) => s.commonMiss || '–'],
  ]
  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className="w-full text-xs tabular-nums whitespace-nowrap">
        <thead>
          <tr className="text-[10px] uppercase tracking-wider text-slate-400 text-right">
            <th className="text-left font-extrabold py-1.5 pr-2 sticky left-0 bg-white">Pitch</th>
            {cols.map(([c]) => (
              <th key={c} className="font-extrabold px-2">{c}</th>
            ))}
            <th className="font-extrabold pl-2">Score</th>
          </tr>
        </thead>
        <tbody>
          {[...rows, total].map((s, i) => (
            <tr key={s.label} className={`text-right border-t border-slate-100 ${i === rows.length ? 'font-black bg-slate-50' : 'font-semibold text-slate-700'}`}>
              <td className={`text-left py-2 pr-2 sticky left-0 ${i === rows.length ? 'bg-slate-50' : 'bg-white'}`}>
                <span className="flex items-center gap-1.5 font-extrabold text-slate-900">
                  {s.code && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: pitchColor(s.code) }} />}
                  {s.label}
                </span>
              </td>
              {cols.map(([c, f]) => (
                <td key={c} className="px-2">{f(s)}</td>
              ))}
              <td className={`pl-2 font-black ${scoreColor(s.score)}`}>{fmtScore(s.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PitchLog({ ps }: { ps: ZPitch[] }) {
  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className="w-full text-xs tabular-nums whitespace-nowrap">
        <thead>
          <tr className="text-[10px] uppercase tracking-wider text-slate-400 text-right">
            <th className="text-left font-extrabold py-1.5">#</th>
            <th className="text-left font-extrabold px-2">Pitch</th>
            <th className="font-extrabold px-2">Velo</th>
            <th className="font-extrabold px-2">Miss</th>
            <th className="font-extrabold px-2">Horiz</th>
            <th className="font-extrabold px-2">Vert</th>
            <th className="text-left font-extrabold px-2">Direction</th>
            <th className="text-left font-extrabold px-2">Result</th>
            <th className="font-extrabold pl-2">Score</th>
          </tr>
        </thead>
        <tbody>
          {[...ps].reverse().map((p) => (
            <tr key={p.pitch_number} className="text-right border-t border-slate-100 font-semibold text-slate-700">
              <td className="text-left py-2 font-extrabold text-slate-900">{p.pitch_number}</td>
              <td className="text-left px-2">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ background: pitchColor(p.pitch_type) }} />
                  {pitchCode(p.pitch_type)}
                </span>
              </td>
              <td className="px-2">{p.velocity_mph ?? '–'}</td>
              <td className="px-2 font-extrabold text-slate-900">{fmt1(p.miss_in, '″')}</td>
              <td className="px-2">{fmt1(p.miss_x)}</td>
              <td className="px-2">{fmt1(p.miss_y)}</td>
              <td className="text-left px-2">{missDir(p.miss_x, p.miss_y)}</td>
              <td className={`text-left px-2 font-extrabold ${p.is_strike ? 'text-emerald-600' : 'text-slate-400'}`}>{p.is_strike ? 'Strike' : 'Ball'}</td>
              <td className={`pl-2 font-black ${scoreColor(p.miss_in - PAR)}`}>{fmtScore(p.miss_in - PAR)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function BullpenReport({ ps, title, date }: { ps: ZPitch[]; title: string; date: string }) {
  const total = summarize(ps, 'Total')
  const rows = byType(ps)
  const codes = rows.map((r) => r.code!)
  const withMiss = rows.filter((r) => r.avgMiss != null)
  const biggest = [...withMiss].sort((a, b) => b.avgMiss! - a.avgMiss!)[0]
  const smallest = [...withMiss].sort((a, b) => a.avgMiss! - b.avgMiss!)[0]
  const zm = [...zoneMisses(ps).entries()]
  const worst = [...zm].sort((a, b) => b[1].avg - a[1].avg)[0]
  const best = [...zm].sort((a, b) => a[1].avg - b[1].avg)[0]
  const half = Math.floor(ps.length / 2)
  const early = summarize(ps.slice(0, half), 'Early')
  const late = summarize(ps.slice(half), 'Late')
  const dirPct = (f: (p: ZPitch) => boolean) => (ps.length ? (100 * ps.filter(f).length) / ps.length : 0)
  const bias = [
    { k: 'Up', v: dirPct((p) => p.miss_y >= 2) },
    { k: 'Down', v: dirPct((p) => p.miss_y <= -2) },
    { k: 'Left', v: dirPct((p) => p.miss_x <= -2) },
    { k: 'Right', v: dirPct((p) => p.miss_x >= 2) },
  ]
  const lr = total.avgX == null ? '' : total.avgX <= -0.5 ? 'Left' : total.avgX >= 0.5 ? 'Right' : 'Centered'
  const ud = total.avgY == null ? '' : total.avgY <= -0.5 ? 'Low' : total.avgY >= 0.5 ? 'High' : 'Level'
  const anyVelo = ps.some((p) => p.velocity_mph)

  return (
    <div className="space-y-4">
      <div className="px-1">
        <div className={h}>Session Report</div>
        <div className="text-lg font-black text-slate-900 leading-tight">{title}</div>
        <div className="text-xs font-semibold text-slate-500">{date} · {ps.length} pitches · Catcher&apos;s view</div>
      </div>

      <ScoreHero s={total.score} avgMiss={total.avgMiss} />

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Strike %" value={fmtPct(total.strikePct)} />
        <Stat label="Avg Velo" value={fmt1(total.avgVelo)} />
        <Stat label="Accuracy (≤12″)" value={fmtPct(total.accuracyPct)} />
        <Stat label="Avg Miss" value={fmt1(total.avgMiss, '″')} />
        <Stat label="Median Miss" value={fmt1(total.medianMiss, '″')} />
        <Stat label="Common Miss" value={total.commonMiss || '–'} />
      </div>

      <section className={card}>
        <div className={`${h} mb-2`}>By Pitch Type</div>
        <TypeTable rows={rows} total={total} />
        <p className="text-[10px] font-semibold text-slate-400 mt-2">Horiz + is right, Vert + is up (catcher&apos;s view). Accuracy = within 12″ of the target. Score = avg miss − par 20″.</p>
      </section>

      <section className={`${card} space-y-4`}>
        <div className={h}>Summary</div>
        <div>
          <div className="text-xs font-extrabold text-slate-700 mb-1">Average Miss by Pitch</div>
          <MissPlot
            range={20}
            labels
            points={withMiss.map((r) => ({ x: r.avgX!, y: r.avgY!, code: r.code!, label: r.code!, tip: `${r.label}: ${fmt1(r.avgX)} horiz, ${fmt1(r.avgY)} vert, ${fmt1(r.avgMiss, '″')} avg miss` }))}
          />
        </div>
        <ul className="space-y-1.5 text-sm font-semibold text-slate-700">
          <li>
            Your average miss is <b className="text-[#1746b8]">{lr} and {ud}</b> <span className="text-xs text-slate-400 tabular-nums">({fmt1(total.avgX)}, {fmt1(total.avgY)})</span>
          </li>
          {biggest && (
            <li>
              Biggest miss pitch: <b className="text-red-600">{biggest.label}</b> <span className="text-xs text-slate-400 tabular-nums">{fmt1(biggest.avgMiss, '″')}</span>
            </li>
          )}
          {smallest && withMiss.length > 1 && (
            <li>
              Smallest miss pitch: <b className="text-emerald-600">{smallest.label}</b> <span className="text-xs text-slate-400 tabular-nums">{fmt1(smallest.avgMiss, '″')}</span>
            </li>
          )}
          {worst && (
            <li>
              Worst commanded zone: <b className="text-red-600">{worst[0]}</b> <span className="text-xs text-slate-400 tabular-nums">{fmt1(worst[1].avg, '″')}</span>
            </li>
          )}
          {best && zm.length > 1 && (
            <li>
              Best commanded zone: <b className="text-emerald-600">{best[0]}</b> <span className="text-xs text-slate-400 tabular-nums">{fmt1(best[1].avg, '″')}</span>
            </li>
          )}
        </ul>
        <div>
          <div className="text-xs font-extrabold text-slate-700 mb-2 text-center">Zone Miss Heat Map</div>
          <ZoneHeat ps={ps} />
          <p className="text-[10px] font-semibold text-slate-400 mt-2 text-center">Avg miss by the zone you aimed at. 10 above, 11 below, 12 left, 13 right.</p>
        </div>
      </section>

      <section className={card}>
        <div className={`${h} mb-2`}>Miss Plot · Your Pitch Tendencies</div>
        <div className="grid grid-cols-2 gap-3">
          {rows.map((r) => (
            <div key={r.code}>
              <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: pitchColor(r.code!) }} />
                {r.label} <span className="text-slate-400 font-bold">· {r.n}</span>
              </div>
              <MissPlot
                range={40}
                size="sm"
                points={ps.filter((p) => pitchCode(p.pitch_type) === r.code).map((p) => ({ x: p.miss_x, y: p.miss_y, code: p.pitch_type, tip: `Pitch ${p.pitch_number}: ${p.miss_in}″ ${missDir(p.miss_x, p.miss_y)}` }))}
              />
            </div>
          ))}
        </div>
      </section>

      <section className={`${card} space-y-3`}>
        <div className={h}>Miss Biases</div>
        <div className="space-y-1.5">
          {bias.map((b) => (
            <div key={b.k} className="flex items-center gap-2 text-xs font-bold">
              <span className="w-12 text-slate-600">{b.k}</span>
              <div className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full bg-[#1746b8]" style={{ width: `${b.v}%` }} />
              </div>
              <span className="w-10 text-right tabular-nums text-slate-900">{Math.round(b.v)}%</span>
            </div>
          ))}
        </div>
        <div className="rounded-2xl bg-slate-50 p-3">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-extrabold text-slate-700">Hit Target Rate</span>
            <span className="text-xl font-black text-slate-900 tabular-nums">{fmtPct(total.accuracyPct)}</span>
          </div>
          <p className="text-[10px] font-semibold text-slate-400">Landed within 12″ of the target.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {rows.map((r) => (
              <span key={r.code} className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-extrabold text-slate-700 tabular-nums">
                {r.code} {fmtPct(r.accuracyPct)}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className={`${card} space-y-3`}>
        <div className={h}>Trends · As the Pen Goes On</div>
        <Legend codes={codes} />
        <div>
          <div className="text-xs font-extrabold text-slate-700 mb-1">Miss Distance by Pitch</div>
          <Bars ps={ps} value={(p) => p.miss_in} unit="in" ref20={PAR} />
        </div>
        {anyVelo && (
          <div>
            <div className="text-xs font-extrabold text-slate-700 mb-1">Velo by Pitch</div>
            <Bars ps={ps} value={(p) => p.velocity_mph} unit="mph" />
          </div>
        )}
        {ps.length >= 6 && (
          <div className="grid grid-cols-2 gap-2">
            {[early, late].map((s, i) => (
              <div key={s.label} className="rounded-2xl bg-slate-50 p-3">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">{i ? `Second Half (${s.n})` : `First Half (${s.n})`}</div>
                <div className="text-lg font-black text-slate-900 tabular-nums">{fmt1(s.avgMiss, '″')}</div>
                <div className="text-[10px] font-bold text-slate-500 tabular-nums">
                  {fmtPct(s.strikePct)} strikes{s.avgVelo != null ? ` · ${fmt1(s.avgVelo)} mph` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={card}>
        <div className={`${h} mb-2`}>Every Pitch</div>
        <PitchLog ps={ps} />
      </section>
    </div>
  )
}
