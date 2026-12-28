/**
 * Jump Test: vertical jump height from one video, by time in the air (height = g × t² ÷ 8).
 * No tape and no height needed. The tracker finds takeoff and landing; a person confirms both frames.
 */
import { ki, type Clip, type Frame } from './mechanics'

const G = 9.81
const IN = 39.3701
/** Only used to tell 1x video from 2x, 4x and 8x slow, which are 4 times apart or more. A few inches of real height don't matter. */
const TYPICAL_M = 1.78
/** Fewer pictures a second than this and one frame is worth over an inch and a half */
export const MIN_FPS = 50
/** Two misses in a row: takeoff and landing each off by one frame is the worst case we call normal */
export const jumpInches = (air: number) => (G * air * air * IN) / 8
/** Inches one frame is worth at this time in the air */
export const inchesPerFrame = (air: number, gap: number) => (G * air * gap * IN) / 4

export const foot = (f: Frame) => Math.max(...[29, 30, 31, 32].map((l) => f.p[ki(l)].y))
const hipY = (f: Frame) => (f.p[ki(23)].y + f.p[ki(24)].y) / 2
const pct = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))]
/** His standing height in the picture, px */
export const tall = (fs: Frame[]) => pct(fs.map((f) => foot(f) - f.p[ki(0)].y), 0.9) / 0.92

/** The stretch of frames where he's clearly off the ground: the biggest jump in the clip */
function airborne(fs: Frame[], size: number): { a: number; b: number; ground: number } | null {
  const y = fs.map(foot)
  const ground = pct(y, 0.8)
  let top = 0
  y.forEach((v, i) => v < y[top] && (top = i))
  if (ground - y[top] < size * 0.05) return null
  let a = top
  let b = top
  while (a > 0 && ground - y[a - 1] > size * 0.03) a--
  while (b < y.length - 1 && ground - y[b + 1] > size * 0.03) b++
  return { a, b, ground }
}

/** From a quick look through a long clip: which seconds to read frame by frame */
export function jumpWindow(look: Frame[]): [number, number] | null {
  const air = look.length > 5 ? airborne(look, tall(look)) : null
  if (!air) return null
  // the quick look can miss up to one sample on each side
  const gap = (look[look.length - 1].ct! - look[0].ct!) / (look.length - 1)
  const s = look[air.a].ct! - gap
  const e = look[air.b].ct! + gap
  const pad = Math.max(gap, (e - s) * 0.2)
  return [s - pad, e + pad]
}

/** fine = the exact seconds his feet left and met the floor, which usually fall between two frames */
export type Marks = { up: number; down: number; fine?: { up: number; down: number } }

/** Takeoff = first frame with both feet off the ground. Landing = first frame a foot is back down. */
export function findJump(clip: Clip): Marks | null {
  const fs = clip.frames
  if (fs.length < 12) return null
  const size = tall(fs)
  const air = airborne(fs, size)
  if (!air || air.a < 2 || air.b > fs.length - 3) return null
  const y = fs.map(foot)
  /** frames either mark may move from the first guess */
  const reach = Math.max(2, Math.round((air.b - air.a) * 0.08))
  // the floor can look a bit higher or lower where he lands
  const near = (list: number[]) => (list.length ? pct(list, 0.5) : air.ground)
  const floorUp = near(y.slice(Math.max(0, air.a - 14), Math.max(1, air.a - 3)))
  const floorDown = near(y.slice(air.b + 4, air.b + 15))
  /** Follow his feet back to the floor: a blurry foot crosses any fixed height late. pull = gravity in the picture, px per second² ÷ 2 */
  // few pictures a second: look a little higher so there are enough of them to follow
  const high = air.b - air.a < 70 ? 0.22 : 0.12
  const meet = (from: number, step: 1 | -1, floor: number, pull: number, zero: number) => {
    const pts: { t: number; h: number }[] = []
    for (let i = from - step * 3; i >= 0 && i < fs.length && (i - from) * step < Math.max(12, reach * 2.5); i += step) {
      const h = floor - y[i]
      // put back what gravity took, so the path is a straight line
      if (h > size * 0.02 && h < size * high) pts.push({ t: fs[i].t, h: h + pull * (fs[i].t - zero) ** 2 })
    }
    if (pts.length < 3) return fs[from].t
    const mt = pts.reduce((s, p) => s + p.t, 0) / pts.length
    const mh = pts.reduce((s, p) => s + p.h, 0) / pts.length
    const slope = pts.reduce((s, p) => s + (p.t - mt) * (p.h - mh), 0) / (pts.reduce((s, p) => s + (p.t - mt) ** 2, 0) || 1)
    // feet have to be moving away from the floor on the way up, toward it on the way down
    return slope * step > 0 ? mt - mh / slope : fs[from].t
  }
  const at = (t: number) => {
    const k = fs.findIndex((f) => f.t >= t)
    return k < 0 ? fs.length - 1 : k
  }
  const limit = (k: number, from: number) => Math.max(from - reach, Math.min(from + reach, Math.max(0, Math.min(fs.length - 1, k))))
  let m: Marks = { up: air.a, down: air.b }
  // the first pass finds the flight, the next ones use its own gravity to sharpen both ends
  for (let k = 0; k < 3; k++) {
    const pull = m.down - m.up > 6 ? Math.max(0, arc(fs, m)?.a ?? 0) : 0
    const fine = { up: meet(air.a, 1, floorUp, pull, m.fine?.up ?? fs[m.up].t), down: meet(air.b, -1, floorDown, pull, m.fine?.down ?? fs[m.down].t) }
    m = { up: limit(at(fine.up), air.a), down: limit(at(fine.down), air.b), fine }
  }
  return m.down - m.up >= 4 ? m : null
}

