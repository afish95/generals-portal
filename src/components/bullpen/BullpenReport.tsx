'use client'

import { Fragment, useState } from 'react'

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
  seenX,
  summarize,
  zoneMisses,
  type Summary,
  type ZPitch,
} from '@/lib/bullpen'
import ZoneCanvas, { Mitt } from './ZoneCanvas'

const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4 print-avoid'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'

/** Big golf-style score: avg miss vs PAR (12"). */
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
  const pad = range * 0.26
  const vb = `${-range - pad} ${-range - pad / 2} ${2 * range + pad * 1.4} ${2 * range + pad * 1.8}`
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
      <text x={0} y={range + fs * 2.9} textAnchor="middle" fontSize={fs} fontStyle="italic" fill="#64748b">Horiz Miss</text>
      <text x={-range - fs * 2.6} y={0} textAnchor="middle" fontSize={fs} fontStyle="italic" fill="#64748b" transform={`rotate(-90 ${-range - fs * 2.6} 0)`}>Vert Miss</text>
      <Mitt x={0} y={0} scale={range / 20} opacity={0.75} />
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
      <svg viewBox="-10 0 20 4" className="w-20 mx-auto mt-2"><path d="M -8.5 3.6 L 8.5 3.6 L 8.5 2.1 L 0 0.5 L -8.5 2.1 Z" fill="#e2e8f0" stroke="#334155" strokeWidth="0.4" /></svg>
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

