// Mechanics Check: Driveline Biomech V1.5 standards (Aug 2025, their most recent model), phone-video metrics, buckets, scores and drill picks.
// Sources: claude/driveline-biomech-score-reference.md and claude/driveline-drill-score-reference.md (project docs).

import { ankleOnMound, onStride, type RubberFit, type XY } from '@/lib/rubber'
export type Bucket = 'Posture' | 'Arm Action' | 'CoG' | 'Block'
export type Importance = 'High' | 'Med' | 'Low'

/** Driveline's model ranks for velocity and velocity above expected (Rotation, #3, isn't measurable on a phone). */
export const BUCKETS: { name: Bucket; velo: number; ae: number; ptsPerMph: number; color: string }[] = [
  { name: 'Posture', velo: 1, ae: 2, ptsPerMph: 3.0, color: '#fbbf24' },
  { name: 'Arm Action', velo: 2, ae: 1, ptsPerMph: 2.4, color: '#38bdf8' },
  { name: 'CoG', velo: 4, ae: 5, ptsPerMph: 3.6, color: '#a78bfa' },
  { name: 'Block', velo: 5, ae: 4, ptsPerMph: 3.4, color: '#f97316' },
]

export type MetricKey = 'torso_tilt_fp' | 'side_bend_fp' | 'torso_tilt_mer' | 'side_bend_mer' | 'torso_rot_fp' | 'counter_rot' | 'shoulder_abd_fp' | 'cog_velo' | 'cog_pkh' | 'stride' | 'knee_ext'

/** dir: 'more' = higher is better (only a shortfall costs mph), 'less' = lower is better, 'near' = any miss either way costs mph */
export type MetricDef = {
  key: MetricKey
  bucket: Bucket
  name: string
  def: string
  unit: '°' | '%' | ' m/s'
  elite: number
  per1: number
  dir: 'more' | 'less' | 'near'
  importance: Importance
  camera: 'side' | 'front'
}
/** Checks saved before this used hip speed and a longer stride (PR #255), so nothing in the app reads them (Coach, Dec 22 2026) */
export { MECH_SINCE } from '@/lib/mechSince'

/** Side bend isn't here on purpose (Coach, Dec 22 2026): the same pitch read 5 to 18 degrees at layback, so it's shown as a
 * checkpoint (CHECKS) and never counts toward velo, scores, the ceiling or a plan. */
/** Graded by Driveline (mph). Torso Rotation and Counter Rot are flags only: a phone can't measure turning reliably (Tread doc, Dec 21). */
export const METRICS: MetricDef[] = [
  { key: 'torso_tilt_fp', bucket: 'Posture', name: 'Torso Forward Tilt · FP', def: 'Torso lean toward home from vertical', unit: '°', elite: 1, per1: 8.7, dir: 'near', importance: 'Med', camera: 'side' },
  { key: 'torso_tilt_mer', bucket: 'Posture', name: 'Torso Forward Tilt · Layback', def: 'Torso lean toward home just before release', unit: '°', elite: 25, per1: 6.82, dir: 'more', importance: 'Med', camera: 'side' },
  { key: 'shoulder_abd_fp', bucket: 'Arm Action', name: 'Shoulder Abduction · FP', def: 'Elbow height vs. shoulder line', unit: '°', elite: 84, per1: 25.29, dir: 'near', importance: 'Low', camera: 'side' },
  { key: 'cog_velo', bucket: 'CoG', name: 'Max CoG Velo', def: 'Whole-body speed into FP', unit: ' m/s', elite: 2.72, per1: 0.35, dir: 'more', importance: 'Med', camera: 'side' },
  { key: 'cog_pkh', bucket: 'CoG', name: 'CoG Velo · PKH', def: 'Whole-body speed toward home at peak knee height', unit: ' m/s', elite: 0.33, per1: 0.16, dir: 'more', importance: 'Med', camera: 'side' },
  { key: 'stride', bucket: 'Block', name: 'Stride Length', def: 'Rubber to lead ankle, % of height', unit: '%', elite: 78, per1: 7, dir: 'more', importance: 'High', camera: 'side' },
  { key: 'knee_ext', bucket: 'Block', name: 'Lead Knee Extension', def: 'Knee straightening, FP → BR', unit: '°', elite: 10, per1: 7.15, dir: 'more', importance: 'High', camera: 'side' },
]

/** Banded bar: red = more than 1 mph short, yellow = up to 1 mph short, green = at the 90 mph avg (within the ✓ line, 0.25 mph) or better */
export type Bands = { lo: number; hi: number; avgPct: number; pct: number | null; color: 'red' | 'yellow' | 'green' | null; zones: { color: 'red' | 'yellow' | 'green'; w: number }[] }
export function bandsFor(m: MetricDef, v: number | null | undefined): Bands {
  const near = m.dir === 'near'
  // the scale runs in mph: 2 mph short on the left, 1 mph better (or, for "near", 2 mph too far) on the right
  const right = near ? 2 : 1
  const sign = m.dir === 'less' ? -1 : 1
  const at = (mph: number) => m.elite + sign * mph * m.per1
  const span = 2 + right
  const zones: Bands['zones'] = near
    ? [{ color: 'red', w: 1 }, { color: 'yellow', w: 0.75 }, { color: 'green', w: 0.5 }, { color: 'yellow', w: 0.75 }, { color: 'red', w: 1 }]
    : [{ color: 'red', w: 1 }, { color: 'yellow', w: 0.75 }, { color: 'green', w: 1.25 }]
  const l = mphLost(m, v)
  return {
    lo: at(-2),
    hi: at(right),
    avgPct: (2 / span) * 100,
    pct: v == null || !isFinite(v) ? null : Math.max(0, Math.min(100, (((sign * (v - m.elite)) / m.per1 + 2) / span) * 100)),
    color: l == null ? null : l < 0.25 ? 'green' : l <= 1 ? 'yellow' : 'red',
    zones,
  }
}

/** An elbow this low or high at foot plant is a tracking miss, not a pitcher (one real check read 22°), so it never counts. */
const BELIEVABLE: Partial<Record<MetricKey, [number, number]>> = { shoulder_abd_fp: [45, 125] }
export const believable = (m: MetricDef, v: number) => {
  const b = BELIEVABLE[m.key]
  return !b || (v >= b[0] && v <= b[1])
}

/** mph lost vs. the elite median (0 when at or better than elite). null = not seen, or not believable. */
export function mphLost(m: MetricDef, v: number | null | undefined) {
  if (v == null || !isFinite(v) || !believable(m, v)) return null
  const gap = m.dir === 'more' ? m.elite - v : m.dir === 'less' ? v - m.elite : Math.abs(v - m.elite)
  return Math.max(0, gap) / m.per1
}

/**
 * mph above (+) or below (−) the 90 mph median, the way Driveline's model pages count "velocity added":
 * better than the median earns credit. "Near" measurements (tilt, side bend, elbow height) can't beat the target.
 */
export function mphAdded(m: MetricDef, v: number | null | undefined) {
  if (v == null || !isFinite(v) || !believable(m, v)) return null
  const d = m.dir === 'more' ? v - m.elite : m.dir === 'less' ? m.elite - v : -Math.abs(v - m.elite)
  return d / m.per1
}

export type Metrics = Partial<Record<MetricKey, number>>
/** mph to the nearest 0.1. Rows, areas and the ceiling all add up these rounded numbers, so what's shown always adds up. */
export const mph1 = (x: number) => Math.round(x * 10) / 10
/** mph = velo lost in this area. gain = mph above the 90 mph avg: already in his velo, so it never goes in the ceiling. */
export type BucketResult = { name: Bucket; mph: number; gain: number; score: number; velo: number; ae: number; measured: number }

/** Already at the 90 mph body speed before landing: a slow start is his style, not a leak (lab staff, Aug 2025) */
export const fastEnough = (vals: Metrics) => (vals.cog_velo ?? 0) >= METRICS.find((m) => m.key === 'cog_velo')!.elite

export function bucketResults(vals: Metrics): BucketResult[] {
  return BUCKETS.map((b) => {
    const ms = METRICS.filter((m) => m.bucket === b.name)
    let mph = 0
    let added = 0
    let gain = 0
    let measured = 0
    ms.forEach((m) => {
      let l = mphLost(m, vals[m.key])
      let a = mphAdded(m, vals[m.key])
      // same rule as the drill plan: a slow leg lift costs nothing when he still reaches 90 mph body speed
      if (m.key === 'cog_pkh' && l && fastEnough(vals)) {
        l = 0
        a = 0
      }
      if (l != null && a != null) {
        mph += mph1(l)
        gain += mph1(Math.max(0, a))
        added += a
        measured++
      }
    })
    mph = mph1(mph)
    // Driveline-style score: 100 + points per mph × mph added, so beating the median scores over 100 (e.g. 117)
    const score = Math.round(Math.max(50, Math.min(150, 100 + b.ptsPerMph * added)))
    return { name: b.name, mph, gain: mph1(gain), score, velo: b.velo, ae: b.ae, measured }
  })
}

/** Leaks this close (mph) are a tie: phone video can't separate them */
export const NEAR_TIE = 0.25
/** Tie-breaker (Coach, Dec 23 2026): what happens first comes first. Center of mass, trunk, front leg, then the arm. */
const TEACH_ORDER: Bucket[] = ['CoG', 'Posture', 'Block', 'Arm Action']
export const bucketRank = (b: Bucket) => TEACH_ORDER.indexOf(b)

// ---- Pose geometry (MediaPipe landmark indexes) ----
/** Joints we keep per frame (saved skeleton is just these) */
export const KEEP = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]
/** pinned = a coach moved this dot by hand: never repaired or filtered */
export type Pt = { x: number; y: number; z?: number; v?: number; pinned?: boolean }
/** One analyzed frame: t = real seconds from clip start; p = KEEP joints in image px; w = world meters (side clip only) */
/** shot = the exact picture the tracker read (this phone only, never saved) */
export type Frame = { t: number; ct?: number; p: Pt[]; w?: Pt[]; shot?: Blob; /** how far the picture has slid since the first frame (a hand-held phone), px */ slid?: { x: number; y: number } }
/** clock = how much the times were stretched to undo a wrong Slo-Mo speed (see clockFix, prepareClips) */
export type Clip = { frames: Frame[]; width: number; height: number; fps: number; way?: string; clock?: number }
export const ki = (lm: number) => KEEP.indexOf(lm)

export type Side = { lead: { hip: number; kn: number; an: number; heel: number; toe: number }; back: { hip: number; kn: number; an: number }; arm: { sh: number; el: number; wr: number }; glove: { sh: number } }
/** Right-handers lead with the left side */
export function sides(throws: 'R' | 'L'): Side {
  const L = throws === 'R'
  return {
    lead: L ? { hip: ki(23), kn: ki(25), an: ki(27), heel: ki(29), toe: ki(31) } : { hip: ki(24), kn: ki(26), an: ki(28), heel: ki(30), toe: ki(32) },
    back: L ? { hip: ki(24), kn: ki(26), an: ki(28) } : { hip: ki(23), kn: ki(25), an: ki(27) },
    arm: L ? { sh: ki(12), el: ki(14), wr: ki(16) } : { sh: ki(11), el: ki(13), wr: ki(15) },
    glove: { sh: L ? ki(11) : ki(12) },
  }
}
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const deg = (r: number) => (r * 180) / Math.PI
/** Interior angle at b (degrees) */
export function angle(a: Pt, b: Pt, c: Pt) {
  const v1 = { x: a.x - b.x, y: a.y - b.y }
  const v2 = { x: c.x - b.x, y: c.y - b.y }
  const d = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y)
  return d ? deg(Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / d)))) : NaN
}
export const hipMid = (f: Frame) => mid(f.p[ki(23)], f.p[ki(24)])
export const shMid = (f: Frame) => mid(f.p[ki(11)], f.p[ki(12)])
/** Torso lean from vertical in degrees; positive = toward +x when dirX = 1 */
export const torsoLean = (f: Frame, dirX: 1 | -1) => {
  const h = hipMid(f)
  const s = shMid(f)
  return deg(Math.atan2((s.x - h.x) * dirX, h.y - s.y))
}

