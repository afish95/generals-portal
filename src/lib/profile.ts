// Hitter & Pitcher Profiles: "where do I rank and what do I need to improve?"
// Hitters: Contact (C%) × Damage (ISO). Pitchers: Attacking (E+A%) × Stuff (K%).
import { num, pitcherCalc, type EarlyAhead, type GcLine, type GcStats } from '@/lib/gcStats'
import { currentValue, optionFor, suggest, type DrillOption, type EaRow, type Snapshot, type Suggestion, type TrainingRow } from '@/lib/focus'

export type ProfileKind = 'hitter' | 'pitcher'
export type Level = 'low' | 'avg' | 'high'
/** Cutoffs: x below lo = low, at/above hi = high (same for y). Coaches can change them (app_text 'profile.bands'). */
export type Bands = { hitter: { xLo: number; xHi: number; yLo: number; yHi: number }; pitcher: { xLo: number; xHi: number; yLo: number; yHi: number } }
export const DEFAULT_BANDS: Bands = {
  hitter: { xLo: 70, xHi: 80, yLo: 0.1, yHi: 0.175 },
  pitcher: { xLo: 50, xHi: 70, yLo: 12, yHi: 25 },
}
export const BANDS_KEY = 'profile.bands'
export function parseBands(raw: string | undefined | null): Bands {
  try {
    const b = raw ? (JSON.parse(raw) as Partial<Bands>) : {}
    return { hitter: { ...DEFAULT_BANDS.hitter, ...(b.hitter || {}) }, pitcher: { ...DEFAULT_BANDS.pitcher, ...(b.pitcher || {}) } }
  } catch {
    return DEFAULT_BANDS
  }
}

export const AXES = {
  hitter: { x: 'Contact Rate', xKey: 'C%', y: 'Damage', yKey: 'ISO', min: 20, minLabel: 'PA' },
  pitcher: { x: 'Attacking', xKey: 'E+A%', y: 'Stuff', yKey: 'K%', min: 20, minLabel: 'batters faced' },
} as const

// ----- What to improve -----
export type ImproveKey = 'bat' | 'decisions' | 'power' | 'quality' | 'attack' | 'race2k' | 'twoK' | 'waste' | 'stuff'
type ImproveDef = { label: string; short: string; source: 'game' | 'training'; key: string; delta: number; drills: string[]; theme: string }
export const IMPROVE: Record<ImproveKey, ImproveDef> = {
  bat: { label: 'Bat-to-Ball', short: 'Make more contact. Balls in play become hits; misses don’t.', source: 'game', key: 'hitter:C%', delta: 5, drills: ['Tee Work Swings', 'Exit Velo (Tee Machine)'], theme: 'contact' },
  decisions: { label: 'Swing Decisions', short: 'Swing at strikes, take balls. Better swings win better counts.', source: 'game', key: 'hitter:QAB%', delta: 8, drills: ['Tee Work Swings'], theme: 'approach' },
  power: { label: 'Power (Speed)', short: 'More bat speed means more damage when you connect.', source: 'training', key: 'bat_speed', delta: 3, drills: ['Bat Speed', 'Tee Work Swings'], theme: 'power' },
  quality: { label: 'Contact Quality', short: 'Square it up. Hard-hit balls fall for hits more often.', source: 'training', key: 'exit_velo', delta: 4, drills: ['Exit Velo (Tee)', 'Exit Velo (Tee Machine)'], theme: 'power' },
  attack: { label: 'Attack', short: 'Get ahead early. Strike one changes the whole at-bat.', source: 'game', key: 'pitcher:E+A%', delta: 8, drills: ['Ahead in the Count (2 of 3)', '4-Quadrant Fastball Command Script'], theme: 'count' },
  race2k: { label: 'Race to 2K', short: 'Get to two strikes fast so you’re pitching with the advantage.', source: 'game', key: 'pitcher:FPS%', delta: 8, drills: ['Ahead in the Count (2 of 3)', 'Count-Leverage & 2-Strike Putaway Script'], theme: 'count' },
  twoK: { label: '2K Execution', short: 'Finish hitters once you have two strikes.', source: 'game', key: 'pitcher:K%', delta: 5, drills: ['Count-Leverage & 2-Strike Putaway Script', 'East-West Tunneling & Pitch Mix Script'], theme: 'stuff' },
  waste: { label: 'Less “Waste” Pitches', short: 'Your stuff plays. Stop giving away balls and walks.', source: 'game', key: 'pitcher:BB%', delta: -3, drills: ['4-Quadrant Fastball Command Script', 'Intended Zones Bullpen'], theme: 'strikes' },
  stuff: { label: 'Stuff', short: 'More velo and movement means more missed bats.', source: 'training', key: 'mound_velo', delta: 3, drills: ['Pulldown Throws', 'Long Toss', 'Mound Velo'], theme: 'velo' },
}

