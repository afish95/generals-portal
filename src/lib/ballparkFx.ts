/**
 * 9-Pocket Baseball's plays, drawn on a canvas like a video game. Everything is worked out from the time, so any moment of a
 * play can be drawn on its own.
 */
import { draw } from './bullpenGames'

export type Play = {
  kind: '1B' | '2B' | 'HR' | 'OUT'
  /** runners as [from, to]: 0 home (batter), 1, 2, 3, 4 = scored */
  moves: [number, number][]
  runs: number
  outs: number
  /** -1 left field, 1 right field */
  dir: number
  seed: number
  color: string
  /** the lead just changed hands for good */
  walkoff?: boolean
  /** half-inning over */
  next?: { top: string; big: string }
  final?: { big: string; sub: string }
}
type XY = [number, number]
type C = CanvasRenderingContext2D

const YEL = '#ffd447'
const BLUE = '#1746b8'
const BASES: XY[] = [[0.5, 0.8], [0.87, 0.645], [0.5, 0.545], [0.13, 0.645], [0.5, 0.8]]
/** How far the screen runs past the stage on each side (tablets, phones on their side) */
let OX = 0
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (t: number) => 1 - (1 - clamp(t)) ** 3
const back = (t: number) => { const k = clamp(t) - 1; return 1 + 2.9 * k ** 3 + 1.9 * k ** 2 }

/** Length of each part, seconds */
export const playLen = (p: Play) => (p.kind === 'HR' ? 5 : p.kind === 'OUT' ? 1.7 : 2.1)
const NEXT = 1.8
const FINAL = 4.2
export const totalLen = (p: Play) => playLen(p) + (p.final ? FINAL : p.next ? NEXT : 0)

const along = (from: number, to: number, t: number): XY => {
  const at = from + (to - from) * clamp(t)
  const i = Math.min(3, Math.floor(at))
  const [a, b] = [BASES[i], BASES[i + 1]]
  const f = at - i
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
}

const INK = '#3a2312'
/** Hand-made lettering: every letter sits a little crooked and bounces on its own */
function text(c: C, s: string, x: number, y: number, size: number, max: number, fill: string, stroke = '#12306f', tilt = -0.04, scale = 1, t = 0) {
  c.save()
  c.font = `900 ${size}px 'Arial Rounded MT Bold', 'Chalkboard SE', system-ui, -apple-system, Arial, sans-serif`
  const gap = size * 0.03
  const ws = [...s].map((ch) => c.measureText(ch).width + gap)
  const full = ws.reduce((a, b) => a + b, 0)
  const k = Math.min(1, max / full) * scale
  c.translate(x, y)
  c.rotate(tilt)
  c.scale(k, k)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  for (const pass of [0, 1, 2]) {
    let at = -full / 2
    ;[...s].forEach((ch, i) => {
      c.save()
      c.translate(at + ws[i] / 2, (i % 2 ? 1 : -1) * size * 0.035 - Math.abs(Math.sin(t * 6 + i * 0.7)) * size * (t ? 0.07 : 0))
      c.rotate(((i * 37) % 5) * 0.025 - 0.05)
      if (pass === 2) {
        c.fillStyle = fill
        c.fillText(ch, 0, 0)
      } else {
        c.lineWidth = size * (pass ? 0.19 : 0.3)
        c.strokeStyle = pass ? stroke : '#fff'
        c.strokeText(ch, 0, pass ? size * 0.03 : 0)
      }
      c.restore()
      at += ws[i]
    })
  }
  c.restore()
}

// ---------- The neighborhood field ----------
/** Feet from home (x toward first-base side, y toward center) to the stage, in real perspective. Lands on BASES exactly. */
const U = 63.64
const spotOf = (X: number, Y: number): XY => {
  const d = 1 + (0.275 * Y) / U
  return [0.5 + (0.47175 * X) / U / d, (0.8 + (0.0224 * Y) / U) / d]
}
/** How big one foot looks out there, as a share of the stage width */
const footAt = (Y: number) => 0.47175 / U / (1 + (0.275 * Y) / U)
const rad = Math.PI / 180
/** The fence line, left to right: 230 ft down the lines, 250 to center, then back along the sides */
const FENCE: XY[] = [
  [-185, -20], [-205, 60], [-192, 115],
  ...Array.from({ length: 31 }, (_, i): XY => { const a = (-45 + i * 3) * rad; const r = 250 - 20 * (a / (45 * rad)) ** 2; return [Math.sin(a) * r, Math.cos(a) * r] }),
  [192, 115], [205, 60], [185, -20],
]
const fenceY = (x: number) => {
  // screen height of the fence's foot at a stage x (center part only)
  const pts = FENCE.map(([X, Y]) => spotOf(X, Y))
  for (let i = 3; i < pts.length - 4; i++) if (x >= pts[i][0] && x <= pts[i + 1][0]) return pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * (x - pts[i][0])) / (pts[i + 1][0] - pts[i][0])
  return 0.5
}
const FENCE_FT = 15