/** Height of the pitcher in px, from a standing frame (nose to ankles ≈ 89% of height). */
export function heightPx(f: Frame) {
  const an = Math.max(f.p[ki(27)].y, f.p[ki(28)].y)
  return (an - f.p[ki(0)].y) / 0.89
}

export type Events = { pkh: number; fp: number; br: number }

const pctl = (xs: number[], q: number) => {
  const a = xs.filter((x) => isFinite(x)).sort((m, n) => m - n)
  return a.length ? a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))] : NaN
}
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** Leg + trunk length as a share of standing height, the way the tracker draws it from the side (3 pitchers vs. the motion lab, Aug 2025 clips) */
const SEG_SHARE = 0.748
/** Leg + trunk length in px, 85th percentile through leg lift. Doesn't shrink when he starts in a crouch. */
function segsPx(c: Clip, pkhIdx: number) {
  return pctl(
    c.frames.slice(0, Math.max(3, pkhIdx) + 1).map((f) => {
      const leg = (h: number, k: number, a: number) => dist(f.p[ki(h)], f.p[ki(k)]) + dist(f.p[ki(k)], f.p[ki(a)])
      return Math.max(leg(23, 25, 27), leg(24, 26, 28)) + dist(shMid(f), hipMid(f))
    }),
    0.85,
  )
}
/** Height in px used to size measurements: standing height, or leg + trunk length when he never stands tall in the clip */
export function bodySizePx(c: Clip, pkhIdx: number) {
  const seg = segsPx(c, pkhIdx) / SEG_SHARE
  return Math.max(clipHeightPx(c, pkhIdx), isFinite(seg) ? seg : 0)
}
/**
 * Center of mass, left to right, in px: each body part weighted by its share of body mass (Dempster/Winter).
 * The lab measures this, not the hips; hips alone read 0.5 to 0.9 m/s slow on all three lab pitchers.
 */
export function comX(f: Frame) {
  const x = (k: number) => f.p[ki(k)].x
  const m = (a: number, b: number) => (x(a) + x(b)) / 2
  const hip = m(23, 24)
  const sh = m(11, 12)
  const el = m(13, 14)
  const kn = m(25, 26)
  return 0.497 * (0.5 * hip + 0.5 * sh) + 0.081 * x(0) + 0.056 * (0.564 * sh + 0.436 * el) + 0.044 * (0.4 * el + 0.6 * m(15, 16)) + 0.2 * (0.567 * hip + 0.433 * kn) + 0.122 * (0.4 * kn + 0.6 * m(27, 28))
}

/**
 * Standing height in px from the whole windup, not one frame: 85th percentile of nose-to-ankle height up to leg lift.
 * Checked against thigh + shank + trunk (≈ 77% of height), so starting in a crouch doesn't shrink the scale.
 */
export function clipHeightPx(c: Clip, pkhIdx?: number) {
  const F = c.frames
  if (!F.length) return 1
  const win = F.slice(0, Math.max(3, pkhIdx ?? Math.floor(F.length * 0.4)) + 1)
  const stand = pctl(win.map(heightPx), 0.85)
  const segs = pctl(
    win.map((f) => {
      const leg = (h: number, k: number, a: number) => dist(f.p[ki(h)], f.p[ki(k)]) + dist(f.p[ki(k)], f.p[ki(a)])
      return (Math.max(leg(23, 25, 27), leg(24, 26, 28)) + dist(shMid(f), hipMid(f))) / 0.77
    }),
    0.85,
  )
  if (!(stand > 0)) return segs > 0 ? segs : 1
  // standing height wins unless he never stood up in the clip
  return segs > stand * 1.12 ? segs : stand
}

/**
 * Zero-lag 2nd-order low-pass Butterworth (run forward, then backward). The cutoff is corrected for the two passes,
 * and the ends are mirrored so the first and last frames don't bend.
 */
export function butterworthZeroLag(xs: number[], fs: number, cutoffHz: number): number[] {
  const n = xs.length
  if (n < 6 || cutoffHz >= fs * 0.45) return xs
  const fc = Math.min(cutoffHz / 0.802, fs * 0.45)
  const k = Math.tan((Math.PI * fc) / fs)
  const q = Math.SQRT2 * k
  const d = 1 + q + k * k
  const b0 = (k * k) / d
  const a1 = (2 * (k * k - 1)) / d
  const a2 = (1 - q + k * k) / d
  const pad = Math.min(n - 1, Math.ceil((fs / fc) * 1.5))
  const x: number[] = []
  for (let i = pad; i > 0; i--) x.push(2 * xs[0] - xs[i])
  for (const v of xs) x.push(v)
  for (let i = 1; i <= pad; i++) x.push(2 * xs[n - 1] - xs[n - 1 - i])
  const pass = (u: number[]) => {
    const y = new Array<number>(u.length)
    let x1 = u[0]
    let x2 = u[0]
    let y1 = u[0]
    let y2 = u[0]
    for (let i = 0; i < u.length; i++) {
      const v = b0 * (u[i] + 2 * x1 + x2) - a1 * y1 - a2 * y2
      x2 = x1
      x1 = u[i]
      y2 = y1
      y1 = v
      y[i] = v
    }
    return y
  }
  return pass(pass(x).reverse()).reverse().slice(pad, pad + n)
}

/** Shoulders, elbows and wrists move faster than the rest, so they keep more detail */
const FAST = new Set([11, 12, 13, 14, 15, 16].map((l) => KEEP.indexOf(l)))
const CUT = { body: 12, arm: 20 }

/**
 * Repair tracker slips, then smooth without shifting anything in time.
 * A dot is a slip when it sits far (12% of his height) from where it was just before and after: one bad frame, or a few
 * in a row when the tracker swaps legs or grabs someone else. Low-confidence dots are bridged only over short gaps;
 * over long ones (a leg hidden from behind) the tracker's own guess beats a straight line.
 */
export function cleanAndFilterClip(c: Clip): Clip {
  const F = c.frames
  if (F.length < 6) return c
  const t = F.map((f) => f.t)
  const dts = t.slice(1).map((x, i) => x - t[i]).filter((x) => x > 1e-5)
  const fs = Math.max(24, Math.min(300, 1 / (pctl(dts, 0.5) || 1 / 60)))
  const H = clipHeightPx(c)
  const n = F.length
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1]
  const R = 4
  const m = Math.max(2, Math.floor((t[n - 1] - t[0]) * fs) + 1)
  const grid = Array.from({ length: m }, (_, i) => t[0] + i / fs)
  /** value at time q from samples (tt, xx), straight line between */
  const lerpAt = (tt: number[], xx: number[], qs: number[]) => {
    let j = 0
    return qs.map((q) => {
      while (j < tt.length - 2 && tt[j + 1] < q) j++
      if (tt.length === 1 || q <= tt[0]) return xx[0]
      if (q >= tt[tt.length - 1]) return xx[tt.length - 1]
      const w = (q - tt[j]) / (tt[j + 1] - tt[j] || 1e-9)
      return xx[j] + (xx[j + 1] - xx[j]) * w
    })
  }
  const joints = F[0].p.length
  const p = F.map((f) => f.p.map((q) => ({ ...q })))
  const w = F.map((f) => f.w?.map((q) => ({ ...q })))
  const hasW = w.every((x) => x && x.length === joints)
  for (let k = 0; k < joints; k++) {
    const bad = F.map((f, i) => {
      const q = f.p[k]
      if (q.pinned) return false
      const nb: Pt[] = []
      for (let d = -R; d <= R; d++) {
        const g = F[i + d]
        if (g && Math.abs(g.t - f.t) <= 0.06) nb.push(g.p[k])
      }
      return nb.length >= 5 && Math.hypot(q.x - med(nb.map((a) => a.x)), q.y - med(nb.map((a) => a.y))) > 0.12 * H
    })
    const faint = F.map((f) => !f.p[k].pinned && f.p[k].v != null && f.p[k].v! < 0.45)
    for (let i = 0; i < n; ) {
      if (!faint[i]) {
        i++
        continue
      }
      let j = i
      while (j + 1 < n && faint[j + 1]) j++
      if (i > 0 && j < n - 1 && t[j + 1] - t[i - 1] <= 0.1) for (let x = i; x <= j; x++) bad[x] = true
      i = j + 1
    }
    const good = F.map((_, i) => i).filter((i) => !bad[i])
    if (good.length < 4) continue
    const gt = good.map((i) => t[i])
    const cut = FAST.has(k) ? CUT.arm : CUT.body
    const run = (get: (i: number) => number) => lerpAt(grid, butterworthZeroLag(lerpAt(gt, good.map(get), grid), fs, cut), t)
    const X = run((i) => F[i].p[k].x)
    const Y = run((i) => F[i].p[k].y)
    for (let i = 0; i < n; i++) if (!F[i].p[k].pinned) Object.assign(p[i][k], { x: X[i], y: Y[i] })
    if (hasW) {
      const wx = run((i) => F[i].w![k].x)
      const wy = run((i) => F[i].w![k].y)
      const wz = run((i) => F[i].w![k].z || 0)
      for (let i = 0; i < n; i++) if (!F[i].p[k].pinned) Object.assign(w[i]![k], { x: wx[i], y: wy[i], z: wz[i] })
    }
  }
  return { ...c, frames: F.map((f, i) => ({ ...f, p: p[i], w: w[i] })) }
}

// Real deliveries: foot plant → release about 0.12–0.18 s, leg lift → release about 0.6–0.9 s
export const FP_BR_MIN = 0.11
export const PKH_BR_MIN = 0.5
/**
 * How much to stretch a Slo-Mo clip's clock (1 = already right).
 * iPhone "240" exports can play only 4× slow, not 8×, so the clock runs double and every speed doubles. Proven on a real
 * clip from the ball: at 8× the pitch would be about 250 mph. When both timings are too fast and doubling makes both
 * normal, use double. A regular clip answered as Slo-Mo is undone the same way.
 */
export function clockFix(F: Frame[], ev: Events, timeScale: number): number {
  const pk = F[ev.pkh]
  const fp = F[ev.fp]
  const br = F[ev.br]
  if (!pk || !fp || !br || timeScale >= 1) return 1
  const a = br.t - pk.t
  const b = br.t - fp.t
  if (a <= 0 || b <= 0 || (a >= PKH_BR_MIN && b >= FP_BR_MIN)) return 1
  if (a * 2 >= 0.55 && a * 2 <= 1.1 && b * 2 >= FP_BR_MIN && b * 2 <= 0.26) return 2
  const full = 1 / timeScale
  return a < 0.4 && a * full >= 0.4 && a * full <= 1.8 ? full : 1
}
export const stretchClock = (c: Clip, k: number): Clip => (k === 1 ? c : { ...c, clock: (c.clock || 1) * k, frames: c.frames.map((f) => ({ ...f, t: f.t * k })) })

/** How slow a file can play compared with real life: regular, then the Slo-Mo speeds phones export */
const SPEEDS = [1, 1 / 2, 1 / 4, 1 / 8]
/** Phones export Slo-Mo at 4× or 8× slow. Nothing we've seen plays 2× slow, so that has to fit much better to win */
const RARE = (q: number) => (q === 1 / 2 ? 8 : 0)
/** How unlike a real delivery a timing is (0 = typical). A clip read at twice or half its real speed scores about 7 or more worse. */
const oddTiming = (F: Frame[], ev: Events, k: number) => {
  const a = ((F[ev.br]?.t ?? 0) - (F[ev.pkh]?.t ?? 0)) * k
  const b = ((F[ev.br]?.t ?? 0) - (F[ev.fp]?.t ?? 0)) * k
  return a > 0 && b > 0 ? (Math.log(a / 0.85) / 0.2) ** 2 + (Math.log(b / 0.14) / 0.25) ** 2 : 1e6
}
/** Auto speed, after the marks are checked: only change it when the marks clearly fit another speed */
export function autoClockFix(F: Frame[], ev: Events, slow: number): number {
  const all = SPEEDS.map((q) => ({ k: q / slow, m: oddTiming(F, ev, q / slow) + RARE(q) })).sort((x, y) => x.m - y.m)
  return oddTiming(F, ev, 1) - all[0].m >= 5 && all[0].m <= 6 ? all[0].k : 1
}

