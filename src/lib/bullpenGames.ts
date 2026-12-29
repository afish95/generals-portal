/**
 * Bullpen Games: the rules only. Every game plays on the Intended Zones screen (target, then where it landed) and is worked
 * out again from the list of pitches each time, so Undo always works and nothing can drift.
 */
import { NINE } from './ninePocket'
import { playSolo, soloResult, tttNext, type Mark, type TBoard } from './ticTacToe'
import { golfLive, golfNext, golfResult, holeAt, parText, shotText, streak, type GolfLive } from './golf'
import { BALL_R, ZONE_HALF_H, ZONE_HALF_W, byType, fmt1, missDir, pitchCode, pitchName, summarize, type ZPitch } from './bullpen'

export type SoloKey = 'shrink' | 'corners' | 'race2k' | 'putaway' | 'golf' | 'pressure' | 'keizer' | 'tictactoe'
export type GameKey = SoloKey | 'ninepocket' | 'horse'
export type GPitch = ZPitch & { at_bat?: number | null; delivery?: 'Windup' | 'Stretch' | null; hold_s?: number | null }
export type Opts = { n: number; hand: 'R' | 'L'; seed: number; /** Race to 2K: what a lost batter costs */ penalty?: string | null; /** Keizer Pen: fastball, 2nd pitch, 3rd pitch */ types?: string[]; /** Bullpen Golf: he calls his own spot, not the course's pins */ own?: boolean }
type XY = { x: number; y: number }
export type Tone = 'good' | 'ok' | 'bad' | 'gold'
/** Inches, catcher's view: left, right, bottom, top */
export type Area = [number, number, number, number]
export type GameEvent = { text: string; tone: Tone; /** he has to do this before the next pitch */ task?: string }
export type Live = {
  tiles: [string, string][]
  big: [string, string]
  /** what this pitch is for */
  call: string
  /** the app calls the spot */
  target?: XY
  /** he picks from these */
  spots?: (XY & { done: boolean; label: string })[]
  /** how close counts, inches */
  ring: number
  /** the parts of the zone that count for this pitch */
  areas?: Area[]
  /** a circle in the middle of the zone counts, radius in inches */
  disc?: number
  /** the app calls the pitch type */
  type?: string
  event?: GameEvent
  /** Keizer Pen: where he is on the climb */
  climb?: Climb
  /** Bullpen Golf: the hole and the card */
  golf?: GolfLive
  /** Tic-Tac-Toe: who owns what. He has to call an open square */
  ttt?: TBoard & { winner: 0 | 1 | null }
  done: boolean
}
/** rank: the best finish still open to him (or the one he got), an index into KEIZER_ENDS. left: pitches before he drops a place */
export type Climb = { level: number; cleared: number; hits: number; need: number; used: number; rank: number; left: number; done: boolean; champ: boolean }
/** Saved with the session (bullpen_sessions.game), so a report never has to replay old rules */
export type GameResult = { key: GameKey; big: string; label: string; value: number; won: boolean | null; goal: string; board: boolean; lines: [string, string][]; next: string; card?: { l: string; v: string; t: Tone; /** golf: par for the hole */ p?: number }[]; tasks?: number; /** played against somebody */ vs?: boolean; /** Tic-Tac-Toe: the final board */ grid?: Mark[]; row?: number[] | null }

export type Game = {
  key: SoloKey
  title: string
  goal: string
  rules: string[]
  /** the one setup choice */
  pick: { label: string; options: number[]; start: number; unit?: string }
  penalty?: string[]
  better: 'high' | 'low'
  /** how a score reads on a leaderboard */
  show: (v: number) => string
  live: (ps: GPitch[], o: Opts, type: string) => Live
  result: (ps: GPitch[], o: Opts) => Omit<GameResult, 'key' | 'next' | 'board'>
  next?: (ps: GPitch[], o: Opts) => string | null
}

/** Same seed, same draw: a game doesn't change its mind when a pitch is undone */
export const draw = (seed: number, i: number) => {
  let t = (seed + Math.imul(i + 1, 0x6d2b79f5)) | 0
  t = Math.imul(t ^ (t >>> 15), 1 | t)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0)
const last = <T,>(a: T[]) => a[a.length - 1]
const inch = (v: number) => `${v}″`

