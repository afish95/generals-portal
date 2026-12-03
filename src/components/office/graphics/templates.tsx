'use client'

// Graphics templates: shareable 1080px images in a video-game / Baseball Savant style.
// Each template is pure SVG (system fonts, embedded data-URL images) so it exports to PNG on any phone.

import { useId } from 'react'
import { ordinal, percentileRank, rankOf } from '@/lib/rank'
import { fmt as gcFmt, leaders, type GcLine, type GcType, type SeasonType } from '@/lib/gcStats'
import { prettyDate } from '@/lib/training'
import { ALL_METRICS, fmtVal, metricDef, PERIOD_LABEL, unitOf, type GfxData, type LbRow, type MetricDef, type Period } from './data'

export const FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', Helvetica, Arial, sans-serif"
export const C = {
  bg0: '#040714',
  bg1: '#0c1b4d',
  blue: '#1746b8',
  neon: '#4f7dff',
  cyan: '#38bdf8',
  gold: '#ffc83d',
  silver: '#d4dbe6',
  bronze: '#e39a5f',
  red: '#d22d49',
  sav: '#3661ad',
  ink: '#e2e8f0',
  dim: '#8a9bbd',
  green: '#22c55e',
}
export const ACCENTS = { blue: '#4f7dff', gold: '#ffc83d', red: '#ff4d6d', green: '#2ee59d', purple: '#a78bfa', cyan: '#38bdf8' } as const
export type Accent = keyof typeof ACCENTS

/** Baseball Savant percentile color: blue (poor) → gray (average) → red (great) */
export function savant(p: number) {
  const t = Math.max(0, Math.min(100, p)) / 100
  const lerp = (a: number[], b: number[], k: number) => a.map((x, i) => Math.round(x + (b[i] - x) * k))
  const c = t < 0.5 ? lerp([54, 97, 173], [178, 178, 178], t / 0.5) : lerp([178, 178, 178], [210, 45, 73], (t - 0.5) / 0.5)
  return `rgb(${c.join(',')})`
}
/** Font size that keeps text inside a width (approximate, heavy sans) */
export const fit = (text: string, width: number, base: number, k = 0.62) => Math.min(base, width / Math.max(1, text.length * k))
const up = (s: string) => s.toUpperCase()
const shortName = (n: string) => {
  const parts = n.trim().split(/\s+/)
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : n
}
const yy = (g: number | null | undefined) => (g ? `’${String(g).slice(2)}` : '')
const posLabel = (p: string | null | undefined) => ({ pitcher: 'Pitcher', two_way: '2-Way', hitter: 'Hitter', catcher: 'Catcher' } as Record<string, string>)[p || ''] || ''
const weekLabel = (iso: string) => `Week of ${prettyDate(iso, { month: 'short', day: 'numeric' })}`