/** Layback (max external rotation) comes just before release: about 22% of the way back to foot plant, 0.025–0.045 s */
export function merIndex(F: Frame[], ev: Events): number {
  const back = Math.max(0.025, Math.min(0.045, 0.22 * (F[ev.br].t - F[ev.fp].t)))
  let k = ev.br
  while (k > ev.fp && F[ev.br].t - F[k].t < back) k--
  return k
}

/** Where the back foot sits on the rubber: its middle spot over the last moments before leg lift, before any drag */
export function rubberPoint(F: Frame[], ev: Events, s: Side): { x: number; y: number } {
  const win = F.slice(0, ev.pkh + 1).filter((f) => F[ev.pkh].t - f.t <= 0.35)
  const use = win.length ? win : [F[ev.pkh]]
  return { x: pctl(use.map((f) => f.p[s.back.an].x), 0.5), y: pctl(use.map((f) => f.p[s.back.an].y), 0.5) }
}
/** Our rubber-to-ankle distance reads this much longer than the lab's stride (3 pitchers: 9.0, 7.1, 6.3 points) */
const STRIDE_LAB = 7.5
/** Stride so far in a frame, % of height, on the lab's scale: rubber to lead ankle, straight line (follows the mound's slope) */
export const strideAt = (f: Frame, rubber: { x: number; y: number }, s: Side, Hpx: number) => Math.max(0, (Math.hypot(f.p[s.lead.an].x - rubber.x, f.p[s.lead.an].y - rubber.y) / Hpx) * 100 - STRIDE_LAB)

/** Rubber to front ankle, measured on the mound, reads this much longer than the lab's stride (3 lab pitchers: 9, 11, 6) */
const STRIDE_MOUND = 8
/** The clip as if the phone never moved, lined up with frame at. For measuring only: dots on a picture stay where they are */
export function stillClip(c: Clip, at: number): Clip {
  const o = c.frames[at]?.slid
  if (!o) return c
  return {
    ...c,
    frames: c.frames.map((f) => {
      const x = (f.slid?.x ?? o.x) - o.x
      const y = (f.slid?.y ?? o.y) - o.y
      return x || y ? { ...f, p: f.p.map((q) => ({ ...q, x: q.x - x, y: q.y - y })) } : f
    }),
  }
}
/** His ankles' middle and nose while he stands tallest before leg lift: his height is the ruler for the phone's distance */
export function footAndNose(c: Clip, ev: Events): { foot: XY; nose: XY } {
  const W = c.frames.slice(0, ev.pkh + 1)
  const foot = (f: Frame) => mid(f.p[ki(27)], f.p[ki(28)])
  // both feet down: the ankles are closest to level
  const flat = [...W].sort((a, b) => Math.abs(a.p[ki(27)].y - a.p[ki(28)].y) - Math.abs(b.p[ki(27)].y - b.p[ki(28)].y)).slice(0, Math.max(3, Math.ceil(W.length * 0.4)))
  const tall = flat.sort((a, b) => foot(b).y - b.p[0].y - (foot(a).y - a.p[0].y)).slice(0, Math.max(3, Math.ceil(flat.length * 0.5)))
  const m = (g: (f: Frame) => number) => pctl(tall.map(g), 0.5)
  return { foot: { x: m((f) => foot(f).x), y: m((f) => foot(f).y) }, nose: { x: m((f) => f.p[0].x), y: m((f) => f.p[0].y) } }
}
/** His feet on the mound (meters), when the corners make sense */
export const feetOnMound = (fit: RubberFit, c: Clip, ev: Events, s: Side) => {
  const p = c.frames[ev.fp]?.p[s.lead.an]
  if (!p || fit.off >= 7) return null
  const a = fit.nudge ? { x: p.x + fit.nudge.x, y: p.y + fit.nudge.y } : p
  const land = ankleOnMound(fit, a)
  const start = ankleOnMound(fit, rubberPoint(c.frames, ev, s))
  return land.x - start.x > 0.6 && land.x < 2.6 && Math.abs(start.x) < 0.5 ? { land, start } : null
}
/**
 * Forward tilt with the phone's spot known. By layback he leans about 20° toward his glove side, so his shoulders are
 * farther from the phone than his hips, and a close or angled phone turns that into 10 to 20° of missing forward tilt.
 * Sideways lean and leftover miss vs the lab at plant, layback and release, from Jinki, Cooper and Jake
 * (plant also from Nick, who wasn't used to set anything else here).
 */
const LEAN = { fp: -3, mer: 20, br: 23 }
const TILT_LAB = { fp: 3, mer: 5, br: 10 }
/**
 * Whole-body speed on the mound, added to reach the lab's scale (m/s). Four lab pitchers without it: -0.31, -0.21, -0.22, +0.11.
 */
const SPEED_LAB = 0.15
const tiltOnMound = (fit: RubberFit, feet: { start: { x: number; z: number }; land: { x: number; z: number } }, heightIn: number, at: keyof typeof LEAN) => {
  const on = onStride(fit, feet.start, feet.land)
  const out = -Math.tan((LEAN[at] * Math.PI) / 180) * 0.27 * heightIn * 0.0254
  return (f: Frame) => {
    const h = on(hipMid(f))
    const q = on(shMid(f), out)
    return deg(Math.atan2(q.x - h.x, q.y - h.y)) + TILT_LAB[at]
  }
}
/** Shoulder, elbow and wrist set by hand on one side-view frame */
export type ArmTap = { frame: number; sh: XY; el: XY; wr: XY }
/** elbow = inches the elbow is toward home from the throwing shoulder */
export type Layback = { deg: number; elbow: number; push: boolean }
/** Driveline's 90+ mph average is 186° and 1 mph is worth 6°; Tread's peak is about 180°. Both put the line here */
export const LAYBACK_GOAL = 180
/** Read this way off the lab videos: Nick 177 (lab 173), Cooper 189 (194), Jinki 193 (192), Jake 194 (193) */
export const LAYBACK_OFF = 5
/** Dots set on the four lab pitchers put the elbow 0 to 5 in ahead, and none of them push; well past that is pushing */
const PUSH_IN = 8
/**
 * Layback from hand-set dots: at full layback the upper arm points at Phone #1, so the forearm's tilt back from his trunk
 * is his shoulder turn. 90° = forearm along the trunk line, 180° = straight back.
 */
export function laybackAt(c0: Clip, ev: Events, s: Side, heightIn: number, tap: ArmTap, fit?: RubberFit | null): Layback | null {
  const c = stillClip(c0, tap.frame)
  const F = c.frames
  const f = F[tap.frame]
  if (!f) return null
  const feet = fit ? feetOnMound(fit, stillClip(c0, ev.br), ev, s) : null
  // without the rubber the phone's spot is unknown, and the angle can read 20° low
  if (!fit || !feet) return null
  // the corners were set near release: line this frame up with that one
  const a = c0.frames[tap.frame].slid
  const b = c0.frames[ev.br].slid
  const move = (p: XY) => ({ x: p.x - (a && b ? a.x - b.x : 0), y: p.y - (a && b ? a.y - b.y : 0) })
  const real = onStride(fit, feet.start, feet.land)
  const lean = tiltOnMound(fit, feet, heightIn, 'mer')({ ...f, p: f.p.map((q) => ({ ...q, ...move(q) })) }) - TILT_LAB.mer
  // home = +x, up = +y, meters; at layback the elbow is about 8 in nearer the phone than the shoulder
  const [q, e, w] = [real(move(tap.sh), -0.05), real(move(tap.el), 0.15), real(move(tap.wr), 0.15)]
  const fore = Math.hypot(w.x - e.x, w.y - e.y)
  // a forearm is about 15% of his height; anything far off isn't his arm at layback
  if (fore < 0.08 * heightIn * 0.0254 || fore > 0.3 * heightIn * 0.0254) return null
  const d = 90 + deg(Math.atan2(-(w.x - e.x), w.y - e.y)) + lean
  const elbow = (e.x - q.x) / 0.0254
  return d >= 100 && d <= 230 ? { deg: d, elbow, push: elbow > PUSH_IN } : null
}
/** Stride, % of height, corrected for where the phone stood. null = the corners don't make sense */
export function strideOnMound(fit: RubberFit, c: Clip, ev: Events, s: Side, heightIn: number): number | null {
  const feet = feetOnMound(fit, c, ev, s)
  return feet ? (100 * feet.land.x) / (heightIn * 0.0254) - STRIDE_MOUND : null
}

/** Speed of a joint in px/s at each frame, over the frames on either side */
const speedOf = (F: Frame[], k: number) =>
  F.map((_, i) => {
    const a = F[Math.max(0, i - 1)]
    const b = F[Math.min(F.length - 1, i + 1)]
    return dist(a.p[k], b.p[k]) / Math.max(1e-3, b.t - a.t)
  })

/** How high the lead knee is above the hips, as a share of his height, in every frame (reads the same from both phones) */
function liftCurve(c: Clip, s: Side): number[] {
  const H = clipHeightPx(c)
  const raw = c.frames.map((f) => (hipMid(f).y - f.p[s.lead.kn].y) / H)
  // middle value of the neighbors, so one bad frame can't be the peak
  const F = c.frames
  return raw.map((_, i) => pctl(raw.filter((_v, j) => Math.abs(j - i) <= 3 && Math.abs(F[j].t - F[i].t) <= 0.06), 0.5))
}

