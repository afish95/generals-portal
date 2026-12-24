/** Finding the rubber in a picture, so the corners only need a check, and pulling dragged corners onto its real edges. */
import type { XY } from '@/lib/rubber'

export type Pic = { data: Uint8ClampedArray; width: number; height: number }
const cross = (o: XY, a: XY, b: XY) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
const area = (q: XY[]) => Math.abs(q.reduce((s, p, i) => s + p.x * q[(i + 1) % q.length].y - q[(i + 1) % q.length].x * p.y, 0)) / 2

/** The white slab nearest his back foot at set, as 4 corners going around. null = not clear enough */
export function findRubber(img: Pic, near: XY): XY[] | null {
  const { data, width: W, height: H } = img
  const x0 = Math.max(0, Math.round(near.x - W * 0.2))
  const x1 = Math.min(W, Math.round(near.x + W * 0.2))
  const y0 = Math.max(0, Math.round(near.y - H * 0.06))
  const y1 = Math.min(H, Math.round(near.y + H * 0.26))
  const w = x1 - x0
  const h = y1 - y0
  if (w < 20 || h < 10) return null
  const on = new Uint8Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = ((y + y0) * W + x + x0) * 4
      const hi = Math.max(data[i], data[i + 1], data[i + 2])
      const lo = Math.min(data[i], data[i + 1], data[i + 2])
      if (hi > 175 && hi - lo < hi * 0.22) on[y * w + x] = 1
    }
  let best: { q: XY[]; score: number } | null = null
  const stack: number[] = []
  for (let k = 0; k < on.length; k++) {
    if (on[k] !== 1) continue
    let n = 0
    let edge = false
    // outermost white dots of each row are enough for its outline
    const row = new Map<number, [number, number]>()
    stack.push(k)
    on[k] = 2
    while (stack.length) {
      const c = stack.pop()!
      const x = c % w
      const y = (c / w) | 0
      n++
      const r = row.get(y)
      if (!r) row.set(y, [x, x])
      else {
        if (x < r[0]) r[0] = x
        if (x > r[1]) r[1] = x
      }
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true
      if (x > 0 && on[c - 1] === 1) stack.push(c - 1), (on[c - 1] = 2)
      if (x < w - 1 && on[c + 1] === 1) stack.push(c + 1), (on[c + 1] = 2)
      if (y > 0 && on[c - w] === 1) stack.push(c - w), (on[c - w] = 2)
      if (y < h - 1 && on[c + w] === 1) stack.push(c + w), (on[c + w] = 2)
    }
    if (n < W * H * 0.0006 || edge) continue
    const pts = [...row].flatMap(([y, [a, b]]) => [{ x: a, y }, { x: b, y }]).sort((a, b) => a.x - b.x || a.y - b.y)
    const half = (ps: XY[]) => {
      const o: XY[] = []
      for (const p of ps) {
        while (o.length > 1 && cross(o[o.length - 2], o[o.length - 1], p) <= 0) o.pop()
        o.push(p)
      }
      return o.slice(0, -1)
    }
    let hull = [...half(pts), ...half([...pts].reverse())]
    // drop the least important outline points until few enough to try every set of 4
    while (hull.length > 14) {
      const cut = hull.map((p, i) => Math.abs(cross(hull[(i + hull.length - 1) % hull.length], p, hull[(i + 1) % hull.length])))
      hull = hull.filter((_, i) => i !== cut.indexOf(Math.min(...cut)))
    }
    if (hull.length < 4) continue
    let q: XY[] = []
    let big = 0
    for (let a = 0; a < hull.length; a++)
      for (let b = a + 1; b < hull.length; b++)
        for (let c = b + 1; c < hull.length; c++)
          for (let d = c + 1; d < hull.length; d++) {
            const s = [hull[a], hull[b], hull[c], hull[d]]
            const A = area(s)
            if (A > big) {
              big = A
              q = s
            }
          }
    // a rubber fills its 4 corners; a shoe or sock doesn't
    const fill = n / (big || 1)
    if (fill < 0.8 || fill > 1.25) continue
    const cx = q.reduce((s, p) => s + p.x, 0) / 4 + x0
    const cy = q.reduce((s, p) => s + p.y, 0) / 4 + y0
    const score = n / (1 + Math.hypot(cx - near.x, cy - near.y) / (W * 0.08))
    if (!best || score > best.score) best = { q: q.map((p) => ({ x: p.x + x0, y: p.y + y0 })), score }
  }
  return best ? snapRubber(img, best.q) : null
}