// ---------------------------------------------------------------------------
// Frame: arena background, grid, speed lines, header, title and footer
// ---------------------------------------------------------------------------
function Frame({ w = 1080, h = 1350, accent, kicker, title, tag, logo, children, titleSize = 118 }: { w?: number; h?: number; accent: string; kicker: string; title: string; tag?: string; logo: string | null; children: React.ReactNode; titleSize?: number }) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '')
  const id = (s: string) => `g${raw}${s}`
  const ts = fit(title, w - 120, titleSize, 0.6)
  return (
    <svg xmlns="http://www.w3.org/2000/svg" xmlnsXlink="http://www.w3.org/1999/xlink" viewBox={`0 0 ${w} ${h}`} width={w} height={h} style={{ fontFamily: FONT }}>
      <defs>
        <linearGradient id={id('bg')} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={C.bg1} />
          <stop offset="0.55" stopColor="#071030" />
          <stop offset="1" stopColor={C.bg0} />
        </linearGradient>
        <radialGradient id={id('glow')} cx="0.85" cy="0.08" r="0.7">
          <stop offset="0" stopColor={accent} stopOpacity="0.45" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('glow2')} cx="0.05" cy="0.95" r="0.6">
          <stop offset="0" stopColor={C.blue} stopOpacity="0.5" />
          <stop offset="1" stopColor={C.blue} stopOpacity="0" />
        </radialGradient>
        <pattern id={id('grid')} width="54" height="54" patternUnits="userSpaceOnUse">
          <path d="M54 0H0V54" fill="none" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="1.5" />
        </pattern>
        <linearGradient id={id('title')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#b9c7ff" />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#${id('bg')})`} />
      <rect width={w} height={h} fill={`url(#${id('grid')})`} />
      <rect width={w} height={h} fill={`url(#${id('glow')})`} />
      <rect width={w} height={h} fill={`url(#${id('glow2')})`} />
      {/* speed lines */}
      <g opacity="0.16" fill={accent}>
        <polygon points={`${w * 0.58},0 ${w * 0.66},0 ${w * 0.36},${h} ${w * 0.28},${h}`} />
        <polygon points={`${w * 0.7},0 ${w * 0.73},0 ${w * 0.43},${h} ${w * 0.4},${h}`} />
        <polygon points={`${w * 0.8},0 ${w * 0.815},0 ${w * 0.515},${h} ${w * 0.5},${h}`} />
      </g>
      <rect x="0" y="0" width={w} height="10" fill={accent} />
      {/* header */}
      {logo ? <image href={logo} x="54" y="44" width="92" height="92" /> : <circle cx="100" cy="90" r="44" fill={C.blue} />}
      <text x="166" y="84" fontSize="27" fontWeight="900" letterSpacing="6" fill={C.ink}>GENERALS BASEBALL</text>
      <text x="166" y="122" fontSize="24" fontWeight="800" letterSpacing="3" fill={accent}>{up(kicker)}</text>
      {tag && (
        <g>
          <rect x={w - 54 - (tag.length * 15 + 40)} y="58" width={tag.length * 15 + 40} height="48" rx="24" fill="none" stroke={accent} strokeWidth="3" />
          <text x={w - 54 - (tag.length * 15 + 40) / 2} y="90" textAnchor="middle" fontSize="22" fontWeight="900" letterSpacing="3" fill={accent}>{up(tag)}</text>
        </g>
      )}
      <text x="56" y={196 + ts * 0.72} fontSize={ts} fontWeight="900" fontStyle="italic" letterSpacing="-1" fill={`url(#${id('title')})`}>{up(title)}</text>
      <rect x="58" y={214 + ts * 0.72} width="140" height="8" fill={accent} transform={`skewX(-20)`} />
      {children}
      {/* footer */}
      <line x1="56" y1={h - 86} x2={w - 56} y2={h - 86} stroke="#ffffff" strokeOpacity="0.12" strokeWidth="2" />
      <text x="56" y={h - 44} fontSize="22" fontWeight="900" letterSpacing="4" fill={C.dim}>GRANT GENERALS · @GRANTBSB</text>
      <text x={w - 56} y={h - 44} textAnchor="end" fontSize="22" fontWeight="800" letterSpacing="2" fill={accent}>#GENERALSBUILT</text>
    </svg>
  )
}

/** Hexagon rank badge (gold / silver / bronze for the podium) */
function RankHex({ x, y, r, rank }: { x: number; y: number; r: number; rank: number }) {
  const fill = rank === 1 ? C.gold : rank === 2 ? C.silver : rank === 3 ? C.bronze : '#1e2a52'
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6
    return `${x + r * Math.cos(a)},${y + r * Math.sin(a)}`
  }).join(' ')
  return (
    <g>
      <polygon points={pts} fill={fill} stroke={rank <= 3 ? '#ffffff' : '#3b4a7a'} strokeOpacity={rank <= 3 ? 0.6 : 1} strokeWidth="3" />
      <text x={x} y={y + r * 0.36} textAnchor="middle" fontSize={r * 1.05} fontWeight="900" fontStyle="italic" fill={rank <= 3 ? '#0b1020' : C.ink}>{rank}</text>
    </g>
  )
}

function Empty({ y, text }: { y: number; text: string }) {
  return (
    <text x="540" y={y} textAnchor="middle" fontSize="34" fontWeight="800" fill={C.dim}>{text}</text>
  )
}

// ---------------------------------------------------------------------------
// Helpers on the training leaderboard
// ---------------------------------------------------------------------------
export function board(rows: LbRow[], m: MetricDef, only?: Set<string> | null) {
  const list = rows.filter((r) => r.metric === m.key && (!only || only.has(r.athlete_id)))
  list.sort((a, b) => (m.lowerIsBetter ? a.value - b.value : b.value - a.value) || a.full_name.localeCompare(b.full_name))
  return list
}
const pctlIn = (list: LbRow[], m: MetricDef, v: number) => percentileRank(rankOf(list.map((r) => r.value), v, !m.lowerIsBetter), list.length)
export function newPrs(d: GfxData) {
  const out: { row: LbRow; m: MetricDef; pctl: number }[] = []
  for (const m of ALL_METRICS) {
    const all = board(d.lb.all, m)
    const best = new Map(all.map((r) => [r.athlete_id, r.value]))
    for (const r of board(d.lb.week, m)) {
      const b = best.get(r.athlete_id)
      if (b != null && Math.abs(b - r.value) < 1e-9) out.push({ row: r, m, pctl: pctlIn(all, m, r.value) })
    }
  }
  return out.sort((a, b) => b.pctl - a.pctl)
}