/** Guess PKH, FP and BR frames (give it a cleaned clip). */
export function findEvents(c: Clip, s: Side, view: 'side' | 'front'): Events {
  const F = c.frames
  const n = F.length
  if (n < 5) return { pkh: 0, fp: Math.max(0, n - 2), br: n - 1 }
  // PKH = lead knee highest above the hips. The first real peak wins: a knee can read high again after he finishes.
  const lift = liftCurve(c, s)
  const end = Math.max(1, Math.floor(n * 0.8))
  const lo = pctl(lift, 0.2)
  const top = Math.max(...lift.slice(0, end))
  let pkh = Math.max(0, lift.findIndex((v) => v >= lo + (top - lo) * 0.85))
  for (let i = pkh; i < end && lift[i] >= lo + (top - lo) * 0.7; i++) if (lift[i] > lift[pkh]) pkh = i
  // From the side, use the knee's true top: measured against the hips it reads late, because the hips start to sink
  // first. He can hold the top for a while, so take the middle of the hold.
  if (view === 'side') {
    const y = (i: number) => F[i].p[s.lead.kn].y
    let a = pkh
    for (let i = Math.max(0, pkh - 1); i >= 0 && F[pkh].t - F[i].t <= 0.3; i--) if (y(i) < y(a)) a = i
    const flat = y(a) + 0.004 * clipHeightPx(c)
    let l = a
    let r = a
    while (l > 0 && y(l - 1) <= flat) l--
    while (r < n - 1 && y(r + 1) <= flat) r++
    pkh = Math.round((l + r) / 2)
  }
  // FP = after PKH, the lead foot has covered the stride AND stopped (under 22% of its fastest stride speed).
  // Speed comes first: with the phone off to the side, the foot can look lower in mid-stride than where it lands.
  const an = speedOf(F, s.lead.an)
  const toe = speedOf(F, s.lead.toe)
  const foot = an.map((v, i) => (v + toe[i]) / 2)
  const gone = F.map((f) => dist(f.p[s.lead.an], F[pkh].p[s.lead.an]))
  const far = pctl(gone.slice(pkh), 0.9)
  let fp = -1
  let peak = 0
  for (let i = pkh + 1; i < n - 1; i++) {
    peak = Math.max(peak, foot[i])
    if (gone[i] < far * 0.85 || foot[i] >= peak * 0.22) continue
    // and stays stopped for 0.02 s, so one quiet frame in mid-stride doesn't count
    let j = i
    while (j < n - 1 && F[j].t - F[i].t < 0.02 && foot[j] < peak * 0.22) j++
    if (F[j].t - F[i].t >= 0.02 || j === n - 1) {
      fp = i
      break
    }
  }
  if (fp < 0) {
    // never clearly stopped: first frame within 8% of its lowest point
    const y = F.map((f) => f.p[s.lead.an].y)
    let low = pkh
    for (let i = pkh; i < n; i++) if (y[i] > y[low]) low = i
    fp = low
    for (let i = pkh + 1; i <= low; i++)
      if (y[i] >= y[low] - Math.abs(y[low] - y[pkh]) * 0.08) {
        fp = i
        break
      }
  }
  // That's when the foot stops traveling, but it can still be coming down. Planted = ankle, heel and toe together have
  // slowed to about 1 m/s and are where they stay. In the lab videos that lands within about 0.01 s of the lab's plant;
  // "close to where it stays" alone fired up to 0.03 s early, with the foot still moving 2 to 3 m/s.
  if (view === 'side') {
    const parts = [s.lead.an, s.lead.heel, s.lead.toe]
    const H0 = clipHeightPx(c, pkh)
    const slow = (i: number) => {
      let a = i
      let b = i
      while (a > 0 && F[i].t - F[a].t < 0.012) a--
      while (b < n - 1 && F[b].t - F[i].t < 0.012) b++
      const dt = F[b].t - F[a].t || 1
      return parts.reduce((q, k) => q + dist(F[b].p[k], F[a].p[k]), 0) / 3 / dt / H0
    }
    const t0 = F[fp].t
    const stay = F.map((_, i) => i).filter((i) => F[i].t >= t0 + 0.05 && F[i].t <= t0 + 0.16)
    if (stay.length >= 3) {
      const at = parts.map((k) => ({ x: pctl(stay.map((i) => F[i].p[k].x), 0.5), y: pctl(stay.map((i) => F[i].p[k].y), 0.5) }))
const there = (i: number) => parts.every((k, j) => Math.abs(F[i].p[k].y - at[j].y) < 0.014 * H0 && Math.abs(F[i].p[k].x - at[j].x) < 0.04 * H0)
      let first = -1
      let calm = -1
      for (let i = fp; i < n && F[i].t <= t0 + 0.12; i++) {
        if (there(i) && (calm < 0 || slow(i) < slow(calm))) calm = i
        if (slow(i) < 0.5 && there(i)) {
          first = i
          break
        }
      }
      if (first >= 0) fp = first
      else if (calm >= 0) fp = calm
    }
  }
  // BR = after FP, throwing wrist fastest; from the side, once the hand is level with or past the shoulder
  const dirX = F[fp].p[s.lead.an].x >= F[fp].p[s.back.an].x ? 1 : -1
  const H = clipHeightPx(c, pkh)
  const wr = speedOf(F, s.arm.wr)
  const best = (ok: (i: number) => boolean) => {
    let b = -1
    for (let i = fp + 1; i < n; i++) if (ok(i) && (b < 0 || wr[i] > wr[b])) b = i
    return b
  }
  const inWin = (i: number) => F[i].t - F[fp].t >= 0.08 && F[i].t - F[fp].t <= 0.25
  const past = (i: number) => view !== 'side' || (F[i].p[s.arm.wr].x - F[i].p[s.arm.sh].x) * dirX >= -0.02 * H
  // The ball leaves while the hand is still above the shoulder. Without this, a blurred arm (the tracker jumps to the
  // glove arm for a frame or two) smears the path and marks release late. Sidearm and below fall through to the next line.
  const above = (i: number) => view !== 'side' || F[i].p[s.arm.sh].y - F[i].p[s.arm.wr].y > 0
  let br = best((i) => inWin(i) && past(i) && above(i))
  if (br < 0) br = best((i) => inWin(i) && past(i))
  if (br < 0) br = best(inWin)
  if (br < 0) br = best(() => true)
  if (br < 0) br = Math.min(n - 1, fp + 1)
  return { pkh, fp, br }
}

/** Heights above the hips in trunk lengths: these read the same from the side and from behind */
function heightCurves(c: Clip, s: Side): { v: number[]; w: number }[] {
  const F = c.frames
  // trunk length right around each frame (he shrinks as he strides away from Phone #2)
  const raw = F.map((f) => dist(shMid(f), hipMid(f)))
  const H = clipHeightPx(c)
  const trunk = raw.map((_, i) => Math.max(0.1 * H, pctl(raw.slice(Math.max(0, i - 8), i + 9), 0.7)))
  const arm = s.arm
  const glove = arm.wr === ki(16) ? { el: ki(13), wr: ki(15) } : { el: ki(14), wr: ki(16) }
  const curve = (k: number) => F.map((f, i) => (hipMid(f).y - f.p[k].y) / trunk[i])
  return [
    { v: curve(arm.wr), w: 2 },
    { v: curve(arm.el), w: 1 },
    { v: curve(glove.wr), w: 1 },
    { v: curve(s.lead.kn), w: 1 },
  ]
}
/**
 * Line up Phone #2 with Phone #1: slide the arm and knee height curves along Phone #2 until they match best, from leg
 * lift through release. One curve isn't enough: his front leg is hidden from behind once he strides.
 * off = seconds to add to a Phone #1 time to get the Phone #2 time; it's the same all through the clip.
 * low = how well the two phones agree there (lower = better).
 */
export function phoneFit(side: Clip, front: Clip, s: Side, eSide: Events, eFront: Events): { off: number; low: number } {
  const S = side.frames
  const G = front.frames
  if (!S[eSide.pkh] || !S[eSide.fp] || !S[eSide.br] || !G[eFront.pkh]) return { off: 0, low: Infinity }
  const at = (F: Frame[], v: number[], t: number) => {
    let a = 0
    let b = F.length - 1
    while (b - a > 1) {
      const m = (a + b) >> 1
      if (F[m].t <= t) a = m
      else b = m
    }
    return v[a] + (v[b] - v[a]) * Math.max(0, Math.min(1, (t - F[a].t) / (F[b].t - F[a].t || 1)))
  }
  const A = heightCurves(side, s)
  const B = heightCurves(front, s)
  const t0 = Math.max(S[0].t, S[eSide.pkh].t - 0.3)
  const t1 = Math.min(S[S.length - 1].t, S[eSide.br].t + 0.08)
  const ts: number[] = []
  for (let t = t0; t <= t1; t += 0.01) ts.push(t)
  let off = G[eFront.pkh].t - S[eSide.pkh].t
  if (ts.length < 20 || ts.length > 400) return { off, low: Infinity }
  const a = A.map((q) => ts.map((t) => at(S, q.v, t)))
  const miss = (d: number) => {
    // the clips may not cover the same stretch: score only the part both saw
    const use = ts.map((t, i) => i).filter((i) => ts[i] + d >= G[0].t && ts[i] + d <= G[G.length - 1].t)
    if (use.length < ts.length * 0.75) return Infinity
    let sum = 0
    let w = 0
    A.forEach((q, k) => {
      const e = use.map((i) => a[k][i] - at(G, B[k].v, ts[i] + d))
      // the two phones sit at different heights, so allow each curve a steady shift; cap the effect of a lost dot
      const shift = pctl(e, 0.5)
      sum += (q.w * e.reduce((m, x) => m + Math.min(0.5, Math.abs(x - shift)), 0)) / use.length
      w += q.w
    })
    return sum / w
  }
  let low = Infinity
  for (let d = G[0].t - t0 - (t1 - t0) * 0.25; d <= G[G.length - 1].t - t1 + (t1 - t0) * 0.25; d += 0.01) {
    const m = miss(d)
    if (m < low) {
      low = m
      off = d
    }
  }
  for (let d = off - 0.01; d <= off + 0.01; d += 0.002) {
    const m = miss(d)
    if (m < low) {
      low = m
      off = d
    }
  }
  return { off, low }
}
export const nearestFrame = (F: Frame[], t: number) => F.reduce((b, g, k) => (Math.abs(g.t - t) < Math.abs(F[b].t - t) ? k : b), 0)
/** Phone #1's moments, found in Phone #2 */
export function shiftEvents(side: Clip, front: Clip, eSide: Events, off: number): Events {
  const S = side.frames
  const at = (k: number) => nearestFrame(front.frames, (S[k]?.t ?? 0) + off)
  return { pkh: at(eSide.pkh), fp: at(eSide.fp), br: at(eSide.br) }
}

/**
 * Raw tracker output from both phones → right clock, cleaned tracks and first-guess marks.
 * auto = nobody said how it was filmed: the delivery's own timing sets Phone #1's speed, and Phone #2 gets the speed
 * that matches Phone #1 best. sure = false when the timing doesn't clearly fit one speed (then ask).
 */
export function prepareClips(raw: { side: Clip; front: Clip }, s: Side, scale: { side: number; front: number }, auto: { side: boolean; front: boolean } = { side: false, front: false }) {
  const read = (k: number) => {
    const side = cleanAndFilterClip(stretchClock(raw.side, k))
    return { side, ev: findEvents(side, s, 'side') }
  }
  // Cutoffs and search windows are in real seconds, so settle the clock first: read the clip at each speed it could
  // be playing and keep the one whose timing looks like a real delivery (leg lift → plant ~0.58 s, plant → release
  // ~0.155 s). The answer the person gave wins unless another speed fits clearly better.
  let k = 1
  let got = read(1)
  let sure = true
  if (auto.side) {
    const all = SPEEDS.map((q) => {
      const r = read(q / scale.side)
      return { k: q / scale.side, r, m: oddTiming(r.side.frames, r.ev, 1) + RARE(q) }
    }).sort((x, y) => x.m - y.m)
    k = all[0].k
    got = all[0].r
    sure = all[0].m <= 8 && all[1].m - all[0].m >= 2.5
  } else if (scale.side < 1) {
    const miss = (r: { side: Clip; ev: Events }) => {
      const F = r.side.frames
      const a = F[r.ev.fp].t - F[r.ev.pkh].t
      const b = F[r.ev.br].t - F[r.ev.fp].t
      return ((a - 0.58) / 0.1) ** 2 + ((b - 0.155) / 0.03) ** 2
    }
    let low = Math.max(0, miss(got) - 2)
    for (const q of [2, 1 / scale.side]) {
      const r = read(q)
      if (miss(r) < low) {
        low = miss(r)
        k = q
        got = r
      }
    }
  }
  const lineUp = (kf: number) => {
    const front = cleanAndFilterClip(stretchClock(raw.front, kf))
    return { front, ...phoneFit(got.side, front, s, got.ev, findEvents(front, s, 'front')) }
  }
  let two: ReturnType<typeof lineUp>
  if (auto.front) {
    // usually filmed and sent the same way as Phone #1: another speed has to line up clearly better
    const same = scale.side * k
    two = lineUp((SPEEDS.includes(same) ? same : 1) / scale.front)
    const others = SPEEDS.filter((q) => q !== same).map((q) => lineUp(q / scale.front)).sort((x, y) => x.low - y.low)
    if (others[0] && others[0].low < two.low * 0.92) two = others[0]
  } else two = lineUp(Math.abs(scale.front - scale.side) < 0.01 ? k : 1)
  const { front, off: offset } = two
  return { clips: { side: got.side, front }, offset, sure, ev: { side: got.ev, front: shiftEvents(got.side, front, got.ev, offset) } }
}

/** An angle at a moment: the average over the frames right around it (±0.0125 s), so one jittery frame can't set it */
export function steady(F: Frame[], i: number, fn: (f: Frame) => number): number {
  const v = F.filter((f, k) => Math.abs(k - i) <= 4 && Math.abs(f.t - F[i].t) <= 0.0125).map(fn).filter((x) => isFinite(x))
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : fn(F[i])
}

