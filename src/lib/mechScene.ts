// The 3D replay's figure, in meters: home is +X, up is +Y, +Z is the 3B side (for righties and lefties alike).
import { clipHeightPx, hipMid, ki, rubberPoint, shMid, sides, torsoLean, type Clip, type Events, type Pt } from '@/lib/mechanics'

export type V3 = { x: number; y: number; z: number }
export type Scene = { frames: V3[][]; /** middle of the head, one per frame */ heads: V3[]; /** head radius (m) */ headR: number; /** height of the mound surface at x */ groundY: (x: number) => number }

const med = (xs: number[]) => {
  const a = xs.filter((x) => isFinite(x)).sort((p, q) => p - q)
  return a.length ? a[a.length >> 1] : NaN
}
const len = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const mid3 = (a: V3, b: V3): V3 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 })

const [NOSE, LS, RS, LE, RE, LW, RW, LH, RH, LK, RK, LA, RA, LHE, RHE, LT, RT] = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32].map(ki)
/**
 * How much of the depth comes from Phone #2, by joint. Tested on real checks by how steady bone lengths stay:
 * it helps the elbows and wrists a lot, the legs a little, and shakes the hips and shoulders if trusted fully.
 */
const TRUST2 = new Map<number, number>([[LE, 0.85], [RE, 0.85], [LW, 0.85], [RW, 0.85], [LS, 0.5], [RS, 0.5], [LH, 0.35], [RH, 0.35]])
/** Bones from the hips out; left and right share one length. -1 = middle of the hips, -2 = middle of the shoulders. */
const BONES: [number, number, string][] = [
  [-1, LH, 'hip'], [-1, RH, 'hip'], [-1, -2, 'trunk'],
  [-2, LS, 'sh'], [-2, RS, 'sh'], [-2, NOSE, 'head'],
  [LH, LK, 'thigh'], [RH, RK, 'thigh'], [LK, LA, 'shank'], [RK, RA, 'shank'],
  [LA, LHE, 'heel'], [RA, RHE, 'heel'], [LA, LT, 'toe'], [RA, RT, 'toe'],
  [LS, LE, 'uarm'], [RS, RE, 'uarm'], [LE, LW, 'farm'], [RE, RW, 'farm'],
]

/**
 * Normal bone lengths as a share of height (Drillis & Contini body proportions). The tracker reads the upper arm
 * about 20% short on every pitcher, so each measured bone has to land within 8% of normal.
 */
const NORMAL: Record<string, number> = { trunk: 0.288, thigh: 0.245, shank: 0.246, uarm: 0.186, farm: 0.146 }