// ---------------------------------------------------------------------------
// 1. Weekly Leaderboard
// ---------------------------------------------------------------------------
export type LeaderOpts = { metric: string; period: Period; count: number; accent: Accent; title: string }
export function LeaderboardArt({ d, o }: { d: GfxData; o: LeaderOpts }) {
  const m = metricDef(o.metric)
  const list = board(d.lb[o.period], m)
  const rows = list.slice(0, o.count)
  const accent = ACCENTS[o.accent]
  const vals = list.map((r) => r.value)
  const lo = Math.min(...vals),
    hi = Math.max(...vals)
  const top = 330,
    rowH = Math.min(92, 860 / Math.max(rows.length, 1))
  return (
    <Frame accent={accent} logo={d.logo} kicker={`${PERIOD_LABEL[o.period]} · ${weekLabel(d.weekOf)}`} title={o.title || m.label} tag={m.side === 'pitchers' ? 'Pitching' : 'Hitting'}>
      {rows.length === 0 && <Empty y={640} text="No entries yet. Log your numbers!" />}
      {rows.map((r, i) => {
        const y = top + i * rowH
        const rank = rankOf(vals, r.value, !m.lowerIsBetter)
        const p = percentileRank(rank, list.length)
        const lead = i === 0
        const frac = hi === lo ? 1 : m.lowerIsBetter ? (hi - r.value) / (hi - lo) : (r.value - lo) / (hi - lo)
        const name = up(lead ? r.full_name : shortName(r.full_name))
        const pl = d.players.find((x) => x.id === r.athlete_id)
        return (
          <g key={r.athlete_id}>
            <rect x="56" y={y} width="968" height={rowH - 12} rx="18" fill={lead ? accent : '#ffffff'} fillOpacity={lead ? 0.16 : 0.05} stroke={lead ? accent : '#ffffff'} strokeOpacity={lead ? 0.9 : 0.08} strokeWidth={lead ? 3 : 1.5} />
            <rect x="170" y={y + rowH - 19} width={Math.max(10, 550 * (0.15 + 0.85 * frac))} height="4" rx="2" fill={savant(p)} />
            <RankHex x={112} y={y + (rowH - 12) / 2} r={Math.min(32, rowH * 0.36)} rank={rank} />
            <text x="170" y={y + (rowH - 12) / 2 + 4} fontSize={fit(name, 520, lead ? 44 : 36)} fontWeight="900" fontStyle="italic" fill="#ffffff">{name}</text>
            <text x="170" y={y + (rowH - 12) / 2 + 26} fontSize="16" fontWeight="800" letterSpacing="2" fill={C.dim}>{up([yy(pl?.grad_year), posLabel(pl?.position_group)].filter(Boolean).join(' · '))}</text>
            <g>
              <rect x="742" y={y + (rowH - 12) / 2 - 20} width="86" height="40" rx="20" fill={savant(p)} />
              <text x="785" y={y + (rowH - 12) / 2 + 8} textAnchor="middle" fontSize="22" fontWeight="900" fill="#ffffff">{ordinal(p)}</text>
            </g>
            <text x="1000" y={y + (rowH - 12) / 2 + 14} textAnchor="end" fontWeight="900" fontStyle="italic" fill={lead ? C.gold : '#ffffff'}>
              <tspan fontSize={lead ? 50 : 42}>{fmtVal(m, r.value)}</tspan>
              <tspan fontSize="20" fill={C.dim} dx="6">{up(unitOf(m))}</tspan>
            </text>
          </g>
        )
      })}
      <text x="56" y={1350 - 108} fontSize="20" fontWeight="700" fill={C.dim}>{list.length} on the board · percentile vs the program · {m.lowerIsBetter ? 'lower is better' : 'higher is better'}</text>
    </Frame>
  )
}

