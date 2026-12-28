/**
 * 9-Pocket Baseball (Coach's game): two pitchers, one phone, 7 innings. The pitcher is the offense: he calls a hit, then has
 * to throw it. Single = any pocket. Double = call the row or column. Homer = call the pocket. A miss is an out.
 */
import { BALL_R, ZONE_HALF_H, ZONE_HALF_W, isStrike, seenZone, type ZPitch } from './bullpen'
import type { GPitch, GameResult } from './bullpenGames'

export type Call = '1B' | 'Row' | 'Col' | 'HR'
export type NPitch = GPitch & { side: 0 | 1; call: Call; /** team games: who threw it */ who?: string }
type XY = { x: number; y: number }
export const INNINGS = 7
export const NINE = { title: '9-Pocket Baseball', pick: { label: 'Pitches Each', options: [20, 30, 40], start: 30 } }
/** Team games: a new pitcher every inning, or once he hits his count. Either way it goes in lineup order */
export type Swap = 'inning' | 'count'
export const SWAP: Record<Swap, { label: string; options: number[]; start: number }> = {
  inning: { label: 'Most Pitches in an Inning', options: [15, 20, 25], start: 20 },
  count: { label: 'Pitches per Pitcher', options: [10, 15, 20, 30], start: 15 },
}
/** How long the game can go: pitches for each side, and for one half-inning */
export type Limit = number | { sides: [number, number]; half?: number }
/** Whose turn it is on a team: his spot in the lineup */
export const armFor = (swap: Swap, n: number, size: number, inning: number, thrown: number) => (swap === 'inning' ? (inning - 1) % size : Math.min(size - 1, Math.floor(thrown / n)))
export const CALLS: { call: Call; name: string; how: string }[] = [
  { call: '1B', name: 'Single', how: 'Any pocket' },
  { call: 'Row', name: 'Double', how: 'Call a row' },
  { call: 'Col', name: 'Double', how: 'Call a column' },
  { call: 'HR', name: 'Homer', how: 'Call the pocket' },
]
const W3 = (2 * ZONE_HALF_W) / 3
const H3 = (2 * ZONE_HALF_H) / 3
const third = (v: number, half: number, size: number) => Math.max(0, Math.min(2, Math.floor((v + half) / size)))
export const colOf = (x: number) => third(x, ZONE_HALF_W, W3)
export const rowOf = (y: number) => 2 - third(y, ZONE_HALF_H, H3)
const ROWS = ['High', 'Middle', 'Low']
/** Names are the pitcher's view, so the first saved column is on his right */
const COLS = ['Right', 'Center', 'Left']

/** Where the mitt goes for a tap: a homer snaps to the middle of its pocket, the rest stay inside the zone */
export function mittFor(call: Call, p: XY): XY {
  const x = Math.max(-ZONE_HALF_W, Math.min(ZONE_HALF_W, p.x))
  const y = Math.max(-ZONE_HALF_H, Math.min(ZONE_HALF_H, p.y))
  if (call === 'HR') return { x: (colOf(x) - 1) * W3, y: (1 - rowOf(y)) * H3 }
  // a called row or column: aim down the middle of it
  if (call === 'Row') return { x, y: (1 - rowOf(y)) * H3 }
  if (call === 'Col') return { x: (colOf(x) - 1) * W3, y }
  return { x, y }
}
/** Pockets that count, 1–9 */
export function pockets(call: Call, m: XY): number[] {
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  const r = rowOf(m.y)
  const c = colOf(m.x)
  return all.filter((z) => (call === '1B' ? true : call === 'Row' ? Math.floor((z - 1) / 3) === r : call === 'Col' ? (z - 1) % 3 === c : z === r * 3 + c + 1))
}
/** The called pockets as one box: [left, right, bottom, top] */
export function callArea(call: Call, m: XY): [number, number, number, number] {
  const c = colOf(m.x)
  const r = rowOf(m.y)
  const L = -ZONE_HALF_W
  const T = ZONE_HALF_H
  const col = call === 'Col' || call === 'HR'
  const row = call === 'Row' || call === 'HR'
  return [col ? L + c * W3 : L, col ? L + (c + 1) * W3 : -L, row ? T - (r + 1) * H3 : -T, row ? T - r * H3 : T]
}
/** Everything he could pick for this call */
export const choices = (call: Call): XY[] => {
  const i = [0, 1, 2]
  if (call === '1B') return [{ x: 0, y: 0 }]
  if (call === 'Row') return i.map((r) => ({ x: 0, y: (1 - r) * H3 }))
  if (call === 'Col') return i.map((c) => ({ x: (c - 1) * W3, y: 0 }))
  return i.flatMap((r) => i.map((c) => ({ x: (c - 1) * W3, y: (1 - r) * H3 })))
}
export const callName = (call: Call, m: XY) => (call === '1B' ? 'Single · Any Pocket' : call === 'Row' ? `Double · ${ROWS[rowOf(m.y)]} Row` : call === 'Col' ? `Double · ${COLS[colOf(m.x)]} Column` : `Homer · Pocket ${seenZone(pockets('HR', m)[0])}`)