/** Slide each side onto the strongest light/dark edge close to it, then meet the sides at the corners */
export function snapRubber(img: Pic, q: XY[]): XY[] {
  const { data, width: W, height: H } = img
  const lum = (x: number, y: number) => {
    const a = Math.max(0, Math.min(W - 2, Math.floor(x)))
    const b = Math.max(0, Math.min(H - 2, Math.floor(y)))
    const [u, v] = [Math.max(0, Math.min(1, x - a)), Math.max(0, Math.min(1, y - b))]
    const g = (i: number, j: number) => {
      const k = (j * W + i) * 4
      return 0.3 * data[k] + 0.3 * data[k + 1] + 0.4 * data[k + 2] // blue counts more: clay and turf have little of it
    }
    return (g(a, b) * (1 - u) + g(a + 1, b) * u) * (1 - v) + (g(a, b + 1) * (1 - u) + g(a + 1, b + 1) * u) * v
  }
  const mid = { x: q.reduce((s, p) => s + p.x, 0) / 4, y: q.reduce((s, p) => s + p.y, 0) / 4 }
  const reach = Math.max(5, W / 190)
  const sides = q.map((a, i) => {
    const b = q[(i + 1) % 4]
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }
    let n = { x: -d.y, y: d.x }
    if ((mid.x - a.x) * n.x + (mid.y - a.y) * n.y < 0) n = { x: -n.x, y: -n.y } // points into the rubber
    const at: { s: number; o: number }[] = []
    for (let k = 0; k <= 30; k++) {
      const s = L * (0.12 + (0.76 * k) / 30)
      const base = { x: a.x + d.x * s, y: a.y + d.y * s }
      let top = 0
      let where = 0
      const step = (o: number) => lum(base.x + n.x * (o + 1.2), base.y + n.y * (o + 1.2)) - lum(base.x + n.x * (o - 1.2), base.y + n.y * (o - 1.2))
      for (let o = -reach; o <= reach; o += 0.5) {
        const g = step(o)
        if (g > top) {
          top = g
          where = o
        }
      }
      if (top > 22) {
        // between-pixel peak
        const [l, r] = [step(where - 0.5), step(where + 0.5)]
        const den = l - 2 * top + r
        at.push({ s, o: where + (den < 0 ? (0.25 * (l - r)) / den : 0) })
      }
    }
    // a straight line through the edge dots, ignoring strays (a foot, a cleat hole)
    let m = 0
    let c = 0
    if (at.length >= 10) {
      let wt = at.map(() => 1)
      c = [...at].sort((x, y) => x.o - y.o)[at.length >> 1].o
      wt = at.map((p) => 1 / (1 + (p.o - c) ** 2))
      for (let it = 0; it < 12; it++) {
        const S = wt.reduce((x, y) => x + y, 0)
        const sx = at.reduce((t, p, k) => t + wt[k] * p.s, 0) / S
        const so = at.reduce((t, p, k) => t + wt[k] * p.o, 0) / S
        m = at.reduce((t, p, k) => t + wt[k] * (p.s - sx) * (p.o - so), 0) / (at.reduce((t, p, k) => t + wt[k] * (p.s - sx) ** 2, 0) || 1)
        c = so - m * sx
        wt = at.map((p) => 1 / (1 + ((p.o - m * p.s - c) / 0.6) ** 2))
      }
    }
    const pt = (s: number) => ({ x: a.x + d.x * s + n.x * (m * s + c), y: a.y + d.y * s + n.y * (m * s + c) })
    return [pt(0), pt(L)]
  })
  return q.map((p, i) => {
    const [a, b] = sides[(i + 3) % 4]
    const [c, d] = sides[i]
    const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x)
    if (Math.abs(den) < 1e-6) return p
    const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den
    const to = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
    return Math.hypot(to.x - p.x, to.y - p.y) <= reach * 2.2 ? to : p
  })
}

/**
 * How far the rubber moved from picture a to picture b, px. A phone that shifts moves the mound more than the far background.
 * near = the best first guess. null = not clear (a foot in the way, too blurry).
 */
export function rubberMove(a: Pic, b: Pic, q: XY[], near: XY): XY | null {
  const W = a.width
  const H = a.height
  const xs = q.map((p) => p.x)
  const ys = q.map((p) => p.y)
  const m = W * 0.012
  const x0 = Math.round(Math.max(0, Math.min(...xs) - m))
  const x1 = Math.round(Math.min(W - 1, Math.max(...xs) + m))
  const y0 = Math.round(Math.max(0, Math.min(...ys) - m))
  const y1 = Math.round(Math.min(H - 1, Math.max(...ys) + m))
  const gap = Math.max(2, Math.round((x1 - x0) / 90))
  const at = (p: Pic, x: number, y: number) => {
    const k = (y * W + x) * 4
    return p.data[k] * 0.3 + p.data[k + 1] * 0.3 + p.data[k + 2] * 0.4
  }
  const miss = (dx: number, dy: number) => {
    let e = 0
    let n = 0
    for (let y = y0; y <= y1; y += gap)
      for (let x = x0; x <= x1; x += gap) {
        const [u, v] = [x + dx, y + dy]
        if (u < 0 || v < 0 || u >= W || v >= H) continue
        // capped, so a shoe over part of it doesn't pull the match
        e += Math.min(40, Math.abs(at(a, x, y) - at(b, u, v)))
        n++
      }
    return n ? e / n : Infinity
  }
  const RX = Math.round(W / 64)
  const RY = Math.round(W / 120)
  let best = { x: 0, y: 0, e: Infinity }
  const all: number[] = []
  const [cx, cy] = [Math.round(near.x), Math.round(near.y)]
  for (let dy = -RY; dy <= RY; dy += 2)
    for (let dx = -RX; dx <= RX; dx += 2) {
      const e = miss(cx + dx, cy + dy)
      all.push(e)
      if (e < best.e) best = { x: cx + dx, y: cy + dy, e }
    }
  const c = { ...best }
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const e = miss(c.x + dx, c.y + dy)
      if (e < best.e) best = { x: c.x + dx, y: c.y + dy, e }
    }
  const mid = all.sort((p, r) => p - r)[all.length >> 1]
  const edge = Math.abs(best.x - cx) >= RX - 1 || Math.abs(best.y - cy) >= RY - 1
  return edge || best.e > mid * 0.6 ? null : { x: best.x, y: best.y }
}
