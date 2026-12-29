/**
 * Tic-Tac-Toe on the strike zone. Every pitch: call an open pocket, then hit it to own it. Three in a row wins. If the board
 * fills up, or the pitches run out, most squares wins. Squares are saved zones 1–9, so index 0 is the catcher's top left.
 */
import { fmt1, fmtPct, summarize } from './bullpen'
import { draw, type GPitch, type GameEvent, type GameResult, type Opts } from './bullpenGames'
import { callArea, choices, colOf, gotIt, mittFor, rowOf } from './ninePocket'
import type { Side } from './versus'

type XY = { x: number; y: number }
export type Mark = Side | null
export type TBoard = { marks: Mark[]; /** the three in a row */ row: number[] | null; /** the square that was just taken */ fresh: number | null }
export const TTT_PICK = { label: 'Pitches Each', options: [10, 15, 20], start: 20 }
export const TTT_RULES = ['Call an open square, then hit it.', 'Hit: it’s yours. Miss: his turn.', '3 in a row wins. Full board? Most squares.']

const ROWS3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
/** The middle of every square */
const SPOTS = choices('HR')
const at = (p: XY) => {
  const m = mittFor('HR', p)
  return rowOf(m.y) * 3 + colOf(m.x)
}
const calledOf = (p: GPitch) => at({ x: p.target_x, y: p.target_y })
export const hitSquare = (p: GPitch) => gotIt('HR', { x: p.target_x, y: p.target_y }, { x: p.actual_x, y: p.actual_y })
/** A tap calls the square under it. Null = somebody already owns it */
export const callSquare = (marks: Mark[], p: XY): XY | null => (marks[at(p)] == null ? SPOTS[at(p)] : null)
export const squareArea = (p: XY) => callArea('HR', p)
/** The pitcher's view, like everything he sees */
const nameOf = (i: number) => {
  const r = ['High', 'Middle', 'Low'][Math.floor(i / 3)]
  const c = ['Right', 'Center', 'Left'][i % 3]
  return i === 4 ? 'Dead Center' : `${r} ${c}`
}
export const squareName = (p: XY) => nameOf(at(p))
const rowFor = (m: Mark[], s: Side) => ROWS3.find((l) => l.every((i) => m[i] === s)) ?? null
const count = (m: Mark[], s: Side) => m.filter((x) => x === s).length
/** The open square that finishes a row for this side */
const finisher = (m: Mark[], s: Side) => {
  for (const l of ROWS3) {
    const open = l.filter((i) => m[i] == null)
    if (open.length === 1 && l.filter((i) => m[i] === s).length === 2) return open[0]
  }
  return null
}
const most = (m: Mark[]): Side | null => (count(m, 0) === count(m, 1) ? null : count(m, 0) > count(m, 1) ? 0 : 1)

// ---------- 1 player: against the hitter ----------
export function playSolo(ps: GPitch[], o: Opts) {
  const b: TBoard = { marks: Array(9).fill(null), row: null, fresh: null }
  let misses = 0
  let winner: Side | null = null
  let done = false
  let ev: GameEvent | undefined
  const settle = (s: Side) => {
    b.row = rowFor(b.marks, s)
    if (b.row || !b.marks.includes(null)) {
      done = true
      winner = b.row ? s : most(b.marks)
    }
  }
  for (const p of ps) {
    if (done) break
    const i = calledOf(p)
    b.fresh = null
    if (hitSquare(p)) {
      b.marks[i] = 0
      b.fresh = i
      settle(0)
      ev = { text: b.row ? '3 in a row!' : `Hit! ${nameOf(i)} is yours`, tone: b.row ? 'gold' : 'good' }
      continue
    }
    misses++
    if (misses % o.n) {
      const left = o.n - (misses % o.n)
      ev = { text: `Missed by ${p.miss_in.toFixed(1)}″. ${left} more and he gets one`, tone: 'bad' }
      continue
    }
    // he takes his win, then blocks yours, then picks one
    const open = b.marks.flatMap((m, j) => (m == null ? [j] : []))
    const j = finisher(b.marks, 1) ?? finisher(b.marks, 0) ?? open[Math.floor(draw(o.seed, misses) * open.length)]
    b.marks[j] = 1
    b.fresh = j
    settle(1)
    ev = { text: b.row ? 'Hitter gets 3 in a row' : `Hitter takes ${nameOf(j)}`, tone: 'bad' }
  }
  return { board: b, misses, winner, done, ev, count: [count(b.marks, 0), count(b.marks, 1)] as [number, number] }
}

