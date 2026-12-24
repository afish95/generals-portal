/**
 * Intended Zones Bullpen: geometry and stats.
 * SAVED coordinates are inches from the center of the strike zone, catcher's view: x right +, y up +.
 * Zone is 17" wide x 24" tall; saved zones 1–9 inside (1 = top-left from the catcher), 10 above, 11 below, 12 left, 13 right.
 * SHOWN from the pitcher's view everywhere (Coach, Dec 24): the picture, left / right words, zone numbers and horizontal misses
 * are all mirrored on the way to the screen. Nothing saved changes.
 */

export const ZONE_HALF_W = 8.5
export const ZONE_HALF_H = 12
export const BALL_R = 1.45
export const PAR = 12
export const HIT_TARGET_IN = 12

export const PITCH_TYPES = [
  { code: 'FB', name: 'Fastball' },
  { code: 'SI', name: 'Sinker' },
  { code: 'CT', name: 'Cutter' },
  { code: 'SL', name: 'Slider' },
  { code: 'SW', name: 'Sweeper' },
  { code: 'CB', name: 'Curveball' },
  { code: 'CH', name: 'ChangeUp' },
  { code: 'SPL', name: 'Splitter' },
] as const

/** Fixed color per pitch type (never re-ordered by a filter). */
export const PITCH_COLOR: Record<string, string> = {
  FB: '#2a78d6',
  SI: '#eb6834',
  CT: '#1baf7a',
  SL: '#eda100',
  SW: '#e87ba4',
  CB: '#008300',
  CH: '#6250d6',
  SPL: '#e34948',
}

const LEGACY: Record<string, string> = { SNK: 'SI' }
export const pitchCode = (c: string) => LEGACY[c] || c
export const pitchName = (c: string) => PITCH_TYPES.find((p) => p.code === pitchCode(c))?.name || c
export const pitchColor = (c: string) => PITCH_COLOR[pitchCode(c)] || '#64748b'

/** A saved zone's number as the pitcher sees it (1 = his top left) */
export const seenZone = (z: number) => (z === 12 ? 13 : z === 13 ? 12 : z >= 10 ? z : z + [2, 0, -2][(z - 1) % 3])
/** A saved left / right inch as the pitcher sees it */
export const seenX = (x: number) => (x ? -x : 0)

export function zoneOf(x: number, y: number) {
  if (Math.abs(x) <= ZONE_HALF_W && Math.abs(y) <= ZONE_HALF_H) {
    const col = x < -ZONE_HALF_W / 3 ? 0 : x < ZONE_HALF_W / 3 ? 1 : 2
    const row = y > ZONE_HALF_H / 3 ? 0 : y > -ZONE_HALF_H / 3 ? 1 : 2
    return 1 + row * 3 + col
  }
  const over = Math.abs(y) - ZONE_HALF_H
  const side = Math.abs(x) - ZONE_HALF_W
  if (over >= side) return y > 0 ? 10 : 11
  return x < 0 ? 12 : 13
}

/** Center of a zone (matches the database's zone_x / zone_y). */
export function zoneCenter(z: number) {
  const x = [1, 4, 7].includes(z) ? -5.7 : [3, 6, 9].includes(z) ? 5.7 : z === 12 ? -11.3 : z === 13 ? 11.3 : 0
  const y = [1, 2, 3].includes(z) ? 8 : [7, 8, 9].includes(z) ? -8 : z === 10 ? 16 : z === 11 ? -16 : 0
  return { x, y }
}

/** Any part of the ball touches the zone. */
export const isStrike = (x: number, y: number) => Math.abs(x) <= ZONE_HALF_W + BALL_R && Math.abs(y) <= ZONE_HALF_H + BALL_R

export const r1 = (n: number) => Math.round(n * 10) / 10

/** Words for a saved miss, from the pitcher's view */
export function missDir(dx: number, dy: number) {
  const parts: string[] = []
  if (dy >= 2) parts.push('Up')
  else if (dy <= -2) parts.push('Down')
  if (dx >= 2) parts.push('Left')
  else if (dx <= -2) parts.push('Right')
  return parts.length ? parts.join(' / ') : 'On Target'
}

export type ZPitch = {
  pitch_number: number
  pitch_type: string
  target_x: number
  target_y: number
  actual_x: number
  actual_y: number
  miss_in: number
  miss_x: number
  miss_y: number
  is_strike: boolean
  velocity_mph: number | null
  intended_zone: number
  actual_zone: number
}