/**
 * Elbow height: angle between his torso line and his throwing upper arm (90° = level with the shoulders). Read from Phone #1:
 * at foot plant the arm reaches back along the mound, so the side sees it. From behind it points at the phone and read
 * 22° and 155° on real pitchers who were near 90°.
 */
export const elbowHeight = (f: Frame, s: Side) => {
  const sh = f.p[s.arm.sh]
  const h = hipMid(f)
  const m = shMid(f)
  return angle({ x: sh.x + (h.x - m.x), y: sh.y + (h.y - m.y) }, sh, f.p[s.arm.el])
}

/**
 * Front knee angle at plant or release: the middle value over a short window, not one frame. In the lab videos the knee
 * holds within 3° for 0.04 s after plant, while a phone's read can move 8° in a single frame there.
 */
export function kneeAt(F: Frame[], s: Side, i: number, when: 'fp' | 'br'): number {
  const [a, b] = when === 'fp' ? [0, 0.04] : [-0.02, 0.005]
  const v = F.filter((f) => f.t - F[i].t >= a - 1e-6 && f.t - F[i].t <= b + 1e-6).map((f) => angle(f.p[s.lead.hip], f.p[s.lead.kn], f.p[s.lead.an]))
  return pctl(v, 0.5)
}

/** What a video shows: how far he travels across it, and from the side, which hand he throws with and which way he faces */
export type Look = { /** sideways travel, in body heights: from the side he crosses the picture, from behind he mostly shrinks */ travel: number; hand: 'R' | 'L' | null; /** his back is to the phone */ away: boolean; /** his widest stride, the picture that shows it best */ at: number }
/**
 * Read without knowing his throwing hand. The side of his body nearer home while he strides is his glove side:
 * shoulders, hips, knees and ankles each vote. (The old check compared how high each knee lifted. From the side one leg
 * hides the other, so the tracker can trade them, and it called righties lefties.)
 */
export function lookAt(c: Clip): Look {
  const F = c.frames
  if (F.length < 5) return { travel: 0, hand: null, away: false, at: 0 }
  const H = clipHeightPx(c)
  const x = F.map((f) => hipMid(f).x / H)
  const travel = pctl(x, 0.95) - pctl(x, 0.05)
  const wide = F.map((f) => Math.abs(f.p[ki(27)].x - f.p[ki(28)].x) / H)
  const at = wide.indexOf(Math.max(...wide))
  // back to where this stride began, so walking to the rubber or off the mound doesn't count
  let a = at
  while (a > 0 && Math.abs(x[at] - x[a]) < 0.12) a--
  const dir = Math.sign(x[at] - x[a])
  if (travel < 0.45 || wide[at] < 0.45 || Math.abs(x[at] - x[a]) < 0.12) return { travel, hand: null, away: false, at }
  const mid = F.slice(a, at + 1)
  /** left minus right, toward home, in body heights */
  const lead = (l: number, r: number) => pctl(mid.map((f) => ((f.p[ki(l)].x - f.p[ki(r)].x) * dir) / H), 0.5)
  const sh = lead(11, 12)
  const votes = [sh, lead(23, 24), lead(25, 26), lead(27, 28)]
  const agree = votes.filter((v) => Math.sign(v) === Math.sign(sh)).length
  // unclear = no answer: never argue with the coach on a guess
  const hand = Math.abs(sh) < 0.06 || agree < 3 ? null : sh > 0 ? 'R' : 'L'
  return { travel, hand, away: hand != null && sh * dir < 0, at }
}

export type MixUp = 'swapped' | 'both-side' | 'both-behind' | 'away' | 'hand'
/** Upload mix-ups the videos themselves give away, before anything is measured. null = looks right */
export function mixUp(side: Look, front: Look, throws: 'R' | 'L'): MixUp | null {
  const across = (k: Look) => k.travel >= 0.45
  if (!across(side)) return across(front) && front.travel > side.travel * 1.4 ? 'swapped' : side.travel < 0.38 && front.travel < 0.38 ? 'both-behind' : null
  if (across(front) && front.hand) return 'both-side'
  if (side.hand && side.hand !== throws) return 'hand'
  return side.away ? 'away' : null
}

export type SideOut = { hand_above?: boolean; shoulder_abd_fp?: number;  torso_tilt_mer?: number; cog_pkh?: number; stride?: number; knee_ext?: number; torso_tilt_fp?: number; cog_velo?: number; hand_speed?: number; tilt_pkh?: number; tilt_br?: number; knee_fp?: number; pkh_br?: number; pkh_fp?: number; fp_br?: number; hip_drift?: number; hip_drop?: number; dirX: 1 | -1 }
/** fit = the rubber was marked: stride and body speed are measured on the mound instead of straight off the picture */
export function sideMetrics(c0: Clip, ev: Events, s: Side, heightIn: number, fit?: RubberFit | null, /** the frame the rubber was marked on */ at = ev.br): SideOut {
  const c = stillClip(c0, at)
  const F = c.frames
  const fp = F[ev.fp]
  const br = F[ev.br]
  const pkh = F[ev.pkh]
  const dirX: 1 | -1 = fp.p[s.lead.an].x >= fp.p[s.back.an].x ? 1 : -1
  const Hpx = bodySizePx(c, ev.pkh)
  const rubber = rubberPoint(F, ev, s)
  const pxPerIn = Hpx / heightIn
  const kneeFp = kneeAt(F, s, ev.fp, 'fp')
  const kneeBr = kneeAt(F, s, ev.br, 'br')
  // Max CoG velo = fastest center-of-mass speed toward home between PKH and FP.
  // The dots jitter a few pixels frame to frame, so smooth the track (5-frame average)
  // and measure over ~0.05 s windows instead of single frames (0.1 s flattens the peak).
  const mPerPx = (heightIn * 0.0254) / Hpx
  const feet = fit ? feetOnMound(fit, c, ev, s) : null
  const tilt = (i: number, at?: keyof typeof LEAN) => steady(F, i, feet && at ? tiltOnMound(fit!, feet, heightIn, at) : (f) => torsoLean(f, dirX))
  const toHome = feet ? onStride(fit!, feet.start, feet.land) : null
  const com = F.map((f) => (toHome ? toHome({ x: comX(f), y: hipMid(f).y }).x : comX(f)))
  // meters per step of com, and which way is home in it
  const unit = toHome ? 1 : mPerPx
  const home = toHome ? 1 : dirX
  const hx = F.map((_, i) => {
    let sum = 0
    let n = 0
    for (let k = Math.max(0, i - 2); k <= Math.min(F.length - 1, i + 2); k++) {
      sum += com[k]
      n++
    }
    return sum / n
  })
  // A sudden hip jump (tracker slipping to someone else for a frame) isn't real speed: skip windows that contain one,
  // and take the 95th percentile of the windows instead of the single fastest.
  const jumpPx = Hpx * 0.06
  const jump = F.map((_, i) => (i > 0 ? Math.abs(hipMid(F[i]).x - hipMid(F[i - 1]).x) > jumpPx : false))
  const speeds: number[] = []
  for (let i = ev.pkh; i <= ev.fp; i++) {
    let j = i
    let bad = false
    while (j < ev.fp && F[j].t - F[i].t < 0.05) {
      j++
      if (jump[j]) bad = true
    }
    const dt = F[j].t - F[i].t
    if (dt >= 0.045 && !bad) speeds.push((Math.abs(hx[j] - hx[i]) * unit) / dt)
  }
  speeds.sort((a, b) => a - b)
  const vmax = speeds.length ? speeds[Math.min(speeds.length - 1, Math.floor(speeds.length * 0.95))] : 0
  // Center-of-mass speed toward home around peak knee height, from 0.05 s before to 0.075 s after. It rises and falls by
  // 0.3 m/s inside that stretch on the lab pitchers, so a shorter look depends on luck.
  let pa = ev.pkh
  let pb = ev.pkh
  while (pa > 0 && F[ev.pkh].t - F[pa].t < 0.05) pa--
  while (pb < F.length - 1 && F[pb].t - F[ev.pkh].t < 0.075) pb++
  const pdt = F[pb].t - F[pa].t
  const cogPkh = pdt > 0.03 ? ((hx[pb] - hx[pa]) * home * unit) / pdt : undefined
  // Peak hand speed: the wrist's fastest ~1/60 s from foot plant to just after release (side view, so an estimate). Under 18 m/s means the arm was lost in the blur.
  let hand = 0
  for (let i = ev.fp; i < F.length && F[i].t <= br.t + 0.03; i++) {
    let j = i
    while (j < F.length - 1 && F[j].t - F[i].t < 0.0155) j++
    const dt = F[j].t - F[i].t
    if (dt >= 0.015 && dt < 0.03) hand = Math.max(hand, (dist(F[j].p[s.arm.wr], F[i].p[s.arm.wr]) * mPerPx) / dt)
  }
  return {
    dirX,
    hand_speed: hand >= 18 && hand <= 40 ? hand : undefined,
    torso_tilt_mer: tilt(merIndex(F, ev), 'mer'),
    cog_pkh: cogPkh,
    stride: feet ? strideOnMound(fit!, c, ev, s, heightIn)! : strideAt(fp, rubber, s, Hpx),
    knee_fp: kneeFp,
    shoulder_abd_fp: steady(F, ev.fp, (f) => elbowHeight(f, s)),
    hand_above: fp.p[s.arm.wr].y < fp.p[s.arm.el].y,
    knee_ext: kneeBr - kneeFp,
    torso_tilt_fp: tilt(ev.fp, 'fp'),
    tilt_pkh: tilt(ev.pkh),
    tilt_br: tilt(ev.br, 'br'),
    cog_velo: vmax ? vmax + (feet ? SPEED_LAB : 0) : undefined,
    pkh_br: br.t - pkh.t,
    pkh_fp: fp.t - pkh.t,
    fp_br: br.t - fp.t,
    // from the back ankle at the rubber, not from where he started his set
    hip_drift: ((hipMid(pkh).x - rubber.x) * dirX) / pxPerIn,
    hip_drop: (hipMid(fp).y - hipMid(pkh).y) / pxPerIn, // + = hips dropped (screen y grows downward)
  }
}

export type FrontOut = { arm_slot?: number; side_bend_fp?: number; side_bend_mer?: number; torso_rot_fp?: number; counter_rot?: number; shoulder_abd_fp?: number; stride_dir?: number; pelvis_tilt?: number; forearm?: number; hand_above?: boolean; foot_flat?: boolean }
/**
 * Camera 2: behind the pitcher (default; ~5 ft behind the rubber) or in front of him.
 * Distances use the body's size in the same frame, because a close camera sees the pitcher shrink as he strides away.
 */