function blob(c: C, pts: [number, number, number][], fill: string, line: number) {
  c.fillStyle = INK
  for (const [x, y, r] of pts) { c.beginPath(); c.arc(x, y, r + line, 0, 7); c.fill() }
  c.fillStyle = fill
  for (const [x, y, r] of pts) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill() }
}
function tree(c: C, x: number, y: number, s: number, tone: number) {
  c.fillStyle = INK
  c.fillRect(x - s * 0.09, y - s * 0.5, s * 0.18, s * 0.5)
  c.fillStyle = '#8a5a2b'
  c.fillRect(x - s * 0.065, y - s * 0.5, s * 0.13, s * 0.5)
  blob(c, [[x, y - s * 0.82, s * 0.33], [x - s * 0.28, y - s * 0.6, s * 0.24], [x + s * 0.28, y - s * 0.6, s * 0.24], [x, y - s * 0.52, s * 0.25]], ['#3f9b3a', '#57b045', '#2f8a43'][tone % 3], s * 0.022)
  c.fillStyle = 'rgba(255,255,190,.28)'
  c.beginPath()
  c.arc(x - s * 0.1, y - s * 0.92, s * 0.14, 0, 7)
  c.fill()
}
function house(c: C, x: number, y: number, w: number, k: number) {
  const h = w * (0.52 + (k % 3) * 0.08)
  const wall = ['#f7d774', '#f2a7a0', '#bfe3f2', '#f5efdf', '#c9e4a6'][k % 5]
  const roof = ['#b6453a', '#54708f', '#7c4a9b', '#c8752f'][k % 4]
  c.lineWidth = Math.max(1.4, w * 0.02)
  c.strokeStyle = INK
  c.lineJoin = 'round'
  // chimney
  c.fillStyle = '#a4553c'
  c.fillRect(x + w * 0.2, y - h - w * 0.36, w * 0.1, w * 0.26)
  c.strokeRect(x + w * 0.2, y - h - w * 0.36, w * 0.1, w * 0.26)
  c.fillStyle = wall
  c.fillRect(x - w * 0.42, y - h, w * 0.84, h)
  c.strokeRect(x - w * 0.42, y - h, w * 0.84, h)
  c.fillStyle = roof
  c.beginPath()
  c.moveTo(x - w * 0.52, y - h)
  c.lineTo(x - w * 0.06, y - h - w * 0.38)
  c.lineTo(x + w * 0.52, y - h)
  c.closePath()
  c.fill()
  c.stroke()
  for (const q of [-0.22, 0.2]) {
    c.fillStyle = '#eaf7ff'
    c.fillRect(x + w * (q - 0.09), y - h * 0.82, w * 0.18, w * 0.17)
    c.strokeRect(x + w * (q - 0.09), y - h * 0.82, w * 0.18, w * 0.17)
    c.beginPath()
    c.moveTo(x + w * q, y - h * 0.82)
    c.lineTo(x + w * q, y - h * 0.82 + w * 0.17)
    c.stroke()
  }
}

function skyline(c: C, W: number, H: number) {
  const L = -OX / W - 0.05
  const R = 1 + OX / W + 0.05
  const sky = c.createLinearGradient(0, 0, 0, H * 0.45)
  sky.addColorStop(0, '#3aa0ea')
  sky.addColorStop(1, '#c9efff')
  c.fillStyle = sky
  c.fillRect(-40 - OX, -40, W + 80 + 2 * OX, H + 80)
  // sun
  const sx = W * 0.86
  const sy = H * 0.075
  c.fillStyle = 'rgba(255,240,150,.45)'
  c.beginPath()
  c.arc(sx, sy, W * 0.13, 0, 7)
  c.fill()
  c.fillStyle = '#ffe067'
  c.beginPath()
  c.arc(sx, sy, W * 0.085, 0, 7)
  c.fill()
  // clouds
  for (let i = 0, x = L; x < R; i++, x += 0.42) {
    const cy = H * (0.06 + 0.13 * draw(3, i))
    const s = W * (0.05 + 0.025 * draw(4, i))
    c.fillStyle = 'rgba(255,255,255,.93)'
    for (const [dx, dy, r] of [[-1.1, 0.15, 0.7], [0, -0.2, 1], [1.05, 0.1, 0.75], [0.1, 0.35, 0.8]]) { c.beginPath(); c.arc(W * x + dx * s, cy + dy * s, r * s, 0, 7); c.fill() }
  }
  // hills, then the block behind the fence
  c.fillStyle = '#8fcf7c'
  c.beginPath()
  c.moveTo(W * L, H * 0.5)
  for (let x = L; x <= R; x += 0.03) c.lineTo(W * x, H * (0.355 + 0.018 * Math.sin(x * 7) + 0.01 * Math.sin(x * 17)))
  c.lineTo(W * R, H * 0.5)
  c.fill()
  for (let i = 0, x = L; x < R; i++, x += 0.235) {
    house(c, W * (x + 0.03), H * 0.405, W * 0.2, i + 1)
    tree(c, W * (x + 0.145), H * 0.412, W * (0.2 + 0.05 * draw(8, i)), i)
  }
  // yards and bushes down to the fence, lower at the sides
  c.fillStyle = '#5fb14c'
  c.beginPath()
  c.moveTo(W * L, H)
  c.lineTo(W * L, H * 0.42)
  c.lineTo(W * -0.02, H * 0.412)
  c.lineTo(W * 0.5, H * 0.4)
  c.lineTo(W * 1.02, H * 0.412)
  c.lineTo(W * R, H * 0.42)
  c.lineTo(W * R, H)
  c.fill()
  for (let x = L, i = 0; x < R; x += 0.075, i++) blob(c, [[W * x, H * 0.412, W * 0.034], [W * (x + 0.035), H * 0.415, W * 0.028]], i % 2 ? '#3c943c' : '#4aa646', 1.2)
}