// ---------- Shrink the Ring ----------
export const RINGS = [14, 12, 10, 8, 7, 6, 5, 4, 3]
const shrink = (ps: GPitch[]) => {
  let at = 0
  const hits = new Map<number, number>()
  let ev: GameEvent | undefined
  for (const p of ps) {
    const r = RINGS[at]
    if (p.miss_in <= r) {
      hits.set(r, (hits.get(r) || 0) + 1)
      at = Math.min(RINGS.length - 1, at + 1)
      ev = { text: `Hit! Ring is now ${inch(RINGS[at])}`, tone: 'good' }
    } else {
      at = Math.max(0, at - 1)
      ev = { text: `Missed. Ring is now ${inch(RINGS[at])}`, tone: 'bad' }
    }
  }
  const held = [...RINGS].reverse().find((r) => (hits.get(r) || 0) >= 2) ?? null
  const small = [...RINGS].reverse().find((r) => hits.has(r)) ?? null
  return { ring: RINGS[at], held, small, hits: [...hits.values()].reduce((a, b) => a + b, 0), ev }
}

// ---------- Four Corners ----------
const CORNER_RING = 9
const CORNERS = [
  // names are the pitcher's view, spots are saved (catcher's view) inches
  { x: 7, y: 10, label: 'Up Left' },
  { x: -7, y: 10, label: 'Up Right' },
  { x: 7, y: -10, label: 'Down Left' },
  { x: -7, y: -10, label: 'Down Right' },
]
const cornerOf = (p: XY) => CORNERS.reduce((b, c, i) => (Math.hypot(c.x - p.x, c.y - p.y) < Math.hypot(CORNERS[b].x - p.x, CORNERS[b].y - p.y) ? i : b), 0)
const corners = (ps: GPitch[], need: number) => {
  const c = CORNERS.map(() => ({ hits: 0, n: 0 }))
  let ev: GameEvent | undefined
  for (const p of ps) {
    const i = cornerOf({ x: p.target_x, y: p.target_y })
    c[i].n++
    if (p.miss_in <= CORNER_RING) {
      c[i].hits++
      ev = c[i].hits === need ? { text: `${CORNERS[i].label} is yours!`, tone: 'gold' } : { text: `Hit! ${need - c[i].hits} more ${CORNERS[i].label}`, tone: 'good' }
    } else ev = { text: `Missed by ${p.miss_in.toFixed(1)}″`, tone: 'bad' }
  }
  return { c, ev, left: c.reduce((s, x) => s + Math.max(0, need - x.hits), 0) }
}
const cornerCap = (need: number) => need * 14

// ---------- At-bats ----------
const race = (ps: GPitch[], o: Opts) => {
  const abs: { k: number; b: number; won: boolean | null }[] = [{ k: 0, b: 0, won: null }]
  let ev: GameEvent | undefined
  for (const p of ps) {
    let a = last(abs)
    if (a.won != null) abs.push((a = { k: 0, b: 0, won: null }))
    if (p.is_strike) a.k++
    else a.b++
    a.won = a.k === 2 ? true : a.b === 2 ? false : null
    ev = a.won === true ? { text: 'Two strikes. You win!', tone: 'good' } : a.won === false ? { text: 'Behind. Hitter wins', tone: 'bad', task: o.penalty || undefined } : { text: p.is_strike ? 'Strike' : 'Ball', tone: p.is_strike ? 'ok' : 'bad' }
  }
  const over = abs.filter((a) => a.won != null)
  const cur = last(abs)
  return { abs: over, won: over.filter((a) => a.won).length, now: cur.won == null ? cur : { k: 0, b: 0, won: null }, ev }
}
/** The first pitch to each hitter */
const firstPitches = (ps: GPitch[], o: Opts) => {
  const ab = atBats('race2k', ps, o)
  return ps.filter((_, i) => ab[i] !== ab[i - 1])
}
/** Which at-bat each pitch belongs to, for saving */
export function atBats(key: GameKey, ps: GPitch[], o: Opts): (number | null)[] {
  if (key === 'keizer') return ps.map((_, i) => keizer(ps.slice(0, i), o).at + 1)
  if (key !== 'race2k' && key !== 'putaway') return ps.map(() => null)
  return ps.map((_, i) => (key === 'race2k' ? race(ps.slice(0, i), o).abs.length : putaway(ps.slice(0, i), o).abs.length) + 1)
}