/** His hips while he's in the air follow gravity: y = c + b·t + a·t² */
function arc(fs: Frame[], m: Marks) {
  const n = m.down - m.up
  const mid = (fs[m.up].t + fs[m.down].t) / 2
  const pts = fs.slice(m.up + Math.round(n * 0.08), m.down - Math.round(n * 0.08) + 1).map((f) => ({ x: f.t - mid, y: hipY(f) }))
  if (pts.length < 5) return null
  const S = (k: number, w = false) => pts.reduce((s, p) => s + p.x ** k * (w ? p.y : 1), 0)
  const M = [
    [S(0), S(1), S(2), S(0, true)],
    [S(1), S(2), S(3), S(1, true)],
    [S(2), S(3), S(4), S(2, true)],
  ]
  for (let i = 0; i < 3; i++) {
    if (Math.abs(M[i][i]) < 1e-15) return null
    for (let j = 0; j < 3; j++) {
      if (j === i) continue
      const k = M[j][i] / M[i][i]
      for (let c = i; c < 4; c++) M[j][c] -= k * M[i][c]
    }
  }
  const [b, a] = [M[1][3] / M[1][1], M[2][3] / M[2][2]]
  // y runs down the screen, so a real jump curves up in numbers
  return a > 0 ? { a, /** how far his highest point is from the middle of the flight, seconds */ off: -b / (2 * a) } : null
}

/**
 * How many times slower than real life the clip plays, read from gravity: everybody falls at 9.81 m/s².
 * null = it doesn't fit 1x, 2x, 4x or 8x.
 */
export function slowBy(clip: Clip, m: Marks): number | null {
  const c = arc(clip.frames, m)
  if (!c) return null
  const g = ((2 * c.a) / tall(clip.frames)) * TYPICAL_M
  const steps = Math.log2(Math.sqrt(G / g))
  const near = Math.round(steps)
  return near >= 0 && near <= 3 && Math.abs(steps - near) < 0.36 ? 2 ** near : null
}

export type Flag = 'bent' | 'speed' | 'coarse'
export type Jump = { inches: number; air: number; /** what one frame is worth, inches */ per: number; fps: number; flags: Flag[]; /** inches the bent legs may add */ extra: number }

/** The jump at these two marks. slow = how many times slower than real life the clip plays. */
export function readJump(clip: Clip, m: Marks, slow: number): Jump {
  const fs = clip.frames
  // Between two frames when the tracker's own times fit the marks. A mark moved by hand: halfway back to the frame before.
  const when = (k: 'up' | 'down') => {
    const [a, b] = [fs[m[k] - 1]?.t ?? fs[m[k]].t, fs[m[k]].t]
    const f = m.fine?.[k]
    return f != null && f >= a - 1e-6 && f <= b + 1e-6 ? f : (a + b) / 2
  }
  const air = (when('down') - when('up')) / slow
  // The usual gap between pictures around the marks. One skipped picture is fine (the timing follows several), a hole isn't.
  const gapAt = (k: number) => (k > 0 && k < fs.length ? (fs[k].t - fs[k - 1].t) / slow : Infinity)
  const gap = Math.max(...[m.up, m.down].map((k) => pct([-3, -2, -1, 0, 1, 2, 3].map((d) => gapAt(k + d)), 0.5)))
  const hole = Math.max(gapAt(m.up), gapAt(m.down)) > 2.3 / MIN_FPS
  const size = tall(fs)
  // Legs bent on landing keep him in the air longer without jumping higher
  const leg = (k: number) => {
    const s = fs.slice(Math.max(0, k - 1), k + 2)
    return s.reduce((n, f) => n + foot(f) - hipY(f), 0) / s.length
  }
  const extra = Math.max(0, ((leg(m.up) - leg(m.down)) / size) * TYPICAL_M * IN) / 2
  const c = arc(fs, m)
  const flags: Flag[] = []
  if (hole || !(gap <= 1.15 / MIN_FPS)) flags.push('coarse')
  if (extra > 2) flags.push('bent')
  // Real flight is even: as long going up as coming down. A clip that changes speed partway isn't.
  if (!c || Math.abs(c.off) / slow > air * 0.1) flags.push('speed')
  return { inches: Math.round(jumpInches(air) * 10) / 10, air, per: inchesPerFrame(air, gap), fps: Math.round(1 / gap), flags, extra }
}