// ---------------------------------------------------------------------------
// 2. PR Board
// ---------------------------------------------------------------------------
export type PrOpts = { accent: Accent; title: string }
export function PrBoardArt({ d, o }: { d: GfxData; o: PrOpts }) {
  const prs = newPrs(d)
  const rows = prs.slice(0, 9)
  const accent = ACCENTS[o.accent]
  return (
    <Frame accent={accent} logo={d.logo} kicker={`Personal records · ${weekLabel(d.weekOf)}`} title={o.title || 'PR Board'} tag="New PRs">
      <text x="1024" y="330" textAnchor="end" fontWeight="900" fontStyle="italic" fill={C.gold}>
        <tspan fontSize="96">{prs.length}</tspan>
        <tspan fontSize="30" dx="10" fill={C.ink}>{prs.length === 1 ? 'NEW PR' : 'NEW PRS'}</tspan>
      </text>
      {rows.length === 0 && <Empty y={700} text="No new PRs yet this week. Go get one." />}
      {rows.map((x, i) => {
        const y = 380 + i * 92
        const name = up(shortName(x.row.full_name))
        return (
          <g key={`${x.row.athlete_id}${x.m.key}`}>
            <rect x="56" y={y} width="968" height="78" rx="16" fill="#ffffff" fillOpacity="0.05" stroke="#ffffff" strokeOpacity="0.08" />
            <rect x="56" y={y} width="10" height="78" rx="5" fill={savant(x.pctl)} />
            <text x="92" y={y + 50} fontSize={fit(name, 400, 36)} fontWeight="900" fontStyle="italic" fill="#ffffff">{name}</text>
            <text x="560" y={y + 48} fontSize="24" fontWeight="800" letterSpacing="2" fill={C.dim}>{up(x.m.short)}</text>
            <text x="880" y={y + 52} textAnchor="end" fontWeight="900" fontStyle="italic" fill="#ffffff">
              <tspan fontSize="40">{fmtVal(x.m, x.row.value)}</tspan>
              <tspan fontSize="18" dx="5" fill={C.dim}>{up(unitOf(x.m))}</tspan>
            </text>
            <rect x="900" y={y + 20} width="104" height="38" rx="10" fill={C.gold} />
            <text x="952" y={y + 46} textAnchor="middle" fontSize="20" fontWeight="900" fill="#0b1020">NEW PR</text>
          </g>
        )
      })}
      {prs.length > rows.length && <text x="56" y={1350 - 108} fontSize="22" fontWeight="800" fill={C.dim}>+ {prs.length - rows.length} more PRs this week</text>}
    </Frame>
  )
}

// ---------------------------------------------------------------------------
// 3. Savant Player Card
// ---------------------------------------------------------------------------
export type CardOpts = { player: string; side: 'pitchers' | 'hitters'; period: Period; accent: Accent }
export function PlayerCardArt({ d, o }: { d: GfxData; o: CardOpts }) {
  const pl = d.players.find((p) => p.id === o.player) ?? d.players[0]
  const accent = ACCENTS[o.accent]
  const ms = ALL_METRICS.filter((m) => m.side === o.side && (!m.catchersOnly || pl?.position_group === 'catcher'))
  const rows = ms.map((m) => {
    const list = board(d.lb[o.period], m)
    const mine = list.find((r) => r.athlete_id === pl?.id)
    return { m, mine, pctl: mine ? pctlIn(list, m, mine.value) : null, n: list.length }
  })
  const got = rows.filter((r) => r.pctl != null)
  const score = got.length ? Math.round(got.reduce((a, r) => a + r.pctl!, 0) / got.length) : null
  const best = [...got].sort((a, b) => b.pctl! - a.pctl!)[0]
  const name = up(pl?.full_name || 'Player')
  const ring = 2 * Math.PI * 92
  return (
    <Frame accent={accent} logo={d.logo} kicker={`${PERIOD_LABEL[o.period]} · Training percentiles`} title={name} titleSize={104} tag={o.side === 'pitchers' ? 'Pitching' : 'Hitting'}>
      <text x="56" y="335" fontSize="26" fontWeight="800" letterSpacing="3" fill={C.dim}>{up([pl?.grad_year ? `Class of ${pl.grad_year}` : '', posLabel(pl?.position_group)].filter(Boolean).join(' · '))}</text>
      {/* overall score ring */}
      <g transform="translate(860, 470)">
        <circle r="92" fill="none" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="20" />
        {score != null && <circle r="92" fill="none" stroke={savant(score)} strokeWidth="20" strokeLinecap="round" strokeDasharray={`${(ring * score) / 100} ${ring}`} transform="rotate(-90)" />}
        <text y="18" textAnchor="middle" fontSize="64" fontWeight="900" fontStyle="italic" fill="#ffffff">{score ?? '–'}</text>
        <text y="62" textAnchor="middle" fontSize="18" fontWeight="900" letterSpacing="3" fill={C.dim}>OVR</text>
      </g>
      {best && (
        <g>
          <text x="56" y="420" fontSize="22" fontWeight="900" letterSpacing="3" fill={accent}>TOP TOOL</text>
          <text x="56" y="500" fontWeight="900" fontStyle="italic" fill="#ffffff">
            <tspan fontSize="96">{fmtVal(best.m, best.mine!.value)}</tspan>
            <tspan fontSize="30" dx="10" fill={C.dim}>{up(unitOf(best.m))}</tspan>
          </text>
          <text x="56" y="548" fontSize="30" fontWeight="900" fill={C.ink}>{up(best.m.label)} · {ordinal(best.pctl!)} PCTL</text>
        </g>
      )}
      <text x="56" y="640" fontSize="22" fontWeight="900" letterSpacing="3" fill={C.dim}>PERCENTILE RANKINGS</text>
      <g fontSize="16" fontWeight="800" fill={C.dim} letterSpacing="2">
        <text x="420" y="640" textAnchor="middle">POOR</text>
        <text x="620" y="640" textAnchor="middle">AVERAGE</text>
        <text x="820" y="640" textAnchor="middle">GREAT</text>
      </g>
      {rows.map((r, i) => {
        const y = 690 + i * 78
        return (
          <g key={r.m.key}>
            <text x="56" y={y + 10} fontSize="26" fontWeight="900" fill="#ffffff">{up(r.m.short)}</text>
            <rect x="320" y={y - 6} width="600" height="20" rx="10" fill="#ffffff" fillOpacity="0.1" />
            <line x1="620" y1={y - 14} x2="620" y2={y + 22} stroke="#ffffff" strokeOpacity="0.25" strokeWidth="2" strokeDasharray="4 4" />
            {r.pctl != null ? (
              <g>
                <rect x="320" y={y - 6} width={Math.max(20, 6 * r.pctl)} height="20" rx="10" fill={savant(r.pctl)} />
                <circle cx={320 + Math.max(20, 6 * r.pctl)} cy={y + 4} r="26" fill={savant(r.pctl)} stroke="#ffffff" strokeWidth="3" />
                <text x={320 + Math.max(20, 6 * r.pctl)} y={y + 13} textAnchor="middle" fontSize="24" fontWeight="900" fill="#ffffff">{r.pctl}</text>
                <text x="1024" y={y + 12} textAnchor="end" fontSize="26" fontWeight="900" fontStyle="italic" fill={C.ink}>{fmtVal(r.m, r.mine!.value)}{r.m.unit === '%' ? '%' : r.m.unit === '"' ? '"' : ''}</text>
              </g>
            ) : (
              <text x="620" y={y + 12} textAnchor="middle" fontSize="20" fontWeight="800" fill={C.dim}>NO DATA YET</text>
            )}
          </g>
        )
      })}
    </Frame>
  )
}

