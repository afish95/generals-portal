/**
 * Bullpen Golf: the course and the scorecard. One pitch a hole. How far he missed is where the ball ends up around the pin, so
 * the picture and the score always agree. Everything is worked out from the pitch list, so Undo always works.
 */
import { fmt1, pitchName, seenX } from './bullpen'
import type { GPitch, GameEvent, GameResult, Tone } from './bullpenGames'

type XY = { x: number; y: number }
/** pin: inches from the middle of the zone, saved (catcher's) view. water: where the pond is, degrees around the green, 0 = right, 90 = long. sand: middle of each bunker */
export type Hole = { par: 3 | 4 | 5; pin: XY; sand: number[]; water: number | null }
/** pin spots are typed the way the pitcher sees them */
const H = (par: 3 | 4 | 5, x: number, y: number, sand: number[], water: number | null = null): Hole => ({ par, pin: { x: seenX(x), y }, sand, water })
export const COURSE: Hole[] = [
  H(4, 0, -9, [200, 40]),
  H(4, -7, 0, [250, 10], 180),
  H(3, 7, -10, [140, 320], -110),
  H(5, 0, 9, [180, 60]),
  H(4, 7, 0, [215, 100], 0),
  H(4, -7, -10, [330, 120]),
  H(3, -7, 10, [20, 160], -70),
  H(5, 0, -11, [230, 45], 180),
  H(4, 7, 10, [190, 300], 20),
  H(4, 7, 0, [160, 280]),
  H(3, -7, -10, [40, 180], -90),
  H(4, 7, 10, [220, 80], 160),
  H(5, 0, -9, [0, 180]),
  H(4, -7, 0, [300, 100], 10),
  H(3, 7, -10, [200, 60], -70),
  H(4, -7, 10, [140, 350]),
  H(5, 0, 9, [240, 30], 170),
  H(4, 7, -10, [200, 100], 0),
]
export const holeAt = (i: number) => COURSE[i % 18]
/** Extra holes are a playoff on 18 */
export const holeNo = (i: number, n: number) => (i < n ? i : 17)
export const pinName = ({ x, y }: XY) => [y > 4 ? 'Up' : y < -4 ? 'Down' : '', x > 3 ? 'Left' : x < -3 ? 'Right' : ''].filter(Boolean).join(' ') || 'Middle'

/** A hole in one: a par 3, inside this many inches */
export const ACE = 2
/** Strokes against par. On a par 3, two under is a hole in one, so it has to be that much closer */
export const toPar = (miss: number, par: number): number => (miss <= (par === 3 ? ACE : 4) ? -2 : miss <= 8 ? -1 : miss <= 12 ? 0 : miss <= 20 ? 1 : 2)
export const GREEN = 12
export const SAND = 20
export const parText = (v: number) => (v === 0 ? 'E' : v > 0 ? `+${v}` : `−${-v}`)
export const golfTone = (s: number): Tone => (s === -2 ? 'gold' : s === -1 ? 'good' : s === 0 ? 'ok' : 'bad')
const apart = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180)
export type Lie = 'Green' | 'Bunker' | 'Rough' | 'Water' | 'Trees'
export const SAND_HALF = 34
export const WATER_HALF = 48
/** Where the ball finished. x, y: his miss the way the pitcher sees it */
export function lieOf(h: Hole, x: number, y: number): Lie {
  const r = Math.hypot(x, y)
  const a = (Math.atan2(y, x) * 180) / Math.PI
  if (r <= GREEN) return 'Green'
  if (r <= SAND) return h.sand.some((s) => apart(a, s) <= SAND_HALF) ? 'Bunker' : 'Rough'
  return h.water != null && apart(a, h.water) <= WATER_HALF ? 'Water' : 'Trees'
}
export const shotOf = (p: { miss_x: number; miss_y: number }): XY => ({ x: seenX(p.miss_x), y: p.miss_y })
export const isAce = (h: { par: number }, s: number | null) => h.par === 3 && s === -2
/** What to call it */
export function shotText(i: number, p: GPitch): GameEvent {
  const h = holeAt(i)
  const s = toPar(p.miss_in, h.par)
  const q = shotOf(p)
  const lie = lieOf(h, q.x, q.y)
  const text = isAce(h, s) ? 'Hole in One!' : s === -2 ? 'Eagle!' : s === -1 ? 'Birdie!' : s === 0 ? 'Par' : `${lie}. ${s === 1 ? 'Bogey' : 'Double Bogey'}`
  return { text, tone: golfTone(s) }
}

