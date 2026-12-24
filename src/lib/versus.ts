/**
 * Two players, one phone. Any Bullpen Game that takes turns: each side plays the real game with its own pitches, and this
 * decides whose turn it is and who's winning. Worked out from the pitch list, so Undo always works.
 */
import { fmt1 } from './bullpen'
import { GAMES, atBats, finishGame, type GPitch, type GameKey, type GameResult, type Live, type Opts, type SoloKey, type Tone } from './bullpenGames'

export type Side = 0 | 1
export type VKey = Exclude<SoloKey, 'pressure'>
export type VPitch = GPitch & { side: Side }
/** Games that can be played 1 on 1. 9-Pocket and HORSE are always 1 on 1 */
export const VERSUS: VKey[] = ['golf', 'race2k', 'putaway', 'corners', 'keizer', 'shrink']
export const isVersus = (k: GameKey | null): k is VKey => !!k && (VERSUS as string[]).includes(k)
export const hasTwo = (k: GameKey | null) => isVersus(k) || k === 'ninepocket' || k === 'horse'

/** How each one is won, and how long it is */
export const VS: Record<VKey, { rules: string[]; pick?: { label: string; options: number[]; start: number }; score: string }> = {
  golf: { rules: ['First guy calls the spot. You both throw to it.', 'Closest wins the hole.', 'Win a hole, call the next one.'], pick: { label: 'Holes', options: [9, 18], start: 9 }, score: 'Holes' },
  race2k: { rules: ['Trade hitters.', '2 strikes before 2 balls wins the hitter.', 'Most hitters won. Tied? Extra hitters.'], pick: { label: 'Hitters Each', options: [6, 8, 10], start: 8 }, score: 'Won' },
  putaway: { rules: ['Trade hitters. You both get the same counts.', 'Land within 8″ of the mitt: strikeout.', 'Most strikeouts. Tied? Extra hitters.'], pick: { label: 'Hitters Each', options: [6, 8, 10], start: 8 }, score: 'K’s' },
  corners: { rules: ['Trade pitches.', 'Land within 9″ to hit your corner.', 'First to own all four wins.'], pick: { label: 'Hits per Corner', options: [1, 2, 3], start: 2 }, score: 'Hits' },
  keizer: { rules: ['Trade pitches. Same 10 levels.', 'Hit a string and skip ahead.', 'First to clear all 10 wins state.'], score: 'Level' },
  shrink: { rules: ['Trade pitches. You each have your own ring.', 'A hit shrinks it. A miss grows it.', 'Smallest ring hit twice wins.'], pick: { label: 'Pitches Each', options: [10, 15, 20], start: 15 }, score: 'Best' },
}
/** Extra holes or hitters before it's called a tie */
const EXTRA = 5

export type VState = {
  turn: Side
  done: boolean
  winner: Side | null
  /** the number on the board, and a line under the name */
  score: [string, string]
  sub: [string, string]
  /** hole 4 of 9, hitter 3 of 8 */
  round: string
  /** the game in front of the guy who's up */
  live: Live
  /** golf: the spot both guys throw to */
  spot?: { x: number; y: number }
  last?: { text: string; tone: Tone }
  /** golf holes: who took each one. null = halved */
  holes: (Side | null)[]
  extra: number
}

export const sideOf = (ps: VPitch[], k: Side): VPitch[] => ps.filter((p) => p.side === k)
const other = (k: Side): Side => (k === 0 ? 1 : 0)
const mean = (ps: GPitch[]) => (ps.length ? ps.reduce((a, p) => a + p.miss_in, 0) / ps.length : 99)
/** Hitters finished */
const faced = (key: VKey, ps: GPitch[], o: Opts) => (ps.length ? (atBats(key, [...ps, ps[0]], o).pop() ?? 1) - 1 : 0)

