/**
 * HORSE (Coach's game): call your pitch and your spot, then hit it. The other guy has to match the same pitch to the same
 * spot, or he gets a letter. Miss your own call and it's his turn to call.
 */
import { summarize } from './bullpen'
import type { GPitch, GameResult } from './bullpenGames'
import { callArea, colOf, gotIt, mittFor, rowOf, type Call } from './ninePocket'
import type { Side } from './versus'

export type HCall = 'Zone' | 'Row' | 'Col' | 'Spot'
export type HPitch = GPitch & { side: Side; call: HCall }
type XY = { x: number; y: number }
/** How close counts on a free spot, inches */
export const SPOT_IN = 8
export const HORSE = { title: 'HORSE', pick: { label: 'Pitches Each', options: [20, 30, 40], start: 30 } }
export const WORDS = ['PIG', 'HORSE']
export const HCALLS: { call: HCall; name: string; how: string }[] = [
  { call: 'Zone', name: 'Zone', how: 'Any Strike' },
  { call: 'Row', name: 'Row', how: 'High, Mid, Low' },
  { call: 'Col', name: 'Column', how: 'Side or Middle' },
  { call: 'Spot', name: 'Spot', how: `Within ${SPOT_IN}″` },
]
const NINE: Record<Exclude<HCall, 'Spot'>, Call> = { Zone: '1B', Row: 'Row', Col: 'Col' }
/** Where the mitt goes for a tap. A free spot can be anywhere, on or off the plate */
export const hMitt = (call: HCall, p: XY): XY => (call === 'Spot' ? p : mittFor(NINE[call], p))
export const hArea = (call: HCall, m: XY) => (call === 'Spot' ? null : callArea(NINE[call], m))
export const hMade = (call: HCall, m: XY, a: XY) => (call === 'Spot' ? Math.hypot(a.x - m.x, a.y - m.y) <= SPOT_IN : gotIt(NINE[call], m, a))
const ROWS = ['High', 'Middle', 'Low']
const COLS = ['Right', 'Center', 'Left']
export const hName = (call: HCall, m: XY) => (call === 'Zone' ? 'Any Strike' : call === 'Row' ? `${ROWS[rowOf(m.y)]} Row` : call === 'Col' ? `${COLS[colOf(m.x)]} Column` : 'Hit the Mitt')

export type HState = {
  turn: Side
  /** the call he has to match. null = he's making the call */
  match: { call: HCall; target: XY; type: string } | null
  letters: [number, number]
  thrown: [number, number]
  /** calls made, and matched, by side */
  made: [number, number]
  called: [number, number]
  matched: [number, number]
  asked: [number, number]
  done: boolean
  winner: Side | null
  last: { text: string; tone: 'gold' | 'good' | 'bad'; /** he just got a letter */ letter?: Side } | null
}
export function playHorse(ps: HPitch[], limit: number, word: string, names: [string, string]): HState {
  const s: HState = { turn: 0, match: null, letters: [0, 0], thrown: [0, 0], made: [0, 0], called: [0, 0], matched: [0, 0], asked: [0, 0], done: false, winner: null, last: null }
  for (const p of ps) {
    if (s.done) break
    const k = s.turn
    const o: Side = k === 0 ? 1 : 0
    s.thrown[k]++
    const hit = hMade(p.call, { x: p.target_x, y: p.target_y }, { x: p.actual_x, y: p.actual_y })
    if (!s.match) {
      s.called[k]++
      if (hit) {
        s.made[k]++
        s.match = { call: p.call, target: { x: p.target_x, y: p.target_y }, type: p.pitch_type }
        s.last = { text: `Got it! ${names[o]} has to match`, tone: 'good' }
      } else s.last = { text: `Missed. ${names[o]} calls it`, tone: 'bad' }
      s.turn = o
    } else {
      s.asked[k]++
      s.match = null
      // make the other guy miss and you keep calling
      s.turn = o
      if (hit) {
        s.matched[k]++
        s.last = { text: `Matched it! ${names[o]} calls again`, tone: 'good' }
      } else {
        s.letters[k]++
        s.last = { text: `${names[k]} gets ${/[AEFHILMNORSX]/.test(word[s.letters[k] - 1]) ? 'an' : 'a'} ${word[s.letters[k] - 1]}`, tone: 'gold', letter: k }
      }
    }
    if (s.letters.some((x) => x >= word.length)) s.done = true
    else if (!s.match) {
      // somebody is out of pitches, so nobody can answer a call: it's over
      if (s.thrown.some((x) => x >= limit)) s.done = true
    }
  }
  if (s.done) s.winner = s.letters[0] === s.letters[1] ? null : s.letters[0] < s.letters[1] ? 0 : 1
  return s
}

/** One pitcher's side of it, saved with his session */
export function horseResult(ps: HPitch[], limit: number, word: string, side: Side, names: [string, string]): GameResult {
  const s = playHorse(ps, limit, word, names)
  const o: Side = side === 0 ? 1 : 0
  const mine = ps.filter((p) => p.side === side)
  const won = s.done ? (s.winner == null ? null : s.winner === side) : null
  const by = (c: HCall) => { const q = mine.filter((p) => p.call === c); return q.length ? `${q.filter((p) => hMade(c, { x: p.target_x, y: p.target_y }, { x: p.actual_x, y: p.actual_y })).length} of ${q.length}` : '–' }
  const spelled = (k: Side) => (s.letters[k] ? word.slice(0, s.letters[k]) : 'Clean')
  return {
    key: 'horse',
    big: spelled(side),
    label: `${!s.done ? 'Stopped' : won == null ? 'Tie' : won ? 'Win' : 'Loss'} vs. ${names[o]}`,
    value: s.letters[side],
    won,
    goal: `${names[o]}: ${spelled(o)}`,
    board: false,
    vs: true,
    lines: [['Calls You Hit', `${s.made[side]} of ${s.called[side]}`], ['Calls You Matched', `${s.matched[side]} of ${s.asked[side]}`], ['Any Strike', by('Zone')], ['Rows', by('Row')], ['Columns', by('Col')], ['Spots', by('Spot')]],
    next: s.asked[side] >= 3 && s.matched[side] / s.asked[side] < 0.4 ? `You matched ${s.matched[side]} of ${s.asked[side]}. Take a breath and trust it.` : s.called[side] >= 3 && s.made[side] / s.called[side] < 0.4 ? 'Call something you can hit. Make him match it.' : `Beat today’s ${summarize(mine, '').avgMiss?.toFixed(1) ?? '–'}″ average miss.`,
  }
}