// ---------- 2 players ----------
export type TPitch = GPitch & { side: Side }
export function playTtt(ps: TPitch[], limit: number, names: [string, string]) {
  const b: TBoard = { marks: Array(9).fill(null), row: null, fresh: null }
  const thrown: [number, number] = [0, 0]
  let turn: Side = 0
  let winner: Side | null = null
  let done = false
  let last: GameEvent | null = null
  for (const p of ps) {
    if (done) break
    const k: Side = turn
    const i = calledOf(p)
    thrown[k]++
    turn = k === 0 ? 1 : 0
    b.fresh = null
    if (hitSquare(p)) {
      b.marks[i] = k
      b.fresh = i
      b.row = rowFor(b.marks, k)
      last = { text: b.row ? `${names[k]}: 3 in a row!` : `${names[k]} takes ${nameOf(i)}`, tone: b.row ? 'gold' : 'good' }
    } else last = { text: `Missed by ${p.miss_in.toFixed(1)}″. ${names[turn]} is up`, tone: 'bad' }
    if (b.row || !b.marks.includes(null) || thrown.every((t) => t >= limit)) {
      done = true
      winner = b.row ? k : most(b.marks)
    }
  }
  const squares: [number, number] = [count(b.marks, 0), count(b.marks, 1)]
  return { turn, done, winner, last, board: b, thrown, score: squares.map(String) as [string, string], squares }
}

// ---------- Reports ----------
/** Calls and hits by square */
const bySquare = (ps: GPitch[]) => SPOTS.map((_, i) => {
  const q = ps.filter((p) => calledOf(p) === i)
  return { i, n: q.length, hits: q.filter(hitSquare).length }
}).filter((x) => x.n)
const lines = (ps: GPitch[]): [string, string][] => {
  const all = summarize(ps, '')
  const sq = bySquare(ps)
  const best = [...sq].filter((x) => x.hits).sort((a, b) => b.hits / b.n - a.hits / a.n || b.n - a.n)[0]
  const hard = [...sq].filter((x) => x.hits < x.n).sort((a, b) => a.hits / a.n - b.hits / b.n || b.n - a.n)[0]
  const say = (x?: { i: number; n: number; hits: number }) => (x ? `${nameOf(x.i)} · ${x.hits} of ${x.n}` : '–')
  return [['Calls You Hit', `${ps.filter(hitSquare).length} of ${ps.length}`], ['Average Miss', fmt1(all.avgMiss, '″')], ['Strikes', fmtPct(all.strikePct)], ['Best Square', say(best)], ['Toughest Square', say(hard)]]
}
/** The square that cost him the most */
export const tttNext = (ps: GPitch[]) => {
  const x = bySquare(ps).filter((q) => q.n >= 3 && q.hits / q.n <= 0.34).sort((a, b) => a.hits / a.n - b.hits / b.n || b.n - a.n)[0]
  return x ? `${nameOf(x.i)}: you hit ${x.hits} of ${x.n}. Work that spot.` : null
}
export function soloResult(ps: GPitch[], o: Opts): Omit<GameResult, 'key' | 'next' | 'board'> {
  const s = playSolo(ps, o)
  const won = s.done ? s.winner === 0 : null
  return {
    big: won == null ? `${s.count[0]}–${s.count[1]}` : won ? 'Win' : 'Loss',
    label: won == null ? `Stopped · ${ps.length} Pitches` : `${won ? 'Beat' : 'Lost to'} the Hitter ${s.board.row ? `in ${ps.length} Pitches` : `${s.count[0]}–${s.count[1]}`}`,
    value: won ? ps.length : 99,
    won,
    goal: 'Goal: 3 in a row',
    lines: lines(ps),
    grid: s.board.marks,
    row: s.board.row,
  }
}
/** One pitcher's side of a match, saved with his session */
export function tttResult(ps: TPitch[], limit: number, side: Side, names: [string, string], next: string): GameResult {
  const s = playTtt(ps, limit, names)
  const o: Side = side === 0 ? 1 : 0
  const won = s.done && s.winner != null ? s.winner === side : null
  return { key: 'tictactoe', big: !s.done ? `${s.squares[side]}–${s.squares[o]}` : won == null ? 'Tie' : won ? 'Win' : 'Loss', label: `${s.done ? '' : 'Stopped · '}vs. ${names[o]}`, value: s.squares[side], won, goal: s.board.row ? `3 in a row: ${names[s.winner!]}` : `Squares: ${s.squares[side]}–${s.squares[o]}`, board: false, vs: true, lines: lines(ps.filter((p) => p.side === side)), next, grid: s.board.marks, row: s.board.row }
}