export function frontMetrics(c: Clip, ev: Events, s: Side, heightIn: number, throws: 'R' | 'L', view: 'back' | 'front' = 'back', tiltDegAt: (frontIdx: number) => number = () => 0): FrontOut {
  const F = c.frames
  const fp = F[ev.fp]
  // Glove side on screen: from the front a RHP's glove side is image-right; from behind it's image-left
  const gloveX: 1 | -1 = (throws === 'R') === (view === 'front') ? 1 : -1
  // A closed stride lands toward 3B for a RHP (1B for a LHP). 3B is image-left from the front, image-right from behind.
  const closedX = ((throws === 'R' ? -1 : 1) * (view === 'front' ? 1 : -1)) as 1 | -1
  const lean = (f: Frame) => torsoLean(f, gloveX)
  const trunk = (f: Frame) => Math.hypot(shMid(f).x - hipMid(f).x, shMid(f).y - hipMid(f).y)
  // Body height in px in this frame (hip-to-shoulder ≈ 28.8% of height). Leaning toward home makes the trunk look
  // short from behind, so allow for the tilt Phone #1 saw at that moment.
  const pxPerInAt = (k: number) => (trunk(F[k]) / Math.max(0.7, Math.cos((tiltDegAt(k) * Math.PI) / 180)) / 0.288 || 1) / heightIn
  // Shoulder width along the line square to his spine, so side bend doesn't read as turning
  const across = (f: Frame) => {
    const h = hipMid(f)
    const m = shMid(f)
    const d = Math.hypot(m.x - h.x, m.y - h.y) || 1
    return ((f.p[ki(11)].x - f.p[ki(12)].x) * -(m.y - h.y) + (f.p[ki(11)].y - f.p[ki(12)].y) * (m.x - h.x)) / d
  }
  // His own widest look in this clip (vs. trunk length) = square to the camera
  const wide = Math.max(0.68, Math.min(0.92, pctl(F.map((f) => Math.abs(across(f)) / (trunk(f) || 1)), 0.9) || 0.9))
  // Torso rotation: side-on ≈ 0°, square to the camera ≈ 90°; + = turned toward home
  // (facing the front camera, the left shoulder is image-right; from behind it's image-left)
  const rot = (f: Frame) => deg(Math.asin(Math.max(-1, Math.min(1, (across(f) * (view === 'front' ? 1 : -1)) / (trunk(f) * wide || 1)))))
  let peak = 0
  for (let i = 0; i <= ev.fp; i++) peak = Math.min(peak, rot(F[i]))
  const el = fp.p[s.arm.el]
  const wr = fp.p[s.arm.wr]
  const abd = steady(F, ev.fp, (f) => {
    const sh = f.p[s.arm.sh]
    const hip = hipMid(f)
    const shm = shMid(f)
    return angle({ x: sh.x + (hip.x - shm.x), y: sh.y + (hip.y - shm.y) }, sh, f.p[s.arm.el])
  })
  const lh = fp.p[s.lead.heel]
  const lt = fp.p[s.lead.toe]
  const ppi = pxPerInAt(ev.fp)
  const mk = merIndex(F, ev)
  return {
    arm_slot: armSlotAt(c, ev, s, throws, view)?.deg,
    side_bend_fp: steady(F, ev.fp, lean),
    side_bend_mer: steady(F, mk, lean),
    torso_rot_fp: rot(fp),
    counter_rot: peak < 0 ? peak : undefined,
    shoulder_abd_fp: abd,
    stride_dir: ((fp.p[s.lead.an].x - fp.p[s.back.an].x) * closedX) / ppi, // + = closed
    pelvis_tilt: deg(Math.atan2(fp.p[ki(23)].y - fp.p[ki(24)].y, Math.abs(fp.p[ki(23)].x - fp.p[ki(24)].x) || 1)),
    forearm: deg(Math.atan2(Math.abs(wr.x - el.x), el.y - wr.y)),
    hand_above: wr.y < el.y,
    foot_flat: Math.abs(lh.y - lt.y) < ppi * 1.5,
  }
}

/**
 * Arm slot from behind: angle of the line from throwing shoulder to hand at release. 0° = sidearm, 90° = straight up.
 * Read where the arm first gets to full length near release, not on the release mark: one or two frames early, the
 * forearm is still behind his head and the angle is meaningless.
 */
export function armSlotAt(c: Clip, ev: Events, s: Side, throws: 'R' | 'L', view: 'back' | 'front' = 'back'): { deg: number; i: number } | null {
  const F = c.frames
  if (!F[ev.br]) return null
  const armX = (throws === 'R') === (view === 'back') ? 1 : -1
  const dx = (i: number) => (F[i].p[s.arm.wr].x - F[i].p[s.arm.sh].x) * armX
  const dy = (i: number) => F[i].p[s.arm.sh].y - F[i].p[s.arm.wr].y
  const reach = (i: number) => Math.hypot(dx(i), dy(i))
  const t0 = F[ev.br].t
  const near = F.map((_, i) => i).filter((i) => F[i].t >= t0 - 0.035 && F[i].t <= t0 + 0.06 && dx(i) > 0)
  if (near.length < 3) return null
  const full = Math.max(...near.map(reach))
  const i = near.find((k) => reach(k) >= 0.92 * full)
  if (i == null) return null
  const v = [i, i + 1, i + 2].filter((k) => k < F.length && dx(k) > 0).map((k) => deg(Math.atan2(dy(k), dx(k)))).sort((a, b) => a - b)
  const d = v[v.length >> 1]
  // frames that disagree mean the arm wasn't tracked: say nothing instead of guessing
  return v.length === 3 && v[2] - v[0] <= 15 && d > -40 && d < 85 ? { deg: d, i } : null
}
/** Common name for an arm angle. Cutoffs are ours: there's no official set. */
export const slotName = (d: number) => (d >= 60 ? 'Overhand' : d >= 45 ? 'High 3/4' : d >= 25 ? '3/4' : d >= 10 ? 'Low 3/4' : d >= -10 ? 'Sidearm' : 'Submarine')

/** Joints that left the frame (or nearly) in this frame */
export function offFrame(c: Clip, i: number) {
  const f = c.frames[i]
  if (!f) return false
  const m = 0.01
  return f.p.some((p) => p.x < c.width * m || p.x > c.width * (1 - m) || p.y < c.height * m || p.y > c.height * (1 - m))
}

export const fmt = (m: MetricDef, v: number | null | undefined) => (v == null || !isFinite(v) ? '–' : m.unit === ' m/s' ? `${v.toFixed(2)} m/s` : `${Math.round(v)}${m.unit}`)
/** Short: "1.2" (nearest 0.1, Coach's call; phone video is still only good to about ±0.5 mph per measurement) */
export const mphShort = (x: number) => mph1(x).toFixed(1)
/** Velo lost, for display: "−1.5", or "0.0" when it rounds to nothing */
export const mphLoss = (x: number) => (mph1(x) > 0 ? `−${mphShort(x)}` : '0.0')
/** For the open rows: "about 1.2 mph" */
export const mphRange = (x: number) => (x < 0.05 ? 'under 0.1 mph' : `about ${mphShort(x)} mph`)
export const fmtElite = (m: MetricDef) => (m.unit === ' m/s' ? `${m.elite.toFixed(2)}` : `${m.elite}${m.unit}`)

export const KEY_LEGEND = 'FP = foot plant · BR = ball release · PKH = peak knee height'

// ---- A finished check (what's shown on the report and saved) ----
/** Saved skeleton: per frame [t, x0, y0, x1, y1, …] with x/y as 0–1 of the frame; world [x,y,z,…] in meters (side only) */
/** The picture and marks stride was read from. Points and box are 0–1 of the picture; fp and rubber are small JPEGs */
export type Proof = { fp: string; rubber: string; box: number[]; corners: XY[]; ankle: XY; off?: number; cost?: number; ratio: number }
export type SavedClip = { w: number; h: number; ev: Events; f: number[][]; world?: number[][] }
/** Which pitch was filmed. Older checks have none and count as fastballs. */
export type PitchType = 'FB' | 'SL' | 'CB' | 'CH'
export const PITCH_TYPES: [PitchType, string][] = [['FB', 'Fastball'], ['SL', 'Slider'], ['CB', 'Curveball'], ['CH', 'Changeup']]
/** Velo trends and the ceiling are about fastball velo, so a slower pitch must not read as lost velo */
export const isFastball = (x: { pitch_type?: PitchType } | null | undefined) => (x?.pitch_type ?? 'FB') === 'FB'