const PUT_RING = 8
type PutEnd = 'K' | 'Walk' | 'Hit'
const startCount = (o: Opts, i: number) => (draw(o.seed, i) < 0.5 ? 0 : 1)
const putaway = (ps: GPitch[], o: Opts) => {
  const abs: { b: number; end: PutEnd | null; n: number }[] = [{ b: startCount(o, 0), end: null, n: 0 }]
  let ev: GameEvent | undefined
  for (const p of ps) {
    let a = last(abs)
    if (a.end) abs.push((a = { b: startCount(o, abs.length), end: null, n: 0 }))
    a.n++
    const heart = Math.abs(p.actual_x) <= ZONE_HALF_W * 0.67 && Math.abs(p.actual_y) <= ZONE_HALF_H * 0.67
    if (p.miss_in <= PUT_RING) {
      a.end = 'K'
      ev = { text: 'Strikeout!', tone: 'gold' }
    } else if (!p.is_strike) {
      a.b++
      if (a.b >= 4) a.end = 'Walk'
      ev = a.end ? { text: 'Ball four. He walks', tone: 'bad' } : { text: `Ball ${a.b}`, tone: 'bad' }
    } else if (heart) {
      a.end = 'Hit'
      ev = { text: 'Too much plate. Base hit', tone: 'bad' }
    } else ev = { text: 'Foul ball. Still alive', tone: 'ok' }
  }
  const over = abs.filter((a) => a.end)
  const cur = last(abs)
  return { abs: over, ks: over.filter((a) => a.end === 'K').length, balls: cur.end ? startCount(o, abs.length) : cur.b, ev }
}
/** Two-strike spots, catcher's view. Glove side is right for a righty. */
export function putSpot(type: string, hand: 'R' | 'L', i: number, seed: number): XY & { say: string } {
  const g = hand === 'R' ? 1 : -1
  const c = pitchCode(type)
  if (c === 'CB') return { x: 0, y: -15, say: 'Bury It' }
  if (c === 'SL' || c === 'SW') return { x: g * 10, y: -12, say: 'Low, Glove Side' }
  if (c === 'CH' || c === 'SPL') return { x: -g * 6, y: -14, say: 'Low, Arm Side' }
  if (c === 'SI') return { x: -g * 8, y: -10, say: 'Low, Arm Side' }
  if (c === 'CT') return { x: g * 9, y: -4, say: 'Off Glove Edge' }
  return draw(seed + 99, i) < 0.5 ? { x: 0, y: 14, say: 'Above the Zone' } : { x: g * 8, y: -10, say: 'Low Glove Corner' }
}

// ---------- Pressure Pen ----------
export const PRESSURE_GOAL = 62
const JUMPS = '3 Squat Jumps'

