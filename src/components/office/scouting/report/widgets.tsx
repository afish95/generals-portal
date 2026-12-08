'use client'

import type { ReactNode } from 'react'
import { approach, avg3, pocketMoves, pocketText, POCKET_ZERO, type PocketPos, contactTag, form, inScenario, pct, positionCalls, RESULT_SHORT, resultTone, SCENARIOS, sprayOf, TRAJ, TRAJ_COLOR, type HitterLine, type ScenarioKey, type SprayData } from '@/lib/scoutStats'

// ================================================================ model
export type WType = 'title' | 'kpis' | 'lineup' | 'table' | 'spray' | 'last10' | 'swingmap' | 'kbb' | 'contact' | 'twostrike' | 'chase' | 'hittercard' | 'text' | 'posrow' | 'posgrid' | 'shortgame' | 'scorecards' | 'legend' | 'playerbox' | 'pocketcard'
export type HeaderStyle = 'line' | 'bar' | 'none'
export type WProps = {
  title?: string
  player?: string // a hitter's name, or '' = whole team
  font?: number // 0.7–1.8
  border?: boolean
  text?: string
  minPa?: number
  hide?: string[] // elements turned off (see CATALOG elements)
  cols?: string[] // metric keys for tables / tiles, in order
  count?: number // last N PAs
  metric?: 'swing' | 'whiff' // swing map
  accent?: string // header / highlight color
  headerStyle?: HeaderStyle
  bg?: string // card background
  align?: 'left' | 'center'
  sort?: 'default' | 'name' | 'jersey'
  slot?: number // lineup spot (1-based) when no specific hitter is chosen
  scen?: string[] // scenarios shown (positioning grid)
  dots?: 'traj' | 'result'
  scenario?: string // spray: only balls in this situation
  pos?: string // pocket card: fielding position (SS, 2B, 3B, 1B, LF, CF, RF)
  link?: string // charts copied across the lineup share a link: format/element changes apply to all of them
}
export type Widget = { id: string; type: WType; x: number; y: number; w: number; h: number; props: WProps }
export type PageSize = 'letter' | 'legal' | 'tabloid' | 'card4x6' | 'card3x5'
export type Page = { id: string; size: PageSize; landscape: boolean; widgets: Widget[] }
export type RowSort = 'lineup' | 'name' | 'jersey'
export type ReportDoc = { pages: Page[]; rowSort?: RowSort }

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
  rowOrder: string[] // the same hitters in the report's row order (Sort Rows); lineup-spot charts follow this
  lines: Map<string, HitterLine>
  team: HitterLine | null
}

// ================================================================ metric registry (tables, tiles, lineup)
export type Metric = { key: string; label: string; get: (L: HitterLine) => number | null; fmt: (v: number | null) => string; danger?: (v: number) => number /* 0 = attackable … 1 = dangerous */ }
const n0 = (v: number | null) => (v == null ? '–' : String(Math.round(v)))
const n1 = (v: number | null) => (v == null ? '–' : v.toFixed(1))
const lin = (lo: number, hi: number) => (v: number) => (v - lo) / (hi - lo)
const div = (a: number, b: number) => (b ? a / b : null)
const p0 = (v: number | null) => pct(v)
export const METRICS: Metric[] = [
  { key: 'pa', label: 'PA', get: (L) => L.pa, fmt: n0 },
  { key: 'ab', label: 'AB', get: (L) => L.ab, fmt: n0 },
  { key: 'h', label: 'H', get: (L) => L.h, fmt: n0 },
  { key: 'xbh', label: 'XBH', get: (L) => L.xbh, fmt: n0 },
  { key: 'hr', label: 'HR', get: (L) => L.hr, fmt: n0 },
  { key: 'bb', label: 'BB', get: (L) => L.bb, fmt: n0 },
  { key: 'k', label: 'K', get: (L) => L.k, fmt: n0 },
  { key: 'avg', label: 'AVG', get: (L) => L.avg, fmt: avg3, danger: lin(0.15, 0.4) },
  { key: 'obp', label: 'OBP', get: (L) => L.obp, fmt: avg3, danger: lin(0.22, 0.48) },
  { key: 'slg', label: 'SLG', get: (L) => L.slg, fmt: avg3, danger: lin(0.2, 0.6) },
  { key: 'ops', label: 'OPS', get: (L) => L.ops, fmt: avg3, danger: lin(0.45, 1.05) },
  { key: 'iso', label: 'ISO', get: (L) => L.iso, fmt: avg3, danger: lin(0, 0.25) },
  { key: 'kpct', label: 'K%', get: (L) => L.kPct, fmt: p0, danger: (v) => 1 - lin(0.08, 0.4)(v) },
  { key: 'bbpct', label: 'BB%', get: (L) => L.bbPct, fmt: p0, danger: lin(0, 0.2) },
  { key: 'gbpct', label: 'GB%', get: (L) => L.gbPct, fmt: p0 },
  { key: 'ldpct', label: 'LD%', get: (L) => div(L.traj.LD || 0, L.bip), fmt: p0, danger: lin(0.05, 0.35) },
  { key: 'fbpct', label: 'FB%', get: (L) => div((L.traj.FB || 0) + (L.traj.PF || 0), L.bip), fmt: p0 },
  { key: 'contact', label: 'Cont%', get: (L) => L.contactPct, fmt: p0, danger: lin(0.6, 0.92) },
  { key: 'whiff', label: 'Whiff%', get: (L) => L.whiffPct, fmt: p0, danger: (v) => 1 - lin(0.08, 0.4)(v) },
  { key: 'swing', label: 'Swing%', get: (L) => L.swingPct, fmt: p0 },
  { key: 'fpsw', label: '1st Sw', get: (L) => L.firstPitchSwing, fmt: p0 },
  { key: 'ppa', label: 'P/PA', get: (L) => L.pPerPa, fmt: n1, danger: lin(3, 4.5) },
  { key: 'risp', label: 'RISP AVG', get: (L) => div(L.risp.h, L.risp.ab), fmt: avg3, danger: lin(0.15, 0.4) },
  { key: 'k2pa', label: '2K PA', get: (L) => L.twoK.pa, fmt: n0 },
  { key: 'k2avg', label: '2K AVG', get: (L) => div(L.twoK.h, L.twoK.ab), fmt: avg3, danger: lin(0.1, 0.3) },
  { key: 'k2k', label: '2K K%', get: (L) => div(L.twoK.k, L.twoK.pa), fmt: p0, danger: (v) => 1 - lin(0.15, 0.6)(v) },
  { key: 'k2foul', label: 'Fouls/2K', get: (L) => div(L.twoK.fouls, L.twoK.pa), fmt: n1, danger: lin(0.2, 1.2) },
  { key: 'k2bip', label: '2K In Play', get: (L) => div(L.twoK.bip, L.twoK.pa), fmt: p0, danger: lin(0.3, 0.8) },
  { key: 'swbehind', label: 'Swing Behind', get: (L) => div(L.ahead.swings, L.ahead.pitches), fmt: p0, danger: (v) => 1 - lin(0.35, 0.8)(v) },
  { key: 'whbehind', label: 'Whiff Behind', get: (L) => div(L.ahead.whiffs, L.ahead.swings), fmt: p0, danger: (v) => 1 - lin(0.05, 0.4)(v) },
  { key: 'ksw', label: 'K Sw', get: (L) => L.kSwinging, fmt: n0 },
  { key: 'klook', label: 'K Look', get: (L) => L.kLooking, fmt: n0 },
  { key: 'hard', label: 'Hard Hit', get: (L) => L.hard, fmt: n0 },
]
export const metricOf = (k: string) => METRICS.find((m) => m.key === k)