function diamond(c: C, W: number, H: number) {
  const P = (X: number, Y: number): XY => { const [x, y] = spotOf(X, Y); return [x * W, y * H] }
  const path = (pts: XY[]) => { c.beginPath(); pts.forEach(([X, Y], i) => { const q = P(X, Y); if (i) c.lineTo(...q); else c.moveTo(...q) }); c.closePath() }
  const ring = (X: number, Y: number, r: number): XY[] => Array.from({ length: 40 }, (_, i) => [X + Math.cos((i / 40) * 2 * Math.PI) * r, Y + Math.sin((i / 40) * 2 * Math.PI) * r])
  // the lawn, in wide mowed bands that follow the field
  c.save()
  path([...FENCE, [260, -100], [-260, -100]])
  c.fillStyle = '#5cbf49'
  c.fill()
  c.clip()
  c.fillStyle = '#5cbf49'
  c.fillRect(-OX - 40, H * 0.4, W + 2 * OX + 80, H)
  c.fillStyle = '#4db13f'
  for (let i = -9; i < 9; i += 2) { path([[i * 26, -78], [(i + 1) * 26, -78], [(i + 1) * 26, 300], [i * 26, 300]]); c.fill() }
  c.fillStyle = 'rgba(255,255,170,.13)'
  for (let i = -4; i < 9; i += 2) { path([[-300, Math.max(-78, i * 32)], [300, Math.max(-78, i * 32)], [300, (i + 1) * 32], [-300, (i + 1) * 32]]); c.fill() }
  // tufts and dandelions
  for (let i = 0; i < 190; i++) {
    const X = (draw(21, i) - 0.5) * 420
    const Y = -60 + draw(22, i) * 300
    const [x, y] = P(X, Y)
    const s = footAt(Y) * W * 3.2
    c.strokeStyle = i % 2 ? '#37953a' : '#8add6a'
    c.lineWidth = Math.max(0.8, s * 0.22)
    c.beginPath()
    c.moveTo(x - s * 0.5, y - s * 0.7)
    c.lineTo(x, y)
    c.lineTo(x + s * 0.5, y - s * 0.7)
    c.stroke()
    if (i % 9 === 0) { c.fillStyle = '#ffe45c'; c.beginPath(); c.arc(x + s, y - s * 0.5, Math.max(1, s * 0.4), 0, 7); c.fill() }
  }
  c.restore()

  // dirt: the big rounded infield, the base paths, home and the mound
  const dirt = '#e2a35a'
  const rim = '#b97a3a'
  const arc: XY[] = [[0, -6]]
  for (let a = -50; a <= 230; a += 4) {
    const X = Math.cos(a * rad) * 95
    const Y = 60.5 + Math.sin(a * rad) * 95
    if (Y >= Math.abs(X) - 5) arc.push([X, Y])
  }
  const cut: XY[][] = [arc, ring(0, 0, 15)]
  for (const pts of cut) { path(pts); c.lineWidth = W * 0.012; c.strokeStyle = rim; c.lineJoin = 'round'; c.stroke() }
  c.fillStyle = dirt
  for (const pts of cut) { path(pts); c.fill() }
  // infield grass with the corners rounded off around each base
  const n = 5
  path([[0, n * 1.7], [U - n * 1.7, U], [0, 2 * U - n * 1.7], [-U + n * 1.7, U]])
  c.fillStyle = '#5cbf49'
  c.fill()
  c.save()
  c.clip()
  c.fillStyle = '#4db13f'
  for (let i = -5; i < 5; i += 2) { path([[i * 14, -10], [(i + 1) * 14, -10], [(i + 1) * 14, 140], [i * 14, 140]]); c.fill() }
  c.restore()
  c.fillStyle = dirt
  for (const [X, Y] of [[0, 0], [U, U], [0, 2 * U], [-U, U]]) { path(ring(X, Y, X || Y ? 14 : 15)); c.fill() }
  path(ring(0, 60.5, 10.5))
  c.fillStyle = rim
  c.fill()
  path(ring(0, 61.5, 9.5))
  c.fillStyle = '#eab26c'
  c.fill()
  // pebbles and scuffs
  for (let i = 0; i < 240; i++) {
    const a = draw(31, i) * Math.PI * 2
    const r = i % 5 ? 72 + draw(32, i) * 21 : draw(32, i) * 13
    const X = Math.cos(a) * r
    const Y = (i % 5 ? 60.5 : 0) + Math.sin(a) * r
    if (i % 5 && Y < Math.abs(X) + 1) continue
    const [x, y] = P(X, Y)
    c.fillStyle = i % 2 ? 'rgba(140,84,34,.4)' : 'rgba(255,226,170,.6)'
    c.beginPath()
    c.ellipse(x, y, W * 0.0045, W * 0.0024, 0, 0, 7)
    c.fill()
  }
  // chalk
  c.strokeStyle = '#fff'
  c.lineCap = 'round'
  c.lineWidth = W * 0.0075
  for (const s of [-1, 1]) {
    c.beginPath()
    c.moveTo(...P(s * 2, 2))
    c.lineTo(...P(s * 162, 162))
    c.stroke()
    c.lineWidth = W * 0.005
    path([[s * 2.6, -4], [s * 7.4, -4], [s * 7.4, 5], [s * 2.6, 5]])
    c.stroke()
    c.lineWidth = W * 0.0075
  }
  c.fillStyle = '#fff'
  path([[-1.8, 60], [1.8, 60], [1.8, 61.6], [-1.8, 61.6]])
  c.fill()
}