/** One hole on somebody's card */
export type Mark = { par: number; s: number | null }
export type Nine = { par: number; s: number; n: number }
export const nine = (m: Mark[]): Nine => m.reduce<Nine>((a, x) => ({ par: a.par + (x.s == null ? 0 : x.par), s: a.s + (x.s ?? 0), n: a.n + (x.s == null ? 0 : 1) }), { par: 0, s: 0, n: 0 })
export const marksOf = (ps: GPitch[], n: number): Mark[] => Array.from({ length: Math.max(n, 9) }, (_, i) => ({ par: holeAt(i).par, s: ps[i] ? toPar(ps[i].miss_in, holeAt(i).par) : null })).slice(0, n)
/** Sum of a list of strokes against par */
export const total = (m: Mark[]) => nine(m).s

export type Golf = { hole: number; n: number; marks: Mark[]; done: boolean }
export type GolfLive = Golf & { call: string }
export const golfLive = (ps: GPitch[], n: number): GolfLive => {
  const hole = Math.min(ps.length, n - 1)
  const h = holeAt(hole)
  return { hole, n, marks: marksOf(ps, n), done: ps.length >= n, call: `Par ${h.par} · Pin ${pinName(h.pin)}` }
}
/** Birdies in a row, for the call after the shot */
export const streak = (ps: GPitch[]) => {
  let k = 0
  for (let i = ps.length - 1; i >= 0 && toPar(ps[i].miss_in, holeAt(i).par) < 0; i--) k++
  return k
}

/** The numbers under the scorecard */
export function golfLines(ps: GPitch[]): [string, string][] {
  if (!ps.length) return []
  const best = ps.reduce((b, p, i) => (p.miss_in < ps[b].miss_in ? i : b), 0)
  const clubs = [...new Set(ps.map((p) => p.pitch_type))]
  return [
    ['Greens Hit', `${ps.filter((p) => p.miss_in <= GREEN).length} of ${ps.length}`],
    ['Closest to the Pin', `${fmt1(ps[best].miss_in, '″')} (Hole ${best + 1})`],
    // his clubs
    ...(clubs.length > 1 ? clubs.map((c): [string, string] => { const q = ps.map((p, i) => ({ p, i })).filter((x) => x.p.pitch_type === c); return [`${pitchName(c)} · ${q.length} ${q.length === 1 ? 'hole' : 'holes'}`, parText(q.reduce((s, x) => s + toPar(x.p.miss_in, holeAt(x.i).par), 0))] }) : []),
  ]
}
export function golfResult(ps: GPitch[], n: number): Omit<GameResult, 'key' | 'next' | 'board'> {
  const m = marksOf(ps, n)
  const t = total(m)
  const [f, b] = [nine(m.slice(0, 9)), nine(m.slice(9))]
  return {
    big: parText(t),
    label: b.n ? `Front ${parText(f.s)} · Back ${parText(b.s)}` : ps.length === 9 ? 'Front 9' : `Through ${ps.length}`,
    value: t,
    won: t <= 0,
    goal: 'Goal: even par',
    lines: golfLines(ps),
    card: ps.map((p, i) => { const par = holeAt(i).par; const s = toPar(p.miss_in, par); return { l: String(i + 1), v: String(par + s), t: golfTone(s), p: par } }),
  }
}
/** Which nine got away from him */
export function golfNext(ps: GPitch[]): string | null {
  if (ps.length < 18) return null
  const m = marksOf(ps, 18)
  const [f, b] = [total(m.slice(0, 9)), total(m.slice(9))]
  if (b - f >= 5) return `Finish strong. Front 9 was ${parText(f)}, back 9 was ${parText(b)}.`
  if (f - b >= 5) return `Start faster. Front 9 was ${parText(f)}, back 9 was ${parText(b)}.`
  return null
}

// ---------- Matches: 1 on 1 or 2 on 2 ----------
export type Side = 0 | 1
export type Format = 'match' | 'stroke'
/** who: 0 and 1 are the blue side's pitchers, 2 and 3 are red's (1 on 1: 0 and 1) */
export type MPitch = GPitch & { who: number }
export type MatchHole = { i: number; best: [number, number]; s: [number, number]; won: Side | null }
export type Match = {
  hole: number
  /** past the last hole, still tied */
  playoff: number
  turn: number
  order: number[]
  shots: MPitch[]
  holes: MatchHole[]
  /** holes won, playoff not counted */
  won: [number, number]
  /** each side's best ball against par */
  marks: [Mark[], Mark[]]
  score: [number, number]
  done: boolean
  winner: Side | null
  /** '2 Up', '3 & 2' */
  margin: string
  /** the ball to beat on this hole: the other side's closest */
  beat: number | null
}
const EXTRA = 5
export const sideOf = (who: number, per: number): Side => (who < per ? 0 : 1)
/**
 * Match play: closest ball wins the hole. Stroke play: the side's best ball counts, lowest total wins.
 * Tied after the last hole: sudden death, closest ball.
 */