// ================================================================ catalog + editable elements
type Element = { key: string; label: string; off?: boolean /* hidden by default */ }
export type CatalogItem = { type: WType; label: string; blurb: string; w: number; h: number; perPlayer?: boolean; elements: Element[]; cols?: string[]; count?: boolean; metricPick?: boolean; minPa?: boolean; text?: boolean; sort?: string /* what Default means */; kinds?: ('offense' | 'defense' | 'pitching')[]; slot?: boolean; scenPick?: boolean; dotPick?: boolean; scenOne?: boolean; order?: boolean; posPick?: boolean }
const HEADER: Element = { key: 'header', label: 'Title Bar' }
const FOOT: Element = { key: 'foot', label: 'Footnote' }
export const CATALOG: CatalogItem[] = [
  { type: 'title', label: 'Title Header', blurb: 'Logo, title, team, games', w: 34, h: 3, elements: [{ key: 'logo', label: 'Logo' }, { key: 'sub', label: 'Team & Games Line' }] },
  { type: 'kpis', label: 'Team Stat Tiles', blurb: 'Pick any team stats as tiles', w: 34, h: 3, elements: [HEADER], cols: ['avg', 'obp', 'slg', 'kpct', 'bbpct', 'gbpct', 'fpsw', 'contact'] },
  { type: 'lineup', label: 'Lineup Table', blurb: 'Every picked hitter, heat colors, approach', w: 34, h: 9, sort: 'Lineup Order', elements: [HEADER, { key: 'order', label: 'Order #' }, { key: 'num', label: 'Jersey & B/T' }, { key: 'form', label: 'Hot / Cold' }, { key: 'heat', label: 'Heat Colors' }, { key: 'approach', label: 'Approach' }, FOOT], cols: ['pa', 'avg', 'obp', 'slg', 'kpct', 'bbpct', 'gbpct', 'contact', 'fpsw'] },
  { type: 'table', label: 'Custom Stat Table', blurb: 'Your own columns for the picked hitters', w: 34, h: 9, minPa: true, sort: 'Lineup Order', elements: [HEADER, { key: 'num', label: 'Jersey & B/T' }, { key: 'heat', label: 'Heat Colors' }], cols: ['pa', 'avg', 'ops', 'kpct', 'bbpct'] },
  { type: 'spray', label: 'Spray Chart', blurb: '643-style zones, by situation, dots by GB/LD/FB or result', w: 12, h: 11, perPlayer: true, dotPick: true, slot: true, scenOne: true, kinds: ['offense', 'defense'], elements: [HEADER, { key: 'wedges', label: 'Zone Shading' }, { key: 'pcts', label: 'Zone %' }, { key: 'dots', label: 'Ball Dots' }, { key: 'legend', label: 'GB/LD/FB Legend' }, { key: 'bip', label: 'BIP Count' }] },
  { type: 'last10', label: 'Last 10 PA (Hot / Cold)', blurb: 'Result chips and form tag', w: 34, h: 8, count: true, sort: 'Lineup Order', elements: [HEADER, { key: 'form', label: 'Hot / Cold' }, FOOT] },
  { type: 'swingmap', label: 'Swing Map by Count', blurb: 'Swing or whiff % in each count', w: 12, h: 9, perPlayer: true, metricPick: true, elements: [HEADER, { key: 'n', label: 'Pitch Counts' }, { key: 'summary', label: 'Summary Line' }] },
  { type: 'kbb', label: 'Strikeouts vs Walks', blurb: 'K% vs BB% quadrants', w: 17, h: 12, minPa: true, elements: [HEADER, { key: 'zones', label: 'Quadrant Colors' }, { key: 'zlabels', label: 'Quadrant Labels' }, { key: 'names', label: 'Names' }, { key: 'size', label: 'Bubble Size = PA' }] },
  { type: 'contact', label: 'Contact Profile', blurb: 'High / Low contact hitters', w: 17, h: 10, minPa: true, sort: 'Contact %', elements: [HEADER, { key: 'tags', label: 'High / Avg / Low Tags' }, FOOT] },
  { type: 'twostrike', label: '2-Strike Hitting', blurb: 'Who battles with 2 strikes', w: 17, h: 9, minPa: true, sort: '2K K%', elements: [HEADER, { key: 'heat', label: 'Heat Colors' }, FOOT], cols: ['k2pa', 'k2avg', 'k2k', 'k2foul', 'k2bip'] },
  { type: 'chase', label: 'Expands the Zone', blurb: 'Swings when behind, K swinging vs looking', w: 17, h: 9, minPa: true, sort: 'Swing Behind', elements: [HEADER, { key: 'heat', label: 'Heat Colors' }, FOOT], cols: ['swbehind', 'whbehind', 'ksw', 'klook'] },
  { type: 'hittercard', label: 'Hitter Card', blurb: 'Number, splits, spray, last 10, tags, notes', w: 34, h: 10, perPlayer: true, count: true, text: true, elements: [{ key: 'id', label: 'Number Box' }, { key: 'splits', label: 'Splits Table' }, { key: 'line', label: 'Stat Line' }, { key: 'last', label: 'Last PAs' }, { key: 'tags', label: 'Approach Tags' }, { key: 'spray', label: 'Spray Chart' }, { key: 'notes', label: 'Notes Box' }] },
  { type: 'text', label: 'Notes', blurb: 'Free text', w: 17, h: 5, text: true, elements: [HEADER] },
  {
    type: 'posrow',
    label: 'Positioning Row',
    blurb: 'One hitter: a row of sprays (all, 0-0, 2K, hits, outs, RISP, XBH) + bunts/steals',
    w: 44,
    h: 8,
    perPlayer: true,
    slot: true,
    dotPick: true,
    order: true,
    kinds: ['defense'],
    elements: [{ key: 'id', label: 'Name Box' }, { key: 'cards', label: 'Approach Scorecards' }, ...SCENARIOS.map((x) => ({ key: x.key, label: x.label })), { key: 'run', label: 'Bunts & Steals' }, { key: 'legend', label: 'Dot Legend', off: true }],
  },
  {
    type: 'posgrid',
    label: 'Positioning Summary',
    blurb: 'By position: pull / straight / oppo, deep or in, for each hitter',
    w: 44,
    h: 10,
    scenPick: true,
    sort: 'Lineup Order',
    kinds: ['defense'],
    elements: [HEADER, { key: 'num', label: 'Jersey & B/T' }, { key: 'color', label: 'Colors' }, { key: 'legend', label: 'Legend' }],
  },
  { type: 'playerbox', label: 'Player Box', blurb: 'Number, name, B/T, bunts & steals, scorecards, approach', w: 11, h: 8, perPlayer: true, slot: true, kinds: ['offense', 'defense'], elements: [{ key: 'cards', label: 'Approach Scorecards' }, { key: 'run', label: 'Bunts & Steals' }] },
  { type: 'legend', label: 'Spray Legend', blurb: 'One key for every spray on the page: results or GB/LD/FB', w: 44, h: 2, dotPick: true, kinds: ['offense', 'defense'], elements: [] },
  { type: 'scorecards', label: 'Approach Scorecards', blurb: '0-0 Swing %, K%, BB%, Contact % in color + approach summary', w: 12, h: 7, perPlayer: true, slot: true, kinds: ['offense', 'defense'], elements: [HEADER, { key: 'approach', label: 'Approach Summary' }] },
  {
    type: 'pocketcard',
    label: 'Pocket Card (3×5)',
    blurb: 'One fielder: his 0 spot, then Base / Hitter\'s Count / 2K spots for every hitter, in steps',
    w: 12,
    h: 20,
    posPick: true,
    text: true,
    kinds: ['defense'],
    elements: [{ key: 'zero', label: 'Your 0 Diagram' }, { key: 'spot', label: 'Spot Dots' }, { key: 'names', label: 'Last Names' }, { key: 'legend', label: 'Key' }],
  },
  { type: 'shortgame', label: 'Bunts & Steals', blurb: 'Bunt attempts, bunt hits, sacs, SB attempts and SB%', w: 22, h: 9, sort: 'Lineup Order', kinds: ['defense'], elements: [HEADER, { key: 'num', label: 'Jersey & B/T' }] },
]
/** Offensive and defensive charts work in both of those reports; Pitching keeps its own list. */
export const typesFor = (kind: 'offense' | 'defense' | 'pitching') =>
  CATALOG.filter((c) => (kind === 'pitching' ? c.kinds?.includes('pitching') || ['title', 'text'].includes(c.type) : !c.kinds || c.kinds.includes('offense') || c.kinds.includes('defense')))
export const catalogOf = (t: WType) => CATALOG.find((c) => c.type === t)!
export const hiddenOf = (w: Widget) => w.props.hide ?? catalogOf(w.type).elements.filter((e) => e.off).map((e) => e.key)
export const shows = (w: Widget, key: string) => !hiddenOf(w).includes(key)
export const colKeys = (w: Widget) => (w.props.cols?.length ? w.props.cols : catalogOf(w.type).cols ?? [])
export const colsOf = (w: Widget) => colKeys(w).map(metricOf).filter((m): m is Metric => !!m)
export const ACCENTS = ['#1746b8', '#0f172a', '#b91c1c', '#15803d', '#7c3aed', '#c2410c', '#0e7490', '#6b7280']
export const BGS = ['#ffffff', '#f8fafc', '#eff6ff', '#f0fdf4', '#fffbeb', '#fef2f2']