function fence(c: C, W: number, H: number) {
  c.lineJoin = 'round'
  c.strokeStyle = INK
  let n = 0
  for (let i = 0; i < FENCE.length - 1; i++) {
    const [a, b] = [FENCE[i], FENCE[i + 1]]
    const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6.5))
    for (let k = 0; k < steps; k++, n++) {
      const at = (f: number): [XY, number] => { const X = a[0] + (b[0] - a[0]) * f; const Y = a[1] + (b[1] - a[1]) * f; const [x, y] = spotOf(X, Y); return [[x * W, y * H], footAt(Y) * W * FENCE_FT] }
      const [p, hp] = at(k / steps)
      const [q, hq] = at((k + 1) / steps)
      const tall = 0.94 + 0.12 * draw(41, n)
      c.fillStyle = ['#c98f55', '#bb7f47', '#d49c63', '#b67a45'][Math.floor(draw(42, n) * 4)]
      c.beginPath()
      c.moveTo(p[0], p[1])
      c.lineTo(p[0], p[1] - hp * tall)
      // each board comes to a blunt point
      c.lineTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - ((hp + hq) / 2) * (tall + 0.13))
      c.lineTo(q[0], q[1] - hq * tall)
      c.lineTo(q[0], q[1])
      c.closePath()
      c.fill()
      c.lineWidth = Math.max(0.7, hp * 0.035)
      c.stroke()
    }
  }
  // our sign, nailed up a little crooked
  const x = W * 0.29
  const y = H * fenceY(0.29) - footAt(230) * W * 9
  c.save()
  c.translate(x, y)
  c.rotate(-0.05)
  const w = W * 0.27
  const h = W * 0.062
  c.fillStyle = '#1746b8'
  c.lineWidth = W * 0.006
  c.fillRect(-w / 2, -h / 2, w, h)
  c.strokeRect(-w / 2, -h / 2, w, h)
  c.fillStyle = YEL
  c.font = `900 ${h * 0.68}px 'Arial Rounded MT Bold', system-ui, Arial, sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('GENERALS', 0, h * 0.04, w * 0.9)
  c.restore()
}

/** The still parts are drawn once per screen size, then reused every frame */
let kept: { key: string; back: HTMLCanvasElement; front: HTMLCanvasElement } | null = null
function layers(c: C, W: number, H: number) {
  const k = c.getTransform().a || 1
  const key = `${W}|${H}|${OX}|${k}`
  if (kept?.key !== key) {
    const make = (paint: (g: C) => void) => {
      const cv = document.createElement('canvas')
      cv.width = Math.ceil((W + 2 * OX + 2 * PAD) * k)
      cv.height = Math.ceil((H + 2 * PAD) * k)
      const g = cv.getContext('2d')!
      g.setTransform(k, 0, 0, k, (OX + PAD) * k, PAD * k)
      paint(g)
      return cv
    }
    kept = { key, back: make((g) => skyline(g, W, H)), front: make((g) => { diamond(g, W, H); fence(g, W, H) }) }
  }
  return kept
}
/** room for the camera to shake */
const PAD = 26

const SKIN = ['#f6c9a0', '#8d5a34', '#e3a875', '#5f3b22', '#fbdcbc', '#b97b4b']
const HAIR = ['#5a2f14', '#1d1512', '#e8b44a', '#2a1a10', '#c2552a', '#3a2315']

/** Kids watching over the fence. They bob along, and go wild when it's gone. */
function crowd(c: C, W: number, H: number, t: number, wild: boolean) {
  // only as far as the outfield fence goes
  const side = Math.min(OX / W, 0.17)
  for (let i = 0, x = 0.02 - Math.floor(side / 0.075) * 0.075; x < 1 + side; x += 0.075, i++) {
    if (draw(51, i) < 0.18) continue
    const at = x + 0.03 * (draw(52, i) - 0.5)
    if (at < -0.18 || at > 1.18) continue
    const foot = fenceY(at)
    const r = W * 0.027
    const hop = Math.abs(Math.sin(t * (wild ? 9 : 2.4) + i * 1.9)) * r * (wild ? 1.5 : 0.3)
    head(c, at * W, foot * H - footAt(225) * W * FENCE_FT * 1.08 - r * 0.35 - hop, r, i, wild)
  }
}
function head(c: C, x: number, y: number, r: number, k: number, arms = false, cap?: string) {
  const skin = SKIN[k % 6]
  c.lineWidth = r * 0.17
  c.strokeStyle = INK
  c.lineCap = 'round'
  if (arms)
    for (const s of [-1, 1]) {
      c.lineWidth = r * 0.62
      c.strokeStyle = INK
      c.beginPath()
      c.moveTo(x + s * r * 0.8, y + r * 1.1)
      c.lineTo(x + s * r * 1.55, y - r * 0.9)
      c.stroke()
      c.lineWidth = r * 0.36
      c.strokeStyle = skin
      c.stroke()
    }
  c.lineWidth = r * 0.17
  c.strokeStyle = INK
  const hair = HAIR[(k * 5) % 6]
  const st = k % 4
  if (!cap || st === 1) {
    c.fillStyle = hair
    c.beginPath()
    if (st === 0) c.arc(x, y - r * 0.25, r * 1.18, 0, 7)
    else if (st === 1) { c.arc(x - r * 1.15, y + r * 0.1, r * 0.42, 0, 7); c.moveTo(x + r * 1.57, y + r * 0.1); c.arc(x + r * 1.15, y + r * 0.1, r * 0.42, 0, 7) }
    else c.arc(x, y - r * 0.12, r * 1.1, Math.PI, 0)
    c.fill()
    c.stroke()
  }
  c.fillStyle = skin
  c.beginPath()
  c.arc(x, y, r, 0, 7)
  c.fill()
  c.stroke()
  c.fillStyle = cap || hair
  c.beginPath()
  c.arc(x, y - r * 0.08, r * 1.03, Math.PI * 1.04, -Math.PI * 0.04)
  c.quadraticCurveTo(x, y - r * (cap ? 0.35 : 0.62), x - r * 1.02, y - r * 0.2)
  c.fill()
  c.stroke()
  c.fillStyle = INK
  for (const s of [-0.35, 0.35]) { c.beginPath(); c.ellipse(x + s * r, y + r * 0.14, r * 0.12, r * 0.19, 0, 0, 7); c.fill() }
  c.beginPath()
  if (arms) { c.fillStyle = '#7a1f1f'; c.arc(x, y + r * 0.45, r * 0.27, 0, Math.PI); c.fill() } else { c.lineWidth = r * 0.12; c.arc(x, y + r * 0.35, r * 0.33, 0.25, Math.PI - 0.25); c.stroke() }
}

function park(c: C, W: number, H: number, t: number, wild: boolean) {
  const { back, front } = layers(c, W, H)
  const at: [number, number, number, number] = [-OX - PAD, -PAD, W + 2 * OX + 2 * PAD, H + 2 * PAD]
  // the street only shows above the fence, and the field only below it
  const part = (img: HTMLCanvasElement, from: number, to: number) => c.drawImage(img, 0, img.height * from, img.width, img.height * (to - from), at[0], at[1] + at[3] * from, at[2], at[3] * (to - from))
  const wide = OX / W > 0.2
  part(back, 0, wide ? 1 : 0.56)
  crowd(c, W, H, t, wild)
  part(front, wide ? 0 : 0.36, 1)
}

/** The neighborhood dog, off to find the ball */
function dog(c: C, x: number, y: number, s: number, t: number) {
  c.save()
  c.translate(x, y - Math.abs(Math.sin(t * 13)) * s * 0.18)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const g = Math.sin(t * 26)
  const limb = (x0: number, y0: number, x1: number, y1: number, w: number, col: string) => { for (const [lw, cc] of [[w + s * 0.07, INK], [w, col]] as [number, string][]) { c.lineWidth = lw; c.strokeStyle = cc; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke() } }
  limb(-s * 0.4, -s * 0.5, -s * 0.72, -s * (0.75 + 0.1 * g), s * 0.09, '#e9d2a8')
  for (const [lx, k] of [[-0.32, 1], [-0.22, -1], [0.22, -1], [0.32, 1]]) limb(lx * s, -s * 0.32, (lx + 0.2 * g * k) * s, 0, s * 0.1, '#e9d2a8')
  limb(-s * 0.32, -s * 0.44, s * 0.28, -s * 0.46, s * 0.3, '#e9d2a8')
  limb(-s * 0.1, -s * 0.5, s * 0.02, -s * 0.5, s * 0.16, '#a86a35')
  limb(s * 0.42, -s * 0.74, s * 0.64, -s * 0.68, s * 0.22, '#e9d2a8')
  limb(s * 0.36, -s * 0.8, s * (0.24 - 0.05 * g), -s * 0.62, s * 0.12, '#a86a35')
  c.fillStyle = INK
  c.beginPath()
  c.arc(s * 0.76, -s * 0.72, s * 0.06, 0, 7)
  c.arc(s * 0.5, -s * 0.8, s * 0.035, 0, 7)
  c.fill()
  c.restore()
}

function base(c: C, W: number, H: number, i: number, lit: number) {
  const [x, y] = BASES[i]
  const r = W * (0.034 + 0.02 * lit)
  c.save()
  c.translate(x * W, y * H)
  c.scale(1, 0.55)
  c.rotate(Math.PI / 4)
  if (lit) {
    c.shadowColor = YEL
    c.shadowBlur = 24 * lit
  }
  c.fillStyle = lit ? YEL : '#fff'
  c.fillRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4)
  c.shadowBlur = 0
  c.lineWidth = r * 0.16
  c.strokeStyle = INK
  c.strokeRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4)
  c.restore()
}

/** A kid ballplayer: big head, big cap. run = 0 standing. kid picks his looks */
function man(c: C, x: number, y: number, s: number, color: string, run: number, face: number, glove = false, kid = 0, cheer = false) {
  c.save()
  c.translate(x, y)
  c.fillStyle = 'rgba(40,60,10,.32)'
  c.beginPath()
  c.ellipse(0, 0, s * 0.34, s * 0.09, 0, 0, 7)
  c.fill()
  c.scale(face < 0 ? -1 : 1, 1)
  const st = run ? Math.sin(run) : 0
  c.translate(0, run ? -Math.abs(Math.cos(run)) * s * 0.05 : 0)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const line = s * 0.05
  const limb = (pts: XY[], w: number, col: string) => {
    for (const [lw, cc] of [[w + line * 1.7, INK], [w, col]] as [number, string][]) {
      c.lineWidth = lw
      c.strokeStyle = cc
      c.beginPath()
      pts.forEach(([a, b], i) => (i ? c.lineTo(a * s, b * s) : c.moveTo(a * s, b * s)))
      c.stroke()
    }
  }
  const skin = SKIN[kid % 6]
  // back arm, legs, shoes
  if (run) limb([[0, -0.52], [st * 0.24, -0.4]], s * 0.08, skin)
  for (const k of [1, -1]) {
    const fx = run ? st * k * 0.27 : k * 0.11
    const fy = run ? -Math.max(0, -st * k) * 0.12 : 0
    limb([[k * 0.05, -0.32], [fx, fy - 0.07]], s * 0.13, '#fbfbf6')
    limb([[fx, fy - 0.03], [fx + 0.08, fy - 0.03]], s * 0.07, '#2b2b33')
  }
  // jersey
  limb([[0, -0.4], [0.01, -0.52]], s * 0.27, color)
  c.fillStyle = '#fff'
  c.font = `900 ${s * 0.17}px Arial, sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.save()
  if (face < 0) c.scale(-1, 1)
  c.fillText(String(1 + ((kid * 7) % 9)), 0, -s * 0.44)
  c.restore()
  if (cheer) for (const k of [-1, 1]) limb([[k * 0.13, -0.55], [k * 0.33, -0.86]], s * 0.08, skin)
  else limb(glove ? [[0.1, -0.54], [0.31, -0.86]] : run ? [[0.02, -0.52], [-st * 0.26 + 0.05, -0.38]] : [[0.12, -0.53], [0.25, -0.36]], s * 0.08, skin)
  if (glove) {
    c.fillStyle = '#9a5526'
    c.strokeStyle = INK
    c.lineWidth = line
    c.beginPath()
    c.arc(s * 0.34, -s * 0.94, s * 0.13, 0, 7)
    c.fill()
    c.stroke()
  }
  head(c, s * 0.03, -s * 0.83, s * 0.24, kid, false, color)
  // brim
  limb([[0.08, -0.92], [0.36, -0.9]], s * 0.045, color)
  c.restore()
}
const size = (H: number, y: number) => H * (0.052 + (y - 0.5) * 0.1)

