/**
 * Keizer Pen's ballpark: the stadium where state is decided, drawn in 3D as our own art. Feet from home plate: x toward the
 * first-base side, y toward center, z up. Everything is worked out from the time, so any moment can be drawn on its own.
 */
import { draw } from './bullpenGames'

type C = CanvasRenderingContext2D
type V = [number, number, number]
type RGB = [number, number, number]
export type Cam = { at: V; look: V; k: number }
/** slip: 0 = on the field under full lights, 1 = far away in the dark. win: seconds into the celebration */
export type Shot = { slip: number; t: number; win?: number; strip?: boolean; /** where the picture's middle sits, share of the height */ mid?: number }

const rad = Math.PI / 180
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k) }
const mix = (a: number, b: number, f: number) => a + (b - a) * f
const mix3 = (a: V, b: V, f: number): V => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]
const U = 63.64

const NEAR: Cam = { at: [0, -190, 104], look: [0, 150, 0], k: 0.98 }
const FAR: Cam = { at: [-300, -640, 500], look: [10, 130, 0], k: 1.12 }
const PILE: Cam = { at: [10, 2, 15], look: [0, 60, 7], k: 1.12 }
const STRIP: Cam = { at: [0, -30, 40], look: [0, 330, 8], k: 0.86 }
const STRIP_FAR: Cam = { at: [-90, -420, 170], look: [0, 230, 0], k: 1 }

// ---------- The ground plan ----------
const reach = (deg: number) => 398 - 76 * Math.abs(deg / 45) ** 1.7
const arcAt = (deg: number, more = 0): [number, number] => [Math.sin(deg * rad) * (reach(deg) + more), Math.cos(deg * rad) * (reach(deg) + more)]
const offAt = (s: number, off: number, side: number): [number, number] => [(side * (s + off)) / Math.SQRT2, (s - off) / Math.SQRT2]
/** A line around the seats: up one foul side, around the plate, out the other. off = feet from the foul line */
const bowl = (off: number, far: number): [number, number][] => [
  ...[far, far * 0.66, far * 0.33, 0].map((s) => offAt(s, off, -1)),
  ...[-30, -15, 0, 15, 30].map((a): [number, number] => [Math.sin(a * rad) * off, -Math.cos(a * rad) * off]),
  ...[0, far * 0.33, far * 0.66, far].map((s) => offAt(s, off, 1)),
]
const wall = Array.from({ length: 31 }, (_, i) => arcAt(-45 + i * 3))
const edge = (inset: number): [number, number][] => [
  ...Array.from({ length: 31 }, (_, i) => arcAt(-45 + i * 3, -inset)),
  offAt(322, 14 - inset * 0.4, 1),
  offAt(170, 46 - inset, 1),
  ...bowl(54 - inset, 60).reverse(),
  offAt(170, 46 - inset, -1),
  offAt(322, 14 - inset * 0.4, -1),
]
const EDGE = edge(0)
const LAWN = edge(16)
const FAIR: [number, number][] = [[0, 0], ...Array.from({ length: 31 }, (_, i) => arcAt(45 - i * 3, -16))]
const ring = (x: number, y: number, r: number, n = 28): [number, number][] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 2 * Math.PI) * r, y + Math.sin((i / n) * 2 * Math.PI) * r])
const SKIN_ARC: [number, number][] = [[0, -4]]
for (let a = -50; a <= 230; a += 7) {
  const [x, y] = [Math.cos(a * rad) * 95, 60.5 + Math.sin(a * rad) * 95]
  if (y >= Math.abs(x) - 4) SKIN_ARC.push([x, y])
}
const ROWS = 11
const SEATS = Array.from({ length: ROWS }, (_, i) => ({ line: bowl(62 + i * 5, 150), z: 5 + i * 3.2 }))
/** Ten light towers. They shut off from the outfield in, so the last one burning is behind the plate */
const TOWERS: [number, number, number][] = [
  [...arcAt(-24, 18), 118], [...arcAt(24, 18), 118], [...arcAt(-42, 20), 118], [...arcAt(42, 20), 118],
  [...offAt(250, 66, -1), 108], [...offAt(250, 66, 1), 108], [...offAt(128, 132, -1), 104], [...offAt(128, 132, 1), 104],
  [...offAt(0, 134, -1), 104], [...offAt(0, 134, 1), 104],
]
/** Evergreens past the wall and around the lot */
const TREES = Array.from({ length: 150 }, (_, i) => {
  const deg = -100 + (i / 149) * 200
  const far = 40 + draw(71, i) * 150
  const r = Math.abs(deg) <= 45 ? reach(deg) + far : 340 + far * 1.2 + (Math.abs(deg) - 45) * 0.9
  return { x: Math.sin(deg * rad) * r, y: Math.cos(deg * rad) * r + 6, h: 46 + 58 * draw(72, i) ** 1.4, round: draw(73, i) < 0.16, tone: draw(74, i) }
})
const CARS = Array.from({ length: 150 }, (_, i) => ({ x: -290 + (i % 30) * 20, y: -262 - Math.floor(i / 30) * 38, c: Math.floor(draw(75, i) * 7), gone: draw(76, i) < 0.2 }))