// ---------- Keizer Pen (Coach's sheet) ----------
type KStep = { series: 0 | 1 | 2; need: number; name: 'Box' | 'Glove' | 'Arm' | 'Glove or Arm' | 'Up' | 'Bury' }
const KEIZER: KStep[] = [
  { series: 0, need: 3, name: 'Box' },
  { series: 0, need: 2, name: 'Glove' },
  { series: 0, need: 2, name: 'Arm' },
  { series: 0, need: 2, name: 'Up' },
  ...([1, 2] as const).flatMap((series) => (['Box', 'Glove or Arm', 'Bury'] as const).map((name) => ({ series, need: 2, name }))),
]
export const KEIZER_TRIES = 8
/** Box: a 16″ circle in the very middle (Coach), inches from center */
const BOX_R = 8
const W = ZONE_HALF_W
const HH = ZONE_HALF_H
/** Glove side is right from the catcher for a righty. Starts 2″ off center, runs out to the blue band (Coach) */
const half = (g: 1 | -1): Area => (g === 1 ? [2, W + 4, -HH, HH] : [-W - 4, -2, -HH, HH])
const kAreas = (s: KStep, hand: 'R' | 'L'): Area[] => {
  const g = hand === 'R' ? 1 : -1
  if (s.name === 'Glove') return [half(g)]
  if (s.name === 'Arm') return [half(-g as 1 | -1)]
  if (s.name === 'Glove or Arm') return [half(1), half(-1)]
  // up: top third and the 4″ above it. Bury: under the knees, dirt included (Coach)
  if (s.name === 'Up') return [[-W, W, HH / 3, HH + 4]]
  if (s.name === 'Bury') return [[-W - 4, W + 4, -HH - 25, -HH]]
  return [[-W, W, -HH, HH]]
}
const mid = ([l, r, b, t]: Area): XY => ({ x: (l + r) / 2, y: (b + t) / 2 })
const kSpot = (s: KStep, a: Area): XY => (s.name === 'Bury' ? { x: 0, y: -HH - 5 } : s.name === 'Up' ? { x: 0, y: 10 } : s.name === 'Box' ? { x: 0, y: 0 } : { x: Math.sign(mid(a).x) * 7, y: 0 })
const inside = ([l, r, b, t]: Area, p: XY) => p.x >= l - BALL_R && p.x <= r + BALL_R && p.y >= b - BALL_R && p.y <= t + BALL_R
/** The ball touched the outline of the zone: the strings */
export const onString = (p: XY) => inside([-W, W, -HH, HH], p) && !(Math.abs(p.x) < W - BALL_R && Math.abs(p.y) < HH - BALL_R)
const keizer = (ps: GPitch[], o: Opts) => {
  const steps = KEIZER.map((s) => ({ ...s, hits: 0, n: 0, end: null as 'done' | 'string' | 'out' | null }))
  let at = 0
  let ev: GameEvent | undefined
  for (const p of ps) {
    const s = steps[at]
    if (!s) break
    s.n++
    const a = { x: p.actual_x, y: p.actual_y }
    const areas = kAreas(s, o.hand)
    // glove or arm: he picked a side with his target
    const want = areas.length > 1 ? areas.filter((q) => Math.sign(mid(q).x) === Math.sign(p.target_x || 1)) : areas
    const hit = s.name === 'Box' ? Math.hypot(a.x, a.y) <= BOX_R + BALL_R : want.some((q) => inside(q, a))
    if (hit) s.hits++
    s.end = onString(a) ? 'string' : s.hits >= s.need ? 'done' : s.n >= KEIZER_TRIES ? 'out' : null
    ev = s.end === 'string' ? { text: `Hit a String! Level ${at + 1} Cleared`, tone: 'gold' } : s.end === 'done' ? { text: `Level ${at + 1} Cleared`, tone: 'good' } : s.end === 'out' ? { text: '8 Tries. Move On', tone: 'bad' } : hit ? { text: `Yes! ${s.need - s.hits} more`, tone: 'good' } : { text: 'No', tone: 'bad' }
    if (s.end) at++
  }
  return { steps, at, ev }
}
/** Coach's sheet: the fewer pitches, the better he finishes at state */
export const KEIZER_ENDS = [
  { max: 23, name: 'State Champs', short: 'State Champs' },
  { max: 28, name: 'Semifinals', short: 'Semifinals' },
  { max: 33, name: 'Quarterfinals', short: 'Quarterfinals' },
  { max: 38, name: 'Made the Playoffs', short: 'Playoffs' },
  { max: 999, name: 'Didn’t Make It', short: 'No Playoffs' },
]
/** Past this he can't make the playoffs, so the pen is over */
export const KEIZER_CAP = 38
const finish = (n: number) => KEIZER_ENDS.findIndex((e) => n <= e.max)
/** 0 through pitch 22, then a little further with every pitch to 1 at the last one */
export const keizerSlip = (used: number) => Math.max(0, Math.min(1, (used - KEIZER_ENDS[0].max + 1) / (KEIZER_CAP - KEIZER_ENDS[0].max + 1)))
const climb = (ps: GPitch[], k: ReturnType<typeof keizer>): Climb => {
  const s = k.steps[Math.min(k.at, 9)]
  const all = k.at >= 10
  const used = ps.length
  const done = all || used >= KEIZER_CAP
  // not done yet: the soonest he can finish is on the next pitch
  const rank = all ? finish(used) : done ? 4 : finish(used + 1)
  return { level: Math.min(10, k.at + 1), cleared: k.at, hits: s.hits, need: s.need, used, rank, left: done ? 0 : KEIZER_ENDS[rank].max - used, done, champ: all && rank === 0 }
}