const LV = { low: 'Low', avg: 'Avg', high: 'High' } as const
export type Tone = 'red' | 'orange' | 'yellow' | 'lime' | 'green'
/** Better the farther up and right: tone follows (x level + y level), low-low red → high-high green. */
const STEP: Record<Level, number> = { low: 0, avg: 1, high: 2 }
export const toneFor = (xl: Level, yl: Level): Tone => (['red', 'orange', 'yellow', 'lime', 'green'] as const)[STEP[xl] + STEP[yl]]
/** Zone = (x level, y level). Labels and Improve lists follow the coaching staff's charts. */
export function zoneFor(kind: ProfileKind, xl: Level, yl: Level): { label: string; improve: ImproveKey[]; tone: Tone } {
  if (kind === 'hitter') {
    const label = `${LV[xl]} Contact · ${yl === 'avg' ? (xl === 'high' ? 'Med' : 'Avg') : LV[yl]} Damage`
    const m: Record<string, ImproveKey[]> = {
      'high-high': [], 'high-avg': ['quality', 'power'], 'high-low': ['power', 'quality'],
      'avg-high': ['bat'], 'avg-avg': ['decisions', 'power'], 'avg-low': ['power', 'decisions'],
      'low-high': ['bat'], 'low-avg': ['bat', 'decisions'], 'low-low': ['bat', 'decisions'],
    }
    const improve = m[`${xl}-${yl}`]
    return { label, improve, tone: toneFor(xl, yl) }
  }
  const stuff = { low: 'Low', avg: 'Avg', high: 'Great' }[yl]
  const label = `${LV[xl]} Attack · ${stuff} Stuff`
  const m: Record<string, ImproveKey[]> = {
    'high-high': [], 'high-avg': ['twoK', 'stuff'], 'high-low': ['twoK', 'stuff'],
    'avg-high': ['waste'], 'avg-avg': ['race2k', 'twoK'], 'avg-low': ['race2k', 'stuff'],
    'low-high': ['attack', 'waste'], 'low-avg': ['attack', 'race2k'], 'low-low': ['attack'],
  }
  return { label, improve: m[`${xl}-${yl}`], tone: toneFor(xl, yl) }
}
export const level = (v: number, lo: number, hi: number): Level => (v >= hi ? 'high' : v < lo ? 'low' : 'avg')

/** The two numbers for a stat line (null when the line can't be plotted). */
export function point(kind: ProfileKind, s: GcStats, ea?: EarlyAhead): { x: number; y: number } | null {
  if (kind === 'hitter') {
    const pa = num(s.PA) ?? 0
    if (pa < AXES.hitter.min) return null
    const ab = num(s.AB)
    const x = num(s['C%']) ?? (ab ? (100 * (ab - (num(s.SO) ?? 0))) / ab : null)
    const slg = num(s.SLG)
    const avg = num(s.AVG)
    const y = num(s.ISO) ?? (slg != null && avg != null ? slg - avg : null)
    return x == null || y == null ? null : { x, y: Math.max(0, y) }
  }
  if ((num(s.BF) ?? 0) < AXES.pitcher.min) return null
  const x = pitcherCalc.ea(s, ea)
  const y = pitcherCalc.k(s)
  return x == null || y == null ? null : { x, y }
}