// ================================================================ shared bits
type Look = { accent: string; style: HeaderStyle }
function Head({ children, look }: { children: ReactNode; look: Look }) {
  if (look.style === 'none') return null
  if (look.style === 'bar')
    return (
      <div className="text-[1em] font-black uppercase tracking-wide text-white px-[0.4em] py-[0.1em] rounded-[0.25em] mb-[0.35em] truncate" style={{ background: look.accent }}>
        {children}
      </div>
    )
  return (
    <div className="text-[1em] font-black uppercase tracking-wide text-slate-900 border-b-2 pb-[0.15em] mb-[0.35em] truncate" style={{ borderColor: look.accent }}>
      {children}
    </div>
  )
}
const Empty = ({ msg = 'Pick a team and hitters.' }: { msg?: string }) => <div className="h-full flex items-center justify-center text-[0.9em] text-slate-400 text-center px-2">{msg}</div>
const short = (n: string) => {
  const p = n.split(' ')
  return p.length > 1 && !n.startsWith('#') ? `${p[0][0]}. ${p.slice(1).join(' ')}` : n
}
/** Re-order rows by name or jersey; 'default' keeps each chart's own order. */
const sortRows = (rows: HitterLine[], by: WProps['sort']) => {
  if (by === 'name') return [...rows].sort((a, b) => lastName(a.name).localeCompare(lastName(b.name)) || a.name.localeCompare(b.name))
  if (by === 'jersey') return [...rows].sort((a, b) => (Number(a.jersey) || 999) - (Number(b.jersey) || 999) || a.name.localeCompare(b.name))
  return rows
}
const lastName = (n: string) => (n.startsWith('#') ? `~${n}` : n.split(' ').slice(-1)[0])
const tag = (L: HitterLine) => [L.jersey ? `#${L.jersey}` : null, L.bats || L.throws ? `${L.bats ?? '–'}/${L.throws ?? '–'}` : null].filter(Boolean).join(' ')
/** Red = good for them, green = good for us. */
const heat = (t: number | null | undefined) => {
  if (t == null || !Number.isFinite(t)) return undefined
  const x = Math.max(0, Math.min(1, t))
  if (x >= 0.5) return `rgba(220,38,38,${((x - 0.5) * 2 * 0.55).toFixed(2)})`
  return `rgba(22,163,74,${((0.5 - x) * 2 * 0.45).toFixed(2)})`
}
const cellHeat = (m: Metric, L: HitterLine, on: boolean) => {
  if (!on || !m.danger) return undefined
  const v = m.get(L)
  return v == null ? undefined : heat(m.danger(v))
}

const TONE: Record<string, string> = { hit: 'bg-red-600 text-white', onbase: 'bg-amber-400 text-amber-950', k: 'bg-emerald-600 text-white', out: 'bg-slate-200 text-slate-700' }
/** Result chip; a strikeout looking shows a backwards K. */
function Chip({ r, kl }: { r: string | null; kl?: boolean }) {
  return (
    <span className={`inline-flex items-center justify-center min-w-[2.3em] px-[0.25em] py-[0.05em] rounded-[0.3em] text-[0.8em] font-extrabold ${TONE[resultTone(r)]}`} title={kl ? 'Strikeout looking' : undefined}>
      {kl ? <span className="inline-block -scale-x-100">K</span> : RESULT_SHORT[r || ''] || r || '?'}
    </span>
  )
}
function FormTag({ L }: { L: HitterLine }) {
  const f = form(L)
  if (f.tag === 'hot') return <span className="text-[0.8em] font-black text-red-600">🔥 HOT</span>
  if (f.tag === 'cold') return <span className="text-[0.8em] font-black text-sky-600">🧊 COLD</span>
  return null
}
const hexRgb = (h: string) => {
  const m = h.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)).join(',')
}

// ================================================================ spray (643-style wedges + dots by GB/LD/FB)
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
const rand = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

export const RESULT_COLOR: Record<string, string> = {
  Single: '#e11d48', Double: '#eab308', Triple: '#06b6d4', 'Home Run': '#16a34a', 'Ground Out': '#92400e', 'Fly Out': '#2563eb', 'Line Out': '#0d9488', 'Pop Out': '#c026d3',
  'Infield Fly': '#c026d3', 'Reached on Error': '#6d28d9', "Fielder's Choice": '#f9a8d4', 'Double Play': '#34d399', 'Sacrifice Bunt': '#9ca3af', 'Sacrifice Fly': '#9ca3af', 'Batter Out': '#92400e',
}
export const RESULT_LEGEND: [string, string][] = [['1B', 'Single'], ['2B', 'Double'], ['3B', 'Triple'], ['HR', 'Home Run'], ['GO', 'Ground Out'], ['FO', 'Fly Out'], ['LO', 'Line Out'], ['PO', 'Pop Out'], ['E', 'Reached on Error'], ['FC', "Fielder's Choice"], ['DP', 'Double Play'], ['SAC', 'Sacrifice Bunt']]

export function SprayChart({ L, compact = false, opts = {} }: { L: SprayData; compact?: boolean; opts?: { wedges?: boolean; pcts?: boolean; dots?: boolean; legend?: boolean; bip?: boolean; byResult?: boolean } }) {
  const o = { wedges: true, pcts: true, dots: true, legend: !compact, bip: !compact, byResult: false, ...opts }
  const total = L.bip || 0
  const share = (f: string) => (total ? (L.fields[f]?.n || 0) / total : 0)
  const pShare = share('P') + share('C')
  return (
    <svg viewBox="0 0 300 250" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      <g stroke="#5F5E5A" strokeWidth="1">
        {Object.entries(ZONES).map(([f, z]) => (
          <path key={f} d={wedge(z.a1, z.a2, z.r1, z.r2)} fill={o.wedges ? shade(share(f)) : '#f8fafc'} />
        ))}
        <circle cx={CX} cy={CY - 14} r="16" fill={o.wedges ? shade(pShare) : '#f8fafc'} />
      </g>
      {o.dots &&
        Object.entries(ZONES).flatMap(([f, z]) => {
          const out: ReactNode[] = []
          let i = 0
          const dot = (key: string, color: string) => {
            const seed = f.charCodeAt(0) * 31 + i * 7 + (f.charCodeAt(1) || 0)
            const a = z.a1 + 3 + rand(seed) * (z.a2 - z.a1 - 6)
            const r = z.r1 + 10 + rand(seed + 1) * (z.r2 - z.r1 - 20)
            const [x, y] = pt(a, r)
            i++
            out.push(<circle key={key} cx={x} cy={y} r={compact ? 4.5 : 5} fill={color} stroke="#fff" strokeWidth="1.2" />)
          }
          if (o.byResult && L.fields[f]?.res) L.fields[f].res!.forEach((r, k) => dot(`${f}r${k}`, RESULT_COLOR[r] || '#64748b'))
          else
            for (const t of TRAJ) {
              const n = L.fields[f]?.traj[t] || 0
              for (let k = 0; k < n; k++) dot(`${f}${t}${k}`, TRAJ_COLOR[t])
            }
          return out
        })}
      {o.pcts && (
        <g fontWeight="800" textAnchor="middle" fontSize={compact ? 15 : 14}>
          {Object.entries(ZONES).map(([f, z]) => {
            const [x, y] = pt((z.a1 + z.a2) / 2, z.r1 < 50 ? 80 : 168)
            const s = share(f)
            return (
              <text key={f} x={x} y={y + 5} fill={o.wedges ? ink(s) : '#0f172a'} stroke={o.wedges && s > 0.2 ? 'none' : '#fff'} strokeWidth="3" paintOrder="stroke">
                {Math.round(s * 100)}%
              </text>
            )
          })}
          <text x={CX} y={CY - 9} fontSize="12" fill={o.wedges ? ink(pShare) : '#0f172a'}>{Math.round(pShare * 100)}%</text>
        </g>
      )}
      {o.legend && !o.byResult && (
        <g fontSize="12" fontWeight="700">
          {TRAJ.map((t, i) => (
            <g key={t} transform={`translate(${4} ${14 + i * 15})`}>
              <circle cx="5" cy="-4" r="4.5" fill={TRAJ_COLOR[t]} />
              <text x="13" y="0" fill="#334155">{t} {L.traj[t] || 0}</text>
            </g>
          ))}
        </g>
      )}
      {o.bip && <text x="296" y="16" textAnchor="end" fontSize="12" fontWeight="700" fill="#64748b">{total} BIP</text>}
    </svg>
  )
}