// ---------------------------------------------------------------------------
// 4. Game Stat Leaders
// ---------------------------------------------------------------------------
export type LeadersOpts = { season: string; accent: Accent }
const LEADER_CATS: { type: GcType; key: string; label: string }[] = [
  { type: 'batting', key: 'AVG', label: 'Batting Avg' },
  { type: 'batting', key: 'OPS', label: 'OPS' },
  { type: 'batting', key: 'RBI', label: 'RBI' },
  { type: 'batting', key: 'SB', label: 'Stolen Bases' },
  { type: 'pitching', key: 'ERA', label: 'ERA' },
  { type: 'pitching', key: 'SO', label: 'Strikeouts' },
]
export const SEASON_LABEL: Record<SeasonType, string> = { Spring: 'Spring Varsity', JV: 'Spring JV', JV2: 'Spring JV2', Summer: 'Summer' }
export function seasonsIn(lines: GcLine[]) {
  const set = new Map<string, { year: number; type: SeasonType }>()
  lines.forEach((l) => set.set(`${l.season_year}-${l.season_type}`, { year: l.season_year, type: l.season_type }))
  const order: SeasonType[] = ['Summer', 'Spring', 'JV', 'JV2']
  return [...set.entries()].sort((a, b) => b[1].year - a[1].year || order.indexOf(a[1].type) - order.indexOf(b[1].type))
}
export function StatLeadersArt({ d, o }: { d: GfxData; o: LeadersOpts }) {
  const [y, t] = o.season.split('-')
  const lines = d.lines.filter((l) => String(l.season_year) === y && l.season_type === t)
  const accent = ACCENTS[o.accent]
  return (
    <Frame accent={accent} logo={d.logo} kicker={`${y} ${SEASON_LABEL[t as SeasonType] || t} · Game stats`} title="Stat Leaders" tag="Leaders">
      {LEADER_CATS.map((c, i) => {
        const col = i % 2,
          row = Math.floor(i / 2)
        const x = 56 + col * 494,
          yy0 = 330 + row * 290
        const top = leaders(lines, c.type, c.key, 3)
        const lead = top[0]
        return (
          <g key={c.key + c.type}>
            <rect x={x} y={yy0} width="474" height="270" rx="22" fill="#ffffff" fillOpacity="0.05" stroke={accent} strokeOpacity={0.35} strokeWidth="2" />
            <text x={x + 28} y={yy0 + 48} fontSize="22" fontWeight="900" letterSpacing="3" fill={accent}>{up(c.label)}{c.type === 'pitching' ? ' · P' : ''}</text>
            {lead ? (
              <g>
                <text x={x + 28} y={yy0 + 128} fontWeight="900" fontStyle="italic" fill={C.gold} fontSize="76">{gcFmt(c.key, lead.stats[c.key])}</text>
                <text x={x + 28} y={yy0 + 166} fontSize={fit(lead.player_name, 420, 32)} fontWeight="900" fill="#ffffff">{up(lead.player_name)}</text>
                {top.slice(1).map((l, k) => (
                  <g key={l.id}>
                    <text x={x + 28} y={yy0 + 208 + k * 34} fontSize="22" fontWeight="800" fill={C.dim}>{k + 2}. {up(shortName(l.player_name))}</text>
                    <text x={x + 446} y={yy0 + 208 + k * 34} textAnchor="end" fontSize="22" fontWeight="900" fill={C.ink}>{gcFmt(c.key, l.stats[c.key])}</text>
                  </g>
                ))}
              </g>
            ) : (
              <text x={x + 28} y={yy0 + 140} fontSize="24" fontWeight="800" fill={C.dim}>No qualified players</text>
            )}
          </g>
        )
      })}
      <text x="56" y={1350 - 108} fontSize="20" fontWeight="700" fill={C.dim}>Rate stats need qualified players · OPS = OBP + SLG</text>
    </Frame>
  )
}

