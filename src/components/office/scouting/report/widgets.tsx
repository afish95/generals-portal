'use client'

import type { ReactNode } from 'react'
import { approach, avg3, contactTag, FIELDS, form, pct, RESULT_SHORT, resultTone, TRAJ, TRAJ_COLOR, TRAJ_NAME, type HitterLine } from '@/lib/scoutStats'

// ---------------------------------------------------------------- model
export type WType = 'title' | 'kpis' | 'lineup' | 'spray' | 'last10' | 'swingmap' | 'kbb' | 'contact' | 'twostrike' | 'chase' | 'hittercard' | 'text'
export type Widget = { id: string; type: WType; x: number; y: number; w: number; h: number; props: WProps }
export type WProps = {
  title?: string
  player?: string // a hitter's name, or '' = whole team
  font?: number // 0.8–1.6
  border?: boolean
  text?: string
  mode?: 'wedges' | 'dots' // spray
  minPa?: number
}
export type PageSize = 'letter' | 'legal' | 'tabloid' | 'card4x6' | 'card3x5'
export type Page = { id: string; size: PageSize; landscape: boolean; widgets: Widget[] }
export type ReportDoc = { pages: Page[] }

export const GU = 24 // one grid unit = 0.25in at 96 px/in
export const SIZES: Record<PageSize, { label: string; w: number; h: number }> = {
  letter: { label: 'Letter 8.5×11', w: 8.5, h: 11 },
  legal: { label: 'Legal 8.5×14', w: 8.5, h: 14 },
  tabloid: { label: 'Tabloid 11×17', w: 11, h: 17 },
  card4x6: { label: 'Card 4×6', w: 4, h: 6 },
  card3x5: { label: 'Card 3×5', w: 3, h: 5 },
}
export const pageInches = (p: Page) => {
  const s = SIZES[p.size]
  return p.landscape ? { w: s.h, h: s.w } : { w: s.w, h: s.h }
}

export type WidgetCtx = {
  teamName: string
  gamesLabel: string
  selected: string[] // hitters picked for the report, in lineup order
  lines: Map<string, HitterLine>
  team: HitterLine | null
}

export const CATALOG: { type: WType; label: string; blurb: string; w: number; h: number; perPlayer?: boolean }[] = [
  { type: 'title', label: 'Title Header', blurb: 'Logo, team, games', w: 34, h: 3 },
  { type: 'kpis', label: 'Team Stat Tiles', blurb: 'AVG, OBP, K%, BB%, GB%, swing rates', w: 34, h: 3 },
  { type: 'lineup', label: 'Lineup Table', blurb: 'Every picked hitter, heat colors, approach', w: 34, h: 12 },
  { type: 'spray', label: 'Spray Chart', blurb: 'Where balls go, GB/LD/FB colors', w: 12, h: 11, perPlayer: true },
  { type: 'last10', label: 'Last 10 PA (Hot / Cold)', blurb: 'Result chips and form tag', w: 34, h: 10 },
  { type: 'swingmap', label: 'Swing Map by Count', blurb: 'Swing % in each count', w: 12, h: 9, perPlayer: true },
  { type: 'kbb', label: 'Strikeouts vs Walks', blurb: 'K% vs BB% quadrants', w: 17, h: 14 },
  { type: 'contact', label: 'Contact Profile', blurb: 'High / Low contact hitters', w: 17, h: 12 },
  { type: 'twostrike', label: '2-Strike Hitters', blurb: 'Who battles with 2 strikes', w: 17, h: 10 },
  { type: 'chase', label: 'Expands the Zone', blurb: 'Swings when behind, K swinging vs looking', w: 17, h: 10 },
  { type: 'hittercard', label: 'Hitter Card', blurb: 'Splits, spray, last 10, tags, notes', w: 34, h: 10, perPlayer: true },
  { type: 'text', label: 'Notes', blurb: 'Free text', w: 17, h: 5 },
]
export const catalogOf = (t: WType) => CATALOG.find((c) => c.type === t)!