function ball(c: C, x: number, y: number, r: number) {
  c.fillStyle = '#fff'
  c.beginPath()
  c.arc(x, y, r, 0, 7)
  c.fill()
  c.strokeStyle = '#dc2626'
  c.lineWidth = Math.max(1, r * 0.18)
  c.beginPath()
  c.arc(x - r * 1.1, y, r * 0.8, -0.8, 0.8)
  c.stroke()
}
function flight(c: C, W: number, H: number, a: XY, b: XY, arc: number, t: number, r: number, fire = false) {
  const at = (k: number): XY => [(a[0] + (b[0] - a[0]) * k) * W, (a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * arc) * H]
  for (let i = 14; i > 0; i--) {
    const k = t - i * 0.016
    if (k < 0 || k > 1) continue
    const [x, y] = at(k)
    c.globalAlpha = (1 - i / 15) * (fire ? 0.8 : 0.45)
    c.fillStyle = fire ? (i > 8 ? '#ef4444' : i > 4 ? '#f97316' : YEL) : '#fff'
    c.beginPath()
    c.arc(x, y, r * (fire ? 1.7 - i * 0.07 : 1 - i * 0.05), 0, 7)
    c.fill()
  }
  c.globalAlpha = 1
  const [x, y] = at(clamp(t))
  ball(c, x, y, r)
}