// ================================================================ count grid
function SwingMap({ L, metric, showN, summary, accent }: { L: HitterLine; metric: 'swing' | 'whiff'; showN: boolean; summary: boolean; accent: string }) {
  const rgb = hexRgb(accent)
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
              const c = L.counts[`${b}-${s}`]
              const v = !c || !c.n ? null : metric === 'swing' ? c.swings / c.n : c.swings ? c.whiffs / c.swings : null
              const dark = v != null && v > 0.5
              return (
                <div key={s} className="rounded-[0.25em] flex flex-col items-center justify-center border border-slate-200" style={{ background: v == null ? '#f8fafc' : `rgba(${rgb},${(0.1 + v * 0.75).toFixed(2)})` }}>
                  <span className={`text-[1em] font-black tabular-nums ${dark ? 'text-white' : 'text-slate-900'}`}>{v == null ? '–' : `${Math.round(v * 100)}%`}</span>
                  {showN && <span className={`text-[0.65em] font-bold ${dark ? 'text-white/80' : 'text-slate-400'}`}>{metric === 'swing' ? `${c?.n || 0}p` : `${c?.swings || 0} sw`}</span>}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {summary && <div className="text-[0.75em] font-bold text-slate-500 mt-[0.3em] text-center">1st pitch swing {pct(L.firstPitchSwing)} · swing {pct(L.swingPct)} · whiff {pct(L.whiffPct)} · {L.pPerPa?.toFixed(1) ?? '–'} P/PA</div>}
    </div>
  )
}

// ================================================================ quadrant K% vs BB%
function KBB({ ls, o, accent }: { ls: HitterLine[]; o: { zones: boolean; zlabels: boolean; names: boolean; size: boolean }; accent: string }) {
  const W = 300
  const H = 230
  const pad = { l: 30, r: 8, t: 8, b: 24 }
  const xMax = Math.max(0.4, ...ls.map((l) => (l.kPct ?? 0) + 0.04))
  const yMax = Math.max(0.25, ...ls.map((l) => (l.bbPct ?? 0) + 0.03))
  const x = (v: number) => pad.l + (v / xMax) * (W - pad.l - pad.r)
  const y = (v: number) => H - pad.b - (v / yMax) * (H - pad.t - pad.b)
  const placed: { x: number; y: number }[] = []
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      {o.zones && (
        <>
          <rect x={x(0)} y={y(yMax)} width={x(0.2) - x(0)} height={y(0.1) - y(yMax)} fill="#dcfce7" />
          <rect x={x(0.2)} y={y(yMax)} width={x(xMax) - x(0.2)} height={y(0.1) - y(yMax)} fill="#fef9c3" />
          <rect x={x(0)} y={y(0.1)} width={x(0.2) - x(0)} height={y(0) - y(0.1)} fill="#fef9c3" />
          <rect x={x(0.2)} y={y(0.1)} width={x(xMax) - x(0.2)} height={y(0) - y(0.1)} fill="#fee2e2" />
        </>
      )}
      {o.zlabels && (
        <g fontSize="9" fontWeight="800" fill="#475569">
          <text x={x(0) + 3} y={y(yMax) + 11}>SELECTIVE</text>
          <text x={x(xMax) - 3} y={y(yMax) + 11} textAnchor="end">DEEP COUNTS, WHIFF</text>
          <text x={x(0) + 3} y={y(0) - 4}>SWINGS EARLY</text>
          <text x={x(xMax) - 3} y={y(0) - 4} textAnchor="end">FREE SWINGER</text>
        </g>
      )}
      <g stroke="#cbd5e1">
        <line x1={x(0)} x2={x(0)} y1={y(0)} y2={y(yMax)} />
        <line x1={x(0)} x2={x(xMax)} y1={y(0)} y2={y(0)} />
        <line x1={x(0.2)} x2={x(0.2)} y1={y(0)} y2={y(yMax)} strokeDasharray="3 3" />
        <line x1={x(0)} x2={x(xMax)} y1={y(0.1)} y2={y(0.1)} strokeDasharray="3 3" />
      </g>
      <g fontSize="9" fill="#64748b" fontWeight="700">
        {[0, 0.1, 0.2, 0.3, 0.4].filter((v) => v <= xMax).map((v) => (
          <text key={v} x={x(v)} y={H - 10} textAnchor="middle">{Math.round(v * 100)}%</text>
        ))}
        {[0, 0.1, 0.2].filter((v) => v <= yMax).map((v) => (
          <text key={v} x={pad.l - 4} y={y(v) + 3} textAnchor="end">{Math.round(v * 100)}%</text>
        ))}
        <text x={(W + pad.l) / 2} y={H - 1} textAnchor="middle">K%</text>
      </g>
      {ls.map((l) => {
        const cx = x(l.kPct ?? 0)
        const cy = y(l.bbPct ?? 0)
        let ly = cy - 6
        while (placed.some((q) => Math.abs(q.x - cx) < 40 && Math.abs(q.y - ly) < 10)) ly += 10
        placed.push({ x: cx, y: ly })
        return (
          <g key={l.name}>
            <circle cx={cx} cy={cy} r={o.size ? Math.max(4, Math.min(11, 2 + Math.sqrt(l.pa) * 1.3)) : 5} fill={accent} fillOpacity="0.8" stroke="#fff" strokeWidth="1.5" />
            {o.names && <text x={cx + 7} y={ly} fontSize="9" fontWeight="800" fill="#0f172a" stroke="#fff" strokeWidth="2.5" paintOrder="stroke">{l.name.startsWith('#') ? l.name.split(' ')[0] : l.name.split(' ').slice(-1)[0]}</text>}
          </g>
        )
      })}
    </svg>
  )
}