export type MechResult = {
  id?: number
  created_at?: string
  height_in: number
  throws: 'R' | 'L'
  metrics: Metrics
  extras: { arm_slot?: number; hand_speed?: number; pkh_br?: number; pkh_fp?: number; fp_br?: number; hip_drift?: number; hip_drop?: number; stride_dir?: number; pelvis_tilt?: number; forearm?: number; hand_above?: boolean; foot_flat?: boolean; tilt_pkh?: number; tilt_br?: number; knee_fp?: number; missing?: Partial<Record<Bucket, string>>; velo?: number; pitch_type?: PitchType; quality?: Quality; /** set by hand on the side video */ layback?: Layback; /** rubber corners marked: phone spot in feet (toward home from the rubber, away from the line) and lens */ rubber?: { home: number; away: number; lens: number }; raw?: Record<string, number | null> }
  /** names picked when it was saved; the report rebuilds the full plan from the numbers (mechPlan.ts) */
  drills: { name: string; score: number }[]
  skeleton?: { side?: SavedClip; front?: SavedClip; proof?: Proof }
}
const r3 = (n: number) => Math.round(n * 1000) / 1000
/** Saved skeletons keep at most this many frames (key moments always kept): about half the storage, replay still smooth */
const SAVE_FRAMES = 160
export function packClip(c0: Clip, ev0: Events, world: boolean): SavedClip {
  let c = c0
  let ev = ev0
  if (c0.frames.length > SAVE_FRAMES) {
    const F = c0.frames
    const n = F.length
    const keep = new Set<number>([ev0.pkh, ev0.fp, ev0.br, 0, n - 1])
    /** up to `count` evenly spaced picks from a list */
    const spread = (list: number[], count: number) => {
      if (list.length <= count) list.forEach((k) => keep.add(k))
      else for (let k = 0; k < count; k++) keep.add(list[Math.round((k * (list.length - 1)) / Math.max(1, count - 1))])
    }
    // The delivery itself keeps every frame (up to 120); the windup and follow-through share what's left
    const all = F.map((_, i) => i)
    const live = all.filter((i) => F[i].t >= F[ev0.pkh].t - 0.08 && F[i].t <= F[ev0.br].t + 0.08)
    spread(live, 120)
    spread(all.filter((i) => !live.includes(i)), Math.max(0, SAVE_FRAMES - keep.size))
    const idx = [...keep].sort((a, b) => a - b)
    const at = (i: number) => idx.indexOf(i)
    c = { ...c0, frames: idx.map((i) => c0.frames[i]) }
    ev = { pkh: at(ev0.pkh), fp: at(ev0.fp), br: at(ev0.br) }
  }
  return {
    w: c.width,
    h: c.height,
    ev,
    f: c.frames.map((fr) => [r3(fr.t), ...fr.p.flatMap((p) => [r3(p.x / c.width), r3(p.y / c.height)])]),
    world: world ? c.frames.map((fr) => (fr.w || []).flatMap((p) => [r3(p.x), r3(p.y), r3(p.z || 0)])) : undefined,
  }
}
export function unpackClip(s: SavedClip): Clip {
  return {
    width: s.w,
    height: s.h,
    fps: 0,
    frames: s.f.map((row, i) => {
      const p: Pt[] = []
      for (let j = 1; j < row.length; j += 2) p.push({ x: row[j] * s.w, y: row[j + 1] * s.h })
      const wr = s.world?.[i]
      const w: Pt[] | undefined = wr && wr.length ? Array.from({ length: wr.length / 3 }, (_, k) => ({ x: wr[k * 3], y: wr[k * 3 + 1], z: wr[k * 3 + 2] })) : undefined
      return { t: row[0], p, w }
    }),
  }
}
// ---- Tread / ASMI / Generals checkpoints, shown inside each bucket next to Driveline's graded numbers (no mph) ----
export type Source = 'Driveline' | 'Tread' | 'ASMI' | 'Generals'
export type Check = { key: string; bucket: Bucket; name: string; def: string; src: Source; target: string; value: (r: MechResult) => string; status: (r: MechResult) => boolean | null; frames?: (r: MechResult) => string | null }
/** Real seconds → the frame count a coach would count on a clip at that rate (Tread counts tempo at 30 fps). */
const frameCount = (t: number | undefined, fps: number, goal?: string) => (has(t) ? `${Math.round(t! * fps)} frames at ${fps} fps${goal ? ` · goal ${goal}` : ''}` : null)
const num = (v: number | undefined, d: number, u: string) => (v == null || !isFinite(v) ? '–' : `${v.toFixed(d)}${u}`)
const leanText = (v: number | undefined) => (v == null || !isFinite(v) ? '–' : Math.round(v) === 0 ? '0°' : `${Math.abs(Math.round(v))}° ${v > 0 ? 'Glove Side' : 'Arm Side'}`)
const has = (v: number | undefined) => v != null && isFinite(v)
const yn = (b: boolean | undefined) => (b == null ? '–' : b ? 'Yes' : 'No')
export const CHECKS: Check[] = [
  { key: 'side_bend_fp', bucket: 'Posture', name: 'Torso Side Bend · FP', def: 'Torso lean at foot plant', src: 'Driveline', target: 'Info', value: (r) => leanText(r.metrics.side_bend_fp), status: () => null },
  { key: 'side_bend_mer', bucket: 'Posture', name: 'Torso Side Bend · Layback', def: 'Torso lean just before release', src: 'Driveline', target: 'Info', value: (r) => leanText(r.metrics.side_bend_mer), status: () => null },
  { key: 'coil', bucket: 'Posture', name: 'Torso Counter Rot (Coil)', def: 'Back turned toward the hitter before FP (2D estimate)', src: 'Driveline', target: 'Shown', value: (r) => (has(r.metrics.counter_rot) ? (r.metrics.counter_rot! <= -30 ? 'Shown' : 'Little') : 'None'), status: (r) => (r.metrics.counter_rot == null ? false : r.metrics.counter_rot <= -30) },
  { key: 'pelvis_tilt', bucket: 'Posture', name: 'Pelvis Side Tilt · FP', def: 'Belt line vs. level', src: 'Generals', target: 'Level', value: (r) => num(r.extras.pelvis_tilt == null ? undefined : Math.abs(r.extras.pelvis_tilt), 0, '°'), status: (r) => (has(r.extras.pelvis_tilt) ? Math.abs(r.extras.pelvis_tilt!) <= 8 : null) },
  { key: 'hand_above', bucket: 'Arm Action', name: 'Hand Above Elbow · FP', def: 'Forearm up at FP', src: 'Tread', target: 'Yes', value: (r) => yn(r.extras.hand_above), status: (r) => (r.extras.hand_above == null ? null : r.extras.hand_above) },
  { key: 'layback', bucket: 'Arm Action', name: 'Layback', def: 'How far the forearm lays back (set by hand)', src: 'Driveline', target: `${LAYBACK_GOAL}°+`, value: (r) => (r.extras.layback ? `${Math.round(r.extras.layback.deg - LAYBACK_OFF)}–${Math.round(r.extras.layback.deg + LAYBACK_OFF)}°` : '–'), status: (r) => (!r.extras.layback ? null : r.extras.layback.deg >= LAYBACK_GOAL ? true : r.extras.layback.deg + LAYBACK_OFF < LAYBACK_GOAL ? false : null) },
  { key: 'elbow_line', bucket: 'Arm Action', name: 'Elbow at Layback', def: 'Elbow vs. shoulder at full layback', src: 'Tread', target: 'In Line', value: (r) => (r.extras.layback ? (r.extras.layback.push ? 'In Front' : 'In Line') : '–'), status: (r) => (r.extras.layback ? !r.extras.layback.push : null) },
  { key: 'arm_slot', bucket: 'Arm Action', name: 'Arm Slot · BR', def: 'Shoulder to hand at release (0° = sidearm)', src: 'Generals', target: 'Info', value: (r) => (has(r.extras.arm_slot) ? `${Math.round(r.extras.arm_slot!)}° ${slotName(r.extras.arm_slot!)}` : '–'), status: () => null },
  { key: 'hand_speed', bucket: 'Arm Action', name: 'Peak Hand Speed', def: 'Fastest wrist speed near release (side-view estimate)', src: 'Generals', target: 'Info', value: (r) => num(r.extras.hand_speed, 0, ' m/s'), status: () => null },
  { key: 'tempo', bucket: 'CoG', name: 'Tempo · PKH → BR', def: 'Peak knee height to ball release', src: 'Tread', target: '0.67–0.83 s', value: (r) => num(r.extras.pkh_br, 2, ' s'), status: (r) => (has(r.extras.pkh_br) ? Math.round(r.extras.pkh_br! * 30) <= 25 : null), frames: (r) => frameCount(r.extras.pkh_br, 30, '20–25') },
  { key: 'drift', bucket: 'CoG', name: 'Drift · PKH', def: 'Hips out in front of the rubber at peak knee', src: 'Tread', target: '6–8 in', value: (r) => num(r.extras.hip_drift, 1, ' in'), status: (r) => (has(r.extras.hip_drift) ? r.extras.hip_drift! >= 5 : null) },
  { key: 'stride_time', bucket: 'CoG', name: 'Stride Time · PKH → FP', def: 'Peak knee height to foot plant', src: 'Generals', target: 'Info', value: (r) => num(r.extras.pkh_fp, 2, ' s'), status: () => null, frames: (r) => frameCount(r.extras.pkh_fp, 30) },
  { key: 'fp_br', bucket: 'CoG', name: 'FP → BR Time', def: 'Foot plant to ball release', src: 'ASMI', target: '~0.15 s', value: (r) => num(r.extras.fp_br, 2, ' s'), status: () => null, frames: (r) => frameCount(r.extras.fp_br, 240, '~35') },
  { key: 'hip_drop', bucket: 'CoG', name: 'Hip Drop · PKH → FP', def: 'Hip height change', src: 'Generals', target: 'Info', value: (r) => num(r.extras.hip_drop, 1, ' in'), status: () => null },
  { key: 'knee_fp', bucket: 'Block', name: 'Lead Knee Flexion · FP', def: 'Knee bend when the foot lands', src: 'ASMI', target: '35–54°', value: (r) => num(has(r.extras.knee_fp) ? 180 - r.extras.knee_fp! : undefined, 0, '°'), status: (r) => (has(r.extras.knee_fp) ? 180 - r.extras.knee_fp! >= 30 && 180 - r.extras.knee_fp! <= 60 : null) },
  { key: 'stride_dir', bucket: 'Block', name: 'Stride Direction · FP', def: 'Lead ankle vs. center line', src: 'ASMI', target: '4–14 in closed', value: (r) => (has(r.extras.stride_dir) ? `${Math.abs(r.extras.stride_dir!).toFixed(1)} in ${r.extras.stride_dir! >= 0 ? 'Closed' : 'Open'}` : '–'), status: (r) => (has(r.extras.stride_dir) ? r.extras.stride_dir! >= 2 && r.extras.stride_dir! <= 16 : null) },
  { key: 'foot_flat', bucket: 'Block', name: 'Lead Foot Flat · FP', def: 'Heel and toe down together', src: 'Generals', target: 'Yes', value: (r) => yn(r.extras.foot_flat), status: (r) => (r.extras.foot_flat == null ? null : r.extras.foot_flat) },
]

/** Tread's fault names, each lit only when its measured number crosses the line */
export type Flag = { name: string; bucket: Bucket; on: (r: MechResult) => boolean }
export const FLAGS: Flag[] = [
  // Flying Open is off: from behind, the tracker swaps his shoulders at foot plant, so chest turn can't be trusted
  { name: 'Throwing Uphill', bucket: 'Posture', on: (r) => (r.metrics.torso_tilt_fp ?? 0) < -5 && (r.metrics.shoulder_abd_fp ?? 0) > 95 },
  { name: 'Arm Drag', bucket: 'Arm Action', on: (r) => (r.metrics.shoulder_abd_fp ?? 90) < 78 && (r.metrics.shoulder_abd_fp ?? 90) >= BELIEVABLE.shoulder_abd_fp![0] },
  { name: 'Bad Tempo', bucket: 'CoG', on: (r) => Math.round((r.extras.pkh_br ?? 0) * 30) > 25 },
  { name: 'No Drift', bucket: 'CoG', on: (r) => r.extras.hip_drift != null && r.extras.hip_drift < 5 },
  { name: 'Front-Leg Leak', bucket: 'Block', on: (r) => r.metrics.knee_ext != null && r.metrics.knee_ext < 0 },
]
export const flagsOn = (r: MechResult) => FLAGS.filter((f) => f.on(r))
/** How much a flag matters for velo: big (1+ mph, red), small (under 1 mph), or a timing/position checkpoint with no mph */
export function flagImpact(f: Flag, r: MechResult): { level: 'big' | 'small' | 'check'; mph: number | null } {
  const mph = FLAG_INFO[f.name]?.mph(r) ?? null
  if (mph == null) return { level: 'check', mph: null }
  return { level: mph >= 1 ? 'big' : 'small', mph }
}

/** "i" box text for each area in Details: what it is, why it matters, and how much it matters for velo (from the 90+ mph biomech model) */
export const BUCKET_INFO: Record<Bucket, { what: string; why: string; weight: string }> = {
  Posture: {
    what: 'How the torso is set and moves: forward tilt, lean to the glove side, and turn, at foot plant and at release.',
    why: 'The torso links the legs to the arm. Staying closed and fairly upright at foot plant, then tilting forward and to the glove side late, lets the energy from the legs reach the arm instead of leaking out early.',
    weight: '#1 of the 5 areas for velo. Hip-shoulder separation is its biggest lever (high importance). The app grades forward tilt at foot plant and at layback, just before release (both medium).',
  },
  'Arm Action': {
    what: 'Where the throwing arm is at foot plant (elbow height vs. the shoulder line) and how fast it whips through release.',
    why: 'Arm speed has the strongest link to velo of anything measured in a pitching lab. An elbow near shoulder height at foot plant keeps the arm on time with the body, so it isn’t late and dragging.',
    weight: '#2 of the 5 areas for velo. Arm rotation speed is the most important single measurement overall, but it needs lab sensors. Elbow height at foot plant, what video can measure, is low importance.',
  },
  CoG: {
    what: 'How fast the body moves down the mound from leg lift to foot plant (center of gravity speed), and how quickly it gets there.',
    why: 'Momentum built down the mound is energy the front leg turns into arm speed. 90 mph pitchers are already moving at the top of the leg lift instead of pausing, and get from leg lift to release in about 0.67–0.83 seconds.',
    weight: '#4 of the 5 areas for velo. How hard the body stops at foot plant is high importance but needs a lab. The app measures top body speed and body speed at peak knee height (both medium).',
  },
  Block: {
    what: 'How the front leg lands and firms up: stride length (rubber to front ankle, as a % of height) and how much the front knee straightens from foot plant to release.',
    why: 'A firm front leg stops the lower body so the torso and arm whip forward over it. A short stride or a knee that keeps bending leaks energy before it reaches the ball.',
    weight: '#5 of the 5 areas for velo, but both of its measurements are high importance and the most accurate on phone video. The 90 mph average stride is about 78% of height (7% more ≈ 1 mph); the 90 mph average knee straightening is about 10° (7° more ≈ 1 mph).',
  },
}