function fireworks(c: C, W: number, H: number, t: number, seed: number, from: number, to: number, n: number) {
  c.save()
  for (let b = 0; b < n; b++) {
    const t0 = from + ((to - from) * b) / n
    const a = t - t0
    if (a < -0.35 || a > 1.5) continue
    const x = W * (0.12 + 0.76 * draw(seed, b * 3))
    const y = H * (0.07 + 0.27 * draw(seed, b * 3 + 1))
    const col = ['#ff9d1c', '#ff4d4d', '#ffffff', '#ffe04a', '#ff5fb0', '#8b5cf6'][Math.floor(draw(seed, b * 3 + 2) * 6)]
    if (a < 0) {
      // the rocket on its way up
      c.strokeStyle = '#ff7a1a'
      c.lineWidth = 2.5
      const k = (a + 0.35) / 0.35
      c.beginPath()
      c.moveTo(x, H * 0.42 + (y - H * 0.42) * k)
      c.lineTo(x, H * 0.42 + (y - H * 0.42) * Math.max(0, k - 0.25))
      c.stroke()
      continue
    }
    const R = W * (0.24 + 0.16 * draw(seed, b + 500)) * ease(a / 0.9)
    c.globalAlpha = clamp(1.35 - a)
    c.strokeStyle = col
    c.fillStyle = col
    c.lineWidth = Math.max(2.6, W * 0.0085)
    for (let i = 0; i < 40; i++) {
      const an = (i / 40) * Math.PI * 2
      const q = i % 2 ? 1 : 0.62
      const px = x + Math.cos(an) * R * q
      const py = y + Math.sin(an) * R * q + a * a * H * 0.035
      c.beginPath()
      c.moveTo(x + Math.cos(an) * R * q * 0.72, y + Math.sin(an) * R * q * 0.72 + a * a * H * 0.02)
      c.lineTo(px, py)
      c.stroke()
      c.beginPath()
      c.arc(px, py, Math.max(3, W * 0.0095), 0, 7)
      c.fill()
    }
  }
  c.restore()
}
function confetti(c: C, W: number, H: number, t: number, seed: number) {
  if (t < 0) return
  const wide = W + 2 * OX
  for (let i = 0; i < 110; i++) {
    const v = 0.22 + 0.3 * draw(seed + 5, i)
    const y = -0.15 - draw(seed + 6, i) * 0.7 + t * v
    if (y < -0.05 || y > 1.05) continue
    c.save()
    c.translate((draw(seed + 7, i) + Math.sin(t * 2 + i) * 0.03) * wide - OX, y * H)
    c.rotate(t * 4 + i)
    c.scale(1, Math.cos(t * 7 + i))
    c.fillStyle = [YEL, '#fff', '#3b82f6', '#ef4444', '#22c55e'][i % 5]
    c.fillRect(-5, -3, 10, 6)
    c.restore()
  }
}
function rays(c: C, W: number, H: number, x: number, y: number, t: number, a: number) {
  c.save()
  c.globalAlpha = a
  c.translate(x, y)
  c.rotate(t * 0.5)
  c.fillStyle = '#fff6b0'
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6)
    c.beginPath()
    c.moveTo(0, 0)
    const far = H + OX * 2
    c.lineTo(far, -far * 0.07)
    c.lineTo(far, far * 0.07)
    c.fill()
  }
  c.restore()
}
/** Two broadcast panels sweep in */
function wipe(c: C, stage: number, H: number, t: number, fill: string) {
  const W = stage + 2 * OX
  c.save()
  c.translate(-OX, 0)
  const k = ease(t / 0.35)
  const s = H * 0.14
  for (const [col, lag] of [[YEL, 0], ['#fff', 0.05], [fill, 0.1]] as [string, number][]) {
    const x = -W * 0.6 + (W * 2.1 + s) * clamp(k - lag) - 0
    c.fillStyle = col
    c.beginPath()
    c.moveTo(-W, -9)
    c.lineTo(x + s, -9)
    c.lineTo(x - s, H + 9)
    c.lineTo(-W, H + 9)
    c.fill()
    if (col !== fill) continue
    // the last panel is a painted wood wall
    c.save()
    c.clip()
    for (let y = -10, i = 0; y < H + 10; y += H * 0.075, i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)'
      c.fillRect(-W, y, W * 3, H * 0.075)
      c.fillStyle = 'rgba(0,0,0,.28)'
      c.fillRect(-W, y, W * 3, 2)
      for (const nx of [0.05, 0.52, 0.97]) { c.beginPath(); c.arc(W * nx, y + H * 0.02, 2.6, 0, 7); c.fill() }
    }
    c.restore()
  }
  c.restore()
}

