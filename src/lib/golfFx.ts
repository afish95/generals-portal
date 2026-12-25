/**
 * Bullpen Golf's course, drawn in 3D as our own art. One unit is one inch of miss: the pin stands at 0,0, x runs right and y runs
 * long, so the green, the sand and the water are exactly where the score says they are. Any moment can be drawn on its own.
 */
import { draw } from './bullpenGames'
import { GREEN, SAND, SAND_HALF, WATER_HALF, holeAt, isAce, lieOf, toPar } from './golf'
import { brush, confetti, tint, type Brush, type Cam } from './keizerFx'

type C = CanvasRenderingContext2D
type V = [number, number, number]
type P = [number, number]
export type BallAt = { x: number; y: number; miss: number; color: string }
export type GolfShot = {
  /** 0 to 17 */
  hole: number
  /** seconds since the last ball in the list was hit */
  t: number
  balls?: BallAt[]
  /** they've all landed already */
  rest?: boolean
  strip?: boolean
  mid?: number
  /** seconds into a celebration */
  party?: number
}
export const FLY = 1.15
export const LAND = 0.15 + FLY
export const STOP = LAND + 0.55

const rad = Math.PI / 180
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const mix = (a: number, b: number, f: number) => a + (b - a) * f
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as V
const blend = (a: string, b: string, f: number) => { const [p, q] = [hex(a), hex(b)]; return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], f))).join()})` }

/** The round starts in the morning and ends at sunset */
const DAY = [
  { at: 0, sky: ['#5aa9ea', '#a9d8f7', '#fdeccb'], light: [1, 0.97, 0.9] },
  { at: 0.4, sky: ['#2f86dc', '#7fc1f3', '#d6eefc'], light: [1.04, 1.04, 1] },
  { at: 0.75, sky: ['#3b78c9', '#9cc3e8', '#ffe2ad'], light: [1.04, 0.97, 0.84] },
  { at: 1, sky: ['#3d4a9e', '#e08a7c', '#ffc46b'], light: [0.98, 0.78, 0.68] },
]
const dayAt = (f: number) => {
  const i = Math.max(1, DAY.findIndex((d) => d.at >= f))
  const [a, b] = [DAY[i - 1], DAY[i]]
  const k = (f - a.at) / (b.at - a.at)
  return { sky: a.sky.map((c, j) => blend(c, b.sky[j], k)), light: a.light.map((v, j) => mix(v, b.light[j], k)) as V }
}

/** A soft-edged shape around the pin */
const blob = (r: number, seed: number, wob: number, cx = 0, cy = 0, sy = 1): P[] =>
  Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * 2 * Math.PI
    const k = r * (1 + wob * (Math.sin(a * 2 + seed) * 0.6 + Math.sin(a * 3 + seed * 1.7) * 0.4))
    return [cx + Math.cos(a) * k, cy + Math.sin(a) * k * sy]
  })
/** A slice of a ring around the pin, rounded at the ends */
const arc = (mid: number, half: number, r0: number, r1: number, seed = 0): P[] => {
  const n = 16
  const at = (a: number, r: number): P => [Math.cos(a * rad) * r, Math.sin(a * rad) * r]
  const out: P[] = []
  for (let i = 0; i <= n; i++) { const f = i / n; const e = Math.sqrt(1 - (2 * f - 1) ** 4); out.push(at(mid - half + 2 * half * f, mix((r0 + r1) / 2, r1, e) + Math.sin(f * 9 + seed) * (r1 - r0) * 0.05)) }
  for (let i = n; i >= 0; i--) { const f = i / n; const e = Math.sqrt(1 - (2 * f - 1) ** 4); out.push(at(mid - half + 2 * half * f, mix((r0 + r1) / 2, r0, e))) }
  return out
}

type Tree = { x: number; y: number; h: number; pine: boolean; tone: number }
const kept = new Map<number, Tree[]>()
function treesFor(hole: number): Tree[] {
  const old = kept.get(hole)
  if (old) return old
  const h = holeAt(hole)
  const out: Tree[] = []
  for (let i = 0; i < 74; i++) {
    const a = -28 + (i / 73) * 236
    const r = 31 + draw(201 + hole, i) * 34 + (a > 30 && a < 150 ? 3 : 0)
    const [x, y] = [Math.cos(a * rad) * r * 1.25, Math.sin(a * rad) * r]
    const wet = h.water != null && lieOf(h, x, y) === 'Water' && Math.hypot(x, y) < 58
    // the clubhouse sits behind 18
    if (wet || (hole === 17 && Math.abs(x) < 25 && y > 20)) continue
    out.push({ x, y, h: 9 + 9 * draw(202 + hole, i), pine: draw(203 + hole, i) < 0.45, tone: draw(204, i) })
  }
  // deeper woods, back to the hills
  for (let i = 0; i < 90; i++) { const y = 62 + (i / 90) ** 1.5 * 190; const x = (draw(208 + hole, i) - 0.5) * (150 + y * 1.5); out.push({ x, y, h: 11 + 9 * draw(209, i), pine: draw(210, i) < 0.6, tone: 0.2 + 0.8 * draw(219, i) }) }
  for (const side of [-1, 1]) for (let i = 0; i < 7; i++) out.push({ x: side * (30 + draw(205 + hole, i + side * 9) * 16), y: -14 - i * 5.5, h: 9 + 7 * draw(206, i), pine: i % 2 === 0, tone: draw(207, i) })
  out.sort((a, b) => b.y - a.y)
  kept.set(hole, out)
  return out
}

function tree(b: Brush, c: C, t: Tree, col: (h: string) => string) {
  const p = b.spot(t.x, t.y, 0)
  if (!p) return
  const [x, y, s] = p
  const h = t.h * s
  c.fillStyle = 'rgba(8,40,20,.22)'
  c.beginPath()
  c.ellipse(x + h * 0.2, y, h * 0.36, h * 0.07, 0, 0, 7)
  c.fill()
  c.fillStyle = col('#6b4a2f')
  c.fillRect(x - h * 0.035, y - h * 0.3, h * 0.07, h * 0.3)
  if (t.pine) {
    for (let i = 0; i < 3; i++) {
      const [w, top, bot] = [h * (0.27 - i * 0.06), y - h * (0.55 + i * 0.225), y - h * (0.14 + i * 0.23)]
      for (const [k, tone] of [[1, '#1c6b3c'], [0.35, '#2c8a4e']] as const) {
        c.fillStyle = col(tone)
        c.beginPath()
        c.moveTo(x, top)
        c.lineTo(x + w * (k === 1 ? 1 : 0.2), bot)
        c.lineTo(x - w, bot)
        c.fill()
      }
    }
    return
  }
  const [d, l] = t.tone < 0.12 ? ['#d98a2b', '#f2ad45'] : t.tone < 0.5 ? ['#2a7a3a', '#48a052'] : ['#33873f', '#5cb35a']
  for (const [dx, dy, r, k] of [[-0.17, 0.5, 0.2, 0], [0.17, 0.48, 0.21, 0], [0, 0.68, 0.25, 0], [-0.08, 0.72, 0.16, 1], [-0.2, 0.56, 0.1, 1]] as const) {
    c.fillStyle = col(k ? l : d)
    c.beginPath()
    c.arc(x + dx * h, y - dy * h, r * h, 0, 7)
    c.fill()
  }
}

const GRAVITY_UP = 21
/** Where a ball is in the air: tee, up, down, then a short roll */
function flight(q: BallAt, t: number): { at: V; roll: boolean } {
  const from: V = [q.x * 0.1, -47, 1.5]
  const u = clamp((t - 0.15) / FLY)
  // it lands a little short of where it stops
  const land: P = [q.x * 0.93, q.y - 2.6]
  if (u < 1) return { at: [mix(from[0], land[0], u) + Math.sin(u * Math.PI) * (q.x > 0 ? -2.5 : 2.5), mix(from[1], land[1], u), mix(from[2], 0.4, u) + Math.sin(u * Math.PI) * GRAVITY_UP * (1 - u * 0.25)], roll: false }
  const k = clamp((t - LAND) / (STOP - LAND))
  const e = 1 - (1 - k) ** 2
  return { at: [mix(land[0], q.x, e), mix(land[1], q.y, e), 0.4 + Math.abs(Math.sin(k * Math.PI * 2)) * 1.6 * (1 - k)], roll: true }
}

function flag(b: Brush, c: C, t: number) {
  const base = b.spot(0, 0, 0)
  const top = b.spot(0, 0, 10.5)
  if (!base || !top) return
  const s = base[2]
  c.fillStyle = '#0b3a1f'
  c.beginPath()
  c.ellipse(base[0], base[1], s * 0.75, s * 0.28, 0, 0, 7)
  c.fill()
  c.strokeStyle = '#fff'
  c.lineWidth = Math.max(1.6, s * 0.3)
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(base[0], base[1])
  c.lineTo(top[0], top[1])
  c.stroke()
  const [w, h] = [s * 5.4, s * 3.3]
  c.beginPath()
  c.moveTo(top[0], top[1])
  for (let i = 1; i <= 8; i++) c.lineTo(top[0] + (w * i) / 8, top[1] + h * 0.5 * (i / 8) + Math.sin(t * 5 - i * 0.9) * s * 0.3 * (i / 8))
  c.lineTo(top[0], top[1] + h)
  c.closePath()
  c.fillStyle = '#ffd447'
  c.fill()
}

function clubhouse(b: Brush, c: C, col: (h: string) => string) {
  const wall = (x0: number, x1: number, z0: number, z1: number, y: number, color: string) => b.fill([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], col(color))
  wall(-21, 21, 0, 6.5, 40, '#f4efe2')
  b.fill([[-23, 40, 6.3], [23, 40, 6.3], [17, 40, 10.5], [-17, 40, 10.5]], col('#1746b8'))
  wall(-5, 5, 0, 9, 39, '#ffffff')
  b.fill([[-6.5, 39, 8.8], [6.5, 39, 8.8], [0, 39, 13.5]], col('#113694'))
  for (const x of [-18, -13.5, -9, 9, 13.5, 18]) wall(x - 1.3, x + 1.3, 1.8, 5, 39.8, '#ffdf8a')
  wall(-1.6, 1.6, 0, 5.4, 38.8, '#5b3b22')
}

/** Draw one moment */
export function drawGolf(c: C, W: number, H: number, s: GolfShot) {
  const h = holeAt(s.hole)
  const f = (s.hole % 18) / 17
  const day = dayAt(f)
  const col = tint(day.light)
  const wide = W / H
  // a strip looks lower and closer in, a tall screen sits back
  const cam: Cam = s.strip
    ? { at: [0, -58, 25], look: [0, 4, 0], k: 2.5 }
    : { at: [Math.sin(s.t * 0.25) * 4, -60, 30], look: [0, 3, 0], k: wide > 1.35 ? 1.5 : 1.28 }
  const b = brush(c, W, H, cam, s.mid ?? 0.5)
  const hz = b.horizon
  const sky = c.createLinearGradient(0, Math.min(0, hz - H * 0.5), 0, Math.max(6, hz))
  day.sky.forEach((k, i) => sky.addColorStop([0, 0.6, 1][i], k))
  c.fillStyle = sky
  c.fillRect(0, 0, W, H)
  const u = Math.min(W, H)
  // the sun crosses with the round
  const [sx, sy] = [W * mix(0.16, 0.8, f), hz - u * (0.05 + 0.34 * Math.sin(Math.PI * clamp(0.12 + f * 0.86)))]
  const glow = c.createRadialGradient(sx, sy, 0, sx, sy, u * 0.4)
  glow.addColorStop(0, 'rgba(255,244,200,.95)')
  glow.addColorStop(0.14, 'rgba(255,236,170,.55)')
  glow.addColorStop(1, 'rgba(255,230,160,0)')
  c.fillStyle = glow
  c.fillRect(0, 0, W, Math.max(0, hz + 2))
  c.fillStyle = f > 0.85 ? 'rgba(255,220,200,.6)' : 'rgba(255,255,255,.8)'
  for (let i = 0; i < 4; i++) {
    const x = ((draw(211 + s.hole, i) + (s.party == null && s.strip ? 0 : s.t * 0.006)) % 1.2) * W - W * 0.1
    const y = hz - u * (0.2 + 0.32 * draw(212 + s.hole, i))
    const r = u * (0.03 + 0.025 * draw(213, i))
    for (const [dx, k] of [[-1.3, 0.7], [0, 1], [1.2, 0.8], [2.2, 0.5]]) { c.beginPath(); c.ellipse(x + dx * r, y, r * 1.3 * k, r * 0.62 * k, 0, 0, 7); c.fill() }
  }
  for (const [k, w, tone] of [[0.075, 0.5, '#8fb3cf'], [0.045, 0.8, '#5f9a78']] as const) {
    c.fillStyle = col(tone)
    c.beginPath()
    c.moveTo(0, hz + 3)
    for (let i = 0; i <= 26; i++) c.lineTo((W * i) / 26, hz - u * k * (0.55 + 0.32 * Math.sin(i * w + s.hole) + 0.13 * Math.sin(i * w * 2.6)))
    c.lineTo(W, hz + 3)
    c.fill()
  }
  // the ground
  c.fillStyle = col('#3d8a3b')
  c.fillRect(0, hz, W, H - hz + 1)
  // fairway: bends in from a different side each hole, mowed in stripes
  const bend = (draw(214, s.hole) - 0.5) * 26
  const mid = (y: number) => bend * ((y + 12) / -40) ** 2
  const fair = (y: number, k: number): P => [mid(y) + k * (11.5 + (y + 12) * -0.06), y]
  const ys = Array.from({ length: 13 }, (_, i) => -58 + i * 3.7)
  b.ground([...ys.map((y) => fair(y, -1)), ...[...ys].reverse().map((y) => fair(y, 1))], col('#63b34b'))
  for (let i = 0; i < 12; i += 2) b.ground([fair(ys[i], -1), fair(ys[i], 1), fair(ys[i + 1], 1), fair(ys[i + 1], -1)], col('#71c155'))
  if (h.water != null) {
    const pond = arc(h.water, WATER_HALF, SAND + 0.6, 58, s.hole)
    b.ground(arc(h.water, WATER_HALF + 1.5, SAND - 0.2, 60, s.hole), col('#cdbb86'))
    if (b.path(pond.map(([x, y]) => [x, y, 0]))) {
      c.save()
      c.clip()
      const g = c.createLinearGradient(0, hz, 0, H)
      g.addColorStop(0, col('#8fd0ee'))
      g.addColorStop(1, col('#1e6fb8'))
      c.fillStyle = g
      c.fillRect(0, 0, W, H)
      c.strokeStyle = 'rgba(255,255,255,.4)'
      c.lineWidth = Math.max(1, u * 0.004)
      for (let i = 0; i < 16; i++) {
        const a = (h.water + (draw(215 + s.hole, i) - 0.5) * 90) * rad
        const r = 23 + draw(216, i) * 32
        const p = b.spot(Math.cos(a) * r, Math.sin(a) * r, 0)
        if (!p) continue
        const w = p[2] * (1.2 + Math.sin(s.t * 1.6 + i) * 0.5)
        c.beginPath()
        c.moveTo(p[0] - w, p[1])
        c.lineTo(p[0] + w, p[1])
        c.stroke()
      }
      c.restore()
    }
  }
  h.sand.forEach((a, i) => {
    b.ground(arc(a, SAND_HALF, GREEN + 1.2, SAND, i * 3), col('#c9b071'))
    b.ground(arc(a, SAND_HALF - 3, GREEN + 1.9, SAND - 0.6, i * 3), col('#f4e3b0'))
  })
  // fringe, green, then the birdie and eagle circles
  b.ground(blob(GREEN + 1.1, s.hole, 0.012), col('#4fa345'))
  b.ground(blob(GREEN, s.hole, 0), col('#8ddc6c'))
  c.save()
  if (b.path(blob(GREEN, s.hole, 0).map(([x, y]) => [x, y, 0]))) {
    c.clip()
    for (let i = -4; i < 4; i += 2) b.ground([[i * 3.2, -13], [i * 3.2 + 3.2, -13], [i * 3.2 + 3.2, 13], [i * 3.2, 13]], col('#9ae578'))
  }
  c.restore()
  for (const [r, a] of [[8, 0.5], [4, 0.85]] as const)
    if (b.path(blob(r, 0, 0).map(([x, y]) => [x, y, 0]))) {
      c.strokeStyle = `rgba(255,255,255,${a})`
      c.lineWidth = Math.max(1, u * 0.004)
      c.stroke()
    }
  const wood = treesFor(s.hole)
  for (const t of wood) if (t.y > 40) tree(b, c, t, col)
  if (s.hole === 17) clubhouse(b, c, col)
  for (const t of wood) if (t.y > -2 && t.y <= 40) tree(b, c, t, col)
  flag(b, c, s.t)
  for (const t of wood) if (t.y <= -2) tree(b, c, t, col)

  // the balls
  const balls = s.balls ?? []
  const near = Math.min(...balls.map((q) => q.miss))
  balls.forEach((q, i) => {
    const live = i === balls.length - 1 && !s.rest
    const t = live ? s.t : 99
    const { at, roll } = flight(q, t)
    const ace = isAce(h, toPar(q.miss, h.par))
    const lie = lieOf(h, q.x, q.y)
    const u0 = clamp((t - 0.15) / FLY)
    // the tracer, like on TV
    if (live && t > 0.15 && t < STOP + 0.9) {
      c.save()
      c.globalAlpha = clamp((STOP + 0.9 - t) / 0.6)
      c.strokeStyle = q.color
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.lineWidth = Math.max(2.4, u * 0.016)
      c.shadowColor = q.color
      c.shadowBlur = u * 0.03
      c.beginPath()
      for (let k = 0; k <= 24; k++) { const p = b.spot(...flight(q, 0.15 + (u0 * FLY * k) / 24 - 0.0001).at); if (p) c.lineTo(p[0], p[1]) }
      c.stroke()
      c.restore()
    }
    const wet = lie === 'Water' && t >= LAND
    const sunk = ace && t >= STOP - 0.12
    const land = b.spot(q.x, q.y, 0)
    if (live && land && t >= LAND && t < LAND + 1.1) {
      const k = (t - LAND) / 1.1
      if (wet || lie === 'Bunker') {
        c.fillStyle = wet ? 'rgba(235,250,255,.95)' : 'rgba(245,226,170,.95)'
        for (let j = 0; j < 14; j++) { const a = draw(221, j) * Math.PI; const v = land[2] * (5 + 5 * draw(222, j)); c.globalAlpha = 1 - k; c.beginPath(); c.arc(land[0] + Math.cos(a) * v * k, land[1] - Math.sin(a) * v * k * 1.7 + land[2] * 9 * k * k, land[2] * 0.42, 0, 7); c.fill() }
        c.globalAlpha = 1
      }
      if (wet) { c.strokeStyle = `rgba(255,255,255,${1 - k})`; c.lineWidth = 2; for (const m of [3, 6]) { c.beginPath(); c.ellipse(land[0], land[1], land[2] * m * k, land[2] * m * 0.38 * k, 0, 0, 7); c.stroke() } }
    }
    const p = b.spot(...at)
    if (p && !wet && !sunk && (!live || t > 0.1)) {
      const g = b.spot(at[0], at[1], 0)
      const r = Math.max(2.6, p[2] * 0.85)
      if (g) { c.fillStyle = 'rgba(6,40,18,.35)'; c.beginPath(); c.ellipse(g[0], g[1], r * 1.1, r * 0.45, 0, 0, 7); c.fill() }
      if (balls.length > 1) { c.fillStyle = q.color; c.beginPath(); c.arc(p[0], p[1] - r * 0.4, r * 1.5, 0, 7); c.fill() }
      c.fillStyle = '#fff'
      c.beginPath()
      c.arc(p[0], p[1] - r * 0.4, r, 0, 7)
      c.fill()
      c.strokeStyle = 'rgba(20,40,60,.5)'
      c.lineWidth = 1
      c.stroke()
    }
    // how far it is from the pin
    if (land && (roll || !live) && t > STOP - 0.1 && !sunk && (live || (s.rest && q.miss === near))) {
      const size = clamp(u * 0.085, 11, 26)
      c.font = `900 ${size}px system-ui, sans-serif`
      const text = `${q.miss.toFixed(1)}″`
      const w = c.measureText(text).width + size * 0.9
      const x = clamp(land[0], w / 2 + 4, W - w / 2 - 4)
      const y = clamp(land[1] + size * 1.45, size, H - size)
      c.fillStyle = balls.length > 1 ? q.color : 'rgba(8,20,40,.88)'
      c.beginPath()
      c.roundRect(x - w / 2, y - size * 0.72, w, size * 1.4, size * 0.45)
      c.fill()
      c.fillStyle = balls.length > 1 && q.color === '#ffd447' ? '#1a1a1a' : '#fff'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(text, x, y + size * 0.04)
    }
  })
  if (s.party != null) confetti(c, W, H, s.party)
}
