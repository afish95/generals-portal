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
/** The camera: high behind home, so the whole outfield and the stands show. A = stage width / height, set for each screen. */
const HOME_Y = 0.795
const ZOOM = 1.13
const TILT = 0.218
const RISE = 0.2455
const SPREAD = 0.3009
let A = 0.462
let BASES: XY[] = []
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
/** Feet from home (x toward first-base side, y toward center) to the stage, in real perspective */
const U = 63.64
const spotOf = (X: number, Y: number): XY => {
  const d = 1 + (TILT * Y) / U
  return [0.5 + (ZOOM * SPREAD * X) / U / d, HOME_Y - (A * ZOOM * RISE * Y) / U / d]
}
/** How big one foot looks out there, as a share of the stage width */
const footAt = (Y: number) => (ZOOM * SPREAD) / U / (1 + (TILT * Y) / U)
const rad = Math.PI / 180
/** The fence line, left to right: 234 ft down the lines, 305 to center, then back along the sides */
const FAR = 305
const reach = (deg: number) => FAR - 71 * Math.abs(deg / 45) ** 1.6
const arcAt = (deg: number, more = 0): XY => [Math.sin(deg * rad) * (reach(deg) + more), Math.cos(deg * rad) * (reach(deg) + more)]
const FENCE: XY[] = [[-215, -30], [-222, 70], [-205, 130], ...Array.from({ length: 31 }, (_, i) => arcAt(-45 + i * 3)), [205, 130], [222, 70], [215, -30]]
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

// ---------- Grandstands ----------
/** One bench: two ends in feet, and how high it sits */
type Row = { a: XY; b: XY; up: number; bend?: number }
const OUTER: Row[] = []
for (let i = 4; i >= 0; i--) for (const s of [-1, 1]) OUTER.push({ a: [s * 11, i], b: [s * 43, i], up: 11 + i * 7, bend: 14 + i * 9 })
/** Down each line, from behind the plate out past the bag */
const SIDES: Row[] = []
for (let i = 4; i >= 0; i--)
  for (const s of [-1, 1]) {
    const off = 56 + i * 9
    const at = (along: number): XY => [(s * (along + off)) / Math.SQRT2, (along - off) / Math.SQRT2]
    SIDES.push({ a: at(2), b: at(128), up: 3 + i * 6 })
  }