export const GAMES: Record<SoloKey, Game> = {
  shrink: {
    key: 'shrink',
    title: 'Shrink the Ring',
    goal: 'Hold the smallest ring you can.',
    rules: ['Hit the ring and it shrinks.', 'Miss and it grows.', 'Your score is the smallest ring you hit twice.'],
    pick: { label: 'Pitches', options: [15, 20, 25], start: 20 },
    better: 'low',
    show: (v) => (v > 14 ? '–' : inch(v)),
    live: (ps, o) => {
      const s = shrink(ps)
      return { tiles: [['Left', String(Math.max(0, o.n - ps.length))], ['Hits', String(s.hits)], ['Smallest', s.small ? inch(s.small) : '–'], ['Best Held', s.held ? inch(s.held) : '–']], big: ['Ring', inch(s.ring)], call: `Land it within ${inch(s.ring)}`, ring: s.ring, event: s.ev, done: ps.length >= o.n }
    },
    result: (ps) => {
      const s = shrink(ps)
      return { big: s.held ? inch(s.held) : 'No Ring', label: s.held ? 'Smallest Ring Held' : 'Hit a ring twice to score', value: s.held ?? 99, won: s.held != null && s.held <= 8, goal: 'Goal: 8″ or smaller', lines: [['Hits', `${s.hits} of ${ps.length}`], ['Smallest Hit', s.small ? inch(s.small) : '–']] }
    },
  },
  corners: {
    key: 'corners',
    title: 'Four Corners',
    goal: 'Own all four corners in the fewest pitches.',
    rules: ['Tap the corner you’re going for.', `Land within ${CORNER_RING}″ to hit it.`, 'Close out every corner to win.'],
    pick: { label: 'Hits per Corner', options: [1, 2, 3], start: 2 },
    better: 'low',
    show: (v) => (v >= 99 ? '–' : `${v} pitches`),
    live: (ps, o) => {
      const s = corners(ps, o.n)
      const cap = cornerCap(o.n)
      return {
        tiles: s.c.map((c, i) => [CORNERS[i].label, `${Math.min(o.n, c.hits)}/${o.n}`] as [string, string]),
        big: ['Pitches', String(ps.length)],
        call: `${s.left} ${s.left === 1 ? 'hit' : 'hits'} to go`,
        spots: CORNERS.map((c, i) => ({ ...c, done: s.c[i].hits >= o.n })),
        ring: CORNER_RING,
        event: s.ev,
        done: s.left === 0 || ps.length >= cap,
      }
    },
    result: (ps, o) => {
      const s = corners(ps, o.n)
      const won = s.left === 0
      return { big: won ? String(ps.length) : `${4 * o.n - s.left}/${4 * o.n}`, label: won ? 'Pitches to Own All Four' : 'Corner Hits', value: won ? ps.length : 99, won, goal: 'Goal: close all four', lines: s.c.map((c, i) => [CORNERS[i].label, c.n ? `${pct(c.hits, c.n)}% (${c.hits}/${c.n})` : '–']) }
    },
    next: (ps, o) => {
      const w = corners(ps, o.n).c.map((c, i) => ({ i, r: c.n >= 2 ? c.hits / c.n : 9, n: c.n })).sort((a, b) => a.r - b.r)[0]
      return w.r < 0.6 ? `${CORNERS[w.i].label} took the most work. Start there next time.` : null
    },
  },
  race2k: {
    key: 'race2k',
    title: 'Race to 2K',
    goal: 'Get to 2 strikes before 2 balls.',
    rules: ['2 strikes first: you win the hitter.', '2 balls first: he wins.', 'Win 5 of 8.'],
    pick: { label: 'Hitters', options: [6, 8, 10], start: 8 },
    penalty: ['Sprint', 'Burpee'],
    better: 'high',
    show: (v) => `${v}%`,
    live: (ps, o) => {
      const s = race(ps, o)
      const f = s.abs.length
      return { tiles: [['Hitter', `${Math.min(o.n, f + 1)}/${o.n}`], ['Balls', String(s.now.b)], ['Strikes', String(s.now.k)], ['Lost', String(f - s.won)]], big: ['Won', String(s.won)], call: `Hitter ${Math.min(o.n, f + 1)} · ${s.now.b}-${s.now.k}`, ring: 4, event: s.ev, done: f >= o.n }
    },
    result: (ps, o) => {
      const s = race(ps, o)
      const f = s.abs.length
      const need = Math.ceil(0.6 * o.n)
      const first = firstPitches(ps, o)
      return { big: `${s.won}/${f}`, label: 'Hitters Won', value: pct(s.won, f), won: s.won >= need, goal: `Goal: ${need} of ${o.n}`, lines: [['First-Pitch Strikes', `${pct(first.filter((p) => p.is_strike).length, first.length)}%`], ['Strikes', `${pct(ps.filter((p) => p.is_strike).length, ps.length)}%`], ...(o.penalty ? ([[`${o.penalty}s`, String(f - s.won)]] as [string, string][]) : [])], card: s.abs.map((a, i) => ({ l: String(i + 1), v: a.won ? 'W' : 'L', t: a.won ? 'good' : 'bad' })), tasks: o.penalty ? f - s.won : undefined }
    },
    next: (ps, o) => {
      const f = firstPitches(ps, o)
      const k = f.filter((p) => p.is_strike).length
      return f.length >= 5 && k / f.length < 0.6 ? `Strike one. You got it on ${k} of ${f.length} hitters.` : null
    },
  },
  putaway: {
    key: 'putaway',
    title: 'Put Away (2K Execution)',
    goal: 'Two strikes. Finish him.',
    rules: ['Every hitter starts 0-2 or 1-2.', `Land within ${PUT_RING}″ of the mitt: strikeout.`, 'Ball four or a pitch down the middle: he wins.'],
    pick: { label: 'Hitters', options: [6, 8, 10], start: 8 },
    better: 'high',
    show: (v) => `${v}% K`,
    live: (ps, o, type) => {
      const s = putaway(ps, o)
      const f = s.abs.length
      const t = putSpot(type, o.hand, f, o.seed)
      return { tiles: [['Hitter', `${Math.min(o.n, f + 1)}/${o.n}`], ['Count', `${s.balls}-2`], ['Walks', String(s.abs.filter((a) => a.end === 'Walk').length)], ['Hits', String(s.abs.filter((a) => a.end === 'Hit').length)]], big: ['K’s', String(s.ks)], call: `${s.balls}-2 · ${t.say}`, target: { x: t.x, y: t.y }, ring: PUT_RING, event: s.ev, done: f >= o.n }
    },
    result: (ps, o) => {
      const s = putaway(ps, o)
      const f = s.abs.length
      const need = Math.ceil(0.75 * o.n)
      return { big: `${s.ks}/${f}`, label: 'Strikeouts', value: pct(s.ks, f), won: s.ks >= need, goal: `Goal: ${need} of ${o.n}`, lines: [['Pitches per Hitter', f ? (ps.length / f).toFixed(1) : '–'], ['Walks', String(s.abs.filter((a) => a.end === 'Walk').length)], ['Hits', String(s.abs.filter((a) => a.end === 'Hit').length)]], card: s.abs.map((a, i) => ({ l: String(i + 1), v: a.end === 'K' ? 'K' : a.end === 'Walk' ? 'BB' : 'H', t: a.end === 'K' ? 'good' : 'bad' })) }
    },
  },
  golf: {
    key: 'golf',
    title: 'Bullpen Golf',
    goal: 'One pitch a hole. Closer to the pin, lower your score.',
    rules: ['Throw at the pin.', 'On the green: par or better.', 'Bunker or rough: bogey. Water or trees: double.'],
    pick: { label: 'Holes', options: [9, 18], start: 18 },
    better: 'low',
    show: parText,
    live: (ps, o) => {
      const g = golfLive(ps, o.n)
      const i = ps.length - 1
      const run = streak(ps)
      const ev = i < 0 ? undefined : shotText(i, ps[i])
      return { tiles: [], big: ['Score', ''], call: o.own ? `Par ${holeAt(g.hole).par} · Call your pin` : g.call, target: o.own || g.done ? undefined : holeAt(g.hole).pin, ring: 12, golf: g, event: ev && run > 1 && !/One/.test(ev.text) ? { ...ev, text: `${ev.text} ${run} in a Row` } : ev, done: g.done }
    },
    result: (ps, o) => golfResult(ps, o.n),
    next: golfNext,
  },
  keizer: {
    key: 'keizer',
    title: 'Keizer Pen - Road to State',
    goal: 'Win state in 23 pitches. After that, every pitch you slip.',
    rules: ['Hit the lit-up area to clear a level. Clear all 10.', 'Hit a string (the edge of the zone) and skip ahead.', `${KEIZER_TRIES} tries on a level, then you move on. ${KEIZER_CAP} pitches total.`],
    pick: { label: 'Steps', options: [10], start: 10 },
    better: 'low',
    show: (v) => (v >= 99 ? '–' : `${v} pitches`),
    live: (ps, o) => {
      const k = keizer(ps, o)
      const done = k.at >= k.steps.length || ps.length >= KEIZER_CAP
      const s = k.steps[Math.min(k.at, k.steps.length - 1)]
      const type = (o.types || ['FB', 'CH', 'CB'])[s.series]
      const areas = kAreas(s, o.hand)
      const spots = areas.map((a) => ({ ...kSpot(s, a), done: false, label: '' }))
      return {
        tiles: [['Step', `${Math.min(10, k.at + 1)}/10`], ['Hits', `${s.hits}/${s.need}`], ['Try', `${Math.min(KEIZER_TRIES, s.n + 1)}/${KEIZER_TRIES}`], ['Strings', String(k.steps.filter((x) => x.end === 'string').length)]],
        big: ['Pitches', String(ps.length)],
        call: `${pitchName(type)} · ${s.name}`,
        climb: climb(ps, k),
        ...(spots.length > 1 ? { spots } : { target: { x: spots[0].x, y: spots[0].y } }),
        ring: 4,
        areas: done || s.name === 'Box' ? [] : areas,
        disc: !done && s.name === 'Box' ? BOX_R : undefined,
        type,
        event: k.ev,
        done,
      }
    },
    result: (ps, o) => {
      const k = keizer(ps, o)
      const fin = k.at >= k.steps.length
      const names = (o.types || ['FB', 'CH', 'CB']).map(pitchName)
      return {
        big: String(ps.length),
        label: fin ? KEIZER_ENDS[finish(ps.length)].name : ps.length >= KEIZER_CAP ? `Didn’t Make It · Level ${k.at + 1}` : `Pitches · Stopped at Level ${k.at + 1}`,
        value: fin ? ps.length : 99,
        won: fin && ps.length <= 38,
        goal: `Goal: ${KEIZER_CAP} pitches or fewer`,
        lines: [...k.steps.filter((s) => s.n).map((s) => [`${names[s.series]} · ${s.need} ${s.name}`, s.end === 'string' ? `String in ${s.n}` : s.end === 'done' ? `✓ in ${s.n}` : s.end === 'out' ? `${s.hits} of ${s.need}` : '–'] as [string, string])],
      }
    },
    next: (ps, o) => {
      const s = keizer(ps, o).steps.filter((x) => x.end).sort((a, b) => b.n - b.need - (a.n - a.need))[0]
      return s && s.n - s.need >= 3 ? `${pitchName((o.types || ['FB', 'CH', 'CB'])[s.series])} · ${s.name}: it took ${s.n} pitches, your most today.` : null
    },
  },
  pressure: {
    key: 'pressure',
    title: 'Pressure Pen',
    goal: `Throw ${PRESSURE_GOAL}% strikes with tired legs.`,
    rules: [`${JUMPS} after every 3 pitches.`, 'Get right back on the mound.', `${PRESSURE_GOAL}% strikes or more wins.`],
    pick: { label: 'Pitches', options: [15, 21, 30], start: 21 },
    better: 'high',
    show: (v) => `${v}%`,
    live: (ps, o) => {
      const k = ps.filter((p) => p.is_strike).length
      const need = Math.max(0, Math.ceil((PRESSURE_GOAL / 100) * o.n) - k)
      const left = Math.max(0, o.n - ps.length)
      const set = ps.length > 0 && ps.length % 3 === 0 && left > 0
      return { tiles: [['Thrown', String(ps.length)], ['Left', String(left)], ['Strikes', String(k)], ['Need', String(need)]], big: ['Strike %', ps.length ? `${pct(k, ps.length)}%` : '–'], call: need === 0 ? 'Goal reached. Keep pounding' : need > left ? 'Finish strong' : `${need} strikes in ${left} pitches`, ring: 4, event: ps.length ? { text: last(ps).is_strike ? 'Strike' : 'Ball', tone: last(ps).is_strike ? 'good' : 'bad', task: set ? JUMPS : undefined } : undefined, done: ps.length >= o.n }
    },
    result: (ps) => {
      const k = (a: GPitch[]) => pct(a.filter((p) => p.is_strike).length, a.length)
      const v = k(ps)
      const after = ps.filter((_, i) => i >= 3 && i % 3 === 0)
      const sets = Math.max(0, Math.ceil(ps.length / 3) - 1)
      return { big: `${v}%`, label: 'Strikes', value: v, won: v >= PRESSURE_GOAL, goal: `Goal: ${PRESSURE_GOAL}%`, lines: [['First Pitch After Jumps', after.length ? `${k(after)}%` : '–'], ['All Other Pitches', `${k(ps.filter((_, i) => i < 3 || i % 3 !== 0))}%`], ['Squat Jumps', String(sets * 3)]], tasks: sets }
    },
    next: (ps) => {
      const after = ps.filter((_, i) => i >= 3 && i % 3 === 0)
      const rest = ps.filter((_, i) => i < 3 || i % 3 !== 0)
      const k = (a: GPitch[]) => pct(a.filter((p) => p.is_strike).length, a.length)
      return after.length >= 4 && k(after) + 15 <= k(rest) ? 'The first pitch after jumps got away. Take one breath before you start.' : null
    },
  },
  tictactoe: {
    key: 'tictactoe',
    title: 'Tic-Tac-Toe',
    goal: 'Get 3 in a row before the hitter does.',
    rules: ['Call an open square, then hit it.', 'Hit: it’s yours. Every {n} misses, he gets one.', '3 in a row wins. Full board? Most squares.'],
    pick: { label: 'Misses Before He Gets a Square', options: [4, 3, 2], start: 3 },
    better: 'low',
    show: (v) => `${v} pitches`,
    live: (ps, o) => {
      const s = playSolo(ps, o)
      const hits = ps.length - s.misses
      return { tiles: [['Pitches', String(ps.length)], ['You', String(s.count[0])], ['Hitter', String(s.count[1])], ['Misses', `${s.done ? 0 : s.misses % o.n}/${o.n}`]], big: ['Hit %', ps.length ? `${pct(hits, ps.length)}%` : '–'], call: 'Call an open square', ring: 4, event: s.ev, done: s.done, ttt: { ...s.board, winner: s.winner } }
    },
    result: soloResult,
    next: tttNext,
  },
}