/** Tap-to-open detail for each graded measurement. rank = where it falls among the 20 lab measurements in the 90 mph velo model (1 = most important). */
export const METRIC_INFO: Record<MetricKey, { how: string; why: string; rank?: number }> = {
  torso_tilt_fp: { rank: 15, how: 'Angle of the line from mid-hips to mid-shoulders vs. straight up, at foot plant, from Phone Location #1. Positive = leaning toward home.', why: 'Leaning toward home too early uses up forward tilt before the arm gets there. 90 mph pitchers land nearly upright and tilt forward late, near release.' },
  side_bend_fp: { rank: 19, how: 'Torso lean vs. straight up at foot plant, from Phone Location #2. Plus = toward the glove side, minus = toward the arm side. 90 mph pitchers are nearly straight, a hair toward the arm side.', why: 'A big lean to the glove side at foot plant usually means the torso is already tipping over instead of staying stacked for the turn.' },
  torso_rot_fp: { how: 'How open the shoulders look at foot plant (2D estimate).', why: 'Turning the chest toward home before the foot lands spends rotation early.' },
  counter_rot: { how: 'How far the back turns toward the hitter before foot plant (2D estimate).', why: 'Coiling stores turn that the torso can use later.' },
  torso_tilt_mer: { rank: 6, how: 'Angle of the hips-to-shoulders line vs. straight up, about 0.03 s before release (when the arm is laid back), from Phone Location #1. Positive = leaning toward home.', why: 'Between landing and layback, the front leg braces, the chest turns and the arm lays back. Forward tilt here is a result of that turn, not something to lean into. Train what comes before it.' },
  side_bend_mer: { rank: 8, how: 'Torso lean to the glove side about 0.03 s before release, from Phone Location #2.', why: 'Side bend goes with arm slot and comes from the turn. 90 mph pitchers average around 23°. It’s a result, so don’t lean on purpose: extra side bend is tied to more arm stress.' },
  shoulder_abd_fp: { rank: 17, how: 'Angle between the torso line and the throwing upper arm at foot plant, from Phone Location #1. About 90° = elbow level with the shoulders.', why: 'An elbow near shoulder height at foot plant keeps the arm on time. Too low (arm drag) makes the arm late; too high strains the shoulder.' },
  cog_pkh: { rank: 12, how: 'Speed of the whole body (every part weighted by its share of body weight) toward home right at peak knee height, from Phone Location #1, sized by his height.', why: '90 mph pitchers are already moving toward home at the top of the leg lift instead of pausing. Stopping at the top throws away momentum.' },
  cog_velo: { rank: 13, how: 'Fastest the whole body (every part weighted by its share of body weight) moves toward home between leg lift and foot plant, from Phone Location #1, sized by his height.', why: 'More speed down the mound is more energy for the front leg to turn into arm speed.' },
  stride: { rank: 5, how: 'Distance from the back ankle at the rubber to the front ankle at foot plant, as a % of his height, from Phone Location #1.', why: 'A longer stride gives the body more distance to build speed and puts the release closer to home. It’s the most accurate measurement on phone video.' },
  knee_ext: { rank: 9, how: 'Front-knee angle at release minus the angle at foot plant, from Phone Location #1. Positive = the knee straightened; negative = it kept bending.', why: 'A front knee that firms up and straightens stops the lower body so the torso and arm whip over it. A knee that keeps bending leaks that energy.' },
}

/** Tap-to-open detail for each checkpoint (no mph in the velo model) */
export const CHECK_INFO: Record<string, string> = {
  arm_slot: 'No slot is best for velo, so there’s no mph on it. Watch it for change: a slot that drops late in an outing, or differs between pitch types, is worth a look. Measured from behind, from his real shoulder, so it won’t match a slot estimated from ball-tracking data exactly.',
  hand_speed: 'The hand is the last link before the ball, so everything upstream shows up here. Read from one side view, repeat reads of the same pitch vary by about 2 m/s, so compare a pitcher only to himself.',
  side_bend_fp: 'Most hard throwers are close to straight up and down here. Phone video can’t read this closely enough to put mph on it.',
  side_bend_mer: 'Side bend goes with arm slot and comes from the turn, so don’t lean on purpose. Phone video can’t read this closely enough to put mph on it.',
  coil: 'Shows whether the back turns toward the hitter before foot plant. A little coil stores turn the torso can use.',
  pelvis_tilt: 'A belt line that tips a lot at foot plant often means the front hip collapsed or he landed on a heel.',
  hand_above: 'The throwing hand above the elbow at foot plant means the arm is up and on time.',
  layback: '90 mph pitchers average 186°, and about 6° is worth 1 mph. It comes from the shoulder, the scap and the upper back, and from the arm being on time. Don’t force it or stretch for it. No mph here yet: it’s good to about 5°.',
  elbow_line: 'At full layback the elbow should be in line with the shoulders. An elbow well in front means he’s pushing the ball.',
  tempo: 'Time from peak knee height to release. Faster throwers usually get there in 0.67–0.83 seconds; slower can mean a pause or a slow stride.',
  drift: 'How far the hips are in front of the back ankle (at the rubber) when the knee peaks. Getting 6–8 in out front starts momentum instead of standing still at the top.',
  stride_time: 'Time from peak knee height to foot plant. For reference.',
  fp_br: 'Time from foot plant to release. Most pitchers are around 0.15 seconds.',
  hip_drop: 'How much the hips lower from leg lift to foot plant. For reference.',
  knee_fp: 'How bent the front knee is when the foot lands. Too straight jars the body; too bent makes it hard to firm up.',
  stride_dir: 'Where the front foot lands vs. the line to home. A little closed (4–14 in) helps the hips and torso turn in order.',
  foot_flat: 'Heel and toe landing together gives the front leg a solid base to block against.',
}

const MK = (k: MetricKey) => METRICS.find((m) => m.key === k)!
/** Tap-to-open detail for each flag: what it is, his number, the goal, and the mph it costs (null = not in the velo model) */
export const FLAG_INFO: Record<string, { what: string; you: (r: MechResult) => string; goal: string; mph: (r: MechResult) => number | null }> = {
  'Throwing Uphill': {
    what: 'Leaning back at foot plant with the elbow above the shoulders, so the ball is released going up instead of down and through.',
    you: (r) => `Torso tilt ${Math.round(r.metrics.torso_tilt_fp ?? 0)}°, elbow ${Math.round(r.metrics.shoulder_abd_fp ?? 0)}°`,
    goal: 'Tilt near upright (90 mph avg 1°) with the elbow near shoulder height (84°)',
    mph: (r) => (mphLost(MK('torso_tilt_fp'), r.metrics.torso_tilt_fp) ?? 0) + (mphLost(MK('shoulder_abd_fp'), r.metrics.shoulder_abd_fp) ?? 0),
  },
  'Arm Drag': {
    what: 'The throwing elbow is well below the shoulder line at foot plant, so the arm is late and has to catch up to the body.',
    you: (r) => `Elbow ${Math.round(r.metrics.shoulder_abd_fp ?? 0)}° at foot plant`,
    goal: '78–95° at foot plant (90 mph avg 84°)',
    mph: (r) => mphLost(MK('shoulder_abd_fp'), r.metrics.shoulder_abd_fp) ?? null,
  },
  'Bad Tempo': {
    what: 'Too much time from peak knee height to release: a pause at the top or a slow move down the mound, which bleeds momentum.',
    you: (r) => `${(r.extras.pkh_br ?? 0).toFixed(2)} s from leg lift to release`,
    goal: '0.67–0.83 s',
    mph: () => null,
  },
  'No Drift': {
    what: 'The hips stay over the rubber until the knee peaks instead of starting toward home, so momentum starts late.',
    you: (r) => `${(r.extras.hip_drift ?? 0).toFixed(1)} in of drift at peak knee`,
    goal: '6–8 in toward home by peak knee',
    mph: () => null,
  },
  'Front-Leg Leak': {
    what: 'The front knee keeps bending after foot plant instead of firming up, so the lower body never stops and energy leaks out.',
    you: (r) => `${Math.round(r.metrics.knee_ext ?? 0)}° from foot plant to release`,
    goal: 'Straightens 10° or more (90 mph avg 10°)',
    mph: (r) => mphLost(MK('knee_ext'), r.metrics.knee_ext) ?? null,
  },
}

// ---- Checks and balances: data quality, phone error, trends ----

/** Smallest change phone video can tell apart from noise (about ±5° on angles) */
export const MDC: Record<MetricKey, number> = {
  torso_tilt_fp: 5, side_bend_fp: 5, torso_tilt_mer: 5, side_bend_mer: 5, torso_rot_fp: 8, counter_rot: 8,
  shoulder_abd_fp: 5, cog_velo: 0.15, cog_pkh: 0.1, stride: 3, knee_ext: 5,
}
export type Quality = { grade: 'A' | 'B' | 'C'; notes: string[] }

/**
 * Body speed and stride rise together. On the four lab pitchers from seven phone spots, speed ÷ stride stayed within
 * 2.4 to 2.85 of this scale. Well outside means a mark is off: usually the rubber corners, sometimes his height.
 */
export const oddStride = (stride?: number | null, speed?: number | null) => {
  if (stride == null || speed == null) return false
  const k = (speed / (stride + STRIDE_MOUND)) * 78
  return k > 3.15 || k < 2.1
}

/** Grade a check: A and B count toward trends, C doesn't */
export function gradeCheck(metrics: Metrics, c: { side: Clip; front: Clip }, e: { side: Events; front: Events }, slowFixed: boolean): Quality {
  const notes: string[] = []
  const measured = METRICS.filter((m) => metrics[m.key] != null && believable(m, metrics[m.key]!)).length
  const odd = METRICS.find((m) => metrics[m.key] != null && !believable(m, metrics[m.key]!))
  const offShare = (k: Clip) => (k.frames.length ? k.frames.filter((_, i) => offFrame(k, i)).length / k.frames.length : 1)
  const off = Math.max(offShare(c.side), offShare(c.front))
  const frames = Math.min(c.side.frames.length, c.front.frames.length)
  const F = c.side.frames
  const order = e.side.pkh < e.side.fp && e.side.fp < e.side.br
  const pf = order ? F[e.side.fp].t - F[e.side.pkh].t : 0
  const sane = order && pf >= 0.2 && pf <= 1.3
  if (measured < METRICS.length) notes.push(`${measured} of ${METRICS.length} measured`)
  if (odd) notes.push(`${odd.name.split(' · ')[0]} read ${Math.round(metrics[odd.key]!)}${odd.unit}, which isn’t believable, so it was left out`)
  if (off >= 0.1) notes.push(`body out of frame in ${Math.round(off * 100)}% of frames`)
  if (frames < 60) notes.push(`only ${frames} frames read`)
  if (!sane) notes.push('leg lift → foot plant timing looks off: check the marks')
  if (slowFixed) notes.push('Slo-Mo speed was corrected from his timing')
  const grade: Quality['grade'] = measured >= METRICS.length - 1 && off < 0.1 && frames >= 60 && sane && !slowFixed && !odd ? 'A' : measured >= METRICS.length - 3 && off < 0.25 && frames >= 30 && sane ? 'B' : 'C'
  return { grade, notes }
}

const median = (xs: number[]) => {
  const a = xs.filter((x) => isFinite(x)).sort((p, q) => p - q)
  if (!a.length) return null
  const m = a.length >> 1
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}
export type DayPoint = { day: string; n: number; metrics: Metrics; velo: number | null; mph: number }
/** Saved checks → one point per day (median of that day's A/B pitches) */
export function dayPoints(rows: { created_at: string; metrics: Metrics; extras: MechResult['extras'] }[]): DayPoint[] {
  const by = new Map<string, typeof rows>()
  rows
    .filter((r) => (r.extras?.quality?.grade ?? 'B') !== 'C')
    .forEach((r) => {
      const d = new Date(r.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
      by.set(d, [...(by.get(d) || []), r])
    })
  return [...by.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, rs]) => {
      const metrics: Metrics = {}
      METRICS.forEach((m) => {
        const v = median(rs.map((r) => r.metrics?.[m.key]).filter((x): x is number => x != null))
        if (v != null) metrics[m.key] = v
      })
      const velo = median(rs.filter((r) => isFastball(r.extras)).map((r) => r.extras?.velo).filter((x): x is number => x != null))
      const mph = bucketResults(metrics).reduce((a, b) => a + (b.measured ? b.mph : 0), 0)
      return { day, n: rs.length, metrics, velo, mph }
    })
}
/** Real change = beats phone error vs. the first day AND held on the last two days */
export function trendOf(m: MetricDef, pts: DayPoint[]) {
  const vals = pts.map((p) => ({ day: p.day, v: p.metrics[m.key] })).filter((x): x is { day: string; v: number } => x.v != null)
  if (vals.length < 2) return { vals, delta: null as number | null, mph: null as number | null, status: 'wait' as const }
  const first = vals[0].v
  const last = vals[vals.length - 1].v
  const gain = (v: number) => (mphAdded(m, v) ?? 0) - (mphAdded(m, first) ?? 0)
  const need = MDC[m.key] / m.per1
  const lastTwo = vals.slice(-2).map((x) => gain(x.v))
  const status =
    vals.length >= 3 && lastTwo.every((g) => g >= need) ? ('up' as const) : vals.length >= 3 && lastTwo.every((g) => g <= -need) ? ('down' as const) : Math.abs(gain(last)) >= need ? ('watch' as const) : ('flat' as const)
  return { vals, delta: last - first, mph: gain(last), status }
}
