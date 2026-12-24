/**
 * How far the picture has slid since the first frame, from the background, so a hand-held phone doesn't move the pitcher.
 * (All three of Coach's real clips slid: about 25 px of a 1920-wide picture between leg lift and release.)
 */
type Ctx = Pick<CanvasRenderingContext2D, 'getImageData'>
const N = 36
const FIND = 5
/** Around the edges, where the pitcher usually isn't */
const SPOTS: [number, number][] = [[0.03, 0.06], [0.03, 0.25], [0.03, 0.42], [0.03, 0.6], [0.03, 0.8], [0.2, 0.04], [0.35, 0.04], [0.5, 0.04], [0.65, 0.04], [0.78, 0.04], [0.9, 0.06], [0.9, 0.25], [0.9, 0.42], [0.9, 0.6], [0.9, 0.8], [0.75, 0.3], [0.75, 0.88], [0.45, 0.9], [0.25, 0.9]]

export function steadycam() {
  /** x, y = where the patch was cut from; at = the slide at that moment; age = frames since */
  type Spot = { hx: number; hy: number; x: number; y: number; at: { x: number; y: number }; ref: Float32Array | null; age: number }
  let spots: Spot[] | null = null
  let now = { x: 0, y: 0 }
  const read = (g: Ctx, x: number, y: number, n: number) => {
    const d = g.getImageData(x, y, n, n).data
    const o = new Float32Array(n * n)
    for (let i = 0; i < o.length; i++) o[i] = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]
    return o
  }
  const cut = (g: Ctx, s: Spot, W: number, H: number) => {
    s.x = Math.min(W - N - 8, Math.max(8, Math.round(s.hx + now.x)))
    s.y = Math.min(H - N - 8, Math.max(8, Math.round(s.hy + now.y)))
    s.at = { ...now }
    s.age = 0
    const ref = read(g, s.x, s.y, N)
    // needs detail across and up-down, or there's nothing to line up (sky, a plain wall)
    let ax = 0
    let ay = 0
    for (let j = 1; j < N; j++)
      for (let i = 1; i < N; i++) {
        ax += Math.abs(ref[j * N + i] - ref[j * N + i - 1])
        ay += Math.abs(ref[j * N + i] - ref[(j - 1) * N + i])
      }
    s.ref = Math.min(ax, ay) / (N * N) > 6 ? ref : null
  }
  /** Call once per frame, in order. Returns the slide in this canvas's pixels */
  return (g: Ctx, W: number, H: number): { x: number; y: number } => {
    if (!spots) {
      spots = SPOTS.map(([fx, fy]) => ({ hx: fx * W, hy: fy * H, x: 0, y: 0, at: now, ref: null, age: 0 }))
      spots.forEach((s) => cut(g, s, W, H))
      return now
    }
    const got: { x: number; y: number; s: Spot }[] = []
    for (const s of spots) {
      s.age++
      if (!s.ref) continue
      const n = N + 2 * FIND
      const x0 = Math.round(s.x + now.x - s.at.x) - FIND
      const y0 = Math.round(s.y + now.y - s.at.y) - FIND
      if (x0 < 0 || y0 < 0 || x0 + n > W || y0 + n > H) continue
      const pic = read(g, x0, y0, n)
      const w = 2 * FIND + 1
      const miss = new Float32Array(w * w)
      let best = 0
      let sum = 0
      for (let dy = 0; dy < w; dy++)
        for (let dx = 0; dx < w; dx++) {
          let e = 0
          for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x += 2) e += Math.abs(s.ref[y * N + x] - pic[(y + dy) * n + x + dx])
          const k = dy * w + dx
          miss[k] = e
          sum += e
          if (e < miss[best]) best = k
        }
      const bx = best % w
      const by = (best / w) | 0
      // someone walked through this spot, or it left the search box: sit this one out
      if (miss[best] > (0.75 * sum) / miss.length || bx === 0 || by === 0 || bx === w - 1 || by === w - 1) continue
      const part = (l: number, m: number, r: number) => (l - 2 * m + r > 0 ? (0.5 * (l - r)) / (l - 2 * m + r) : 0)
      got.push({ x: s.at.x + x0 + bx + part(miss[best - 1], miss[best], miss[best + 1]) - s.x, y: s.at.y + y0 + by + part(miss[best - w], miss[best], miss[best + w]) - s.y, s })
    }
    if (got.length >= 3) {
      const mid = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]
      now = { x: mid(got.map((q) => q.x)), y: mid(got.map((q) => q.y)) }
    }
    // Fresh patches as the light and angle change, a few at a time so small errors don't pile up. One that disagrees with
    // the rest is on something moving: cut it again
    for (const s of spots) {
      const q = got.find((a) => a.s === s)
      if (q ? Math.hypot(q.x - now.x, q.y - now.y) > 1.5 || s.age > 24 : s.age > 3) cut(g, s, W, H)
    }
    return now
  }
}