// ================================================================ table helper
function StatTable({ rows, cols, heatOn, num, order, orderOf, form: showForm, approachCol, accent }: { rows: HitterLine[]; cols: Metric[]; heatOn: boolean; num: boolean; order?: boolean; orderOf?: (L: HitterLine) => number; form?: boolean; approachCol?: boolean; accent: string }) {
  return (
    <table className="w-full text-[0.82em] tabular-nums">
      <thead>
        <tr className="text-[0.85em] uppercase text-right" style={{ color: accent }}>
          {order && <th className="text-left font-extrabold">#</th>}
          <th className="text-left font-extrabold">Hitter</th>
          {cols.map((m) => (
            <th key={m.key} className="font-extrabold px-[0.3em] whitespace-nowrap">{m.label}</th>
          ))}
          {approachCol && <th className="text-left font-extrabold pl-[0.4em]">Approach</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((L, i) => (
          <tr key={L.name} className="border-t border-slate-200 text-right">
            {order && <td className="text-left font-black text-slate-500">{orderOf ? orderOf(L) : i + 1}</td>}
            <td className="text-left font-extrabold text-slate-900 whitespace-nowrap">
              {order ? L.name : short(L.name)} {num && <span className="text-slate-400 font-bold">{tag(L)}</span>} {showForm && <FormTag L={L} />}
            </td>
            {cols.map((m) => (
              <td key={m.key} className="px-[0.3em]" style={{ background: cellHeat(m, L, heatOn) }}>
                {m.fmt(m.get(L))}
              </td>
            ))}
            {approachCol && <td className="text-left pl-[0.4em] text-[0.9em] text-slate-600 truncate max-w-0 w-[30%]">{approach(L).slice(0, 3).join(', ')}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ================================================================ approach scorecards
/** Red = high, green = low (K%, BB%, Contact). 0-0 swing is style: amber = jumps early, blue = takes. */
const CARDS: { key: string; label: string; get: (L: HitterLine) => number | null; color: (v: number) => string }[] = [
  { key: 'fpsw', label: '0-0 Swing', get: (L) => L.firstPitchSwing, color: (v) => (v >= 0.4 ? '#fcd34d' : v <= 0.15 ? '#bfdbfe' : '#f1f5f9') },
  { key: 'kpct', label: 'K%', get: (L) => L.kPct, color: (v) => heat(lin(0.08, 0.4)(v)) || '#f1f5f9' },
  { key: 'bbpct', label: 'BB%', get: (L) => L.bbPct, color: (v) => heat(lin(0, 0.2)(v)) || '#f1f5f9' },
  { key: 'contact', label: 'Contact', get: (L) => L.contactPct, color: (v) => heat(lin(0.6, 0.92)(v)) || '#f1f5f9' },
]
/** One-line read for the coach, from the same numbers. */
export function approachSummary(L: HitterLine): string {
  if (L.pa < 4) return 'Small sample.'
  const parts: string[] = []
  const fp = L.firstPitchSwing
  if (fp != null) parts.push(fp >= 0.4 ? 'Ambushes first pitch: start him off-speed or off the plate' : fp <= 0.15 ? 'Takes first pitch: steal strike one' : 'Picks his spots early')
  const c = contactTag(L)
  if (c === 'High') parts.push('puts the ball in play, pitch to contact with location')
  else if (c === 'Low') parts.push('swing-and-miss, expand with 2 strikes')
  if (L.kPct != null && L.kPct >= 0.28) parts.push('strikes out a lot')
  if (L.bbPct != null && L.bbPct >= 0.14) parts.push('will take a walk, don’t nibble')
  if (L.k >= 3 && L.kLooking / L.k >= 0.5) parts.push('freezes on strike three')
  if (L.twoK.pa >= 4 && L.twoK.k / L.twoK.pa <= 0.25) parts.push('tough with 2 strikes')
  const s = parts.join('; ')
  return s ? s[0].toUpperCase() + s.slice(1) + '.' : 'No clear pattern yet.'
}
function Scorecards({ L, accent, summary, compact = false }: { L: HitterLine; accent: string; summary: boolean; compact?: boolean }) {
  return (
    <div className="h-full flex flex-col gap-[0.25em] min-w-0">
      <div className={`grid gap-[0.2em] ${compact ? 'grid-cols-2' : 'grid-cols-4'}`}>
        {CARDS.map((c) => {
          const v = c.get(L)
          return (
            <div key={c.key} className="rounded-[0.3em] flex flex-col items-center justify-center py-[0.15em] border border-slate-200" style={{ background: v == null ? '#f8fafc' : c.color(v) }}>
              <div className="text-[0.6em] font-extrabold uppercase text-slate-600 leading-none">{c.label}</div>
              <div className="text-[1.05em] font-black text-slate-900 tabular-nums leading-tight">{pct(v)}</div>
            </div>
          )
        })}
      </div>
      {summary && (
        <div className="text-[0.68em] leading-snug text-slate-700">
          <span className="font-black uppercase" style={{ color: accent }}>Approach: </span>
          {approachSummary(L)}
        </div>
      )}
    </div>
  )
}

function PlayerBox({ L, accent, cards, run }: { L: HitterLine; accent: string; cards: boolean; run: boolean }) {
  return (
    <div className="h-full w-full rounded-[0.4em] border border-slate-300 flex flex-col items-center justify-center text-center p-[0.3em] gap-[0.15em] overflow-hidden">
      <div className="flex items-baseline gap-[0.3em] justify-center">
        <span className={`${cards ? 'text-[1.5em]' : 'text-[2em]'} font-black leading-none`} style={{ color: accent }}>{L.jersey ? `#${L.jersey}` : '–'}</span>
        {cards && <span className="text-[0.95em] font-black text-slate-900 leading-tight truncate">{L.name}</span>}
      </div>
      {!cards && <div className="text-[0.95em] font-black text-slate-900 leading-tight">{L.name}</div>}
      <div className="text-[0.72em] font-bold text-slate-500">B/T: {L.bats ?? '–'}/{L.throws ?? '–'} · {L.pa} PA</div>
      {run && (
        <div className="text-[0.66em] font-bold text-slate-600 leading-snug">
          Bunts {L.bunts.att} · Hits {L.bunts.hits} · Sac {L.bunts.sac} · SB {L.sb}/{L.sb + L.cs}
          {L.sb + L.cs ? ` · ${Math.round((100 * L.sb) / (L.sb + L.cs))}%` : ''}
        </div>
      )}
      {cards && (
        <div className="w-full text-left">
          <Scorecards L={L} accent={accent} summary compact />
        </div>
      )}
    </div>
  )
}

// ================================================================ per-widget renderer
export function WidgetBody({ w, ctx }: { w: Widget; ctx: WidgetCtx }) {
  const p = w.props
  const on = (k: string) => shows(w, k)
  const look: Look = { accent: p.accent || '#1746b8', style: on('header') ? p.headerStyle || 'line' : 'none' }
  const sel = ctx.selected.map((n) => ctx.lines.get(n)).filter((x): x is HitterLine => !!x)
  const pick = p.player || (p.slot ? ctx.rowOrder[p.slot - 1] : '')
  const one = pick ? ctx.lines.get(pick) ?? null : ctx.team
  const minPa = p.minPa ?? 3
  const many = sel.filter((l) => l.pa >= minPa)
  const title = p.title
  const Foot = ({ children }: { children: ReactNode }) => (on('foot') ? <div className="mt-auto text-[0.7em] text-slate-400 pt-[0.2em]">{children}</div> : null)
  switch (w.type) {
    case 'title':
      return (
        <div className="h-full flex items-center gap-[0.5em] border-b-[0.25em]" style={{ borderColor: look.accent, justifyContent: p.align === 'center' ? 'center' : undefined, textAlign: p.align === 'center' ? 'center' : undefined }}>
          {on('logo') && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/icons/logo-512.png?v=2" alt="" className="h-[80%] aspect-square rounded-[0.3em]" />
          )}
          <div className="min-w-0">
            <div className="text-[1.9em] leading-none font-black tracking-tight truncate" style={{ color: p.accent && p.accent !== '#1746b8' ? p.accent : '#0f172a' }}>{title || 'Scouting Report'}</div>
            {on('sub') && <div className="text-[0.95em] font-bold text-slate-500 truncate">{ctx.teamName} · {ctx.gamesLabel}</div>}
          </div>
        </div>
      )
    case 'kpis': {
      const t = ctx.team
      if (!t) return <Empty />
      const cols = colsOf(w)
      return (
        <div className="h-full flex flex-col">
          {title && <Head look={look}>{title}</Head>}
          <div className="grid gap-[0.3em] flex-1" style={{ gridTemplateColumns: `repeat(${Math.max(1, cols.length)}, minmax(0, 1fr))` }}>
            {cols.map((m) => (
              <div key={m.key} className="rounded-[0.3em] bg-slate-100 flex flex-col items-center justify-center min-w-0">
                <div className="text-[0.7em] font-extrabold uppercase truncate" style={{ color: look.accent }}>{m.label}</div>
                <div className="text-[1.25em] font-black text-slate-900 tabular-nums">{m.fmt(m.get(t))}</div>
              </div>
            ))}
          </div>
        </div>
      )
    }
    case 'lineup':
      if (!sel.length) return <Empty />
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head look={look}>{title || 'Expected Lineup · vs Grant'}</Head>
          <StatTable rows={sortRows(sel, p.sort)} cols={colsOf(w)} heatOn={on('heat')} num={on('num')} order={on('order')} orderOf={(L) => sel.indexOf(L) + 1} form={on('form')} approachCol={on('approach')} accent={look.accent} />
          <Foot>Red = dangerous for us, green = attackable. From plate appearances vs Grant.</Foot>
        </div>
      )
    case 'table':
      if (!many.length) return <Empty />
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head look={look}>{title || 'Stats'}</Head>
          <StatTable rows={sortRows(many, p.sort)} cols={colsOf(w)} heatOn={on('heat')} num={on('num')} accent={look.accent} />
        </div>
      )
    case 'spray': {
      if (!one) return <Empty />
      const sc = SCENARIOS.find((x) => x.key === p.scenario)
      const data: SprayData = sc && sc.key !== 'all' ? sprayOf(one.last.filter((q) => inScenario(q, sc.key))) : one
      return (
        <div className="h-full flex flex-col">
          <Head look={look}>{title || `${pick ? short(one.name) : 'Team'} ${sc && sc.key !== 'all' ? `· ${sc.label}` : 'Spray'}`}</Head>
          <div className="flex-1 min-h-0">{data.bip ? <SprayChart L={data} opts={{ wedges: on('wedges'), pcts: on('pcts'), dots: on('dots'), legend: on('legend'), bip: on('bip'), byResult: p.dots === 'result' }} /> : <Empty msg="No balls in play yet." />}</div>
        </div>
      )
    }
    case 'swingmap':
      if (!one) return <Empty />
      return (
        <div className="h-full flex flex-col">
          <Head look={look}>{title || `${p.player ? short(one.name) : 'Team'} ${p.metric === 'whiff' ? 'Whiff' : 'Swing'} by Count`}</Head>
          <div className="flex-1 min-h-0">
            <SwingMap L={one} metric={p.metric || 'swing'} showN={on('n')} summary={on('summary')} accent={look.accent} />
          </div>
        </div>
      )
    case 'last10': {
      if (!sel.length) return <Empty />
      const n = p.count || 10
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head look={look}>{title || `Last ${n} Plate Appearances`}</Head>
          <div className="space-y-[0.25em]">
            {sortRows(sel, p.sort).map((L) => (
              <div key={L.name} className="flex items-center gap-[0.4em]">
                <div className="w-[9em] shrink-0 text-[0.85em] font-extrabold text-slate-900 truncate">{short(L.name)}</div>
                <div className="flex gap-[0.15em] flex-1 min-w-0 flex-wrap">{L.last.slice(0, n).map((x) => <Chip key={`${x.game_id}${x.pa_number}`} r={x.pa_result} kl={x.kl} />)}</div>
                {on('form') && <div className="w-[4.5em] text-right shrink-0"><FormTag L={L} /></div>}
              </div>
            ))}
          </div>
          <Foot>Newest first. Red = hit, amber = on base, green = K, gray = out.</Foot>
        </div>
      )
    }
    case 'kbb':
      return (
        <div className="h-full flex flex-col">
          <Head look={look}>{title || 'Strikeouts vs Walks'}</Head>
          <div className="flex-1 min-h-0">{many.length ? <KBB ls={many} o={{ zones: on('zones'), zlabels: on('zlabels'), names: on('names'), size: on('size') }} accent={look.accent} /> : <Empty />}</div>
        </div>
      )
    case 'contact': {
      const ls = sortRows([...many].filter((l) => l.contactPct != null).sort((a, b) => (b.contactPct ?? 0) - (a.contactPct ?? 0)), p.sort)
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head look={look}>{title || 'Contact Profile'}</Head>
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
                    {on('tags') && <div className={`w-[3.2em] text-[0.85em] font-black ${t === 'High' ? 'text-red-600' : t === 'Low' ? 'text-emerald-600' : 'text-slate-400'}`}>{t ?? ''}</div>}
                  </div>
                )
              })}
            </div>
          )}
          <Foot>Contact = fouls + balls in play per swing. High 82%+, Low under 70%.</Foot>
        </div>
      )
    }
    case 'twostrike': {
      const ls = sortRows([...many].filter((l) => l.twoK.pa > 0).sort((a, b) => b.twoK.k / b.twoK.pa - a.twoK.k / a.twoK.pa), p.sort)
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head look={look}>{title || '2-Strike Hitting'}</Head>
          {ls.length ? <StatTable rows={ls} cols={colsOf(w)} heatOn={on('heat')} num={false} accent={look.accent} /> : <Empty />}
          <Foot>PAs that reached 2 strikes. Green = easy 2K out, red = battles.</Foot>
        </div>
      )
    }
    case 'chase': {
      const ls = sortRows([...many].filter((l) => l.ahead.pitches >= 3).sort((a, b) => b.ahead.swings / b.ahead.pitches - a.ahead.swings / a.ahead.pitches), p.sort)
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head look={look}>{title || 'Expands the Zone'}</Head>
          {ls.length ? <StatTable rows={ls} cols={colsOf(w)} heatOn={on('heat')} num={false} accent={look.accent} /> : <Empty />}
          <Foot>“Behind” = pitcher ahead in the count. GameChanger has no pitch locations, so this stands in for chase.</Foot>
        </div>
      )
    }
    case 'hittercard': {
      const L = pick ? ctx.lines.get(pick) : sel[0]
      if (!L) return <Empty msg="Pick a hitter for this card." />
      const n = p.count || 10
      const splits: [string, number, number | null, number | null][] = [
        ['Overall', L.pa, L.avg, L.kPct],
        ['2 Strikes', L.twoK.pa, L.twoK.ab ? L.twoK.h / L.twoK.ab : null, L.twoK.pa ? L.twoK.k / L.twoK.pa : null],
        ['RISP', L.risp.pa, L.risp.ab ? L.risp.h / L.risp.ab : null, null],
      ]
      const mid = on('splits') || on('line') || on('last') || on('tags')
      const parts = [on('id') && '22%', mid && '34%', on('spray') && '22%', on('notes') && '1fr'].filter(Boolean) as string[]
      return (
        <div className="h-full grid gap-[0.5em] overflow-hidden" style={{ gridTemplateColumns: parts.join(' ') || '1fr' }}>
          {on('id') && (
            <div className="rounded-[0.4em] border border-slate-300 flex flex-col items-center justify-center text-center p-[0.3em]">
              <div className="text-[2.2em] font-black leading-none" style={{ color: look.accent }}>{L.jersey ? `#${L.jersey}` : '–'}</div>
              <div className="text-[1em] font-black text-slate-900 leading-tight">{L.name}</div>
              <div className="text-[0.8em] font-bold text-slate-500">B/T: {L.bats ?? '–'}/{L.throws ?? '–'}</div>
              <div className="mt-[0.2em]"><FormTag L={L} /></div>
            </div>
          )}
          {mid && (
            <div className="flex flex-col min-w-0">
              {on('splits') && (
                <table className="w-full text-[0.8em] tabular-nums">
                  <thead>
                    <tr className="text-[0.85em] uppercase text-right text-white" style={{ background: look.accent }}>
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
              )}
              {on('line') && <div className="text-[0.75em] font-bold text-slate-600 mt-[0.3em]">BB% {pct(L.bbPct)} · GB% {pct(L.gbPct)} · Contact {pct(L.contactPct)} · 1st Sw {pct(L.firstPitchSwing)}</div>}
              {on('last') && <div className="flex flex-wrap gap-[0.15em] mt-[0.3em]">{L.last.slice(0, n).map((x) => <Chip key={`${x.game_id}${x.pa_number}`} r={x.pa_result} kl={x.kl} />)}</div>}
              {on('tags') && (
                <div className="flex flex-wrap gap-[0.2em] mt-[0.3em]">
                  {approach(L).map((t) => (
                    <span key={t} className="text-[0.7em] font-extrabold px-[0.35em] py-[0.05em] rounded-full bg-slate-50 border border-slate-200" style={{ color: look.accent }}>{t}</span>
                  ))}
                </div>
              )}
            </div>
          )}
          {on('spray') && <div className="min-h-0">{L.bip ? <SprayChart L={L} compact /> : <Empty msg="No balls in play." />}</div>}
          {on('notes') && <div className="rounded-[0.4em] border border-slate-300 p-[0.4em] text-[0.85em] text-slate-700 whitespace-pre-wrap overflow-hidden">{p.text || <span className="text-slate-300">Notes…</span>}</div>}
        </div>
      )
    }
    case 'posrow': {
      const name = pick || ''
      const L = name ? ctx.lines.get(name) : undefined
      if (!L) return <Empty msg={p.slot ? `Lineup spot ${p.slot}: pick hitters` : 'Pick a hitter for this row.'} />
      const order = p.scen?.length ? [...p.scen, ...SCENARIOS.map((x) => x.key).filter((k) => !p.scen!.includes(k))] : SCENARIOS.map((x) => x.key)
      const scen = order.map((k) => SCENARIOS.find((x) => x.key === k)!).filter((x) => x && on(x.key))
      const byResult = (p.dots || 'result') === 'result'
      return (
        <div className="h-full flex gap-[0.4em] overflow-hidden">
          {on('id') && (
            <div className={`${on('cards') ? 'w-[13em]' : 'w-[8.5em]'} shrink-0 rounded-[0.4em] border border-slate-300 flex flex-col items-center justify-center text-center p-[0.3em] gap-[0.15em] overflow-hidden`}>
              <div className="flex items-baseline gap-[0.3em] justify-center">
                <span className={`${on('cards') ? 'text-[1.5em]' : 'text-[2em]'} font-black leading-none`} style={{ color: look.accent }}>{L.jersey ? `#${L.jersey}` : '–'}</span>
                {on('cards') && <span className="text-[0.95em] font-black text-slate-900 leading-tight truncate">{L.name}</span>}
              </div>
              {!on('cards') && <div className="text-[0.95em] font-black text-slate-900 leading-tight">{L.name}</div>}
              <div className="text-[0.72em] font-bold text-slate-500">B/T: {L.bats ?? '–'}/{L.throws ?? '–'} · {L.pa} PA</div>
              {on('run') && (
                <div className="text-[0.66em] font-bold text-slate-600 leading-snug">
                  Bunts {L.bunts.att} · Hits {L.bunts.hits} · Sac {L.bunts.sac} · SB {L.sb}/{L.sb + L.cs}
                  {L.sb + L.cs ? ` · ${Math.round((100 * L.sb) / (L.sb + L.cs))}%` : ''}
                </div>
              )}
              {on('cards') && (
                <div className="w-full text-left">
                  <Scorecards L={L} accent={look.accent} summary compact />
                </div>
              )}
              {on('legend') && byResult && (
                <div className="flex flex-wrap justify-center gap-x-[0.3em] mt-[0.3em]">
                  {RESULT_LEGEND.slice(0, 8).map(([k, r]) => (
                    <span key={k} className="text-[0.55em] font-bold text-slate-500 flex items-center gap-[0.15em]">
                      <span className="w-[0.6em] h-[0.6em] rounded-full inline-block" style={{ background: RESULT_COLOR[r] }} />
                      {k}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex-1 grid gap-[0.3em] min-w-0" style={{ gridTemplateColumns: `repeat(${Math.max(1, scen.length)}, minmax(0, 1fr))` }}>
            {scen.map((x) => {
              const d = sprayOf(L.last.filter((q) => inScenario(q, x.key as ScenarioKey)))
              return (
                <div key={x.key} className="flex flex-col min-w-0 min-h-0">
                  <div className="flex items-center gap-[0.3em]">
                    <span className="text-[0.65em] font-black uppercase text-white px-[0.4em] py-[0.05em] rounded-[0.25em] truncate" style={{ background: '#334155' }}>{x.label}</span>
                    <span className="ml-auto text-[0.65em] font-bold text-slate-400">{d.bip}</span>
                  </div>
                  <div className="flex-1 min-h-0">{d.bip ? <SprayChart L={d} compact opts={{ byResult }} /> : <div className="h-full flex items-center justify-center text-[0.7em] text-slate-300">None</div>}</div>
                </div>
              )
            })}
          </div>
        </div>
      )
    }
    case 'posgrid': {
      if (!sel.length) return <Empty />
      const rows = sortRows(sel, p.sort)
      const scen = (p.scen?.length ? p.scen : ['all', 'k2']).map((k) => SCENARIOS.find((x) => x.key === k)!).filter(Boolean)
      const POS = ['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']
      const TONE_BG: Record<string, string> = { pull: '#bfdbfe', oppo: '#fde68a', str: '#f1f5f9', none: '#ffffff' }
      const calls = new Map(rows.map((L) => [L.name, scen.map((x) => positionCalls(L.last.filter((q) => inScenario(q, x.key as ScenarioKey)), L.bats))]))
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head look={look}>{title || 'Defensive Positioning'}</Head>
          <table className="w-full text-[0.78em] tabular-nums border-collapse">
            <thead>
              <tr>
                <th className="text-left font-extrabold px-[0.3em]" rowSpan={2} style={{ color: look.accent }}>Hitter</th>
                {POS.map((pos) => (
                  <th key={pos} colSpan={scen.length} className="font-black text-white border border-white" style={{ background: look.accent }}>{pos}</th>
                ))}
              </tr>
              <tr>
                {POS.flatMap((pos) => scen.map((x) => <th key={pos + x.key} className="font-extrabold text-[0.85em] text-slate-500 border border-slate-200 px-[0.2em]">{x.short}</th>))}
              </tr>
            </thead>
            <tbody>
              {rows.map((L) => (
                <tr key={L.name}>
                  <td className="text-left font-extrabold whitespace-nowrap px-[0.3em] border border-slate-200">
                    {short(L.name)} {on('num') && <span className="text-slate-400 font-bold">{tag(L)}</span>}
                  </td>
                  {POS.flatMap((pos) =>
                    scen.map((x, si) => {
                      const c = calls.get(L.name)![si][pos]
                      return (
                        <td key={pos + x.key} className="text-center font-extrabold border border-slate-200 px-[0.15em] whitespace-nowrap" style={{ background: on('color') ? TONE_BG[c.tone] : undefined }}>
                          {c.code}
                        </td>
                      )
                    })
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {on('legend') && (
            <div className="mt-auto pt-[0.3em] text-[0.68em] text-slate-500 leading-snug">
              PULL / STR / OPPO = shade that way (blue pull, amber oppo). OF + = play deep (extra-base hits), − = play in (bloops). IN = corners in (2+ bunts). – = fewer than 3 balls. Set Bats in Data → Rosters for pull/oppo; otherwise it shows the side.
            </div>
          )}
        </div>
      )
    }
    case 'playerbox': {
      const L = pick ? ctx.lines.get(pick) : undefined
      if (!L) return <Empty msg={p.slot ? `Lineup spot ${p.slot}: pick hitters` : 'Pick a hitter.'} />
      return <PlayerBox L={L} accent={look.accent} cards={on('cards')} run={on('run')} />
    }
    case 'legend': {
      const items: [string, string][] = (p.dots || 'result') === 'result' ? RESULT_LEGEND.map(([k, r]) => [k, RESULT_COLOR[r]]) : TRAJ.map((t) => [t, TRAJ_COLOR[t]])
      return (
        <div className="h-full flex items-center gap-[0.8em] flex-wrap" style={{ justifyContent: p.align === 'center' ? 'center' : undefined }}>
          <span className="text-[0.8em] font-black uppercase" style={{ color: look.accent }}>{title || 'Spray Key'}</span>
          {items.map(([k, c]) => (
            <span key={k} className="flex items-center gap-[0.25em] text-[0.8em] font-bold text-slate-700">
              <span className="w-[0.8em] h-[0.8em] rounded-full inline-block border border-white" style={{ background: c }} />
              {k}
            </span>
          ))}
          <span className="flex items-center gap-[0.3em] text-[0.75em] font-bold text-slate-500 ml-auto">
            {[['#ffffff', '0–10%'], ['#C0DD97', '11–20%'], ['#639922', '21–30%'], ['#27500A', '31%+']].map(([c, l]) => (
              <span key={l} className="flex items-center gap-[0.2em]">
                <span className="w-[0.9em] h-[0.9em] inline-block border border-slate-400" style={{ background: c }} />
                {l}
              </span>
            ))}
          </span>
        </div>
      )
    }
    case 'scorecards': {
      if (!one || (!pick && !ctx.team)) return <Empty />
      return (
        <div className="h-full flex flex-col">
          <Head look={look}>{title || `${pick ? short(one.name) : 'Team'} Approach`}</Head>
          <div className="flex-1 min-h-0">
            <Scorecards L={one} accent={look.accent} summary={on('approach')} />
          </div>
        </div>
      )
    }
    case 'shortgame': {
      if (!sel.length) return <Empty />
      const rows = sortRows(sel, p.sort)
      return (
        <div className="h-full flex flex-col overflow-hidden">
          <Head look={look}>{title || 'Bunts & Steals'}</Head>
          <table className="w-full text-[0.82em] tabular-nums">
            <thead>
              <tr className="text-[0.85em] uppercase text-right" style={{ color: look.accent }}>
                <th className="text-left font-extrabold">Hitter</th>
                {['Bunt Att', 'Bunt Hits', 'Sac', 'SB Att', 'SB', 'SB%'].map((x) => (
                  <th key={x} className="font-extrabold px-[0.3em] whitespace-nowrap">{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((L) => {
                const att = L.sb + L.cs
                return (
                  <tr key={L.name} className="border-t border-slate-200 text-right">
                    <td className="text-left font-extrabold whitespace-nowrap">
                      {short(L.name)} {on('num') && <span className="text-slate-400 font-bold">{tag(L)}</span>}
                    </td>
                    <td className="px-[0.3em]" style={{ background: L.bunts.att >= 2 ? heat(0.85) : undefined }}>{L.bunts.att}</td>
                    <td className="px-[0.3em]">{L.bunts.hits}</td>
                    <td className="px-[0.3em]">{L.bunts.sac}</td>
                    <td className="px-[0.3em]" style={{ background: att >= 2 ? heat(0.85) : undefined }}>{att}</td>
                    <td className="px-[0.3em]">{L.sb}</td>
                    <td className="px-[0.3em]">{att ? `${Math.round((100 * L.sb) / att)}%` : '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="mt-auto text-[0.68em] text-slate-400">Bunt attempts = bunts put in play (GameChanger doesn’t mark foul bunts). Steals from the play-by-play notes.</div>
        </div>
      )
    }
    case 'pocketcard':
      return <PocketCard pos={(p.pos as PocketPos) || 'SS'} ctx={ctx} note={p.text} accent={look.accent} zero={on('zero')} dots={on('spot')} names={on('names')} legend={on('legend')} />
    case 'text':
      return (
        <div className="h-full flex flex-col overflow-hidden" style={{ textAlign: p.align === 'center' ? 'center' : undefined }}>
          {title && <Head look={look}>{title}</Head>}
          <div className="text-[0.95em] text-slate-800 whitespace-pre-wrap">{p.text || <span className="text-slate-300">Type notes in the Chart panel…</span>}</div>
        </div>
      )
  }
}

// ================================================================ pocket card (3×5, one fielder)
/** Field drawn from the fielder's view facing home (home at the top, 1B side on the left), with his 0 spot. */
function PocketField({ pos, accent }: { pos: PocketPos; accent: string }) {
  const outfield = pos === 'LF' || pos === 'CF' || pos === 'RF'
  const k = outfield ? 0.29 : 0.6 // px per foot: whole field for outfielders, zoomed infield for infielders
  const hx = 72
  const hy = 42
  const at = (deg: number, ft: number) => {
    const a = (deg * Math.PI) / 180
    return [hx - Math.sin(a) * ft * k, hy + Math.cos(a) * ft * k] as const
  }
  const z = POCKET_ZERO[pos]
  const [zx, zy] = at(z.deg, z.ft)
  const base = (deg: number, ft: number) => at(deg, ft)
  const b1 = base(45, 90)
  const b2 = base(0, 127.3)
  const b3 = base(-45, 90)
  const fl = base(45, 330)
  const fr = base(-45, 330)
  const arrow = (x1: number, y1: number, x2: number, y2: number) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={accent} strokeWidth={1.4} markerEnd="url(#pk-ah)" />
  return (
    <g>
      <defs>
        <marker id="pk-ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M2 1L8 5L2 9" fill="none" stroke={accent} strokeWidth="1.6" />
        </marker>
      </defs>
      <clipPath id={`pk-clip-${pos}`}>
        <rect x={0} y={hy - 14} width={150} height={152 - hy + 14} />
      </clipPath>
      <g clipPath={`url(#pk-clip-${pos})`}>
      <path d={`M${hx} ${hy} L${fl[0]} ${fl[1]} Q${hx} ${hy + 2 * 365 * k - (fl[1] - hy)} ${fr[0]} ${fr[1]} Z`} fill="#f0fdf4" stroke="#94a3b8" strokeWidth={0.8} />
      <path d={`M${base(45, 150)[0]} ${base(45, 150)[1]} Q${hx} ${hy + 2 * 158 * k - (base(45, 150)[1] - hy)} ${base(-45, 150)[0]} ${base(-45, 150)[1]}`} fill="none" stroke="#cbd5e1" strokeWidth={0.8} />
      <path d={`M${hx} ${hy} L${b1[0]} ${b1[1]} L${b2[0]} ${b2[1]} L${b3[0]} ${b3[1]} Z`} fill="none" stroke="#94a3b8" strokeWidth={0.8} />
      {[b1, b2, b3].map(([x, y], i) => (
        <rect key={i} x={x - 2.5} y={y - 2.5} width={5} height={5} fill="#fff" stroke="#64748b" strokeWidth={0.8} />
      ))}
      </g>
      <rect x={hx - 2.5} y={hy - 2.5} width={5} height={5} fill="#64748b" />
      <text x={hx} y={hy - 6} textAnchor="middle" fontSize={8} fontWeight={700} fill="#64748b">HOME</text>
      <text x={b1[0] - 5} y={b1[1] + 3} textAnchor="end" fontSize={8} fontWeight={700} fill="#64748b">1B</text>
      <text x={b3[0] + 5} y={b3[1] + 3} fontSize={8} fontWeight={700} fill="#64748b">3B</text>
      {b2[1] < 150 && <text x={pos === '2B' ? b2[0] + 6 : b2[0] - 6} y={b2[1] + 3} textAnchor={pos === '2B' ? 'start' : 'end'} fontSize={8} fontWeight={700} fill="#64748b">2B</text>}
      {arrow(zx - 5, zy, zx - 14, zy)}
      {arrow(zx + 5, zy, zx + 14, zy)}
      {arrow(zx, zy - 5, zx, zy - 13)}
      {arrow(zx, zy + 5, zx, zy + 13)}
      <circle cx={zx} cy={zy} r={4.5} fill={accent} />
      <text x={zx} y={zy - 15} textAnchor="middle" fontSize={8} fontWeight={800} fill={accent}>−</text>
      <text x={zx} y={zy + 21} textAnchor="middle" fontSize={8} fontWeight={800} fill={accent}>+</text>
    </g>
  )
}

function PocketCard({ pos, ctx, note, accent, zero, dots, names, legend }: { pos: PocketPos; ctx: WidgetCtx; note?: string; accent: string; zero: boolean; dots: boolean; names: boolean; legend: boolean }) {
  const rows = ctx.rowOrder.slice(0, 10).map((n) => ctx.lines.get(n)).filter((x): x is HitterLine => !!x)
  const z = POCKET_ZERO[pos]
  const top = zero ? 158 : 40
  const rowH = Math.min(30, (480 - top - (legend ? 44 : 10) - 16) / Math.max(rows.length, 1))
  const cx = { num: 10, b: 66, spot: 92, base: 150, hc: 208, k2: 258 }
  const ink = '#0f172a'
  const last = (n: string) => (n.startsWith('#') ? '' : n.split(' ').slice(-1)[0] || '')
  return (
    <svg viewBox="0 0 288 480" className="w-full h-full block" preserveAspectRatio="xMidYMid meet">
      <rect x={1} y={1} width={286} height={478} rx={8} fill="#fff" stroke="#94a3b8" strokeWidth={1} strokeDasharray="4 3" />
      <text x={10} y={22} fontSize={17} fontWeight={900} fill={accent}>{pos}</text>
      <text x={pos.length > 2 ? 40 : 36} y={22} fontSize={11} fontWeight={800} fill={ink}>{ctx.teamName}</text>
      <text x={278} y={22} textAnchor="end" fontSize={9} fontWeight={700} fill="#64748b">{note || ctx.gamesLabel}</text>
      {zero && (
        <>
          <PocketField pos={pos} accent={accent} />
          <text x={158} y={50} fontSize={11} fontWeight={900} fill={ink}>Your 0 = normal {pos}</text>
          <text x={158} y={64} fontSize={9} fontWeight={700} fill="#64748b">{z.ft} ft deep, {z.label}</text>
          <text x={158} y={86} fontSize={10} fontWeight={800} fill={ink}>← → steps, your view</text>
          <text x={158} y={100} fontSize={10} fontWeight={800} fill={ink}>facing home</text>
          <text x={158} y={118} fontSize={10} fontWeight={800} fill={ink}>+ back   − in</text>
          <text x={158} y={136} fontSize={9} fontWeight={700} fill="#64748b">1 = one step (about 3 ft)</text>
          <text x={158} y={149} fontSize={9} fontWeight={700} fill="#64748b">Each cell = where to stand</text>
        </>
      )}
      <line x1={6} y1={top - 6} x2={282} y2={top - 6} stroke="#334155" strokeWidth={1} />
      <g fontSize={8.5} fontWeight={800} fill="#64748b">
        <text x={cx.num} y={top + 6}>#</text>
        <text x={cx.b} y={top + 6} textAnchor="middle">B</text>
        {dots && <text x={cx.spot} y={top + 6} textAnchor="middle">SPOT</text>}
        <text x={cx.base} y={top + 6} textAnchor="middle">BASE</text>
        <text x={cx.hc} y={top + 6} textAnchor="middle">HITTER&apos;S CT</text>
        <text x={cx.k2} y={top + 6} textAnchor="middle">2K</text>
      </g>
      {!rows.length && (
        <text x={144} y={top + 40} textAnchor="middle" fontSize={11} fontWeight={700} fill="#94a3b8">Pick a team and hitters</text>
      )}
      {rows.map((L, i) => {
        const y = top + 12 + i * rowH
        const mid = y + rowH / 2
        const mv = pocketMoves(L.last, pos)
        const few = mv.n < 3
        const cell = (s: typeof mv.base) => (few ? '–' : pocketText(s) + (s.bunt ? ' B' : ''))
        return (
          <g key={L.name}>
            {i > 0 && <line x1={6} y1={y} x2={282} y2={y} stroke="#e2e8f0" strokeWidth={0.8} />}
            <text x={cx.num} y={names ? mid + 1 : mid + 5} fontSize={14} fontWeight={900} fill={ink}>{L.jersey || '–'}</text>
            {names && <text x={cx.num} y={mid + 11} fontSize={7.5} fontWeight={700} fill="#64748b">{last(L.name).slice(0, 11)}</text>}
            <text x={cx.b} y={mid + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#475569">{L.bats || '?'}</text>
            {dots && (
              <g>
                <circle cx={cx.spot} cy={mid} r={10} fill="none" stroke="#cbd5e1" strokeWidth={0.8} strokeDasharray="2 2" />
                <circle cx={cx.spot} cy={mid} r={1.6} fill="#94a3b8" />
                {!few && <circle cx={cx.spot + clampNum(mv.base.r * 2, -11, 11)} cy={mid + clampNum(mv.base.d * 2, -11, 11)} r={3.4} fill={accent} />}
              </g>
            )}
            <text x={cx.base} y={mid + 5} textAnchor="middle" fontSize={13} fontWeight={900} fill={ink}>{cell(mv.base)}</text>
            <text x={cx.hc} y={mid + 5} textAnchor="middle" fontSize={12} fontWeight={700} fill={ink}>{cell(mv.hc)}</text>
            <text x={cx.k2} y={mid + 5} textAnchor="middle" fontSize={12} fontWeight={700} fill={ink}>{cell(mv.k2)}</text>
          </g>
        )
      })}
      {legend && (
        <g fontSize={8} fontWeight={700} fill="#64748b">
          <line x1={6} y1={440} x2={282} y2={440} stroke="#334155" strokeWidth={1} />
          <text x={10} y={454}>Hitter&apos;s ct = 1-0, 2-0, 2-1, 3-0, 3-1 · B = bunt watch</text>
          <text x={10} y={468}>– = under 3 balls in play · dot = base spot vs your 0</text>
        </g>
      )}
    </svg>
  )
}
const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