/** Any part of the ball touching the called pocket counts, same as a strike */
export function gotIt(call: Call, m: XY, a: XY): boolean {
  if (!isStrike(a.x, a.y)) return false
  const inCol = Math.abs(a.x - (colOf(m.x) - 1) * W3) <= W3 / 2 + BALL_R
  const inRow = Math.abs(a.y - (1 - rowOf(m.y)) * H3) <= H3 / 2 + BALL_R
  return call === '1B' || (call === 'Row' ? inRow : call === 'Col' ? inCol : inRow && inCol)
}
const hitOf = (p: ZPitch & { call: Call }) => gotIt(p.call, { x: p.target_x, y: p.target_y }, { x: p.actual_x, y: p.actual_y })

export type NState = {
  inning: number
  side: 0 | 1
  outs: number
  bases: [boolean, boolean, boolean]
  runs: [number, number]
  /** runs by inning; null = didn't bat */
  line: [(number | null)[], (number | null)[]]
  thrown: [number, number]
  hits: [number, number]
  done: boolean
  /** what the last pitch did */
  last: { text: string; tone: 'gold' | 'good' | 'bad'; runs: number; flip: boolean; /** the board right after the pitch, before the sides switch */ after: Pick<NState, 'inning' | 'side' | 'outs' | 'bases' | 'runs' | 'thrown'> } | null
  /** inning each pitch was thrown in, and the runs it brought home */
  innings: number[]
  got: number[]
}

/** The whole game, worked out from the pitches, so Undo can cross innings */
export function playNine(ps: Pick<NPitch, 'side' | 'call' | 'target_x' | 'target_y' | 'actual_x' | 'actual_y'>[], limit: Limit): NState {
  const s: NState = { inning: 1, side: 0, outs: 0, bases: [false, false, false], runs: [0, 0], line: [Array(INNINGS).fill(null), Array(INNINGS).fill(null)], thrown: [0, 0], hits: [0, 0], done: false, last: null, innings: [], got: [] }
  const caps = typeof limit === 'number' ? [limit, limit] : limit.sides
  const most = (typeof limit === 'number' ? null : limit.half) ?? Infinity
  let half = 0
  const left = (k: 0 | 1) => s.thrown[k] < caps[k]
  const over = () => {
    if (s.inning > INNINGS || (!left(0) && !left(1))) return true
    // home already ahead and the visitors can't bat again
    const awayDone = !left(0) || (s.inning === INNINGS && s.side === 1)
    return awayDone && s.runs[1] > s.runs[0]
  }
  const flip = () => {
    s.outs = 0
    half = 0
    s.bases = [false, false, false]
    do {
      if (s.side === 0) s.side = 1
      else {
        s.side = 0
        s.inning++
      }
    } while (s.inning <= INNINGS && !left(s.side) && left(s.side === 0 ? 1 : 0))
    s.done = over()
  }
  for (const p of ps) {
    if (s.done) break
    const k = s.side
    s.innings.push(s.inning)
    s.thrown[k]++
    half++
    let got = 0
    const hit = hitOf(p as NPitch)
    if (hit) {
      s.hits[k]++
      const n = p.call === '1B' ? 1 : p.call === 'HR' ? 4 : 2
      const next: [boolean, boolean, boolean] = [false, false, false]
      // everyone moves up as many bases as the hit
      ;[...s.bases.map((on, i) => (on ? i : -9)), -1].forEach((b) => {
        if (b === -9) return
        if (b + n >= 3) got++
        else next[b + n] = true
      })
      s.bases = next
      s.runs[k] += got
    } else s.outs++
    s.got.push(got)
    s.line[k][s.inning - 1] = (s.line[k][s.inning - 1] ?? 0) + got
    const after = { inning: s.inning, side: k, outs: s.outs, bases: [...s.bases] as NState['bases'], runs: [...s.runs] as [number, number], thrown: [...s.thrown] as [number, number] }
    const name = p.call === '1B' ? 'Single' : p.call === 'HR' ? 'Home Run' : 'Double'
    s.last = hit ? { text: `${name}!${got ? ` ${got} ${got === 1 ? 'run' : 'runs'} in` : ''}`, tone: p.call === 'HR' ? 'gold' : 'good', runs: got, flip: false, after } : { text: s.outs >= 3 ? '3 outs.' : `Missed. ${s.outs} out`, tone: 'bad', runs: 0, flip: false, after }
    if (s.outs >= 3 || !left(k) || half >= most) {
      s.last.flip = true
      flip()
    } else s.done = over()
  }
  return s
}