// ---------------------------------------------------------------------------
// 5. Milestone / PR Spotlight (square)
// ---------------------------------------------------------------------------
export type MilestoneOpts = { name: string; headline: string; value: string; unit: string; stat: string; sub: string; accent: Accent }
export function MilestoneArt({ d, o }: { d: GfxData; o: MilestoneOpts }) {
  const accent = ACCENTS[o.accent]
  const vs = fit(o.value, 760, 300, 0.58)
  const shards = [
    [140, 520, 18, 30, C.gold],
    [920, 470, 14, -25, accent],
    [200, 760, 12, 50, accent],
    [880, 780, 20, 15, C.gold],
    [110, 360, 10, -40, '#ffffff'],
    [960, 640, 12, 60, '#ffffff'],
    [330, 300, 9, 20, C.gold],
    [760, 320, 10, -15, accent],
  ] as const
  return (
    <Frame w={1080} h={1080} accent={accent} logo={d.logo} kicker={o.sub || 'Milestone unlocked'} title={o.headline || 'New PR'} tag="Achievement">
      {shards.map(([x, y, s, r, c], i) => (
        <rect key={i} x={x} y={y} width={s} height={s * 2.2} rx="2" fill={c} opacity="0.85" transform={`rotate(${r} ${x} ${y})`} />
      ))}
      <circle cx="540" cy="600" r="250" fill={accent} opacity="0.12" />
      <circle cx="540" cy="600" r="250" fill="none" stroke={accent} strokeOpacity="0.6" strokeWidth="4" strokeDasharray="14 12" />
      <text x="540" y={600 + vs * 0.3} textAnchor="middle" fontSize={vs} fontWeight="900" fontStyle="italic" fill="#ffffff">{o.value}</text>
      <text x="540" y={600 + vs * 0.3 + 64} textAnchor="middle" fontSize="44" fontWeight="900" letterSpacing="6" fill={C.gold}>{up(o.unit)}</text>
      <text x="540" y="930" textAnchor="middle" fontSize={fit(o.name, 900, 58)} fontWeight="900" fontStyle="italic" fill="#ffffff">{up(o.name)}</text>
      <text x="540" y="972" textAnchor="middle" fontSize="26" fontWeight="800" letterSpacing="4" fill={C.dim}>{up(o.stat)}</text>
    </Frame>
  )
}