/** opts: each side's own hand, pitches and seed. type: what the guy who's up is throwing */
export function versus(key: VKey, ps: VPitch[], opts: [Opts, Opts], names: [string, string], types: [string, string]): VState {
  const g = GAMES[key]
  const mine = [sideOf(ps, 0), sideOf(ps, 1)] as const
  const n = opts[0].n
  const end = ps[ps.length - 1]
  const at = (k: Side, more = 0): Live => g.live(mine[k], { ...opts[k], n: n + more }, types[k])
  const lead = (a: number, b: number): Side | null => (a > b ? 0 : b > a ? 1 : null)
  const heard = (more = 0) => { const e = end && at(end.side, more).event; return e ? { text: `${names[end.side]}: ${e.text}`, tone: e.tone } : undefined }

  if (key === 'golf') {
    const holes: (Side | null)[] = []
    let first: Side = 0
    for (let i = 0; i + 1 < ps.length; i += 2) {
      const [a, b] = [ps[i], ps[i + 1]]
      const won = a.miss_in === b.miss_in ? null : a.miss_in < b.miss_in ? a.side : b.side
      holes.push(won)
      if (won != null) first = won
    }
    const w = [0, 1].map((k) => holes.filter((x) => x === k).length)
    const played = holes.length
    const half = ps.length % 2 === 1
    // closed out early, or settled in extra holes
    const over = !half && (Math.abs(w[0] - w[1]) > Math.max(0, n - played) || played >= n + EXTRA)
    const turn = half ? other(end.side) : first
    const live = at(turn, 99)
    const best = half ? end.miss_in : null
    const now = Math.min(over ? played : played + 1, n + EXTRA)
    return {
      turn, done: over, winner: over ? lead(w[0], w[1]) : null, score: [String(w[0]), String(w[1])],
      sub: [0, 1].map((k) => (half && end.side === k ? `${fmt1(end.miss_in, '″')} to beat` : '')) as [string, string],
      round: now > n ? `Extra Hole ${now - n}` : `Hole ${now}/${n}`,
      live: { ...live, call: best != null ? `Same spot. Beat ${fmt1(best, '″')}` : 'Call the spot for this hole', ring: best != null ? Math.max(1, Math.min(20, best)) : 4 },
      spot: half ? { x: end.target_x, y: end.target_y } : undefined,
      last: !end ? undefined : half ? { text: `${names[end.side]}: ${fmt1(end.miss_in, '″')}`, tone: end.miss_in <= 8 ? 'good' : 'ok' } : holes[played - 1] == null ? { text: 'Halved', tone: 'ok' } : { text: `${names[holes[played - 1]!]} wins the hole`, tone: 'gold' },
      holes, extra: Math.max(0, played - n),
    }
  }

  if (key === 'race2k' || key === 'putaway') {
    const f = [0, 1].map((k) => faced(key, mine[k], { ...opts[k], n: 99 }))
    const won = [0, 1].map((k) => parseInt(g.result(mine[k], { ...opts[k], n: 99 }).big) || 0)
    const even = f[0] === f[1]
    let extra = 0
    if (even && f[0] >= n && won[0] === won[1]) extra = Math.min(EXTRA, f[0] - n + 1)
    else if (Math.max(f[0], f[1]) > n) extra = Math.max(f[0], f[1]) - n
    const over = even && f[0] >= n && (won[0] !== won[1] || f[0] >= n + EXTRA)
    // still in the middle of a hitter: he keeps going
    const before = end ? faced(key, mine[end.side].slice(0, -1), { ...opts[end.side], n: 99 }) : 0
    const mid = !!end && f[end.side] === before
    const turn: Side = mid ? end.side : f[1] < f[0] ? 1 : 0
    const now = Math.min(f[turn] + 1, n + EXTRA)
    return {
      turn, done: over, winner: over ? lead(won[0], won[1]) : null, score: [String(won[0]), String(won[1])],
      sub: [`${f[0]} faced`, `${f[1]} faced`], round: over ? 'Final' : now > n ? `Extra Hitter ${now - n}` : `Hitter ${now}/${n}`,
      live: { ...at(turn, 99), call: key === 'race2k' ? `Count ${at(turn, 99).tiles[1][1]}-${at(turn, 99).tiles[2][1]}` : at(turn, 99).call }, last: heard(99), holes: [], extra,
    }
  }

  // trading pitches: corners, Keizer, Shrink the Ring
  const L = [at(0), at(1)] as const
  const next: Side = !end ? 0 : L[other(end.side)].done && !L[end.side].done ? end.side : other(end.side)
  const even = mine[0].length === mine[1].length
  const base = { live: L[next], last: heard(), holes: [], extra: 0 }
  // the same number of pitches each, then the closer misses if it's still even
  const closer = () => lead(mean(mine[1]), mean(mine[0]))
  if (key === 'corners') {
    const hits = L.map((l) => l.tiles.reduce((s, [, v]) => s + parseInt(v), 0))
    const all = 4 * n
    const over = even && (hits.some((x) => x >= all) || (L[0].done && L[1].done))
    return { ...base, turn: next, done: over, winner: over ? (lead(hits[0], hits[1]) ?? closer()) : null, score: [`${hits[0]}/${all}`, `${hits[1]}/${all}`], sub: [0, 1].map((k) => `${L[k].spots!.filter((s) => s.done).length} of 4 corners`) as [string, string], round: `Pitch ${mine[next].length + (over ? 0 : 1)}` }
  }
  if (key === 'keizer') {
    const c = L.map((l) => l.climb!)
    const over = even && (c.some((x) => x.cleared >= 10) || (L[0].done && L[1].done))
    const far = c.map((x) => (x.cleared >= 10 ? 100 : x.cleared * 10 + x.hits))
    return { ...base, turn: next, done: over, winner: over ? (lead(far[0], far[1]) ?? closer()) : null, score: c.map((x) => (x.cleared >= 10 ? '✓' : String(x.level))) as [string, string], sub: c.map((x) => (x.cleared >= 10 ? 'All 10 clear' : `${x.hits}/${x.need} hits`)) as [string, string], round: `Pitch ${mine[next].length + (over ? 0 : 1)}` }
  }
  const held = [0, 1].map((k) => g.result(mine[k], opts[k]).value)
  const over = L[0].done && L[1].done
  const hits = [0, 1].map((k) => parseInt(g.result(mine[k], opts[k]).lines[0][1]) || 0)
  return { ...base, turn: next, done: over, winner: over ? (lead(-held[0], -held[1]) ?? lead(hits[0], hits[1]) ?? closer()) : null, score: held.map((v) => (v >= 99 ? '–' : `${v}″`)) as [string, string], sub: [0, 1].map((k) => `Ring now ${L[k].big[1]}`) as [string, string], round: `Pitch ${Math.min(n, mine[next].length + 1)}/${n}` }
}

/** One player's saved result: his own game, with how the match came out on top */
export function versusResult(key: VKey, ps: VPitch[], opts: [Opts, Opts], names: [string, string], types: [string, string], k: Side): GameResult {
  const s = versus(key, ps, opts, names, types)
  const mine = sideOf(ps, k)
  const r = finishGame(GAMES[key], mine, opts[k])
  const won = s.done ? (s.winner == null ? null : s.winner === k) : null
  const solo = key === 'keizer' ? `${r.big} pitches` : `${r.big} ${r.label}`
  return {
    ...r,
    big: `${s.score[k]}–${s.score[other(k)]}`.replace(/✓/g, '10').replace(/(\d+)\/\d+/g, '$1'),
    label: `${!s.done ? 'Stopped' : won == null ? 'Tie' : won ? 'Win' : 'Loss'} vs. ${names[other(k)]}`,
    won,
    goal: solo,
    board: r.board && !s.extra,
    vs: true,
  }
}
