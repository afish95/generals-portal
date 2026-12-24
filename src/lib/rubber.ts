/**
 * Where Phone #1 really stood, worked out from the rubber (always 24 × 6 in), his height and the phone's lens.
 * With that, stride is measured on the mound itself, so a close or angled phone no longer shortens or stretches it.
 * Meters: x = toward home from the front of the rubber, y = up, z = toward the phone (3B side for a righty, 1B for a lefty).
 *
 * Tested by filming the lab's 3D motion of Jinki, Cooper and Jake from made-up phone spots (bench/lab/phone2.py and
 * rub_sim.ts): ±1 to 2 points of stride from in front of the rubber, against ±7 without it.
 */
export type XY = { x: number; y: number }
export type Phone = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; f: number }
export type RubberFit = { phone: Phone; lens: 0.5 | 1; /** worst corner miss, px of a 1920-wide picture */ off: number; /** how badly the corners, his height and a real phone disagree (good marks: under 12) */ cost: number; /** px to add to his feet at plant: the mound moved this much more than the background (a phone that shifts) */ nudge?: XY; W: number; H: number; flip: boolean }

const IN = 0.0254
/** back-near, front-near, front-far, back-far (back = 2B side, near = phone side): the order the corners are kept in */
const RUBBER = [
  [-6 * IN, 0, 12 * IN],
  [0, 0, 12 * IN],
  [0, 0, -12 * IN],
  [-6 * IN, 0, -12 * IN],
]
/** iPhone lenses in video, as focal length ÷ picture width × 1.92 (0.5× and 1×) */
const LENS: [0.5 | 1, number][] = [[0.5, 0.71], [1, 1.36]]
/** A regulation mound drops 1 in per foot, starting 6 in in front of the rubber */
const SLOPE = 1 / 12
const ANKLE = 0.09
/** Nose height at set, share of his height (lab pitchers: 0.89, 0.87, 0.88) */
const NOSE = 0.88

type Q = number[] // x y z yaw pitch roll log f
const axes = (q: Q) => {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(q[3]), Math.sin(q[3]), Math.cos(q[4]), Math.sin(q[4]), Math.cos(q[5]), Math.sin(q[5])]
  const fw = [sy * cp, -sp, -cy * cp]
  const r0 = [cy, 0, sy]
  const u0 = [sy * sp, cp, -cy * sp]
  return { fw, r: r0.map((v, i) => v * cr + u0[i] * sr), u: u0.map((v, i) => v * cr - r0[i] * sr) }
}
const dot3 = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** 3D point → picture, in units of 1000/1920 of the width from the center (x right, y down) */
function look(q: Q, X: number[]): XY {
  const a = axes(q)
  const d = [X[0] - q[0], X[1] - q[1], X[2] - q[2]]
  const z = Math.max(0.05, dot3(d, a.fw))
  const f = Math.exp(q[6])
  return { x: (dot3(d, a.r) / z) * f, y: (-dot3(d, a.u) / z) * f }
}
const rayOf = (q: Q, p: XY) => {
  const a = axes(q)
  const f = Math.exp(q[6])
  return a.fw.map((v, i) => v + (a.r[i] * p.x - a.u[i] * p.y) / f)
}
/** Where the line of sight meets the mound, raised by h */
function onMound(q: Q, p: XY, h: number, slope: number) {
  const d = rayOf(q, p)
  const x0 = 6 * IN
  let t = (h - q[1]) / d[1]
  if (q[0] + t * d[0] > x0) t = (h - slope * (q[0] - x0) - q[1]) / (d[1] + slope * d[0])
  return { x: q[0] + t * d[0], y: q[1] + t * d[1], z: q[2] + t * d[2] }
}

/** Least squares (Levenberg–Marquardt) with number-by-number slopes: 7 unknowns, 12 misses */
function settle(q0: Q, miss: (q: Q) => number[]): { q: Q; cost: number } {
  let q = q0.slice()
  let r = miss(q)
  let cost = r.reduce((s, v) => s + v * v, 0)
  let lam = 1e-2
  const n = q.length
  for (let it = 0; it < 80; it++) {
    const J = q.map((v, i) => {
      const s = q.slice()
      s[i] = v + 1e-5
      return miss(s).map((m, k) => (m - r[k]) / 1e-5)
    })
    const A = J.map((a) => J.map((b) => a.reduce((s, v, k) => s + v * b[k], 0)))
    const g = J.map((a) => a.reduce((s, v, k) => s + v * r[k], 0))
    let better = false
    for (let tries = 0; tries < 8 && !better; tries++) {
      const M = A.map((row, i) => [...row.map((v, j) => (i === j ? v * (1 + lam) + 1e-9 : v)), -g[i]])
      for (let i = 0; i < n; i++) {
        let p = i
        for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k
        ;[M[i], M[p]] = [M[p], M[i]]
        for (let k = 0; k < n; k++) {
          if (k === i) continue
          const f = M[k][i] / M[i][i]
          for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]
        }
      }
      const to = q.map((v, i) => v + M[i][n] / M[i][i])
      const r2 = miss(to)
      const c2 = r2.reduce((s, v) => s + v * v, 0)
      if (isFinite(c2) && c2 < cost) {
        better = true
        const gain = cost - c2
        q = to
        r = r2
        cost = c2
        lam = Math.max(1e-7, lam / 5)
        if (gain < 1e-7 * (1 + cost)) return { q, cost }
      } else lam *= 6
    }
    if (!better) break
  }
  return { q, cost }
}