/** Draw the play at t seconds */
export function drawPlay(c: C, full: number, H: number, p: Play, t: number) {
  const len = playLen(p)
  const W = Math.min(full, H * 0.6)
  OX = (full - W) / 2
  c.save()
  c.clearRect(0, 0, full, H)
  c.translate(OX, 0)
  if (t >= len && (p.final || p.next)) {
    const u = t - len
    if (u < 0.3) scene(c, W, H, p, len - 0.01)
    wipe(c, W, H, u, p.final ? '#2f8fdc' : BLUE)
    if (p.final) {
      rays(c, W, H, W / 2, H * 0.4, u, 0.3 * ease(u - 0.2))
      fireworks(c, W, H, u, p.seed + 3, 0.5, FINAL, 11)
      confetti(c, W, H, u, p.seed)
      if (u > 0.3) text(c, p.final.big, W / 2, H * 0.4, W * 0.19, W * 0.88, YEL, '#b3261e', -0.04, back((u - 0.3) / 0.4), u)
      if (u > 0.6) text(c, p.final.sub, W / 2, H * 0.51, W * 0.13, W * 0.8, '#fff', '#12306f', -0.04, back((u - 0.6) / 0.35))
    } else if (p.next) {
      const s = back((u - 0.25) / 0.35)
      if (u > 0.25) {
        text(c, p.next.top, W / 2, H * 0.38, W * 0.08, W * 0.8, YEL, '#0b1c4d', -0.04, s)
        text(c, p.next.big, W / 2, H * 0.47, W * 0.17, W * 0.88, '#fff', '#0b1c4d', -0.04, s, u)
      }
    }
  } else scene(c, W, H, p, t)
  c.restore()
}