// ---------------------------------------------------------------- shared bits
const NAVY = '#1746b8'
const Head = ({ children }: { children: ReactNode }) => <div className="text-[1em] font-black uppercase tracking-wide text-slate-900 border-b-2 border-[#1746b8] pb-[0.15em] mb-[0.35em] truncate">{children}</div>
const Empty = ({ msg = 'Pick a team and hitters.' }: { msg?: string }) => <div className="h-full flex items-center justify-center text-[0.9em] text-slate-400 text-center px-2">{msg}</div>
const short = (n: string) => {
  const p = n.split(' ')
  return p.length > 1 ? `${p[0][0]}. ${p.slice(1).join(' ')}` : n
}
const tag = (L: HitterLine) => [L.jersey ? `#${L.jersey}` : null, L.bats || L.throws ? `${L.bats ?? '–'}/${L.throws ?? '–'}` : null].filter(Boolean).join(' ')

/** Good-for-them = red (danger), good-for-us = green. `t` 0..1 where 1 = most dangerous hitter trait. */
const heat = (t: number | null) => {
  if (t == null || !Number.isFinite(t)) return undefined
  const x = Math.max(0, Math.min(1, t))
  if (x >= 0.5) return `rgba(220,38,38,${((x - 0.5) * 2 * 0.55).toFixed(2)})`
  return `rgba(22,163,74,${((0.5 - x) * 2 * 0.45).toFixed(2)})`
}
const scale = (v: number | null, lo: number, hi: number) => (v == null ? null : (v - lo) / (hi - lo))

const TONE: Record<string, string> = { hit: 'bg-red-600 text-white', onbase: 'bg-amber-400 text-amber-950', k: 'bg-emerald-600 text-white', out: 'bg-slate-200 text-slate-700' }
function Chip({ r }: { r: string | null }) {
  return <span className={`inline-flex items-center justify-center min-w-[2.3em] px-[0.25em] py-[0.05em] rounded-[0.3em] text-[0.8em] font-extrabold ${TONE[resultTone(r)]}`}>{RESULT_SHORT[r || ''] || r || '?'}</span>
}
function FormTag({ L }: { L: HitterLine }) {
  const f = form(L)
  if (f.tag === 'hot') return <span className="text-[0.8em] font-black text-red-600">🔥 HOT</span>
  if (f.tag === 'cold') return <span className="text-[0.8em] font-black text-sky-600">🧊 COLD</span>
  return null
}

// ---------------------------------------------------------------- spray (643-style wedges + dots by GB/LD/FB)
const CX = 150
const CY = 232
const pt = (a: number, r: number) => {
  const t = (a * Math.PI) / 180
  return [CX + r * Math.sin(t), CY - r * Math.cos(t)] as const
}
const wedge = (a1: number, a2: number, r1: number, r2: number) => {
  const p = (a: number, r: number) => pt(a, r).map((v) => v.toFixed(1)).join(' ')
  return `M ${p(a1, r1)} L ${p(a1, r2)} A ${r2} ${r2} 0 0 1 ${p(a2, r2)} L ${p(a2, r1)} A ${r1} ${r1} 0 0 0 ${p(a1, r1)} Z`
}
const ZONES: Record<string, { a1: number; a2: number; r1: number; r2: number }> = {
  LF: { a1: -45, a2: -15, r1: 100, r2: 185 },
  CF: { a1: -15, a2: 15, r1: 100, r2: 185 },
  RF: { a1: 15, a2: 45, r1: 100, r2: 185 },
  '3B': { a1: -45, a2: -22.5, r1: 34, r2: 100 },
  SS: { a1: -22.5, a2: 0, r1: 34, r2: 100 },
  '2B': { a1: 0, a2: 22.5, r1: 34, r2: 100 },
  '1B': { a1: 22.5, a2: 45, r1: 34, r2: 100 },
}
const shade = (p: number) => (p > 0.3 ? '#27500A' : p > 0.2 ? '#639922' : p > 0.1 ? '#C0DD97' : '#ffffff')
const ink = (p: number) => (p > 0.2 ? '#ffffff' : '#27500A')
// stable pseudo-random so dots don't jump between renders
const rand = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