export function PitchLog({ ps, compact = false }: { ps: ZPitch[]; compact?: boolean }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className={`w-full tabular-nums whitespace-nowrap ${compact ? 'text-[9.5px] [&_td]:!py-0.5' : 'text-xs'}`}>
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
          {(compact ? ps : [...ps].reverse()).map((p) => {
            const isOpen = !compact && open === p.pitch_number
            return (
              <Fragment key={p.pitch_number}>
                <tr
                  onClick={compact ? undefined : () => setOpen(isOpen ? null : p.pitch_number)}
                  className={`text-right border-t border-slate-100 font-semibold text-slate-700 ${compact ? '' : 'cursor-pointer'} ${isOpen ? 'bg-blue-50/60' : ''}`}
                >
                  <td className="text-left py-2 font-extrabold text-slate-900">{p.pitch_number}</td>
                  <td className="text-left px-2">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ background: pitchColor(p.pitch_type) }} />
                      {pitchCode(p.pitch_type)}
                    </span>
                  </td>
                  <td className="px-2">{p.velocity_mph ?? '–'}</td>
                  <td className="px-2 font-extrabold text-slate-900">{fmt1(p.miss_in, '″')}</td>
                  <td className="px-2">{fmt1(seenX(p.miss_x))}</td>
                  <td className="px-2">{fmt1(p.miss_y)}</td>
                  <td className="text-left px-2">{missDir(p.miss_x, p.miss_y)}</td>
                  <td className={`text-left px-2 font-extrabold ${p.is_strike ? 'text-emerald-600' : 'text-slate-400'}`}>{p.is_strike ? 'Strike' : 'Ball'}</td>
                  <td className={`pl-2 font-black ${scoreColor(p.miss_in - PAR)}`}>{fmtScore(p.miss_in - PAR)}</td>
                </tr>
                {isOpen && (
                  <tr className="bg-blue-50/60">
                    <td colSpan={9} className="pb-3 pt-1">
                      <div className="sticky left-0 w-[calc(100vw-3rem)] max-w-[420px] whitespace-normal">
                        <div className="text-center text-xs font-extrabold text-slate-900 mb-1">
                          Pitch {p.pitch_number} · {pitchName(p.pitch_type)}{p.velocity_mph ? ` · ${p.velocity_mph} mph` : ''}
                        </div>
                        <ZoneCanvas target={{ x: p.target_x, y: p.target_y }} landed={{ x: p.actual_x, y: p.actual_y }} showHistory={false} small />
                        <div className="text-center text-[11px] font-bold text-slate-600 mt-1">
                          Missed {fmt1(p.miss_in, '″')} {missDir(p.miss_x, p.miss_y)} · <span className={p.is_strike ? 'text-emerald-600' : 'text-slate-500'}>{p.is_strike ? 'Strike' : 'Ball'}</span> · <span className={scoreColor(p.miss_in - PAR)}>{fmtScore(p.miss_in - PAR)}</span>
                        </div>
                        <div className="text-center text-[9px] font-bold text-slate-400">Pitcher&apos;s view · mitt = target, ball = result</div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
      {!compact && ps.length > 0 && <p className="text-[10px] font-semibold text-slate-400 mt-1">Tap a pitch to see its target and result.</p>}
    </div>
  )
}

const BLUE = '#1746b8'

/** Red (big miss) → green (on target) → red strip with the ball at the average miss. */
function BiasStrip({ value, vertical = false }: { value: number | null; vertical?: boolean }) {
  const max = 20
  const pos = value == null ? 50 : 50 + (Math.max(-max, Math.min(max, value)) / max) * 50
  const grad = 'linear-gradient(to right, #dc2626, #86efac 38%, #16a34a 50%, #86efac 62%, #dc2626)'
  if (vertical)
    return (
      <div className="flex flex-col items-center gap-1 text-[9px] font-extrabold uppercase text-slate-400">
        <span>High</span>
        <div className="relative w-6 flex-1 min-h-[120px] rounded-md" style={{ background: grad.replace('to right', 'to top') }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/catcher-mitt.png" alt="" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 opacity-90" />
          <span className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-slate-900" style={{ bottom: `${pos}%` }} />
        </div>
        <span>Low</span>
      </div>
    )
  return (
    <div>
      <div className="relative h-6 rounded-md" style={{ background: grad }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/catcher-mitt.png" alt="" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-7 opacity-90" />
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-slate-900" style={{ left: `${pos}%` }} />
      </div>
      <div className="flex justify-between text-[9px] font-extrabold uppercase text-slate-400 mt-0.5">
        <span>Left</span>
        <span>Right</span>
      </div>
    </div>
  )
}

/** Miss Bias by direction (horizontal) and height (vertical), plus Hit Target Rate. */
function MissBias({ rows, total, print = false }: { rows: Summary[]; total: Summary; print?: boolean }) {
  const lim = Math.max(5, ...rows.map((r) => Math.abs(r.avgX ?? 0)), ...rows.map((r) => Math.abs(r.avgY ?? 0)))
  const pctX = (v: number) => (Math.abs(v) / lim) * 50
  const hit = total.accuracyPct ?? 0
  const arc = (p: number) => {
    const a = Math.PI * (1 - p / 100)
    return `M 10 50 A 40 40 0 0 1 ${50 + 40 * Math.cos(a)} ${50 - 40 * Math.sin(a)}`
  }
  return (
    <div className={print ? 'grid grid-cols-3 gap-4 items-start' : 'space-y-5'}>
      <div>
        <div className="text-xs font-extrabold text-slate-700 mb-2 text-center">Horizontal Miss Bias</div>
        <div className="space-y-1.5">
          {rows.map((r) => {
            const v = r.avgX ?? 0
            return (
              <div key={r.code} className="flex items-center gap-2 text-[11px] font-bold">
                <span className="w-16 text-slate-600 truncate">{r.label}</span>
                <div className="relative flex-1 h-5">
                  <div className="absolute inset-y-0 left-1/2 w-px bg-slate-400" />
                  <div className="absolute inset-y-0.5 rounded" style={{ background: BLUE, left: v < 0 ? `${50 - pctX(v)}%` : '50%', width: `${Math.max(0.8, pctX(v))}%` }} />
                  <span className="absolute top-1/2 -translate-y-1/2 text-[10px] font-black tabular-nums text-slate-900" style={v < 0 ? { right: `${50 + pctX(v) + 1}%` } : { left: `${50 + pctX(v) + 1}%` }}>
                    {fmt1(v)}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
        <div className="mt-3">
          <BiasStrip value={total.avgX} />
        </div>
      </div>

      <div>
        <div className="text-xs font-extrabold text-slate-700 mb-2 text-center">Vertical Miss Bias</div>
        <div className="flex gap-3">
          <div className="flex-1">
            <div className={`relative ${print ? 'h-[130px]' : 'h-[170px]'}`}>
              <div className="absolute inset-x-0 top-1/2 h-px bg-slate-400" />
              <div className="absolute inset-0 flex gap-1.5">
                {rows.map((r) => {
                  const v = r.avgY ?? 0
                  const hgt = (Math.abs(v) / lim) * 50
                  return (
                    <div key={r.code} className="relative flex-1">
                      <div className="absolute inset-x-1 rounded" style={{ background: BLUE, ...(v >= 0 ? { bottom: '50%' } : { top: '50%' }), height: `${Math.max(0.8, hgt)}%` }} />
                      <span className="absolute inset-x-0 text-center text-[10px] font-black tabular-nums text-slate-900" style={v >= 0 ? { bottom: `${50 + hgt + 1}%` } : { top: `${50 + hgt + 1}%` }}>
                        {fmt1(v)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="flex gap-1.5 mt-1">
              {rows.map((r) => (
                <span key={r.code} className="flex-1 text-center text-[10px] font-bold text-slate-600 truncate">{r.code}</span>
              ))}
            </div>
          </div>
          <BiasStrip value={total.avgY} vertical />
        </div>
      </div>

      <div>
        <div className="text-xs font-extrabold text-slate-700 mb-1 text-center">Hit Target Rate</div>
        <svg viewBox="0 0 100 58" className={`${print ? 'w-28' : 'w-40'} mx-auto block`} role="img" aria-label={`Hit target rate ${Math.round(hit)}%`}>
          <path d={arc(100)} stroke="#e2e8f0" strokeWidth="10" fill="none" strokeLinecap="round" />
          {hit > 0 && <path d={arc(Math.min(99.9, hit))} stroke={BLUE} strokeWidth="10" fill="none" strokeLinecap="round" />}
          <text x="50" y="50" textAnchor="middle" fontSize="18" fontWeight="900" fill="#0f172a">{Math.round(hit)}%</text>
        </svg>
        <div className={`flex items-end gap-1.5 ${print ? 'h-20' : 'h-28'} mt-2 border-b border-slate-300`}>
          {rows.map((r) => (
            <div key={r.code} className="flex-1 flex flex-col items-center justify-end h-full">
              <span className="text-[10px] font-black tabular-nums text-slate-900">{fmtPct(r.accuracyPct)}</span>
              <div className="w-full rounded-t" style={{ background: BLUE, height: `${Math.max(1, r.accuracyPct ?? 0) * 0.85}%` }} />
            </div>
          ))}
        </div>
        <div className="flex gap-1.5 mt-1">
          {rows.map((r) => (
            <span key={r.code} className="flex-1 text-center text-[10px] font-bold text-slate-600 truncate">{r.code}</span>
          ))}
        </div>
        <p className="text-[10px] font-semibold text-slate-400 text-center mt-1.5">Landed within 12″ of the target. Bias: avg inches off target, + is right / up (pitcher&apos;s view).</p>
      </div>
    </div>
  )
}

const GROUPS = [
  { title: 'Fastballs', codes: ['FB', 'SI', 'CT'] },
  { title: 'Breaking Balls', codes: ['CB', 'SL', 'SW'] },
  { title: 'Offspeed', codes: ['CH', 'SPL'] },
]

/** `print`: two letter pages (page 1: score, table, summary, bias · page 2: miss plots, trends, every pitch). */
export default function BullpenReport({ ps, title, date, player, onPrint, print = false }: { ps: ZPitch[]; title: string; date: string; player?: string; onPrint?: () => void; print?: boolean }) {
  const cardP = print ? 'bg-white rounded-xl border border-slate-200 p-2.5 print-avoid' : card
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
  const lr = total.avgX == null ? '' : total.avgX <= -0.5 ? 'Left' : total.avgX >= 0.5 ? 'Right' : 'Centered'
  const ud = total.avgY == null ? '' : total.avgY <= -0.5 ? 'Low' : total.avgY >= 0.5 ? 'High' : 'Level'
  const anyVelo = ps.some((p) => p.velocity_mph)

  const half2 = Math.ceil(ps.length / 2)
  return (
    <div className={print ? 'space-y-2' : 'space-y-4'}>
      <div className={`px-1 flex items-start gap-3 ${print ? 'hidden' : ''}`}>
        <div className="flex-1 min-w-0">
          <div className={h}>Session Report{player ? ` · ${player}` : ''}</div>
          <div className="text-lg font-black text-slate-900 leading-tight">{title}</div>
          <div className="text-sm font-extrabold text-[#1746b8]">{date}</div>
          <div className="text-xs font-semibold text-slate-500">{ps.length} pitches · Pitcher&apos;s view</div>
        </div>
        {onPrint && (
          <button type="button" onClick={onPrint} className="print:hidden shrink-0 h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs font-extrabold text-slate-700 cursor-pointer">
            Print
          </button>
        )}
      </div>

      <div className={print ? 'grid grid-cols-[1fr_1.6fr] gap-2 items-stretch' : 'space-y-4'}>
      <ScoreHero s={total.score} avgMiss={total.avgMiss} compact={print} />

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Strike %" value={fmtPct(total.strikePct)} />
        <Stat label="Avg Velo" value={fmt1(total.avgVelo)} />
        <Stat label="Accuracy (≤12″)" value={fmtPct(total.accuracyPct)} />
        <Stat label="Avg Miss" value={fmt1(total.avgMiss, '″')} />
        <Stat label="Median Miss" value={fmt1(total.medianMiss, '″')} />
        <Stat label="Common Miss" value={total.commonMiss || '–'} />
      </div>
      </div>

      <section className={cardP}>
        <div className={`${h} mb-2`}>By Pitch Type</div>
        <TypeTable rows={rows} total={total} />
        <p className="text-[10px] font-semibold text-slate-400 mt-2">Horiz + is right, Vert + is up (pitcher&apos;s view). Accuracy = within 12″ of the target. Score = avg miss − par {PAR}″.</p>
      </section>

      <section className={`${cardP} ${print ? 'space-y-2' : 'space-y-4'}`}>
        <div className={h}>Summary</div>
        <div className={print ? 'grid grid-cols-3 gap-3 items-center' : 'space-y-4'}>
        <div>
          <div className="text-xs font-extrabold text-slate-700 mb-1">Average Miss by Pitch</div>
          <MissPlot
            range={20}
            labels
            points={withMiss.map((r) => ({ x: r.avgX!, y: r.avgY!, code: r.code!, label: r.code!, tip: `${r.label}: ${fmt1(r.avgX)} horiz, ${fmt1(r.avgY)} vert, ${fmt1(r.avgMiss, '″')} avg miss` }))}
          />
        </div>
        <ul className={`space-y-1.5 font-semibold text-slate-700 ${print ? 'text-xs' : 'text-sm'}`}>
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
        </div>
      </section>

      <section className={cardP}>
        <div className={`${h} mb-3`}>Miss Bias · Direction &amp; Height</div>
        <MissBias rows={rows} total={total} print={print} />
      </section>

      {print && <div style={{ breakBefore: 'page' }} />}
      <section className={`${cardP} ${print ? 'space-y-2' : 'space-y-4'}`}>
        <div className={h}>Miss Plot · Your Pitch Tendencies</div>
        <div className={print ? 'grid grid-cols-3 gap-3' : 'space-y-4'}>
        {GROUPS.map((g) => {
          const gps = ps.filter((p) => g.codes.includes(pitchCode(p.pitch_type)))
          if (!gps.length) return null
          const present = g.codes.filter((c) => gps.some((p) => pitchCode(p.pitch_type) === c))
          const pct = (f: (p: ZPitch) => boolean) => Math.round((100 * gps.filter(f).length) / gps.length)
          return (
            <div key={g.title}>
              <div className="text-sm font-black text-slate-900 text-center">{present.map(pitchName).join(' / ')}</div>
              <div className="flex justify-center mt-1">
                <Legend codes={present} />
              </div>
              <MissPlot range={40} points={gps.map((p) => ({ x: seenX(p.miss_x), y: p.miss_y, code: p.pitch_type, tip: `Pitch ${p.pitch_number} · ${pitchName(p.pitch_type)}: ${p.miss_in}″ ${missDir(p.miss_x, p.miss_y)}` }))} />
              <div className="flex flex-wrap justify-center gap-1.5 text-[11px] font-extrabold tabular-nums">
                {[
                  ['Up', pct((p) => p.miss_y >= 2)],
                  ['Down', pct((p) => p.miss_y <= -2)],
                  ['Left', pct((p) => p.miss_x >= 2)],
                  ['Right', pct((p) => p.miss_x <= -2)],
                ].map(([k, v]) => (
                  <span key={k as string} className="px-2 py-1 rounded-lg bg-slate-50 text-slate-700">
                    {k} {v}%
                  </span>
                ))}
                <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700">Hit Target {pct((p) => p.miss_in <= HIT_TARGET_IN)}%</span>
              </div>
            </div>
          )
        })}
        </div>
        <p className="text-[10px] font-semibold text-slate-400 text-center">Each dot is one pitch&apos;s miss from its target, in inches (pitcher&apos;s view). Hit Target = within 12″.</p>
      </section>

      <section className={`${cardP} ${print ? 'space-y-2' : 'space-y-3'}`}>
        <div className={h}>Trends · As the Pen Goes On</div>
        <Legend codes={codes} />
        <div className={print ? 'grid grid-cols-2 gap-3' : 'space-y-3'}>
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
        </div>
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

      <section className={cardP}>
        <div className={`${h} mb-2`}>Every Pitch</div>
        {print && ps.length > 20 ? (
          <div className="grid grid-cols-2 gap-3">
            <PitchLog ps={ps.slice(0, half2)} compact />
            <PitchLog ps={ps.slice(half2)} compact />
          </div>
        ) : (
          <PitchLog ps={ps} compact={print} />
        )}
      </section>
    </div>
  )
}
