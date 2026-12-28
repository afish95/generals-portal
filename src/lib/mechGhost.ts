// The 90 mph average, on his own body: the same skeleton at the same moment with only the measured part moved to the average.
// Works on any figure with home at +x and up at +y: the side video's joints (z = 0) or the 3D scene.
import { METRICS, ki, merIndex, type Clip, type Events, type MetricKey, type Side } from '@/lib/mechanics'
import type { V3 } from '@/lib/mechScene'

export type GhostKey = 'torso_tilt_fp' | 'torso_tilt_mer' | 'shoulder_abd_fp' | 'stride' | 'knee_ext'
export const GHOSTS: Record<GhostKey, { when: string; /** the line that changes */ part: 'trunk' | 'arm' | 'stride' | 'knee' }> = {
  torso_tilt_fp: { when: 'Foot Plant', part: 'trunk' },
  torso_tilt_mer: { when: 'Layback', part: 'trunk' },
  shoulder_abd_fp: { when: 'Foot Plant', part: 'arm' },
  stride: { when: 'Foot Plant', part: 'stride' },
  knee_ext: { when: 'Release', part: 'knee' },
}
export const hasGhost = (k: MetricKey): k is GhostKey => k in GHOSTS
export const ghostFrame = (k: GhostKey, c: Clip, ev: Events) => (k === 'torso_tilt_mer' ? merIndex(c.frames, ev) : k === 'knee_ext' ? ev.br : ev.fp)

export type Body = { P: V3[]; head: V3 }
const mid = (a: V3, b: V3): V3 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 })
/** Turn p around c in the side view. Positive = toward home, the way torso tilt is counted. */
const turn = (p: V3, c: V3, deg: number): V3 => {
  const r = (deg * Math.PI) / 180
  const dx = p.x - c.x
  const dy = p.y - c.y
  return { x: c.x + dx * Math.cos(r) + dy * Math.sin(r), y: c.y + dy * Math.cos(r) - dx * Math.sin(r), z: p.z }
}
const UPPER = [0, 11, 12, 13, 14, 15, 16].map(ki)

/**
 * Moves one part by the gap between his number and the average, so the gap on screen is the gap on the report.
 * `size` = his height in the figure's own units (for stride). null = nothing to compare.
 */
export function ghostBody(k: GhostKey, b: Body, s: Side, value: number, size: number): Body | null {
  const goal = METRICS.find((m) => m.key === k)!.elite
  const gap = goal - value
  if (!isFinite(gap)) return null
  const P = b.P.map((p) => ({ ...p }))
  let head = { ...b.head }
  const part = GHOSTS[k].part
  if (part === 'trunk') {
    const hip = mid(P[ki(23)], P[ki(24)])
    UPPER.forEach((j) => (P[j] = turn(P[j], hip, gap)))
    head = turn(head, hip, gap)
  } else if (part === 'arm') {
    const { sh, el, wr } = s.arm
    const h = mid(P[ki(23)], P[ki(24)])
    const m = mid(P[ki(11)], P[ki(12)])
    const down = { x: h.x - m.x, y: h.y - m.y }
    const arm = { x: P[el].x - P[sh].x, y: P[el].y - P[sh].y }
    // raising the elbow opens the angle away from the ribs, whichever side of him the arm is on
    const way = down.x * arm.y - down.y * arm.x > 0 ? -1 : 1
    ;[el, wr].forEach((j) => (P[j] = turn(P[j], P[sh], gap * way)))
  } else if (part === 'knee') {
    // foot and shin stay where they are; the hips ride up and back over a straighter knee
    const { hip, kn, an } = s.lead
    const a = { x: P[hip].x - P[kn].x, y: P[hip].y - P[kn].y }
    const c = { x: P[an].x - P[kn].x, y: P[an].y - P[kn].y }
    const way = c.x * a.y - c.y * a.x > 0 ? -1 : 1
    const to = turn(P[hip], P[kn], gap * way)
    const d = { x: to.x - P[hip].x, y: to.y - P[hip].y }
    const stay = [kn, an, s.lead.heel, s.lead.toe]
    P.forEach((p, j) => !stay.includes(j) && (P[j] = { x: p.x + d.x, y: p.y + d.y, z: p.z }))
    head = { x: head.x + d.x, y: head.y + d.y, z: head.z }
  } else {
    // front foot lands farther out, and the hips go about half as far
    const far = (gap / 100) * size
    const foot = [s.lead.an, s.lead.heel, s.lead.toe]
    const back = [s.back.an, ki(29), ki(30), ki(31), ki(32)].filter((j) => !foot.includes(j))
    const drop = Math.max(0, far) * 0.16
    const was = b.P
    P.forEach((p, j) => {
      if (foot.includes(j)) P[j] = { ...p, x: p.x + far }
      else if (!back.includes(j)) P[j] = { ...p, x: p.x + far / 2, y: p.y - drop }
    })
    head = { x: head.x + far / 2, y: head.y - drop, z: head.z }
    // each knee keeps its bend between the hip and the foot
    ;[s.lead, s.back].forEach(({ hip, kn, an }) => {
      const a = { x: was[an].x - was[hip].x, y: was[an].y - was[hip].y }
      const q = { x: was[kn].x - was[hip].x, y: was[kn].y - was[hip].y }
      const c = { x: P[an].x - P[hip].x, y: P[an].y - P[hip].y }
      const n = a.x * a.x + a.y * a.y || 1
      const re = (c.x * a.x + c.y * a.y) / n
      const im = (c.y * a.x - c.x * a.y) / n
      P[kn] = { x: P[hip].x + q.x * re - q.y * im, y: P[hip].y + q.x * im + q.y * re, z: P[kn].z }
    })
  }
  return { P, head }
}

/** The side video's joints at one frame, home to the right and up is up */
export function sideBody(c: Clip, i: number, dirX: 1 | -1): Body {
  const P = c.frames[i].p.map((p) => ({ x: p.x * dirX, y: -p.y, z: 0 }))
  const h = mid(P[ki(23)], P[ki(24)])
  const m = mid(P[ki(11)], P[ki(12)])
  const u = { x: m.x - h.x, y: m.y - h.y }
  // a neck above the shoulders, leaning a little toward the nose
  const n = P[ki(0)]
  return { P, head: { x: m.x + u.x * 0.3 + (n.x - m.x - u.x * 0.4) * 0.3, y: m.y + u.y * 0.42, z: 0 } }
}