/** A point along a bench, on the stage in px, and what a foot is worth there */
const benchAt = (r: Row, f: number, W: number, H: number): [number, number, number] => {
  const [X, Y] = r.bend != null ? arcAt(r.a[0] + (r.b[0] - r.a[0]) * f, r.bend) : [r.a[0] + (r.b[0] - r.a[0]) * f, r.a[1] + (r.b[1] - r.a[1]) * f]
  const [x, y] = spotOf(X, Y)
  const ft = footAt(Y) * W
  return [x * W, y * H - r.up * ft, ft]
}
function stands(c: C, W: number, H: number, rows: Row[]) {
  c.lineJoin = 'round'
  for (const r of rows) {
    const pts = Array.from({ length: 13 }, (_, i) => benchAt(r, i / 12, W, H))
    // the riser under the bench, then the bench
    const band = (from: number, to: number, fill: string, line = 0) => {
      c.beginPath()
      pts.forEach(([x, y, ft], i) => (i ? c.lineTo(x, y + from * ft) : c.moveTo(x, y + from * ft)))
      ;[...pts].reverse().forEach(([x, y, ft]) => c.lineTo(x, y + to * ft))
      c.closePath()
      c.fillStyle = fill
      c.fill()
      if (line) { c.lineWidth = line; c.strokeStyle = 'rgba(30,41,75,.55)'; c.stroke() }
    }
    band(1.5, r.up > 8 && r.bend == null ? 9 : 8, '#6f7f9c')
    band(-0.4, 1.9, '#e7ecf4', Math.max(0.6, W * 0.0016))
    for (const i of [0, 4, 8, 12]) { const [x, y, ft] = pts[i]; c.fillStyle = '#4c5b7a'; c.fillRect(x - ft * 0.4, y + 1.9 * ft, ft * 0.8, 6 * ft) }
  }
}
const SHIRT = ['#1746b8', '#ffd447', '#ffffff', '#c81e1e', '#3aa655', '#7ea6f0', '#f08a3c']
/** Fans on the benches. They shift around, and everybody jumps when it's gone. */
function fans(c: C, W: number, H: number, rows: Row[], t: number, wild: boolean) {
  rows.forEach((r, n) => {
    const seats = r.bend != null ? 10 : 11
    for (let i = 0; i < seats; i++) {
      const id = n * 31 + i + (r.bend != null ? 0 : 900)
      if (draw(61, id) < 0.16) continue
      const [x, y, ft] = benchAt(r, (i + 0.5 + 0.3 * (draw(62, id) - 0.5)) / seats, W, H)
      if (x < -OX - 20 || x > W + OX + 20) continue
      const s = ft * 8.6
      const hop = Math.abs(Math.sin(t * (wild ? 9 : 2.2) + id * 1.7)) * s * (wild ? 0.42 : 0.05)
      const yy = y - hop
      const skin = SKIN[Math.floor(draw(63, id) * 6)]
      c.fillStyle = '#33466e'
      c.fillRect(x - s * 0.17, yy - s * 0.12, s * 0.34, s * 0.36)
      c.fillStyle = SHIRT[Math.floor(draw(64, id) * 7)]
      c.fillRect(x - s * 0.21, yy - s * 0.52, s * 0.42, s * 0.44)
      if (wild) { c.strokeStyle = skin; c.lineWidth = s * 0.1; c.beginPath(); c.moveTo(x - s * 0.2, yy - s * 0.45); c.lineTo(x - s * 0.34, yy - s * 0.95); c.moveTo(x + s * 0.2, yy - s * 0.45); c.lineTo(x + s * 0.34, yy - s * 0.95); c.stroke() }
      c.fillStyle = skin
      c.beginPath()
      c.arc(x, yy - s * 0.68, s * 0.19, 0, 7)
      c.fill()
      c.fillStyle = id % 3 ? HAIR[id % 6] : SHIRT[id % 7]
      c.beginPath()
      c.arc(x, yy - s * 0.72, s * 0.2, Math.PI, 0)
      c.fill()
    }
  })
}
/** A dugout by each line, under a striped team awning */
function dugouts(c: C, W: number, H: number) {
  for (const s of [-1, 1]) {
    const col = s < 0 ? '#1746b8' : '#c81e1e'
    const at = (along: number, off: number, up: number): XY => { const X = (s * (along + off)) / Math.SQRT2; const Y = (along - off) / Math.SQRT2; const [x, y] = spotOf(X, Y); return [x * W, y * H - up * footAt(Y) * W] }
    const quad = (pts: XY[], fill: string) => { c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.closePath(); c.fillStyle = fill; c.fill() }
    const [n, f, near, back] = [34, 84, 24, 40]
    c.lineJoin = 'round'
    c.lineWidth = W * 0.004
    c.strokeStyle = INK
    // the open front and the end wall
    quad([at(n, near, 0), at(f, near, 0), at(f, near, 9), at(n, near, 9)], '#33302e')
    c.stroke()
    quad([at(n, near, 0), at(n, back, 0), at(n, back, 11), at(n, near, 9)], '#dfe5ee')
    c.stroke()
    for (let i = 0; i < 8; i++) { const a = n + ((f - n) * i) / 8; const b = n + ((f - n) * (i + 1)) / 8; quad([at(a, near - 3, 9), at(b, near - 3, 9), at(b, back, 12), at(a, back, 12)], i % 2 ? '#fff' : col) }
    quad([at(n, near - 3, 9), at(f, near - 3, 9), at(f, back, 12), at(n, back, 12)], 'rgba(0,0,0,0)')
    c.stroke()
  }
}