// ---------- Color and light ----------
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
type Light = { on: number; park: RGB; out: RGB; sky: [string, string, string]; glow: number }
const lightFor = (slip: number, win: boolean): Light => {
  const on = win ? 10 : Math.round(10 * (1 - slip))
  const k = on / 10
  const n = win ? 0.8 : 0.25 + 0.75 * slip
  const lerp = (a: string, b: string) => { const [p, q] = [hex(a), hex(b)]; return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], n))).join()})` }
  return {
    on,
    park: [0.34 + 0.64 * k, 0.38 + 0.6 * k, 0.52 + 0.44 * k],
    out: [mix(0.8, 0.24, n), mix(0.72, 0.28, n), mix(0.82, 0.46, n)],
    sky: [lerp('#46539b', '#04061a'), lerp('#c98aa6', '#141a45'), lerp('#ffc9a3', '#3a2c5e')],
    glow: clamp(0.35 + n * 0.75),
  }
}

/** Everything one frame needs: the camera turned into numbers, and brushes that know it */
export function brush(c: C, W: number, H: number, cam: Cam, mid: number) {
  const f = cam.k * Math.min(W, H * 0.72)
  const cx = W / 2
  const cy = H * mid
  const d: V = [cam.look[0] - cam.at[0], cam.look[1] - cam.at[1], cam.look[2] - cam.at[2]]
  const len = Math.hypot(...d)
  const F: V = [d[0] / len, d[1] / len, d[2] / len]
  const flat = Math.hypot(F[0], F[1])
  const R: V = [F[1] / flat, -F[0] / flat, 0]
  const Up: V = [R[1] * F[2], -R[0] * F[2], R[0] * F[1] - R[1] * F[0]]
  const eye = (x: number, y: number, z: number): V => {
    const [a, b, e] = [x - cam.at[0], y - cam.at[1], z - cam.at[2]]
    return [a * R[0] + b * R[1], a * Up[0] + b * Up[1] + e * Up[2], a * F[0] + b * F[1] + e * F[2]]
  }
  const put = ([a, b, e]: V): [number, number] => [cx + (f * a) / e, cy - (f * b) / e]
  const CUT = 6
  /** a path of points in space, trimmed where it runs behind the camera */
  const path = (pts: V[]) => {
    const e = pts.map((p) => eye(...p))
    const out: V[] = []
    e.forEach((p, i) => {
      const q = e[(i + 1) % e.length]
      if (p[2] >= CUT) out.push(p)
      if (p[2] >= CUT !== q[2] >= CUT) { const k = (CUT - p[2]) / (q[2] - p[2]); out.push([mix(p[0], q[0], k), mix(p[1], q[1], k), CUT]) }
    })
    c.beginPath()
    if (out.length < 3) return false
    out.forEach((p, i) => { const s = put(p); if (i) c.lineTo(...s); else c.moveTo(...s) })
    c.closePath()
    return true
  }
  const fill = (pts: V[], color: string) => { if (path(pts)) { c.fillStyle = color; c.fill() } }
  const ground = (pts: [number, number][], color: string, z = 0) => fill(pts.map(([x, y]) => [x, y, z]), color)
  /** where a point lands, and what one foot is worth there. null = behind the camera */
  const spot = (x: number, y: number, z: number): [number, number, number] | null => { const e = eye(x, y, z); return e[2] < CUT ? null : [...put(e), f / e[2]] }
  const deep = (x: number, y: number, z = 0) => eye(x, y, z)[2]
  /** paint flat art onto a board standing in the park: w × h units, top-left a, top-right b, bottom-left e */
  const board = (a: V, b: V, e: V, w: number, h: number, paint: () => void) => {
    const [p, q, r] = [spot(...a), spot(...b), spot(...e)]
    if (!p || !q || !r) return
    c.save()
    c.transform((q[0] - p[0]) / w, (q[1] - p[1]) / w, (r[0] - p[0]) / h, (r[1] - p[1]) / h, p[0], p[1])
    paint()
    c.restore()
  }
  return { path, fill, ground, spot, deep, board, horizon: cy + f * (F[2] / flat) }
}
export type Brush = ReturnType<typeof brush>
export const tint = (l: RGB) => {
  const kept = new Map<string, string>()
  return (h: string) => { let v = kept.get(h); if (!v) kept.set(h, (v = `rgb(${hex(h).map((n, i) => Math.round(Math.min(255, n * l[i]))).join()})`)); return v }
}

// ---------- People ----------
const FACE = ['#f6c9a0', '#8d5a34', '#e3a875', '#5f3b22', '#fbdcbc', '#b97b4b']
const SHIRT = ['#1746b8', '#ffd447', '#ffffff', '#1746b8', '#c94f4f', '#8fb4f5', '#2c3550']
/** A ballplayer. lie = how far he's tipped over, in turns of a clock hand. up = arms in the air */
function man(c: C, x: number, y: number, s: number, shirt: string, o: { run?: number; up?: boolean; lie?: number; face?: number; skin?: number; cap?: string } = {}) {
  const { run = 0, up = false, lie = 0, face = 1, skin = 0, cap = shirt } = o
  const st = run ? Math.sin(run) : 0
  c.save()
  c.translate(x, y)
  if (s > 9 && !lie) { c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, 0, s * 0.3, s * 0.08, 0, 0, 7); c.fill() }
  c.translate(0, lie ? -s * 0.16 : 0)
  c.rotate(lie)
  c.scale(face, 1)
  if (lie) c.translate(0, s * 0.5)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const limb = (color: string, w: number, ...p: [number, number][]) => { c.strokeStyle = color; c.lineWidth = s * w; c.beginPath(); p.forEach(([a, b], i) => (i ? c.lineTo(a * s, b * s) : c.moveTo(a * s, b * s))); c.stroke() }
  const kick = lie ? 0.13 : 0.07
  // pants, socks, jersey, arms
  for (const k of [1, -1]) {
    limb('#eef2f8', 0.15, [k * 0.04, -0.44], [run ? st * k * 0.17 : k * kick, -0.22])
    if (s > 9) limb('#0b1c4d', 0.12, [run ? st * k * 0.2 : k * (kick + 0.01), -0.16], [run ? st * k * 0.3 - 0.04 : k * (kick + 0.05), -0.02])
  }
  limb(shirt, 0.27, [0, -0.52], [run ? 0.05 : 0, -0.72])
  for (const k of [1, -1]) {
    const hand: [number, number] = up ? [k * 0.3 + (run ? 0 : 0.03 * k), -1.16 + 0.05 * k * (st || 1)] : run ? [-st * k * 0.28, -0.52] : [k * 0.24, -0.48]
    const mid: [number, number] = up ? [k * 0.25, -0.9] : run ? [-st * k * 0.16 + 0.03, -0.6] : [k * 0.2, -0.62]
    limb(shirt, 0.11, [k * 0.1, -0.73], mid)
    limb(FACE[skin], 0.085, mid, hand)
  }
  c.fillStyle = FACE[skin]
  c.beginPath()
  c.arc(s * 0.03, -s * 0.94, s * 0.145, 0, 7)
  c.fill()
  c.fillStyle = cap
  c.beginPath()
  c.arc(s * 0.03, -s * 0.965, s * 0.165, Math.PI, 0)
  c.fill()
  c.fillRect(s * 0.03, -s * 1, s * 0.25, s * 0.05)
  c.restore()
}

/** The last strike, the sprint, the pile */
const MOUND: V = [0, 60, 1]
const PILE_UP: [number, number, number, number][] = [
  // x, y from the middle of the pile, height, which way he's tipped
  [-9, 3, 0.4, -1.5], [9, 4, 0.4, 1.45], [-5, -5, 0.4, -1.3], [5.5, -5, 0.4, 1.6], [0, 5, 0.4, 1.2], [0, -7, 0.2, -1.65],
  [-5.5, 1, 3, 1.3], [5, 1, 3, -1.35], [0, -3.5, 3, 1.6], [0.5, 4, 3.2, -1.5],
  [-2.8, -0.5, 5.8, -1.2], [3, 0, 5.8, 1.35], [0, 0.5, 8.4, -1.5],
]
const START: [number, number][] = [
  [0, 2], [0, 60], [66, 78], [34, 116], [-34, 116], [-66, 78], [-118, 226], [0, 262], [118, 226],
  // out of the first-base dugout
  ...Array.from({ length: 13 }, (_, i): [number, number] => offAt(34 + i * 4.5, 46 + (i % 3) * 3, 1)),
]
const PITCH = 0.55
export const PILE_AT = 3.1
function team(b: Brush, c: C, t: number, park: (h: string) => string, list: { d: number; go: () => void }[]) {
  START.forEach(([sx, sy], i) => {
    const inPile = i < PILE_UP.length
    const [px, py, pz, lie] = inPile ? PILE_UP[i] : [0, 0, 0, 0]
    // everybody else bounces around the outside
    const a = (i - PILE_UP.length) * 0.7 + 0.35
    const end: V = inPile ? [MOUND[0] + px, MOUND[1] + py, pz] : [Math.cos(a) * 21, 60 + Math.sin(a) * 17, 0]
    const far = Math.hypot(end[0] - sx, end[1] - sy)
    const t0 = PITCH + 0.22 + (i === 0 ? 0 : 0.12 * draw(81, i)) + (i > 8 ? 0.15 : 0)
    const t1 = i === 1 ? 1.5 : Math.max(t0 + 0.7, Math.min(PILE_AT + 0.25, t0 + far / 82 + (inPile ? pz * 0.09 : 0)))
    const k = clamp((t - t0) / (t1 - t0))
    const here = t >= t1
    let z = 0
    let tip = 0
    let up = false
    let run = 0
    if (t < t0) up = i === 1 && t > PITCH + 0.1
    else if (!here) {
      run = t * 21 + i
      up = i % 3 === 0 && t > t0 + 0.4
      // the leap onto the pile
      if (inPile && i !== 1 && k > 0.8) { const q = (k - 0.8) / 0.2; z = end[2] * q + Math.sin(q * Math.PI) * 4.5; tip = lie * q; run = 0; up = true }
      if (i === 1) { run = 0; up = true; z = Math.abs(Math.sin(t * 9)) * 2 }
    } else if (inPile) { tip = lie + Math.sin(t * 7 + i * 2) * 0.09; z = end[2] + Math.abs(Math.sin(t * 5 + i)) * 0.35; up = i % 2 === 0 }
    else { z = Math.abs(Math.sin(t * 6.5 + i * 1.3)) * 3.2; up = true }
    const x = mix(sx, end[0], k)
    const y = mix(sy, end[1], k)
    list.push({
      d: b.deep(x, y, z) - (here && inPile ? pz * 1.6 : 0),
      go: () => { const p = b.spot(x, y, z); if (p) man(c, p[0], p[1], p[2] * 7.4, park('#1746b8'), { run, up, lie: tip, face: i % 2 ? 1 : -1, skin: i % 6, cap: park('#0b1c4d') }) },
    })
  })
}

// ---------- The park ----------
const ADS: [string, string, string][] = [['#c8372d', '#fff', 'STATE'], ['#ffffff', '#1746b8', 'GENERALS'], ['#1f7fd1', '#fff', 'OREGON'], ['#0b1c4d', '#ffd447', 'GRANT'], ['#e9eef6', '#c8372d', 'PLAY HARD'], ['#ffd447', '#0b1c4d', 'FINISH']]
function stadium(b: Brush, c: C, W: number, H: number, s: Shot, L: Light) {
  const park = tint(L.park)
  const out = tint(L.out)
  const win = s.win ?? -1
  // sky, stars, hills
  const hz = b.horizon
  const sky = c.createLinearGradient(0, Math.min(0, hz - H * 0.55), 0, Math.max(8, hz))
  L.sky.forEach((col, i) => sky.addColorStop([0, 0.62, 1][i], col))
  c.fillStyle = sky
  c.fillRect(0, 0, W, H)
  if (L.glow > 0.6)
    for (let i = 0; i < 70; i++) {
      const y = draw(91, i) * hz * 0.8
      c.globalAlpha = (L.glow - 0.6) * (0.9 + 0.6 * Math.sin(s.t * 2 + i * 3))
      c.fillStyle = '#fff'
      c.fillRect(draw(92, i) * W, y, i % 7 ? 1.4 : 2.2, i % 7 ? 1.4 : 2.2)
    }
  c.globalAlpha = 1
  const hills = (h: number, wave: number, col: string) => {
    c.fillStyle = col
    c.beginPath()
    c.moveTo(0, hz + 4)
    for (let i = 0; i <= 24; i++) c.lineTo((W * i) / 24, hz - h * (0.55 + 0.3 * Math.sin(i * wave) + 0.15 * Math.sin(i * wave * 2.7)))
    c.lineTo(W, hz + 4)
    c.fill()
  }
  const u = Math.min(W, H)
  hills(u * 0.055, 0.42, out('#7d86b8'))
  hills(u * 0.034, 0.71, out('#54688f'))
  // valley floor: farm fields, the lot, the cars
  c.fillStyle = out('#5f8f4a')
  c.fillRect(0, hz, W, H - hz + 1)
  const plot = (x: number, y: number, w: number, h: number, col: string) => b.ground([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], out(col))
  plot(-2400, 900, 1700, 700, '#8aa04c')
  plot(-640, 820, 760, 620, '#4d7f45')
  plot(180, 860, 1100, 760, '#a9a45a')
  plot(-1500, 100, 820, 640, '#6f9a4c')
  plot(700, 40, 900, 700, '#4f8747')
  plot(-3200, 760, 6400, 26, '#8d8f9a')
  if (!s.strip) {
    plot(-330, -460, 660, 240, '#5b606c')
    for (const q of CARS) if (!q.gone) plot(q.x, q.y, 7.5, 16, ['#e8edf4', '#1746b8', '#c8372d', '#2c3550', '#b8c0cc', '#ffffff', '#4b8a5a'][q.c])
  }

  // the field: red all the way around, two greens inside
  const red = park('#c2472b')
  b.ground(bowl(150, 190), out('#8b8f99'))
  b.ground(EDGE, red)
  b.ground(LAWN, park('#2f8a44'))
  c.save()
  if (b.path(FAIR.map(([x, y]) => [x, y, 0]))) {
    c.clip()
    b.ground(FAIR, park('#93d14c'))
    for (let i = -10; i < 10; i += 2) b.ground([[i * 28 - 14, 0], [i * 28 + 14, 0], [i * 28 + 14, 420], [i * 28 - 14, 420]], park('#4aa548'))
  }
  c.restore()
  b.ground(SKIN_ARC, red)
  const inner: [number, number][] = [[0, 7], [U - 7, U], [0, 2 * U - 7], [-U + 7, U]]
  c.save()
  if (b.path(inner.map(([x, y]) => [x, y, 0]))) {
    c.clip()
    b.ground(inner, park('#93d14c'))
    for (let i = -4; i < 5; i += 2) b.ground([[i * 14 - 7, 0], [i * 14 + 7, 0], [i * 14 + 7, 130], [i * 14 - 7, 130]], park('#4aa548'))
  }
  c.restore()
  for (const [x, y, r] of [[0, 0, 15], [U - 2, U, 12], [0, 2 * U - 2, 12], [-U + 2, U, 12], [0, 60, 10]]) b.ground(ring(x, y, r), red)
  b.ground(ring(0, 60.5, 7, 18), park('#d25c39'))
  const chalk = park('#ffffff')
  for (const q of [-1, 1]) {
    b.ground([[q * 3, 3], [q * 4, 3], [q * 228, 227], [q * 226.5, 227]], chalk)
    b.ground([[q * 2.2, -3.5], [q * 7, -3.5], [q * 7, 3.5], [q * 2.2, 3.5]], park('#d25c39'))
  }
  for (const [x, y] of [[U - 1, U], [0, 2 * U], [-U + 1, U]]) b.ground([[x, y - 2], [x + 2, y], [x, y + 2], [x - 2, y]], chalk)
  b.ground([[-1.2, 1], [1.2, 1], [1.2, -0.4], [0, -1.6], [-1.2, -0.4]], chalk)
  b.ground([[-1.5, 60], [1.5, 60], [1.5, 60.9], [-1.5, 60.9]], chalk, 1)

  // everything that stands up, farthest first
  const list: { d: number; go: () => void }[] = []
  for (const q of TREES)
    list.push({
      d: b.deep(q.x, q.y),
      go: () => {
        const p = b.spot(q.x, q.y, 0)
        if (!p) return
        const h = q.h * p[2]
        if (p[0] < -h || p[0] > W + h || p[1] - h > H) return
        const dark = out(q.round ? '#3f6b3a' : q.tone < 0.5 ? '#1f4a35' : '#2a5a3b')
        c.fillStyle = dark
        c.beginPath()
        if (q.round) { c.arc(p[0], p[1] - h * 0.5, h * 0.27, 0, 7); c.arc(p[0] + h * 0.18, p[1] - h * 0.36, h * 0.2, 0, 7); c.arc(p[0] - h * 0.18, p[1] - h * 0.36, h * 0.2, 0, 7) }
        else for (const [top, low, w] of [[1, 0.6, 0.12], [0.78, 0.34, 0.17], [0.55, 0.04, 0.22]]) { c.moveTo(p[0], p[1] - h * top); c.lineTo(p[0] + h * w, p[1] - h * low); c.lineTo(p[0] - h * w, p[1] - h * low) }
        c.fill()
      },
    })
  // the wall and its boards, the batter's eye
  const WALL = 13
  for (let i = 0; i < 30; i += 2) {
    const [a, m, e] = [wall[i], wall[i + 1], wall[i + 2]]
    const eye = i >= 12 && i < 18
    const ad = ADS[(i >> 1) % 6]
    list.push({
      d: b.deep(m[0], m[1]),
      go: () => {
        const h = eye ? 30 : WALL
        b.fill([[...a, 0], [...m, 0], [...e, 0], [...e, h], [...m, h], [...a, h]], eye ? park('#10131c') : park(ad[0]))
        if (!eye) b.board([...a, WALL], [...e, WALL], [...a, 0], 46, WALL, () => { c.fillStyle = park(ad[1]); c.font = '900 8px system-ui,Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ad[2], 23, WALL / 2 + 0.5, 42) })
      },
    })
  }
  // the scoreboard, left of center
  const [ax, ay] = arcAt(-31, 10)
  const [bx, by] = arcAt(-20, 10)
  list.push({
    d: b.deep((ax + bx) / 2, (ay + by) / 2) + 2,
    go: () => {
      for (const [x, y] of [[mix(ax, bx, 0.15), mix(ay, by, 0.15)], [mix(ax, bx, 0.85), mix(ay, by, 0.85)]]) b.fill([[x - 1.5, y, 0], [x + 1.5, y, 0], [x + 1.5, y, 24], [x - 1.5, y, 24]], out('#3a4152'))
      b.board([ax, ay, 58], [bx, by, 58], [ax, ay, 20], 80, 40, () => {
        c.fillStyle = '#b3202c'
        c.fillRect(0, 0, 80, 40)
        c.fillStyle = '#0a1030'
        c.fillRect(3, 14, 74, 23)
        c.fillStyle = '#fff'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = '900 10px system-ui,Arial,sans-serif'
        c.fillText('KEIZER', 40, 7.5)
        c.fillStyle = win > 0 && Math.sin(win * 9) > -0.3 ? '#ffd447' : '#ff8a5c'
        c.font = '900 13px system-ui,Arial,sans-serif'
        c.fillText(win > PITCH + 0.3 ? 'CHAMPS' : 'STATE', 40, 26.5, 70)
      })
    },
  })
  // light towers
  TOWERS.forEach(([x, y, h], i) => {
    const lit = i >= 10 - L.on
    list.push({
      d: b.deep(x, y),
      go: () => {
        const [p, q] = [b.spot(x, y, 0), b.spot(x, y, h)]
        if (!p || !q) return
        c.strokeStyle = out('#aab2c4')
        c.lineWidth = Math.max(1, q[2] * 1.7)
        c.beginPath()
        c.moveTo(p[0], p[1])
        c.lineTo(q[0], q[1])
        c.stroke()
        const w = Math.max(9, 19 * q[2])
        const hh = w * 0.55
        c.fillStyle = lit ? '#fffbe2' : '#262c3d'
        c.fillRect(q[0] - w / 2, q[1] - hh, w, hh)
        if (!lit) return
        c.fillStyle = '#ffe58a'
        for (let k = 0; k < 8; k++) c.fillRect(q[0] - w / 2 + w * (0.07 + (k % 4) * 0.235), q[1] - hh * (k < 4 ? 0.92 : 0.45), w * 0.16, hh * 0.36)
        const r = Math.max(26, w * 3.2) * (0.96 + 0.04 * Math.sin(s.t * 3 + i))
        const g = c.createRadialGradient(q[0], q[1] - hh / 2, 0, q[0], q[1] - hh / 2, r)
        g.addColorStop(0, `rgba(255,248,210,${0.75 * L.glow})`)
        g.addColorStop(0.25, `rgba(255,240,180,${0.28 * L.glow})`)
        g.addColorStop(1, 'rgba(255,240,180,0)')
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = g
        c.fillRect(q[0] - r, q[1] - hh / 2 - r, r * 2, r * 2)
        c.restore()
      },
    })
  })
  // the crowd in its red seats
  const wild = win > PITCH + 0.15
  const row = b.spot(0, -70, 10)
  const step = row && row[2] < 0.7 ? 14 : 8
  SEATS.forEach(({ line, z }, r) => {
    for (let i = 0; i < line.length - 1; i++) {
      const [a, e] = [line[i], line[i + 1]]
      const [mx, my] = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2]
      list.push({
        d: b.deep(mx, my, z) - 1,
        go: () => {
          b.fill([[...a, z - 4], [...e, z - 4], [...e, z], [...a, z]], park('#8f949f'))
          b.fill([[...a, z], [...e, z], [...e, z + 2.6], [...a, z + 2.6]], park(r % 2 ? '#a8324a' : '#96283f'))
          const n = Math.max(1, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1]) / step))
          for (let j = 0; j < n; j++) {
            const id = r * 400 + i * 40 + j
            // they leave as it slips away
            if (draw(95, id) < 0.14 + 0.62 * s.slip) continue
            const k = (j + 0.5 + 0.4 * (draw(96, id) - 0.5)) / n
            const p = b.spot(mix(a[0], e[0], k), mix(a[1], e[1], k), z)
            if (!p || p[0] < -20 || p[0] > W + 20 || p[1] > H + 40 || p[2] > 7) continue
            const q = p[2] * (step > 8 ? 7 : 5)
            const y = p[1] - Math.abs(Math.sin(s.t * (wild ? 9 : 1.8) + id)) * q * (wild ? 0.5 : 0.06)
            c.fillStyle = park(SHIRT[Math.floor(draw(97, id) * 7)])
            c.fillRect(p[0] - q * 0.24, y - q * 0.62, q * 0.48, q * 0.62)
            c.fillStyle = park(FACE[Math.floor(draw(98, id) * 6)])
            c.fillRect(p[0] - q * 0.15, y - q * 0.95, q * 0.3, q * 0.34)
            if (wild && q > 3 && id % 2) { c.fillRect(p[0] - q * 0.4, y - q * 1.250, q * 0.14, q * 0.7); c.fillRect(p[0] + q * 0.26, y - q * 1.250, q * 0.14, q * 0.7) }
          }
        },
      })
    }
  })
  // players
  if (s.win != null) {
    team(b, c, win, park, list)
    const hit = b.spot(3, 1, 0)
    if (hit && win < 2.5) list.push({ d: b.deep(3, 1), go: () => man(c, hit[0], hit[1], hit[2] * 7.4, park('#7b828f'), { face: -1, skin: 2, cap: park('#3a4152') }) })
  } else if (!s.strip)
    [[0, 60], [66, 80], [34, 118], [-34, 118], [-66, 80], [-118, 230], [0, 268], [118, 230], [0, -4], [3.5, 1]].forEach(([x, y], i) =>
      list.push({ d: b.deep(x, y), go: () => { const p = b.spot(x, y, 0); if (p) man(c, p[0], p[1], p[2] * 9.5, park(i === 9 ? '#7b828f' : '#1746b8'), { face: x > 0 ? -1 : 1, skin: i % 6 }) } }),
    )
  list.sort((p, q) => q.d - p.d).forEach((q) => q.go())
  // the last strike
  if (s.win != null && win < PITCH + 0.05) {
    const k = clamp((win - 0.2) / (PITCH - 0.2))
    const p = b.spot(0, mix(58, 1, k), mix(6, 2.5, k))
    if (p && win > 0.2) { c.fillStyle = '#fff'; c.beginPath(); c.arc(p[0], p[1], Math.max(3, p[2] * 0.5), 0, 7); c.fill() }
  }
}

const POP = ['#ffd447', '#ffffff', '#5b8cff', '#ff5d5d', '#ffe89a']
function fireworks(c: C, W: number, H: number, t: number) {
  if (t < 0) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.lineCap = 'round'
  // a new shell about every third of a second, for as long as he watches
  for (let n = Math.max(0, Math.floor((t - 1.8) / 0.34)); n <= t / 0.34; n++) {
    const a = t - n * 0.34
    const x = W * (0.08 + 0.84 * draw(101, n))
    const y = H * (0.06 + 0.3 * draw(102, n))
    const R = Math.min(W, H) * (0.16 + 0.14 * draw(103, n)) * (1 - (1 - clamp(a / 0.8)) ** 3)
    c.strokeStyle = POP[n % 5]
    c.globalAlpha = clamp(1.5 - a)
    c.lineWidth = Math.max(1.6, Math.min(W, H) * 0.005)
    c.beginPath()
    for (let i = 0; i < 30; i++) {
      const an = (i / 30) * Math.PI * 2
      const q = i % 2 ? 1 : 0.62
      const fall = a * a * H * 0.03
      c.moveTo(x + Math.cos(an) * R * q * 0.7, y + Math.sin(an) * R * q * 0.7 + fall * 0.6)
      c.lineTo(x + Math.cos(an) * R * q, y + Math.sin(an) * R * q + fall)
    }
    c.stroke()
  }
  c.restore()
}
export function confetti(c: C, W: number, H: number, t: number) {
  if (t < 0) return
  const s = Math.max(5, Math.min(W, H) * 0.017)
  for (let i = 0; i < 130; i++) {
    const v = 0.16 + 0.2 * draw(111, i)
    const y = ((draw(112, i) + t * v) % 1.15) - 0.08
    // the first ones have to fall in from the top
    if (t * v < y) continue
    c.save()
    c.translate((draw(113, i) + Math.sin(t * 1.7 + i) * 0.025) * W, y * H)
    c.rotate(t * 3 + i)
    c.scale(1, Math.cos(t * 6 + i))
    c.fillStyle = POP[i % 5]
    c.fillRect(-s / 2, -s * 0.3, s, s * 0.6)
    c.restore()
  }
}

/** Draw one moment */
export function drawKeizer(c: C, W: number, H: number, s: Shot) {
  const e = s.slip
  let cam: Cam
  if (s.win != null) {
    const k = ease((s.win - PITCH - 0.1) / 2.5)
    const from: Cam = { ...NEAR, at: [0, -150, 66], look: [0, 90, 4] }
    cam = { at: mix3(from.at, PILE.at, k), look: mix3(from.look, PILE.look, k), k: mix(from.k, PILE.k, k) }
    // then a slow walk around the pile
    const a = Math.sin(Math.max(0, s.win - 3) * 0.28) * 0.55 * ease((s.win - 3) / 2)
    const [dx, dy] = [cam.at[0], cam.at[1] - 60]
    cam.at = [dx * Math.cos(a) - dy * Math.sin(a), 60 + dx * Math.sin(a) + dy * Math.cos(a), cam.at[2]]
  } else {
    const [a, b] = s.strip ? [STRIP, STRIP_FAR] : [NEAR, FAR]
    cam = { at: mix3(a.at, b.at, e), look: mix3(a.look, b.look, e), k: mix(a.k, b.k, e) }
    if (!s.strip) cam.at = [cam.at[0] + Math.sin(s.t * 0.22) * (16 + 60 * e), cam.at[1], cam.at[2] + Math.sin(s.t * 0.31) * 4]
  }
  const jolt = s.win != null && s.win > PITCH ? 7 * Math.exp(-(s.win - PITCH) * 4) + (s.win > PILE_AT ? 6 * Math.exp(-(s.win - PILE_AT) * 5) : 0) : 0
  c.save()
  if (jolt > 0.2) c.translate(Math.sin(s.t * 71) * jolt, Math.cos(s.t * 83) * jolt)
  stadium(brush(c, W, H, cam, s.mid ?? 0.4), c, W, H, s, lightFor(e, s.win != null))
  c.restore()
  if (s.win != null) {
    fireworks(c, W, H, s.win - PILE_AT + 0.9)
    confetti(c, W, H, s.win - PILE_AT + 0.4)
  }
}