/** What the tool lists need to know about any game */
export const gameInfo = (k: GameKey): Pick<Game, 'better' | 'show'> & { pick: { label: string; start: number } } =>
  k === 'horse' ? { better: 'low', show: (v) => `${v} letters`, pick: { label: 'Pitches Each', start: 30 } } : k === 'ninepocket' ? { better: 'high', show: (v) => `${v} ${v === 1 ? 'run' : 'runs'}`, pick: NINE.pick } : GAMES[k]

/** One thing to work on: the game's own read first, then the pitch that missed most, then where he misses. */
export function workOn(g: Game, ps: GPitch[], o: Opts): string {
  const own = g.next?.(ps, o)
  if (own) return own
  const all = summarize(ps, 'All')
  const rows = byType(ps).filter((r) => r.n >= 4 && r.avgMiss != null).sort((a, b) => b.avgMiss! - a.avgMiss!)
  if (rows.length > 1 && rows[0].avgMiss! - rows[rows.length - 1].avgMiss! >= 2) return `${rows[0].label}: it missed by ${fmt1(rows[0].avgMiss, '″')} on average, your most today.`
  const dir = all.commonMiss
  const n = ps.filter((p) => missDir(p.miss_x, p.miss_y) === dir).length
  if (dir && dir !== 'On Target' && ps.length >= 8 && n / ps.length >= 0.3) return `Your miss is ${dir}: ${n} of ${ps.length} pitches.`
  return `Beat today’s ${fmt1(all.avgMiss, '″')} average miss.`
}

export function finishGame(g: Game, ps: GPitch[], o: Opts): GameResult {
  const r = g.result(ps, o)
  // only full games at the standard length go on the team board
  return { key: g.key, ...r, next: workOn(g, ps, o), board: o.n === g.pick.start && g.live(ps, o, 'FB').done && r.value !== 99 }
}

export type DeliveryMode = 'off' | 'Windup' | 'Stretch' | 'mix'
/** What he has to throw from on pitch i */
export function deliveryFor(mode: DeliveryMode, holds: boolean, seed: number, i: number): { delivery: 'Windup' | 'Stretch' | null; hold: number | null } {
  if (mode === 'off') return { delivery: null, hold: null }
  const d = mode === 'mix' ? (draw(seed + 7, i) < 0.5 ? 'Windup' : 'Stretch') : mode
  return { delivery: d, hold: d === 'Stretch' && holds ? 1 + Math.floor(draw(seed + 31, i) * 5) : null }
}