export function SprayChart({ L, compact = false }: { L: HitterLine; compact?: boolean }) {
  const total = L.bip || 0
  const share = (f: string) => (total ? (L.fields[f]?.n || 0) / total : 0)
  const pShare = share('P') + share('C')
  return (
    <svg viewBox="0 0 300 250" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <g stroke="#5F5E5A" strokeWidth="1">
        {Object.entries(ZONES).map(([f, z]) => (
          <path key={f} d={wedge(z.a1, z.a2, z.r1, z.r2)} fill={shade(share(f))} />
        ))}
        <circle cx={CX} cy={CY - 14} r="16" fill={shade(pShare)} />
      </g>
      {/* dots by batted-ball type */}
      {Object.entries(ZONES).flatMap(([f, z]) => {
        const out: ReactNode[] = []
        let i = 0
        for (const t of TRAJ) {
          const n = L.fields[f]?.traj[t] || 0
          for (let k = 0; k < n; k++, i++) {
            const seed = f.charCodeAt(0) * 31 + i * 7 + (f.charCodeAt(1) || 0)
            const a = z.a1 + 3 + rand(seed) * (z.a2 - z.a1 - 6)
            const r = z.r1 + 10 + rand(seed + 1) * (z.r2 - z.r1 - 20)
            const [x, y] = pt(a, r)
            out.push(<circle key={`${f}${t}${k}`} cx={x} cy={y} r={compact ? 4 : 5} fill={TRAJ_COLOR[t]} stroke="#fff" strokeWidth="1.2" />)
          }
        }
        return out
      })}
      <g fontWeight="800" textAnchor="middle" fontSize={compact ? 15 : 14}>
        {Object.entries(ZONES).map(([f, z]) => {
          const [x, y] = pt((z.a1 + z.a2) / 2, z.r1 < 50 ? 80 : 168)
          const s = share(f)
          return (
            <text key={f} x={x} y={y + 5} fill={ink(s)} stroke={s > 0.2 ? 'none' : '#fff'} strokeWidth="3" paintOrder="stroke">
              {Math.round(s * 100)}%
            </text>
          )
        })}
        <text x={CX} y={CY - 9} fontSize="12" fill={ink(pShare)}>{Math.round(pShare * 100)}%</text>
      </g>
      {!compact && (
        <g fontSize="12" fontWeight="700">
          {TRAJ.map((t, i) => (
            <g key={t} transform={`translate(${4} ${14 + i * 15})`}>
              <circle cx="5" cy="-4" r="4.5" fill={TRAJ_COLOR[t]} />
              <text x="13" y="0" fill="#334155">{t} {L.traj[t] || 0}</text>
            </g>
          ))}
          <text x="296" y="16" textAnchor="end" fill="#64748b">{total} BIP</text>
        </g>
      )}
    </svg>
  )
}