function skyline(c: C, W: number, H: number) {
  const L = -OX / W - 0.05
  const R = 1 + OX / W + 0.05
  // the street sits just over the stands
  const B = spotOf(0, FAR)[1] - 0.052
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
  for (let x = L; x <= R; x += 0.03) c.lineTo(W * x, H * (B - 0.03 + 0.012 * Math.sin(x * 7) + 0.006 * Math.sin(x * 17)))
  c.lineTo(W * R, H * 0.5)
  c.fill()
  for (let i = 0, x = L; x < R; i++, x += 0.2) {
    house(c, W * (x + 0.03), H * B, W * 0.165, i + 1)
    tree(c, W * (x + 0.125), H * (B + 0.004), W * (0.165 + 0.045 * draw(8, i)), i)
  }
  // yards behind the stands, then the bushes
  c.fillStyle = '#5fb14c'
  c.fillRect(W * L, H * B, W * (R - L), H)
  for (let x = L, i = 0; x < R; x += 0.06, i++) blob(c, [[W * x, H * (B + 0.004), W * 0.026], [W * (x + 0.03), H * (B + 0.006), W * 0.022]], i % 2 ? '#3c943c' : '#4aa646', 1.2)
  stands(c, W, H, OUTER)
  // the scoreboard in center
  const [x, y] = spotOf(0, FAR + 6)
  const w = W * 0.25
  const h = W * 0.1
  const top = y * H - W * 0.155
  c.lineWidth = W * 0.007
  c.strokeStyle = INK
  c.fillStyle = '#6b4a2c'
  for (const q of [-0.36, 0.36]) c.fillRect(x * W + w * q - W * 0.008, top + h, W * 0.016, W * 0.09)
  c.fillStyle = '#1746b8'
  c.fillRect(x * W - w / 2, top, w, h)
  c.strokeRect(x * W - w / 2, top, w, h)
  c.fillStyle = '#0b1c4d'
  c.fillRect(x * W - w * 0.45, top + h * 0.47, w * 0.9, h * 0.42)
  c.fillStyle = YEL
  c.font = `900 ${h * 0.33}px 'Arial Rounded MT Bold', system-ui, Arial, sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('GENERALS', x * W, top + h * 0.25, w * 0.9)
  for (let i = 0; i < 7; i++) c.fillRect(x * W - w * 0.4 + i * w * 0.118, top + h * 0.6, w * 0.075, h * 0.17)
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
  c.fillRect(-OX - 40, 0, W + 2 * OX + 80, H * 1.2)
  c.fillStyle = '#4db13f'
  for (let i = -11; i < 11; i += 2) { path([[i * 26, -78], [(i + 1) * 26, -78], [(i + 1) * 26, 330], [i * 26, 330]]); c.fill() }
  c.fillStyle = 'rgba(255,255,170,.13)'
  for (let i = -4; i < 11; i += 2) { path([[-300, Math.max(-78, i * 32)], [300, Math.max(-78, i * 32)], [300, (i + 1) * 32], [-300, (i + 1) * 32]]); c.fill() }
  // tufts and dandelions
  for (let i = 0; i < 190; i++) {
    const X = (draw(21, i) - 0.5) * 420
    const Y = -60 + draw(22, i) * 350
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
    c.lineTo(...P(s * 165, 165))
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
    kept = { key, back: make((g) => skyline(g, W, H)), front: make((g) => { diamond(g, W, H); fence(g, W, H); stands(g, W, H, SIDES); dugouts(g, W, H) }) }
  }
  return kept
}
/** room for the camera to shake */
const PAD = 26

const SKIN = ['#f6c9a0', '#8d5a34', '#e3a875', '#5f3b22', '#fbdcbc', '#b97b4b']
const HAIR = ['#5a2f14', '#1d1512', '#e8b44a', '#2a1a10', '#c2552a', '#3a2315']

function park(c: C, W: number, H: number, t: number, wild: boolean) {
  const { back, front } = layers(c, W, H)
  const at: [number, number, number, number] = [-OX - PAD, -PAD, W + 2 * OX + 2 * PAD, H + 2 * PAD]
  // the street only shows above the fence, and the field only below it
  const cut = (y: number) => Math.max(0, Math.min(1, (y * H + PAD) / (H + 2 * PAD)))
  const part = (img: HTMLCanvasElement, from: number, to: number) => c.drawImage(img, 0, img.height * from, img.width, img.height * (to - from), at[0], at[1] + at[3] * from, at[2], at[3] * (to - from))
  const wide = OX / W > 0.05
  part(back, 0, wide ? 1 : cut(spotOf(...arcAt(45))[1] + 0.05))
  fans(c, W, H, OUTER, t, wild)
  part(front, wide ? 0 : cut(spotOf(0, FAR)[1] - 0.05), 1)
  fans(c, W, H, SIDES, t, wild)
}

function base(c: C, W: number, H: number, i: number, lit: number) {
  const [x, y] = BASES[i]
  const r = W * (0.026 + 0.016 * lit)
  c.save()
  c.translate(x * W, y * H)
  c.scale(1, 0.55)
  c.rotate(Math.PI / 4)
  if (lit) {
    c.shadowColor = YEL
    c.shadowBlur = 20 * lit
  }
  c.fillStyle = lit ? YEL : '#fff'
  c.fillRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4)
  c.shadowBlur = 0
  c.lineWidth = r * 0.16
  c.strokeStyle = INK
  c.strokeRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4)
  c.restore()
}

/** A little ballplayer. run = 0 standing */
function man(c: C, x: number, y: number, s: number, color: string, run: number, face: number, glove = false) {
  c.save()
  c.translate(x, y)
  c.fillStyle = 'rgba(0,0,0,.3)'
  c.beginPath()
  c.ellipse(0, 0, s * 0.32, s * 0.09, 0, 0, 7)
  c.fill()
  c.scale(face < 0 ? -1 : 1, 1)
  const st = Math.sin(run) * (run ? 1 : 0)
  c.lineCap = 'round'
  c.lineWidth = s * 0.15
  c.strokeStyle = '#f1f5f9'
  for (const k of [1, -1]) {
    c.beginPath()
    c.moveTo(0, -s * 0.42)
    c.lineTo(run ? st * k * s * 0.17 : k * s * 0.08, -s * 0.22)
    c.lineTo(run ? st * k * s * 0.32 - s * 0.05 : k * s * 0.12, -s * 0.02)
    c.stroke()
  }
  c.strokeStyle = color
  c.lineWidth = s * 0.28
  c.beginPath()
  c.moveTo(0, -s * 0.5)
  c.lineTo(run ? s * 0.06 : 0, -s * 0.72)
  c.stroke()
  c.lineWidth = s * 0.11
  c.beginPath()
  c.moveTo(s * 0.04, -s * 0.72)
  c.lineTo(run ? -st * s * 0.28 : s * 0.26, glove ? -s * 0.98 : -s * 0.5)
  c.stroke()
  if (glove) {
    c.fillStyle = '#8b4a1f'
    c.beginPath()
    c.arc(s * 0.27, -s * 1.02, s * 0.12, 0, 7)
    c.fill()
  }
  c.fillStyle = '#e8b48c'
  c.beginPath()
  c.arc(s * 0.05, -s * 0.94, s * 0.15, 0, 7)
  c.fill()
  c.fillStyle = color
  c.beginPath()
  c.arc(s * 0.05, -s * 0.97, s * 0.175, Math.PI, 0)
  c.fill()
  c.fillRect(s * 0.05, -s * 1.0, s * 0.28, s * 0.05)
  c.restore()
}
/** How tall a player stands at this height on the screen: smaller the deeper he is */
const size = (H: number, y: number) => { const up = (HOME_Y - y) / A / ZOOM; const v = up / (RISE - TILT * up); return (H * A * 0.112) / (1 + TILT * v) }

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
  A = W / H
  BASES = [spotOf(0, 0), spotOf(U, U), spotOf(0, 2 * U), spotOf(-U, U), spotOf(0, 0)]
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
  const at = (X: number, Y: number) => spotOf(X, Y)
  const SHORT: XY = [-34, 116]
  const spot: XY = p.kind === 'OUT' ? (ground ? at(...SHORT) : at(d * 105, 212)) : p.kind === '1B' ? at(d * 90, 218) : at(d * 150, 222)
  const grey = '#64748b'
  // everybody in his spot; the one nearest the ball goes and gets it
  const who = hr ? -1 : ground ? 1 : d < -0.33 ? 5 : d > 0.33 ? 7 : 6
  ;([[0, 60.5], SHORT, [34, 116], [74, 84], [-74, 84], [-118, 192], [0, 232], [118, 192]] as XY[]).forEach((f, i) => {
    if (i === who) return
    const [x, y] = at(...f)
    man(c, x * W, y * H, size(H, y) * 0.92, grey, 0, x > 0.5 ? -1 : 1)
  })
  if (!hr) {
    const chase = p.kind === 'OUT' ? 1 : clamp((t - 0.5) / 0.9)
man(c, W * (spot[0] - d * 0.09 * (1 - chase)), H * spot[1], size(H, spot[1]), grey, chase < 1 ? t * 18 : 0, d, p.kind === 'OUT' && !ground)
  }

  // runners, back to front
  const men = p.moves
    .map(([a, b]) => ({ a, b, xy: a === b ? BASES[a] : along(a, b, mv) }))
    .filter((m) => !(m.b === 4 && k >= 1))
    .sort((x, y) => x.xy[1] - y.xy[1])
  for (const m of men) {
    const next = m.a === m.b ? m.xy : along(m.a, m.b, mv + 0.02)
    man(c, m.xy[0] * W, m.xy[1] * H, size(H, m.xy[1]) * 1.25, p.color, m.a !== m.b && t > HIT && k < 1 ? t * 21 : 0, next[0] - m.xy[0] || 1)
  }
  if (p.kind === 'OUT') {
    const r = along(0, 1, k * 0.78)
    man(c, r[0] * W, r[1] * H, size(H, r[1]) * 1.25, p.color, t > HIT && k < 1 ? t * 21 : 0, 1)
  }

  // the ball
  const R = W * 0.017
  const hand: XY = [0.5, spotOf(0, 58)[1] - 0.022]
  const bat: XY = [0.5, HOME_Y - 0.032]
  if (t < HIT) flight(c, W, H, hand, bat, 0.004, t / HIT, R)
  else if (hr) {
    if (t < 1.5) flight(c, W, H, bat, [0.5 + d * 0.4, 0.2], 0.2, (t - HIT) / 1.15, R * (1.6 - 0.6 * clamp((t - HIT) / 1.15)), true)
  } else if (p.kind === 'OUT') {
    if (ground) {
      if (t < 0.55) flight(c, W, H, bat, spot, 0.004, (t - HIT) / 0.37, R * 0.8)
      else flight(c, W, H, [spot[0], spot[1] - 0.02], [spotOf(66, 72)[0], spotOf(66, 72)[1] - 0.02], 0.01, (t - 0.55) / 0.25, R * 0.8)
    } else flight(c, W, H, bat, [spot[0] + Math.sign(d) * 0.018, spot[1] - 0.03], 0.2, (t - HIT) / 0.62, R)
  } else flight(c, W, H, bat, [spot[0], spot[1] - 0.006], p.kind === '1B' ? 0.03 : 0.09, (t - HIT) / (p.kind === '1B' ? 0.6 : 0.8), R * 0.9)
  // crack of the bat
  if (t > HIT && t < HIT + 0.3) {
    const q = (t - HIT) / 0.3
    c.strokeStyle = hr ? YEL : '#fff'
    c.globalAlpha = 1 - q
    c.lineWidth = 6 * (1 - q) + 1
    for (let i = 0; i < 10; i++) {
      const an = (i / 10) * Math.PI * 2
      c.beginPath()
      c.moveTo(W * 0.5 + Math.cos(an) * W * 0.05 * (1 + q * 2), H * bat[1] + Math.sin(an) * W * 0.05 * (1 + q * 2))
      c.lineTo(W * 0.5 + Math.cos(an) * W * 0.05 * (1 + q * (hr ? 6 : 4)), H * bat[1] + Math.sin(an) * W * 0.05 * (1 + q * (hr ? 6 : 4)))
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