/** Put four corners in our order, whichever way they were dragged. flip = home is to the left (a lefty's chest side) */
export function orderCorners(c: XY[], flip: boolean): XY[] {
  const byY = [...c].sort((a, b) => b.y - a.y)
  const dir = flip ? -1 : 1
  const pair = (p: XY[]) => p.sort((a, b) => (a.x - b.x) * dir)
  const near = pair(byY.slice(0, 2))
  const far = pair(byY.slice(2))
  return [near[0], near[1], far[1], far[0]]
}

/**
 * Corners that can't be a real rubber next to a man his height: the dots are off, or his height is. Real clips with good
 * marks score 6 (Gabe) and 10 (Jinki); Jinki entered 3 in too tall scores 19.
 */
export const oddCorners = (f: RubberFit) => f.cost > 12

/**
 * Solve for the phone. corners in picture px (any order); foot and nose = his ankles' middle and nose standing at set, px.
 * Returns null when no phone spot explains what's in the picture (a corner in the wrong place).
 */
export function fitRubber(o: { corners: XY[]; foot: XY; nose: XY; heightIn: number; W: number; H: number; flip: boolean }): RubberFit | null {
  const k = 1.0 / (o.W / 1.92)
  const u = (p: XY): XY => ({ x: (p.x - o.W / 2) * k * (o.flip ? -1 : 1), y: (p.y - o.H / 2) * k })
  const C = orderCorners(o.corners, o.flip).map(u)
  const foot = u(o.foot)
  const nose = u(o.nose)
  const tall = o.heightIn * IN * NOSE
  let best: { q: Q; cost: number; lens: 0.5 | 1 } | null = null
  for (const [lens, f] of LENS) {
    const miss = (q: Q) => {
      const r: number[] = []
      RUBBER.forEach((X, i) => {
        const p = look(q, X)
        r.push((p.x - C[i].x) / 0.0012, (p.y - C[i].y) / 0.0012)
      })
      // his nose, straight above where he stands
      const g = onMound(q, foot, ANKLE, SLOPE)
      const d = rayOf(q, nose)
      const t = Math.hypot(g.x - q[0], g.z - q[2]) / (Math.hypot(d[0], d[2]) || 1)
      r.push((q[1] + t * d[1] - (g.y - ANKLE) - tall) / 0.045)
      r.push((q[6] - Math.log(f)) / 0.06, q[5] / 0.05, (q[1] - 1.1) / 0.6)
      return r
    }
    for (const [x, z] of [[1, 2], [1, 4], [-1, 3], [2.5, 3]]) {
      const got = settle([x, 1.2, z, Math.atan2(0.8 - x, z), 0.1, 0, Math.log(f)], miss)
      if (got.q[2] > 0.4 && got.q[1] > 0.05 && (!best || got.cost < best.cost)) best = { ...got, lens }
    }
  }
  if (!best) return null
  const q = best.q
  const off = Math.max(...RUBBER.map((X, i) => Math.hypot(look(q, X).x - C[i].x, look(q, X).y - C[i].y))) * 1000
  return { phone: { x: q[0], y: q[1], z: q[2], yaw: q[3], pitch: q[4], roll: q[5], f: Math.exp(q[6]) }, lens: best.lens, off, cost: best.cost, W: o.W, H: o.H, flip: o.flip }
}
const back = (r: RubberFit): Q => [r.phone.x, r.phone.y, r.phone.z, r.phone.yaw, r.phone.pitch, r.phone.roll, Math.log(r.phone.f)]
const unit = (r: RubberFit, p: XY): XY => ({ x: ((p.x - r.W / 2) * 1.92 * (r.flip ? -1 : 1)) / r.W, y: ((p.y - r.H / 2) * 1.92) / r.W })
/** An ankle in the picture → its spot on the mound (meters) */
export const ankleOnMound = (r: RubberFit, p: XY) => onMound(back(r), unit(r, p), ANKLE, SLOPE)
/**
 * A point on his body → meters toward home (x) and up (y), on the upright sheet between his back foot and his landing foot.
 * His body moves along that sheet, so this undoes the phone's spot and tilt for speeds and angles. out = how far the point
 * sits off the sheet, toward the phone.
 */
export function onStride(r: RubberFit, from: { x: number; z: number }, to: { x: number; z: number }) {
  const q = back(r)
  const s = (to.z - from.z) / (to.x - from.x || 1)
  return (p: XY, out = 0): XY => {
    const d = rayOf(q, unit(r, p))
    const t = (from.z + out + s * (q[0] - from.x) - q[2]) / (d[2] - s * d[0])
    return { x: q[0] + t * d[0], y: q[1] + t * d[1] }
  }
}