export function makePitch(n: number, type: string, t: { x: number; y: number }, a: { x: number; y: number }, velo: number | null): ZPitch {
  const dx = a.x - t.x
  const dy = a.y - t.y
  const tz = zoneOf(t.x, t.y)
  const az = zoneOf(a.x, a.y)
  return {
    pitch_number: n,
    pitch_type: type,
    target_x: r1(t.x),
    target_y: r1(t.y),
    actual_x: r1(a.x),
    actual_y: r1(a.y),
    miss_x: r1(dx),
    miss_y: r1(dy),
    miss_in: r1(Math.hypot(dx, dy)),
    is_strike: isStrike(a.x, a.y),
    velocity_mph: velo,
    intended_zone: tz,
    actual_zone: az,
  }
}

const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null)
const median = (a: number[]) => {
  if (!a.length) return null
  const s = [...a].sort((x, y) => x - y)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const mode = (a: string[]) => {
  const c = new Map<string, number>()
  a.forEach((v) => c.set(v, (c.get(v) || 0) + 1))
  let best: string | null = null
  let n = 0
  for (const [k, v] of c) if (v > n) [best, n] = [k, v]
  return best
}

export type Summary = {
  label: string
  code: string | null
  n: number
  strikePct: number | null
  avgVelo: number | null
  avgMiss: number | null
  medianMiss: number | null
  /** pitcher's view: + is his right */
  avgX: number | null
  avgY: number | null
  accuracyPct: number | null
  commonMiss: string | null
  score: number | null
}

export function summarize(ps: ZPitch[], label: string, code: string | null = null): Summary {
  const velos = ps.map((p) => p.velocity_mph).filter((v): v is number => v != null && v > 0)
  const misses = ps.map((p) => p.miss_in)
  const am = avg(misses)
  return {
    label,
    code,
    n: ps.length,
    strikePct: ps.length ? (100 * ps.filter((p) => p.is_strike).length) / ps.length : null,
    avgVelo: avg(velos),
    avgMiss: am,
    medianMiss: median(misses),
    avgX: avg(ps.map((p) => seenX(p.miss_x))),
    avgY: avg(ps.map((p) => p.miss_y)),
    accuracyPct: ps.length ? (100 * ps.filter((p) => p.miss_in <= HIT_TARGET_IN).length) / ps.length : null,
    commonMiss: mode(ps.map((p) => missDir(p.miss_x, p.miss_y))),
    score: am == null ? null : am - PAR,
  }
}

/** Per pitch type (fixed pitch-type order), then the session total. */
export function byType(ps: ZPitch[]) {
  const codes = PITCH_TYPES.map((p) => p.code as string).filter((c) => ps.some((p) => pitchCode(p.pitch_type) === c))
  const extra = [...new Set(ps.map((p) => pitchCode(p.pitch_type)))].filter((c) => !codes.includes(c))
  return [...codes, ...extra].map((c) => summarize(ps.filter((p) => pitchCode(p.pitch_type) === c), pitchName(c), c))
}

export function fmtScore(s: number | null) {
  if (s == null) return '–'
  const v = r1(s)
  if (v === 0) return 'E'
  return v > 0 ? `+${v.toFixed(1)}` : `−${Math.abs(v).toFixed(1)}`
}
export const scoreWord = (s: number | null) => (s == null ? '' : r1(s) < 0 ? 'Under Par' : r1(s) > 0 ? 'Over Par' : 'Even Par')
export const scoreColor = (s: number | null) => (s == null ? 'text-slate-400' : r1(s) < 0 ? 'text-emerald-600' : r1(s) > 0 ? 'text-red-600' : 'text-slate-700')

/** Avg miss per intended zone (1–13), numbered from the pitcher's view. */
export function zoneMisses(ps: ZPitch[]) {
  const out = new Map<number, { avg: number; n: number }>()
  for (let z = 1; z <= 13; z++) {
    const m = ps.filter((p) => seenZone(p.intended_zone) === z).map((p) => p.miss_in)
    if (m.length) out.set(z, { avg: avg(m)!, n: m.length })
  }
  return out
}

export const fmt1 = (n: number | null | undefined, suffix = '') => (n == null ? '–' : `${r1(n).toFixed(1)}${suffix}`)
export const fmtPct = (n: number | null | undefined) => (n == null ? '–' : `${Math.round(n)}%`)