const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0)
/** One pitcher's side of it, saved with his session. who: a team game, so only his own pitches count */
export function nineResult(ps: NPitch[], limit: Limit, side: 0 | 1, names: [string, string], who?: string): GameResult {
  const s = playNine(ps, limit)
  const his = (p: NPitch) => p.side === side && (who == null || p.who === who)
  const mine = ps.filter(his)
  const drove = ps.reduce((n, p, i) => n + (his(p) ? (s.got[i] ?? 0) : 0), 0)
  const threw = new Set(ps.flatMap((p, i) => (his(p) ? [s.innings[i]] : [])))
  const of = (c: Call[]) => mine.filter((p) => c.includes(p.call))
  const line = (c: Call[]) => `${of(c).filter(hitOf).length} of ${of(c).length}`
  const him = s.runs[side]
  const them = s.runs[side === 0 ? 1 : 0]
  const calls = ([['Singles', ['1B']], ['Doubles', ['Row', 'Col']], ['Homers', ['HR']]] as [string, Call[]][]).filter(([, c]) => of(c).length >= 3)
  const cold = [...calls].sort((a, b) => of(a[1]).filter(hitOf).length / of(a[1]).length - of(b[1]).filter(hitOf).length / of(b[1]).length)[0]
  const strikes = pct(mine.filter((p) => p.is_strike).length, mine.length)
  return {
    key: 'ninepocket',
    big: `${him}–${them}`,
    label: `${him > them ? 'Win' : him < them ? 'Loss' : 'Tie'} vs. ${names[side === 0 ? 1 : 0]}`,
    value: who == null ? him : drove,
    won: him > them,
    goal: who != null ? `Drove in ${drove} ${drove === 1 ? 'run' : 'runs'}` : s.done ? 'Final' : `Ended in inning ${s.inning}`,
    board: who == null && s.done && limit === NINE.pick.start,
    ...(who != null ? { vs: true } : {}),
    lines: [['Hits', `${mine.filter(hitOf).length} of ${mine.length}`], ['Singles', line(['1B'])], ['Doubles', line(['Row', 'Col'])], ['Homers', line(['HR'])]],
    next: strikes < 55 ? `Get it in the zone first: ${strikes}% strikes today.` : cold ? `${cold[0]}: ${line(cold[1])}. Keep calling them.` : 'Call more doubles and homers next game.',
    card: s.line[side].map((r, i) => (who != null && !threw.has(i + 1) ? { l: String(i + 1), v: '–', t: 'ok' as const } : { l: String(i + 1), v: r == null ? '–' : String(r), t: r == null ? 'ok' : r > 0 ? 'good' : 'ok' })),
  }
}