// ---------------------------------------------------------------------------
// 6. Game Day
// ---------------------------------------------------------------------------
export type GameOpts = { game: string; accent: Accent; note: string }
export function GameDayArt({ d, o, oppLogo }: { d: GfxData; o: GameOpts; oppLogo: string | null }) {
  const g = d.games.find((x) => String(x.id) === o.game) ?? d.games.find((x) => x.event_date >= new Date().toISOString().slice(0, 10))
  const accent = ACCENTS[o.accent]
  if (!g)
    return (
      <Frame accent={accent} logo={d.logo} kicker="Schedule" title="Game Day" tag="Game Day">
        <Empty y={700} text="No upcoming games on the schedule" />
      </Frame>
    )
  const opp = g.opponent_id ? d.opponents.get(g.opponent_id) : undefined
  const home = !/@|\bat\b/i.test(g.title) && (g.location || '').toLowerCase() !== 'away'
  const oppName = opp?.name || g.title.replace(/^.*?(vs\.?|@)\s*/i, '') || 'Opponent'
  const today = new Date().toISOString().slice(0, 10)
  const isToday = g.event_date === today
  const date = prettyDate(g.event_date, { weekday: 'long', month: 'long', day: 'numeric' })
  const initials = opp?.short || oppName.split(/\s+/).map((w) => w[0]).join('').slice(0, 3)
  const ON = fit(oppName, 900, 96, 0.6)
  return (
    <Frame accent={accent} logo={d.logo} kicker={date} title={isToday ? 'Game Day' : 'Next Up'} tag={home ? 'Home' : 'Away'}>
      {/* matchup */}
      <g transform="translate(290, 560)">
        <circle r="150" fill={C.blue} stroke="#ffffff" strokeWidth="6" />
        {d.logo && <image href={d.logo} x="-112" y="-112" width="224" height="224" />}
      </g>
      <text x="540" y="590" textAnchor="middle" fontSize="88" fontWeight="900" fontStyle="italic" fill={C.gold}>{home ? 'VS' : '@'}</text>
      <g transform="translate(790, 560)">
        <circle r="150" fill={opp?.color || '#334155'} stroke="#ffffff" strokeWidth="6" />
        {oppLogo ? (
          <image href={oppLogo} x="-110" y="-110" width="220" height="220" preserveAspectRatio="xMidYMid meet" />
        ) : (
          <text y="34" textAnchor="middle" fontSize="96" fontWeight="900" fill="#ffffff">{up(initials)}</text>
        )}
      </g>
      <text x="540" y="830" textAnchor="middle" fontSize={ON} fontWeight="900" fontStyle="italic" fill="#ffffff">{up(oppName)}</text>
      {[
        ['FIRST PITCH', g.start_time || 'TBA'],
        ['LOCATION', g.location || (home ? 'Grant HS' : 'Away')],
        ...(g.arrive_time ? [['ARRIVE BY', g.arrive_time]] : []),
        ...(g.uniform ? [['UNIFORM', g.uniform]] : []),
      ]
        .slice(0, 4)
        .map(([k, v], i) => (
          <g key={k}>
            <rect x="56" y={880 + i * 78} width="968" height="64" rx="16" fill="#ffffff" fillOpacity="0.06" />
            <text x="86" y={920 + i * 78} fontSize="22" fontWeight="900" letterSpacing="3" fill={accent}>{k}</text>
            <text x="994" y={922 + i * 78} textAnchor="end" fontSize={fit(String(v), 600, 32)} fontWeight="900" fill="#ffffff">{up(String(v))}</text>
          </g>
        ))}
      {o.note && <text x="540" y={1350 - 112} textAnchor="middle" fontSize="28" fontWeight="900" fontStyle="italic" fill={C.gold}>{up(o.note)}</text>}
    </Frame>
  )
}

// ---------------------------------------------------------------------------
// 7. Final Score (square)
// ---------------------------------------------------------------------------
export type FinalOpts = { opp: string; us: string; them: string; date: string; lines: string; accent: Accent }
export function FinalScoreArt({ d, o }: { d: GfxData; o: FinalOpts }) {
  const us = Number(o.us),
    them = Number(o.them)
  const win = us > them,
    tie = us === them
  const accent = ACCENTS[o.accent]
  const result = tie ? 'TIE' : win ? 'WIN' : 'LOSS'
  const resColor = tie ? C.silver : win ? C.green : C.red
  const standouts = o.lines.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 3)
  return (
    <Frame w={1080} h={1080} accent={accent} logo={d.logo} kicker={o.date || 'Final'} title="Final" tag={result}>
      <text x="540" y="400" textAnchor="middle" fontSize="30" fontWeight="900" letterSpacing="5" fill={C.dim}>GENERALS {tie ? 'TIE' : win ? 'DEFEAT' : 'FALL TO'} </text>
      <text x="540" y="460" textAnchor="middle" fontSize={fit(o.opp || 'Opponent', 900, 58)} fontWeight="900" fontStyle="italic" fill="#ffffff">{up(o.opp || 'Opponent')}</text>
      <text x="540" y="640" textAnchor="middle" fontWeight="900" fontStyle="italic">
        <tspan fontSize="210" fill={win || tie ? '#ffffff' : C.dim}>{o.us || 0}</tspan>
        <tspan fontSize="120" fill={accent} dx="20" dy="-30">–</tspan>
        <tspan fontSize="210" fill={!win || tie ? '#ffffff' : C.dim} dx="20" dy="30">{o.them || 0}</tspan>
      </text>
      <rect x="430" y="676" width="220" height="56" rx="28" fill={resColor} />
      <text x="540" y="714" textAnchor="middle" fontSize="30" fontWeight="900" letterSpacing="4" fill="#0b1020">{result}</text>
      {standouts.map((s, i) => (
        <g key={i}>
          <circle cx="96" cy={800 + i * 58} r="9" fill={C.gold} />
          <text x="122" y={810 + i * 58} fontSize={fit(s, 860, 32)} fontWeight="800" fill={C.ink}>{s}</text>
        </g>
      ))}
    </Frame>
  )
}