// ---------------------------------------------------------------- count grid
function SwingMap({ L }: { L: HitterLine }) {
  const cell = (b: number, s: number) => L.counts[`${b}-${s}`]
  return (
    <div className="h-full flex flex-col">
      <div className="grid gap-[0.15em] flex-1 text-center" style={{ gridTemplateColumns: 'auto repeat(3, 1fr)', gridTemplateRows: 'auto repeat(4, 1fr)' }}>
        <div />
        {[0, 1, 2].map((s) => (
          <div key={s} className="text-[0.75em] font-extrabold text-slate-400 self-end">{s} K</div>
        ))}
        {[0, 1, 2, 3].map((b) => (
          <div key={b} className="contents">
            <div className="text-[0.75em] font-extrabold text-slate-400 self-center pr-[0.2em]">{b} B</div>
            {[0, 1, 2].map((s) => {
              const c = cell(b, s)
              const v = c && c.n ? c.swings / c.n : null
              return (
                <div key={s} className="rounded-[0.25em] flex flex-col items-center justify-center border border-slate-200" style={{ background: v == null ? '#f8fafc' : `rgba(23,70,184,${(0.1 + v * 0.75).toFixed(2)})` }}>
                  <span className={`text-[1em] font-black tabular-nums ${v != null && v > 0.5 ? 'text-white' : 'text-slate-900'}`}>{v == null ? '–' : `${Math.round(v * 100)}%`}</span>
                  <span className={`text-[0.65em] font-bold ${v != null && v > 0.5 ? 'text-blue-100' : 'text-slate-400'}`}>{c?.n || 0}p</span>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <div className="text-[0.75em] font-bold text-slate-500 mt-[0.3em] text-center">1st pitch swing {pct(L.firstPitchSwing)} · swing {pct(L.swingPct)} · {L.pPerPa?.toFixed(1) ?? '–'} P/PA</div>
    </div>
  )
}

// ---------------------------------------------------------------- quadrant K% vs BB%
function KBB({ ls }: { ls: HitterLine[] }) {
  const W = 300
  const H = 230
  const pad = { l: 30, r: 8, t: 8, b: 24 }
  const xMax = Math.max(0.4, ...ls.map((l) => (l.kPct ?? 0) + 0.04))
  const yMax = Math.max(0.25, ...ls.map((l) => (l.bbPct ?? 0) + 0.03))
  const x = (v: number) => pad.l + (v / xMax) * (W - pad.l - pad.r)
  const y = (v: number) => H - pad.b - (v / yMax) * (H - pad.t - pad.b)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <rect x={x(0)} y={y(yMax)} width={x(0.2) - x(0)} height={y(0.1) - y(yMax)} fill="#dcfce7" />
      <rect x={x(0.2)} y={y(yMax)} width={x(xMax) - x(0.2)} height={y(0.1) - y(yMax)} fill="#fef9c3" />
      <rect x={x(0)} y={y(0.1)} width={x(0.2) - x(0)} height={y(0) - y(0.1)} fill="#fef9c3" />
      <rect x={x(0.2)} y={y(0.1)} width={x(xMax) - x(0.2)} height={y(0) - y(0.1)} fill="#fee2e2" />
      <g fontSize="9" fontWeight="800" fill="#475569">
        <text x={x(0) + 3} y={y(yMax) + 11}>SELECTIVE</text>
        <text x={x(xMax) - 3} y={y(yMax) + 11} textAnchor="end">DEEP COUNTS, WHIFF</text>
        <text x={x(0) + 3} y={y(0) - 4}>SWINGS EARLY</text>
        <text x={x(xMax) - 3} y={y(0) - 4} textAnchor="end">FREE SWINGER</text>
      </g>
      <g stroke="#cbd5e1">
        <line x1={x(0)} x2={x(0)} y1={y(0)} y2={y(yMax)} />
        <line x1={x(0)} x2={x(xMax)} y1={y(0)} y2={y(0)} />
      </g>
      <g fontSize="9" fill="#64748b" fontWeight="700">
        {[0, 0.1, 0.2, 0.3, 0.4].filter((v) => v <= xMax).map((v) => (
          <text key={v} x={x(v)} y={H - 10} textAnchor="middle">{v * 100}%</text>
        ))}
        {[0, 0.1, 0.2].filter((v) => v <= yMax).map((v) => (
          <text key={v} x={pad.l - 4} y={y(v) + 3} textAnchor="end">{v * 100}%</text>
        ))}
        <text x={(W + pad.l) / 2} y={H - 1} textAnchor="middle">K%</text>
      </g>
      {(() => {
        // Nudge labels that would sit on top of each other
        const placed: { x: number; y: number }[] = []
        return ls.map((l) => {
          const cx = x(l.kPct ?? 0)
          const cy = y(l.bbPct ?? 0)
          let ly = cy - 6
          while (placed.some((q) => Math.abs(q.x - cx) < 40 && Math.abs(q.y - ly) < 10)) ly += 10
          placed.push({ x: cx, y: ly })
          return (
            <g key={l.name}>
              <circle cx={cx} cy={cy} r={Math.max(4, Math.min(11, 2 + Math.sqrt(l.pa) * 1.3))} fill={NAVY} fillOpacity="0.75" stroke="#fff" strokeWidth="1.5" />
              <text x={cx + 7} y={ly} fontSize="9" fontWeight="800" fill="#0f172a" stroke="#fff" strokeWidth="2.5" paintOrder="stroke">{l.name.split(' ').slice(-1)[0]}</text>
            </g>
          )
        })
      })()}
    </svg>
  )
}

// ---------------------------------------------------------------- per-widget renderer
export function WidgetBody({ w, ctx }: { w: Widget; ctx: WidgetCtx }) {
  const p = w.props
  const sel = ctx.selected.map((n) => ctx.lines.get(n)).filter((x): x is HitterLine => !!x)
  const one = p.player ? ctx.lines.get(p.player) ?? null : ctx.team
  const minPa = p.minPa ?? 3
  const many = sel.filter((l) => l.pa >= minPa)
  const title = p.title
  switch (w.type) {
    case 'title':
      return (
        <div className="h-full flex items-center gap-[0.5em] border-b-[0.25em] border-[#1746b8]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/logo-512.png?v=2" alt="" className="h-[80%] aspect-square rounded-[0.3em]" />
          <div className="flex-1 min-w-0">
            <div className="text-[1.9em] leading-none font-black tracking-tight text-slate-900 truncate">{title || 'Scouting Report'}</div>
            <div className="text-[0.95em] font-bold text-slate-500 truncate">{ctx.teamName} · {ctx.gamesLabel}</div>
          </div>
        </div>
      )
    case 'kpis': {
      const t = ctx.team
      if (!t) return <Empty />
      const tiles: [string, string][] = [
        ['AVG', avg3(t.avg)], ['OBP', avg3(t.obp)], ['SLG', avg3(t.slg)], ['K%', pct(t.kPct)], ['BB%', pct(t.bbPct)], ['GB%', pct(t.gbPct)], ['1st Swing', pct(t.firstPitchSwing)], ['Contact', pct(t.contactPct)],
      ]
      return (
        <div className="h-full flex flex-col">
          {title && <Head>{title}</Head>}
          <div className="grid grid-cols-8 gap-[0.3em] flex-1">
            {tiles.map(([k, v]) => (
              <div key={k} className="rounded-[0.3em] bg-slate-100 flex flex-col items-center justify-center">
                <div className="text-[0.7em] font-extrabold uppercase text-slate-500">{k}</div>
                <div className="text-[1.25em] font-black text-slate-900 tabular-nums">{v}</div>
              </div>
            ))}
          </div>
        </div>
      )
    }
    case 'lineup': {
      if (!sel.length) return <Empty />
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head>{title || 'Expected Lineup · vs Grant'}</Head>
          <table className="w-full text-[0.82em] tabular-nums">
            <thead>
              <tr className="text-[0.85em] uppercase text-slate-500 text-right">
                <th className="text-left font-extrabold">#</th>
                <th className="text-left font-extrabold">Hitter</th>
                {['PA', 'AVG', 'OBP', 'SLG', 'K%', 'BB%', 'GB%', 'Cont%', '1st Sw'].map((h) => (
                  <th key={h} className="font-extrabold px-[0.3em]">{h}</th>
                ))}
                <th className="text-left font-extrabold pl-[0.4em]">Approach</th>
              </tr>
            </thead>
            <tbody>
              {sel.map((L, i) => (
                <tr key={L.name} className="border-t border-slate-200 text-right">
                  <td className="text-left font-black text-slate-500">{i + 1}</td>
                  <td className="text-left font-extrabold text-slate-900 whitespace-nowrap">
                    {L.name} <span className="text-slate-400 font-bold">{tag(L)}</span> <FormTag L={L} />
                  </td>
                  <td className="px-[0.3em]">{L.pa}</td>
                  <td className="px-[0.3em]" style={{ background: heat(scale(L.avg, 0.15, 0.4)) }}>{avg3(L.avg)}</td>
                  <td className="px-[0.3em]" style={{ background: heat(scale(L.obp, 0.22, 0.48)) }}>{avg3(L.obp)}</td>
                  <td className="px-[0.3em]" style={{ background: heat(scale(L.slg, 0.2, 0.6)) }}>{avg3(L.slg)}</td>
                  <td className="px-[0.3em]" style={{ background: heat(scale(L.kPct == null ? null : 0.4 - L.kPct, 0, 0.32)) }}>{pct(L.kPct)}</td>
                  <td className="px-[0.3em]" style={{ background: heat(scale(L.bbPct, 0, 0.2)) }}>{pct(L.bbPct)}</td>
                  <td className="px-[0.3em]">{pct(L.gbPct)}</td>
                  <td className="px-[0.3em]" style={{ background: heat(scale(L.contactPct, 0.6, 0.92)) }}>{pct(L.contactPct)}</td>
                  <td className="px-[0.3em]">{pct(L.firstPitchSwing)}</td>
                  <td className="text-left pl-[0.4em] text-[0.9em] text-slate-600 truncate max-w-0 w-[30%]">{approach(L).slice(0, 3).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-auto text-[0.7em] text-slate-400 pt-[0.2em]">Red = dangerous for us, green = attackable. From plate appearances vs Grant.</div>
        </div>
      )
    }
    case 'spray':
      if (!one) return <Empty />
      return (
        <div className="h-full flex flex-col">
          <Head>{title || (p.player ? `${short(one.name)} Spray` : 'Team Spray')}</Head>
          <div className="flex-1 min-h-0">{one.bip ? <SprayChart L={one} /> : <Empty msg="No balls in play yet." />}</div>
        </div>
      )
    case 'swingmap':
      if (!one) return <Empty />
      return (
        <div className="h-full flex flex-col">
          <Head>{title || (p.player ? `${short(one.name)} Swing by Count` : 'Team Swing by Count')}</Head>
          <div className="flex-1 min-h-0">
            <SwingMap L={one} />
          </div>
        </div>
      )
    case 'last10':
      if (!sel.length) return <Empty />
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head>{title || 'Last 10 Plate Appearances'}</Head>
          <div className="space-y-[0.25em]">
            {sel.map((L) => (
              <div key={L.name} className="flex items-center gap-[0.4em]">
                <div className="w-[9em] shrink-0 text-[0.85em] font-extrabold text-slate-900 truncate">{short(L.name)}</div>
                <div className="flex gap-[0.15em] flex-1 min-w-0">{L.last.slice(0, 10).map((x) => <Chip key={`${x.game_id}${x.pa_number}`} r={x.pa_result} />)}</div>
                <div className="w-[4.5em] text-right shrink-0"><FormTag L={L} /></div>
              </div>
            ))}
          </div>
          <div className="mt-auto text-[0.7em] text-slate-400">Newest first. Red = hit, amber = on base, green = K, gray = out.</div>
        </div>
      )
    case 'kbb':
      return (
        <div className="h-full flex flex-col">
          <Head>{title || 'Strikeouts vs Walks'}</Head>
          <div className="flex-1 min-h-0">{many.length ? <KBB ls={many} /> : <Empty />}</div>
        </div>
      )
    case 'contact': {
      const ls = [...many].filter((l) => l.contactPct != null).sort((a, b) => (b.contactPct ?? 0) - (a.contactPct ?? 0))
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head>{title || 'Contact Profile'}</Head>
          {!ls.length ? (
            <Empty />
          ) : (
            <div className="space-y-[0.2em]">
              {ls.map((L) => {
                const t = contactTag(L)
                return (
                  <div key={L.name} className="flex items-center gap-[0.4em] text-[0.82em]">
                    <div className="w-[8em] shrink-0 font-extrabold truncate">{short(L.name)}</div>
                    <div className="flex-1 h-[0.9em] bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${(L.contactPct ?? 0) * 100}%`, background: t === 'High' ? '#dc2626' : t === 'Low' ? '#16a34a' : '#94a3b8' }} />
                    </div>
                    <div className="w-[3em] text-right font-black tabular-nums">{pct(L.contactPct)}</div>
                    <div className={`w-[3.2em] text-[0.85em] font-black ${t === 'High' ? 'text-red-600' : t === 'Low' ? 'text-emerald-600' : 'text-slate-400'}`}>{t ?? ''}</div>
                  </div>
                )
              })}
            </div>
          )}
          <div className="mt-auto text-[0.7em] text-slate-400">Contact = fouls + balls in play per swing. High 82%+, Low under 70%.</div>
        </div>
      )
    }
    case 'twostrike': {
      const ls = [...many].filter((l) => l.twoK.pa > 0).sort((a, b) => b.twoK.k / b.twoK.pa - a.twoK.k / a.twoK.pa)
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head>{title || '2-Strike Hitting'}</Head>
          <table className="w-full text-[0.82em] tabular-nums">
            <thead>
              <tr className="text-[0.85em] uppercase text-slate-500 text-right">
                <th className="text-left font-extrabold">Hitter</th>
                {['2K PA', 'AVG', 'K%', 'Fouls/PA', 'In Play'].map((h) => <th key={h} className="font-extrabold px-[0.3em]">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {ls.map((L) => {
                const kp = L.twoK.k / L.twoK.pa
                return (
                  <tr key={L.name} className="border-t border-slate-200 text-right">
                    <td className="text-left font-extrabold truncate">{short(L.name)}</td>
                    <td className="px-[0.3em]">{L.twoK.pa}</td>
                    <td className="px-[0.3em]">{avg3(L.twoK.ab ? L.twoK.h / L.twoK.ab : null)}</td>
                    <td className="px-[0.3em] font-black" style={{ background: heat(1 - kp) }}>{pct(kp)}</td>
                    <td className="px-[0.3em]">{(L.twoK.fouls / L.twoK.pa).toFixed(1)}</td>
                    <td className="px-[0.3em]">{pct(L.twoK.bip / L.twoK.pa)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="mt-auto text-[0.7em] text-slate-400">PAs that reached 2 strikes. Green = easy 2K out, red = battles.</div>
        </div>
      )
    }
    case 'chase': {
      const ls = [...many].filter((l) => l.ahead.pitches >= 3).sort((a, b) => b.ahead.swings / b.ahead.pitches - a.ahead.swings / a.ahead.pitches)
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head>{title || 'Expands the Zone'}</Head>
          <table className="w-full text-[0.82em] tabular-nums">
            <thead>
              <tr className="text-[0.85em] uppercase text-slate-500 text-right">
                <th className="text-left font-extrabold">Hitter</th>
                {['Swing Behind', 'Whiff Behind', 'K Sw', 'K Look'].map((h) => <th key={h} className="font-extrabold px-[0.3em]">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {ls.map((L) => {
                const sw = L.ahead.swings / L.ahead.pitches
                return (
                  <tr key={L.name} className="border-t border-slate-200 text-right">
                    <td className="text-left font-extrabold truncate">{short(L.name)}</td>
                    <td className="px-[0.3em] font-black" style={{ background: heat(1 - sw) }}>{pct(sw)}</td>
                    <td className="px-[0.3em]">{pct(L.ahead.swings ? L.ahead.whiffs / L.ahead.swings : null)}</td>
                    <td className="px-[0.3em]">{L.kSwinging}</td>
                    <td className="px-[0.3em]">{L.kLooking}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="mt-auto text-[0.7em] text-slate-400">“Behind” = pitcher ahead in the count. No pitch locations in GameChanger, so this stands in for chase.</div>
        </div>
      )
    }
    case 'hittercard': {
      const L = p.player ? ctx.lines.get(p.player) : sel[0]
      if (!L) return <Empty msg="Pick a hitter for this card." />
      const tags = approach(L)
      const splits: [string, number, number | null, number | null][] = [
        ['Overall', L.pa, L.avg, L.kPct],
        ['2 Strikes', L.twoK.pa, L.twoK.ab ? L.twoK.h / L.twoK.ab : null, L.twoK.pa ? L.twoK.k / L.twoK.pa : null],
        ['RISP', L.risp.pa, L.risp.ab ? L.risp.h / L.risp.ab : null, null],
      ]
      return (
        <div className="h-full grid grid-cols-[22%_34%_22%_1fr] gap-[0.5em] overflow-hidden">
          <div className="rounded-[0.4em] border border-slate-300 flex flex-col items-center justify-center text-center p-[0.3em]">
            <div className="text-[2.2em] font-black text-[#1746b8] leading-none">{L.jersey ? `#${L.jersey}` : '–'}</div>
            <div className="text-[1em] font-black text-slate-900 leading-tight">{L.name}</div>
            <div className="text-[0.8em] font-bold text-slate-500">B/T: {L.bats ?? '–'}/{L.throws ?? '–'}</div>
            <div className="mt-[0.2em]"><FormTag L={L} /></div>
          </div>
          <div className="flex flex-col min-w-0">
            <table className="w-full text-[0.8em] tabular-nums">
              <thead>
                <tr className="bg-[#C0DD97] text-[#27500A] text-[0.85em] uppercase text-right">
                  <th className="text-left font-extrabold px-[0.3em]">Split</th>
                  <th className="font-extrabold px-[0.3em]">PA</th>
                  <th className="font-extrabold px-[0.3em]">AVG</th>
                  <th className="font-extrabold px-[0.3em]">K%</th>
                </tr>
              </thead>
              <tbody>
                {splits.map(([k, pa, a, kp]) => (
                  <tr key={k} className="border-t border-slate-200 text-right">
                    <td className="text-left font-extrabold px-[0.3em]">{k}</td>
                    <td className="px-[0.3em]">{pa}</td>
                    <td className="px-[0.3em]">{avg3(a)}</td>
                    <td className="px-[0.3em]">{pct(kp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-[0.75em] font-bold text-slate-600 mt-[0.3em]">
              BB% {pct(L.bbPct)} · GB% {pct(L.gbPct)} · Contact {pct(L.contactPct)} · 1st Sw {pct(L.firstPitchSwing)}
            </div>
            <div className="flex flex-wrap gap-[0.15em] mt-[0.3em]">{L.last.slice(0, 10).map((x) => <Chip key={`${x.game_id}${x.pa_number}`} r={x.pa_result} />)}</div>
            <div className="flex flex-wrap gap-[0.2em] mt-[0.3em]">
              {tags.map((t) => <span key={t} className="text-[0.7em] font-extrabold px-[0.35em] py-[0.05em] rounded-full bg-blue-50 text-[#1746b8] border border-blue-100">{t}</span>)}
            </div>
          </div>
          <div className="min-h-0">{L.bip ? <SprayChart L={L} compact /> : <Empty msg="No balls in play." />}</div>
          <div className="rounded-[0.4em] border border-slate-300 p-[0.4em] text-[0.85em] text-slate-700 whitespace-pre-wrap overflow-hidden">{p.text || <span className="text-slate-300">Notes…</span>}</div>
        </div>
      )
    }
    case 'text':
      return (
        <div className="h-full flex flex-col overflow-hidden">
          {title && <Head>{title}</Head>}
          <div className="text-[0.95em] text-slate-800 whitespace-pre-wrap">{p.text || <span className="text-slate-300">Type notes in the format panel…</span>}</div>
        </div>
      )
  }
}

export { FIELDS, TRAJ_NAME }