export const fmtX = (kind: ProfileKind, v: number) => `${Math.round(v)}%`
export const fmtY = (kind: ProfileKind, v: number) => (kind === 'hitter' ? v.toFixed(3).replace(/^0/, '') : `${Math.round(v)}%`)

/** The player's zone on their latest line of a kind (for plans). */
export function latestZone(kind: ProfileKind, playerId: string, lines: GcLine[], ea: EaRow[], bands: Bands) {
  const type = kind === 'hitter' ? 'batting' : 'pitching'
  const RANK = { Spring: 0, Summer: 1, JV: 2 } as Record<string, number>
  const mine = lines.filter((l) => l.player_id === playerId && l.stat_type === type).sort((a, b) => b.season_year - a.season_year || RANK[a.season_type] - RANK[b.season_type])
  for (const l of mine) {
    const e = ea.find((x) => x.player_name === l.player_name && x.season_year === l.season_year && x.season_type === l.season_type)
    const p = point(kind, l.stats, e)
    if (!p) continue
    const b = bands[kind]
    return { line: l, ...p, ...zoneFor(kind, level(p.x, b.xLo, b.xHi), level(p.y, b.yLo, b.yHi)) }
  }
  return null
}

/** One plan focus for an Improve item, with a baseline and goal from the player's current numbers. */
export function improveSuggestion(item: ImproveKey, zoneLabel: string, playerId: string, lines: GcLine[], ea: EaRow[], training: TrainingRow[], drills: DrillOption[]): Suggestion {
  const d = IMPROVE[item]
  const o = optionFor(d.source, d.key)
  const cur = currentValue({ metric_source: d.source, metric_key: d.key }, playerId, lines, ea, training)
  const dec = o ? (o.decimals === 3 ? 3 : o.decimals) : 1
  const r = (v: number) => Math.round(v * 10 ** dec) / 10 ** dec
  return {
    title: d.label,
    why: `${d.short} (Profile: ${zoneLabel})`,
    metric_source: o ? d.source : 'none',
    metric_key: o ? d.key : null,
    metric_label: o?.label ?? null,
    lower_is_better: o?.lowerIsBetter ?? false,
    baseline: cur != null ? r(cur) : null,
    goal: cur != null ? r(Math.max(0, cur + d.delta)) : null,
    target_date: null,
    drills: d.drills
      .map((n) => drills.find((x) => x.name.toLowerCase() === n.toLowerCase()))
      .filter((x): x is DrillOption => !!x)
      .map((x) => ({ kind: x.kind, id: x.id, name: x.name, freq: x.kind === 'script' ? '1x/week' : '2x/week' })),
    pctl: null,
  }
}

/** Plan suggestions: the Profile zone's Improve list first (hitting, then pitching), then the weakest-stat suggestions. */
export function suggestWithProfile(
  player: { id: string; position_group: string | null | undefined },
  snap: Snapshot[],
  lines: GcLine[],
  ea: EaRow[],
  training: TrainingRow[],
  drills: DrillOption[],
  bands: Bands = DEFAULT_BANDS,
  max = 3
): Suggestion[] {
  const pos = player.position_group
  const kinds: ProfileKind[] = pos === 'pitcher' ? ['pitcher'] : pos === 'two_way' ? ['pitcher', 'hitter'] : ['hitter']
  const out: Suggestion[] = []
  // Alternate kinds so two-way players get a hitting and a pitching priority
  const zones = kinds.map((k) => latestZone(k, player.id, lines, ea, bands)).filter((z): z is NonNullable<typeof z> => !!z)
  for (let i = 0; i < 2; i++)
    for (const z of zones) {
      const item = z.improve[i]
      if (item && !out.some((s) => s.title === IMPROVE[item].label)) out.push(improveSuggestion(item, z.label, player.id, lines, ea, training, drills))
    }
  for (const s of suggest(pos, snap, drills, max)) if (out.length < max && !out.some((o) => o.metric_key && o.metric_key === s.metric_key)) out.push(s)
  return out.slice(0, max)
}