// ---------------------------------------------------------------------------
// 8. Class Cup standings (square)
// ---------------------------------------------------------------------------
export type CupOpts = { period: 'week' | 'season'; accent: Accent }
export function ClassCupArt({ d, o }: { d: GfxData; o: CupOpts }) {
  const rows = o.period === 'week' ? d.cupWeek : d.cupSeason
  const accent = ACCENTS[o.accent]
  return (
    <Frame w={1080} h={1080} accent={accent} logo={d.logo} kicker={o.period === 'week' ? weekLabel(d.weekOf) : 'Season standings'} title="Class Cup" tag="Standings">
      {/* trophy */}
      <g transform="translate(900, 330)" fill={C.gold}>
        <path d="M-50 -60 H50 V-10 A50 50 0 0 1 -50 -10 Z" />
        <path d="M-50 -50 H-78 A28 28 0 0 0 -50 -6" fill="none" stroke={C.gold} strokeWidth="10" />
        <path d="M50 -50 H78 A28 28 0 0 1 50 -6" fill="none" stroke={C.gold} strokeWidth="10" />
        <rect x="-10" y="38" width="20" height="30" />
        <rect x="-40" y="66" width="80" height="16" rx="4" />
      </g>
      {rows.map((r, i) => {
        const y = 440 + i * 140
        const pct = Math.round(Number(r.pct) || 0)
        return (
          <g key={r.grad_year}>
            <RankHex x={110} y={y + 50} r={38} rank={i + 1} />
            <text x="176" y={y + 40} fontSize="40" fontWeight="900" fontStyle="italic" fill="#ffffff">CLASS OF {r.grad_year}</text>
            <text x="176" y={y + 76} fontSize="20" fontWeight="800" letterSpacing="2" fill={C.dim}>{r.perfect_days} PERFECT DAYS · {r.players} PLAYERS</text>
            <rect x="176" y={y + 92} width="740" height="18" rx="9" fill="#ffffff" fillOpacity="0.1" />
            <rect x="176" y={y + 92} width={Math.max(18, 7.4 * pct)} height="18" rx="9" fill={i === 0 ? C.gold : accent} />
            <text x="1024" y={y + 70} textAnchor="end" fontSize="64" fontWeight="900" fontStyle="italic" fill={i === 0 ? C.gold : '#ffffff'}>{pct}%</text>
          </g>
        )
      })}
    </Frame>
  )
}

// ---------------------------------------------------------------------------
// 9. Velo Club: everyone at or past a number
// ---------------------------------------------------------------------------
export type ClubOpts = { metric: string; threshold: string; period: Period; accent: Accent; title: string }
export function ClubArt({ d, o }: { d: GfxData; o: ClubOpts }) {
  const m = metricDef(o.metric)
  const t = Number(o.threshold)
  const list = board(d.lb[o.period], m).filter((r) => (m.lowerIsBetter ? r.value <= t : r.value >= t))
  const accent = ACCENTS[o.accent]
  const cols = list.length > 12 ? 3 : 2
  const cw = (968 - (cols - 1) * 16) / cols
  return (
    <Frame accent={accent} logo={d.logo} kicker={`${m.label} · ${PERIOD_LABEL[o.period]}`} title={o.title || `${o.threshold}${m.unit === '%' ? '%' : ''} Club`} tag="Club">
      <text x="56" y="372" fontWeight="900" fontStyle="italic" fill={C.gold}>
        <tspan fontSize="56">{list.length}</tspan>
        <tspan fontSize="26" dx="10" fill={C.ink}>{list.length === 1 ? 'MEMBER' : 'MEMBERS'} · {m.lowerIsBetter ? 'AT OR UNDER' : 'AT OR OVER'} {o.threshold}{m.unit}</tspan>
      </text>
      {list.length === 0 && <Empty y={700} text="No members yet. Be the first." />}
      {list.slice(0, cols * 10).map((r, i) => {
        const c = i % cols,
          rr = Math.floor(i / cols)
        const x = 56 + c * (cw + 16),
          y = 404 + rr * 84
        const name = up(shortName(r.full_name))
        return (
          <g key={r.athlete_id}>
            <rect x={x} y={y} width={cw} height="70" rx="14" fill={i < 3 ? accent : '#ffffff'} fillOpacity={i < 3 ? 0.18 : 0.05} stroke={i < 3 ? accent : '#ffffff'} strokeOpacity={i < 3 ? 0.8 : 0.08} strokeWidth="2" />
            <text x={x + 20} y={y + 45} fontSize={fit(name, cw - 150, 28)} fontWeight="900" fontStyle="italic" fill="#ffffff">{name}</text>
            <text x={x + cw - 20} y={y + 46} textAnchor="end" fontSize="30" fontWeight="900" fontStyle="italic" fill={i === 0 ? C.gold : C.ink}>{fmtVal(m, r.value)}</text>
          </g>
        )
      })}
    </Frame>
  )
}