export function golfMatch(ps: MPitch[], per: 1 | 2, format: Format, n: number): Match {
  const each = per * 2
  const holes: MatchHole[] = []
  let honor: Side = 0
  const blank = (): Mark[] => Array.from({ length: n }, (_, i) => ({ par: holeAt(i).par, s: null }))
  const marks: [Mark[], Mark[]] = [blank(), blank()]
  const orderFor = (h: Side) => Array.from({ length: per }, (_, j) => [h * per + j, (1 - h) * per + j]).flat()
  let done = false
  let winner: Side | null = null
  let margin = ''
  const won: [number, number] = [0, 0]
  let k = 0
  for (; (k + 1) * each <= ps.length && !done; k++) {
    const now = ps.slice(k * each, (k + 1) * each)
    const best = ([0, 1] as const).map((s) => Math.min(...now.filter((p) => sideOf(p.who, per) === s).map((p) => p.miss_in))) as [number, number]
    const s = best.map((b) => toPar(b, holeAt(holeNo(k, n)).par)) as [number, number]
    const w: Side | null = best[0] === best[1] ? null : best[0] < best[1] ? 0 : 1
    holes.push({ i: k, best, s, won: w })
    if (w != null) honor = w
    if (k < n) {
      marks[0][k].s = s[0]
      marks[1][k].s = s[1]
      if (w != null) won[w]++
    }
    const left = n - k - 1
    const lead = format === 'match' ? won[0] - won[1] : total(marks[1]) - total(marks[0])
    if (k >= n) {
      if (w != null || k + 1 >= n + EXTRA) { done = true; winner = w; margin = 'Playoff' }
    } else if (format === 'match' ? Math.abs(lead) > left : left === 0 && lead !== 0) {
      done = true
      winner = lead > 0 ? 0 : 1
      margin = format === 'stroke' ? `By ${Math.abs(lead)}` : left ? `${Math.abs(lead)} & ${left}` : `${Math.abs(lead)} Up`
    }
  }
  const shots = done ? [] : ps.slice(k * each)
  const order = orderFor(honor)
  const turn = order[shots.length] ?? order[0]
  const foe = shots.filter((p) => sideOf(p.who, per) !== sideOf(turn, per)).map((p) => p.miss_in)
  return { hole: done ? k - 1 : k, playoff: Math.max(0, (done ? k : k + 1) - n), turn, order, shots, holes, won, marks, score: [total(marks[0]), total(marks[1])], done, winner, margin, beat: foe.length ? Math.min(...foe) : null }
}
/** How the match stands, for one side: '2 Up', 'All Square', '1 Down' */
export const standing = (m: Match, s: Side) => {
  const d = m.won[s] - m.won[1 - s]
  return d === 0 ? 'All Square' : `${Math.abs(d)} ${d > 0 ? 'Up' : 'Down'}`
}
/** His own round, with how the match came out on top. Playoff pitches count for the report, not his card */
export function golfMatchResult(ps: MPitch[], m: Match, who: number, per: 1 | 2, format: Format, n: number, names: string[]): Pick<GameResult, 'big' | 'label' | 'value' | 'won' | 'goal' | 'lines' | 'card' | 'vs'> {
  const mine = ps.filter((p) => p.who === who).slice(0, n)
  const r = golfResult(mine, n)
  const s = sideOf(who, per)
  const foes = names.filter((_, i) => sideOf(i, per) !== s).join(' & ')
  const won = m.done ? (m.winner == null ? null : m.winner === s) : null
  const how = !m.done ? 'Stopped' : won == null ? 'Tie' : `${won ? 'Won' : 'Lost'} ${m.margin === 'Playoff' ? 'in a Playoff' : m.margin.replace('By', 'by').replace('Up', won ? 'Up' : 'Down')}`
  const mates = names.filter((_, i) => i !== who && sideOf(i, per) === s)
  return {
    ...r,
    label: `${how} vs. ${foes}`,
    won,
    goal: `${format === 'match' ? 'Match Play' : 'Stroke Play'}${mates.length ? ` · with ${mates.join(' & ')}` : ''}`,
    vs: true,
  }
}