function scene(c: C, W: number, H: number, p: Play, t: number) {
  const hr = p.kind === 'HR'
  const HIT = 0.18
  // camera: a jolt at contact, a big one when it's gone
  const jolt = (at: number, amp: number) => (t > at ? amp * Math.exp(-(t - at) * 5) : 0)
  const sh = jolt(HIT, hr ? 14 : 5) + (hr ? jolt(1.25, 20) : 0)
  c.save()
  c.translate(Math.sin(t * 71) * sh, Math.cos(t * 83) * sh)
  park(c, W, H, t, hr && t > 1.2)
  if (hr && t > 1.2) rays(c, W, H, W / 2, H * 0.2, t, 0.34)

  const run = p.kind === 'OUT' ? 0.62 : hr ? 3.7 : 1.15
  const k = clamp((t - HIT) / run)
  const mv = hr ? k : ease(k) * 0.35 + k * 0.65
  for (const i of [1, 2, 3]) {
    const there = p.moves.some(([, to]) => to === i)
    base(c, W, H, i, there && k >= 1 ? 1 : p.kind === 'OUT' && p.moves.some(([a, b]) => a === i && a === b) ? 1 : 0)
  }
  base(c, W, H, 0, p.runs && k > 0.7 ? 0.8 : 0)

  // fielders
  const d = p.dir || 0.01
  const ground = p.kind === 'OUT' && p.seed % 2 === 0
  const spot: XY = p.kind === 'OUT' ? (ground ? [0.3, 0.575] : [0.5 + d * 0.3, 0.505]) : p.kind === '1B' ? [0.5 + d * 0.27, 0.485] : [0.5 + d * 0.4, 0.482]
  const them = p.color === '#1746b8' ? '#c81e1e' : '#1746b8'
  ;([[0.3, 0.575], [0.7, 0.575], [0.86, 0.612], [0.14, 0.612], [0.5, 0.664]] as XY[]).forEach(([x, y], i) => {
    if (!(ground && x === 0.3)) man(c, x * W, y * H, size(H, y) * 0.92, them, 0, x > 0.5 ? -1 : 1, false, i + 2)
  })
  if (!hr) {
    const chase = p.kind === 'OUT' ? 1 : clamp((t - 0.5) / 0.9)
    man(c, W * (spot[0] - d * 0.13 * (1 - chase)), H * spot[1], size(H, spot[1]) * 1.05, them, chase < 1 ? t * 18 : 0, d, p.kind === 'OUT' && !ground, 7)
  }

  // runners, back to front
  const men = p.moves
    .map(([a, b]) => ({ a, b, kid: (p.seed + a * 3) % 12, xy: a === b ? BASES[a] : along(a, b, mv) }))
    .filter((m) => !(m.b === 4 && k >= 1))
    .sort((x, y) => x.xy[1] - y.xy[1])
  for (const m of men) {
    const next = m.a === m.b ? m.xy : along(m.a, m.b, mv + 0.02)
    man(c, m.xy[0] * W, m.xy[1] * H, size(H, m.xy[1]) * 1.25, p.color, m.a !== m.b && t > HIT && k < 1 ? t * 21 : 0, next[0] - m.xy[0] || 1, false, m.kid)
  }
  if (p.kind === 'OUT') {
    const r = along(0, 1, k * 0.78)
    man(c, r[0] * W, r[1] * H, size(H, r[1]) * 1.25, p.color, t > HIT && k < 1 ? t * 21 : 0, 1, false, p.seed % 12)
  }

  // both teams, up on their feet beside the lines
  ;([[0.05, 0.745, p.color], [0.15, 0.79, p.color], [0.055, 0.84, p.color], [0.95, 0.745, them], [0.85, 0.79, them], [0.945, 0.84, them]] as [number, number, string][]).forEach(([x, y, col], i) => {
    const glad = p.kind === 'OUT' ? col === them : col === p.color
    const up = glad && t > (hr ? 1.2 : 0.6)
    man(c, x * W, y * H - (up ? Math.abs(Math.sin(t * 8 + i)) * H * 0.014 : 0), size(H, y) * 0.92, col, 0, x < 0.5 ? 1 : -1, false, i * 5 + 1, up)
  })
  if (hr && t > 1.7) dog(c, W * (-0.25 + (t - 1.7) * 0.62), H * 0.5, W * 0.13, t)

  man(c, W * 0.5, H * 0.866, size(H, 0.83) * 0.74, them, 0, 1, p.kind === 'OUT' && t > 0.8, 9)
  // the swing: the bat whips through, then gets dropped at the plate
  {
    const q = clamp((t - HIT + 0.1) / 0.16)
    const s = size(H, 0.8) * 1.2
    c.save()
    c.translate(W * 0.5 + s * 0.22, H * 0.8 - s * 0.45 + (t > HIT + 0.12 ? Math.min(s * 0.4, (t - HIT - 0.12) * s * 3) : 0))
    c.rotate(t > HIT + 0.12 ? 1.45 : -0.75 - q * 2.6)
    c.lineCap = 'round'
    for (const [w, col] of [[0.17, INK], [0.1, '#e8b765']] as [number, string][]) {
      c.strokeStyle = col
      c.lineWidth = s * w
      c.beginPath()
      c.moveTo(0, -s * 0.24)
      c.lineTo(0, -s * 0.6)
      c.stroke()
      c.lineWidth = s * w * 0.6
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(0, -s * 0.3)
      c.stroke()
    }
    c.restore()
  }

  // the ball
  const R = W * 0.02
  if (t < HIT) flight(c, W, H, [0.5, 0.64], [0.5, 0.755], 0.004, t / HIT, R)
  else if (hr) {
    if (t < 1.5) flight(c, W, H, [0.5, 0.755], [0.5 + d * 0.4, 0.2], 0.2, (t - HIT) / 1.15, R * (1.6 - 0.6 * clamp((t - HIT) / 1.15)), true)
  } else if (p.kind === 'OUT') {
    if (ground) {
      if (t < 0.55) flight(c, W, H, [0.5, 0.755], spot, 0.004, (t - HIT) / 0.37, R * 0.8)
      else flight(c, W, H, [spot[0], spot[1] - 0.03], [0.86, 0.6], 0.012, (t - 0.55) / 0.25, R * 0.8)
    } else flight(c, W, H, [0.5, 0.755], [spot[0] + Math.sign(d) * 0.028, spot[1] - 0.044], 0.2, (t - HIT) / 0.62, R)
  } else flight(c, W, H, [0.5, 0.755], [spot[0], spot[1] - 0.006], p.kind === '1B' ? 0.03 : 0.09, (t - HIT) / (p.kind === '1B' ? 0.6 : 0.8), R * 0.9)
  // crack of the bat
  if (t > HIT && t < HIT + 0.3) {
    const q = (t - HIT) / 0.3
    c.strokeStyle = hr ? YEL : '#fff'
    c.globalAlpha = 1 - q
    c.lineWidth = 6 * (1 - q) + 1
    for (let i = 0; i < 10; i++) {
      const an = (i / 10) * Math.PI * 2
      c.beginPath()
      c.moveTo(W * 0.5 + Math.cos(an) * W * 0.05 * (1 + q * 2), H * 0.755 + Math.sin(an) * W * 0.05 * (1 + q * 2))
      c.lineTo(W * 0.5 + Math.cos(an) * W * 0.05 * (1 + q * (hr ? 6 : 4)), H * 0.755 + Math.sin(an) * W * 0.05 * (1 + q * (hr ? 6 : 4)))
      c.stroke()
    }
    c.globalAlpha = 1
  }

  // the call
  if (hr) {
    fireworks(c, W, H, t, p.seed, 1.25, 4.7, 17)
    confetti(c, W, H, t - 1.2, p.seed)
    // one flash, never a strobe
    if (t > 1.2 && t < 1.65) {
      c.fillStyle = `rgba(255,255,255,${0.85 * (1 - (t - 1.2) / 0.45)})`
      c.fillRect(-40 - OX, -40, W + 80 + 2 * OX, H + 80)
    }
    if (t > 1.25) {
      const [a, b] = p.runs === 4 ? ['GRAND', 'SLAM!'] : ['HOME', 'RUN!']
      const pulse = 1 + 0.05 * Math.sin(t * 9)
      const big = (u: number) => (u < 0.22 ? 3 - 2 * ease(u / 0.22) : 1) * pulse
      text(c, a, W / 2, H * 0.135, W * 0.27, W * 0.9, YEL, '#c81e1e', -0.06, big(t - 1.25), t)
      if (t > 1.42) text(c, b, W / 2, H * 0.25, W * 0.27, W * 0.9, '#fff', '#c81e1e', -0.06, big(t - 1.42), t)
      if (t > 1.9) text(c, p.walkoff ? 'WALK-OFF WINNER' : p.runs === 1 ? '1 RUN' : `${p.runs} RUNS`, W / 2, H * 0.34, W * 0.1, W * 0.8, YEL, '#12306f', -0.06, back((t - 1.9) / 0.3))
    }
  } else {
    const at = p.kind === 'OUT' ? 0.8 : 0.5
    if (t > at) {
      const u = t - at
      const s = u < 0.18 ? 2.4 - 1.4 * ease(u / 0.18) : 1
      if (p.runs && u > 0.3) fireworks(c, W, H, u, p.seed, 0.5, 1.2, 2)
      text(c, p.kind === 'OUT' ? 'OUT!' : p.kind === '1B' ? 'SINGLE!' : 'DOUBLE!', W / 2, H * 0.17, W * 0.24, W * 0.88, p.kind === 'OUT' ? '#ff6a5c' : p.kind === '2B' ? YEL : '#fff', p.kind === 'OUT' ? '#6b1414' : '#12306f', -0.05, s, t)
      const sub = p.walkoff ? 'WALK-OFF WINNER' : p.kind === 'OUT' ? `${p.outs} ${p.outs === 1 ? 'OUT' : 'OUTS'}` : p.runs ? `${p.runs} ${p.runs === 1 ? 'RUN SCORES' : 'RUNS SCORE'}` : ''
      if (sub && u > 0.3) text(c, sub, W / 2, H * 0.275, W * 0.095, W * 0.8, p.kind === 'OUT' ? '#fff' : YEL, '#12306f', -0.05, back((u - 0.3) / 0.25))
    }
  }
  c.restore()
}