export function buildScene({ side, ev, front, throws, heightIn, sizePx, flat }: { side: Clip; ev: Events; front: { clip: Clip; ev: Events } | null; throws: 'R' | 'L'; heightIn: number; /** his height in px when it's already known (a hitter never stands tall) */ sizePx?: number; /** level ground, no mound */ flat?: boolean }): Scene {
  const F = side.frames
  const s = sides(throws)
  const dirX: 1 | -1 = F[ev.fp].p[s.lead.an].x >= F[ev.fp].p[s.back.an].x ? 1 : -1
  const m1 = (heightIn * 0.0254) / (sizePx ?? clipHeightPx(side, ev.pkh))
  const x0 = rubberPoint(F, ev, s).x * dirX
  // the sole of the back foot at leg lift is height 0
  const sole = throws === 'R' ? [RA, RHE, RT] : [LA, LHE, LT]
  const y0 = med(F.slice(Math.max(0, ev.pkh - 3), ev.pkh + 4).map((f) => Math.max(...sole.map((k) => f.p[k].y))))
  // The tracker's own meters run small: scale them to his real size (trunk + one leg ≈ 77% of height)
  const own = med(
    F.map((f) => {
      const w = f.w
      if (!w?.length) return NaN
      const v = w.map((p) => ({ x: p.x, y: p.y, z: p.z || 0 }))
      const leg = (h: number, k: number, a: number) => len(v[h], v[k]) + len(v[k], v[a])
      return len(mid3(v[LS], v[RS]), mid3(v[LH], v[RH])) + (leg(LH, LK, LA) + leg(RH, RK, RA)) / 2
    }),
  )
  const scaleW = own > 0 ? Math.max(0.8, Math.min(1.5, (heightIn * 0.0254 * 0.77) / own)) : 1

  // Phone #2's joints at an exact time (between its frames when needed)
  const G = front?.clip.frames
  const g0 = G && front ? (G[front.ev.fp]?.t ?? 0) - F[ev.fp].t : 0
  let gj = 0
  const frontAt = (t: number): Pt[] | null => {
    if (!G || G.length < 2 || t < G[0].t || t > G[G.length - 1].t) return null
    while (gj > 0 && G[gj].t > t) gj--
    while (gj < G.length - 2 && G[gj + 1].t < t) gj++
    const a = G[gj]
    const b = G[gj + 1]
    const u = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1)))
    return a.p.map((p, k) => ({ x: p.x + (b.p[k].x - p.x) * u, y: p.y + (b.p[k].y - p.y) * u, v: p.v == null ? undefined : Math.min(p.v, b.p[k].v ?? p.v) }))
  }
  const inShot = (p: Pt) => !!front && p.x > 0 && p.y > 0 && p.x < front.clip.width && p.y < front.clip.height

  const raw: V3[][] = F.map((f) => {
    const hm = hipMid(f)
    const T = { x: (hm.x * dirX - x0) * m1, y: (y0 - hm.y) * m1 }
    // Turn (never mirror) the tracker's figure so home is +X. Mirroring swapped near and far for lefties.
    const pts: V3[] = f.w?.length
      ? f.w.map((p) => ({ x: p.x * dirX * scaleW + T.x, y: -p.y * scaleW + T.y, z: -(p.z || 0) * dirX * scaleW }))
      : f.p.map((p) => ({ x: (p.x * dirX - x0) * m1, y: (y0 - p.y) * m1, z: 0 }))
    const zh = (pts[LH].z + pts[RH].z) / 2
    pts.forEach((p) => (p.z -= zh))
    const g = frontAt(f.t + g0)
    if (g) {
      const gf = { t: 0, p: g }
      const gh = hipMid(gf)
      const up = gh.y - shMid(gf).y
      // Phone #2's scale from his trunk, allowing for his lean toward home. It shrinks as he moves away.
      const trunk = Math.hypot(shMid(f).x - hm.x, shMid(f).y - hm.y) * m1
      const lean = Math.max(0.5, Math.cos((torsoLean(f, dirX) * Math.PI) / 180))
      const m2 = (trunk * lean) / up
      if (up > front!.clip.height * 0.02 && m2 > 0 && isFinite(m2))
        pts.forEach((p, k) => {
          const q = g[k]
          if (!inShot(q)) return
          const sure = q.v == null ? 1 : Math.max(0, Math.min(1, (q.v - 0.3) / 0.15))
          // from behind the mound the 3B side is on the right, whichever hand he throws with
          const z2 = Math.max(-1, Math.min(1, (q.x - gh.x) * m2))
          const w = (TRUST2.get(k) ?? 0.5) * sure
          p.z = z2 * w + p.z * (1 - w)
        })
    }
    return pts
  })

  // One length per bone: the middle value before foot plant, when nothing is blurred
  const joint = (P: V3[], k: number) => (k === -1 ? mid3(P[LH], P[RH]) : k === -2 ? mid3(P[LS], P[RS]) : P[k])
  const calm = raw.slice(0, Math.max(6, ev.pkh + 1))
  const size = new Map<string, number>()
  for (const name of new Set(BONES.map((b) => b[2]))) {
    const v = med(BONES.filter((b) => b[2] === name).flatMap(([a, b]) => calm.map((P) => len(joint(P, a), joint(P, b)))))
    const n = (NORMAL[name] ?? 0) * heightIn * 0.0254
    if (v > 0) size.set(name, n ? Math.max(n * 0.92, Math.min(n * 1.08, v)) : v)
  }
  const frames = raw.map((P) => {
    const out = P.map((p) => ({ ...p }))
    const hip = joint(P, -1)
    const at = new Map<number, V3>([[-1, hip]])
    for (const [a, b, name] of BONES) {
      const A = joint(P, a)
      const B = joint(P, b)
      const from = at.get(a) ?? out[a]
      const d = len(A, B)
      const k = d > 1e-6 ? (size.get(name) ?? d) / d : 1
      const to = { x: from.x + (B.x - A.x) * k, y: from.y + (B.y - A.y) * k, z: from.z + (B.z - A.z) * k }
      if (b < 0) at.set(b, to)
      else out[b] = to
    }
    return out
  })

  // The tracker marks the nose, not the head. Step back from the nose to the middle of the head, a neck above the shoulders.
  const H = heightIn * 0.0254
  const heads = frames.map((P) => {
    const n = joint(P, -2)
    const h = joint(P, -1)
    const tl = len(n, h) || 1
    const u = { x: (n.x - h.x) / tl, y: (n.y - h.y) / tl, z: (n.z - h.z) / tl }
    const v = { x: P[NOSE].x - n.x, y: P[NOSE].y - n.y, z: P[NOSE].z - n.z }
    const up = v.x * u.x + v.y * u.y + v.z * u.z
    const f = { x: v.x - u.x * up, y: v.y - u.y * up, z: v.z - u.z * up }
    const fl = Math.hypot(f.x, f.y, f.z)
    const keep = fl > 0 ? Math.max(0, fl - 0.055 * H) / fl : 0
    const rise = Math.max(up, 0.06 * H)
    const d = { x: u.x * rise + f.x * keep, y: u.y * rise + f.y * keep, z: u.z * rise + f.z * keep }
    const k = (0.115 * H) / (Math.hypot(d.x, d.y, d.z) || 1)
    return { x: n.x + d.x * k, y: n.y + d.y * k, z: n.z + d.z * k }
  })

  // Mound: level at the rubber, down to where the front foot lands (flat ground stays flat)
  const lead = throws === 'R' ? [LA, LHE, LT] : [RA, RHE, RT]
  const land = frames[ev.fp]
  const drop = Math.max(-0.18, Math.min(0, Math.min(...lead.map((k) => land[k].y))))
  const reach = Math.max(0.6, land[lead[0]].x)
  const groundY = (x: number) => (flat || x <= 0 ? 0 : Math.max(drop * 1.25, (drop * x) / reach))
  return { frames, heads, headR: 0.058 * H, groundY }
}
