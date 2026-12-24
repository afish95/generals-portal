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
const WALL = 0.43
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

function text(c: C, s: string, x: number, y: number, size: number, max: number, fill: string, stroke = '#050d2b', tilt = -0.06, scale = 1) {
  c.save()
  c.font = `italic 900 ${size}px system-ui, -apple-system, Arial, sans-serif`
  const k = Math.min(1, max / c.measureText(s).width) * scale
  c.translate(x, y)
  c.rotate(tilt)
  c.scale(k, k)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.lineWidth = size * 0.2
  c.strokeStyle = stroke
  c.strokeText(s, 0, size * 0.05)
  c.fillStyle = fill
  c.fillText(s, 0, 0)
  c.restore()
}

function park(c: C, W: number, H: number, t: number, wild: boolean) {
  const sky = c.createLinearGradient(0, 0, 0, H * WALL)
  sky.addColorStop(0, '#040a24')
  sky.addColorStop(1, wild ? '#3a1c78' : '#17367f')
  c.fillStyle = sky
  c.fillRect(-40 - OX, -40, W + 80 + 2 * OX, H + 80)
  // crowd: dots that jump when it's gone
  for (let r = 0; r < 6; r++)
    for (let i = -Math.ceil((OX / W) * 33); i < 34 + (OX / W) * 33; i++) {
      const k = r * 340 + i + 170
      const hop = wild ? Math.abs(Math.sin(t * 9 + k * 1.7)) * H * 0.008 : Math.abs(Math.sin(t * 3 + k)) * H * 0.002
      c.fillStyle = ['#5b79c9', '#8aa2de', '#31509f', YEL, '#e2e8f0'][Math.floor(draw(77, k) * 5)]
      c.globalAlpha = 0.75
      c.beginPath()
      c.arc(((i + (r % 2) / 2) / 33) * W, H * (0.345 + r * 0.0115) - hop, W * 0.0085, 0, 7)
      c.fill()
    }
  c.globalAlpha = 1
  // light towers
  for (const x of [0.1, 0.9]) {
    c.fillStyle = '#0b1c4d'
    c.fillRect(W * x - 2, H * 0.2, 4, H * 0.15)
    const g = c.createRadialGradient(W * x, H * 0.19, 0, W * x, H * 0.19, W * 0.3)
    g.addColorStop(0, 'rgba(255,255,230,.55)')
    g.addColorStop(1, 'rgba(255,255,230,0)')
    c.fillStyle = g
    c.fillRect(W * x - W * 0.3, H * 0.19 - W * 0.3, W * 0.6, W * 0.6)
    c.fillStyle = '#fffbe0'
    for (let i = 0; i < 6; i++) c.fillRect(W * x - W * 0.045 + (i % 3) * W * 0.033, H * 0.18 + Math.floor(i / 3) * W * 0.03, W * 0.022, W * 0.02)
  }
  // grass, mowed in stripes from home
  c.fillStyle = '#1d7a3a'
  c.fillRect(-40 - OX, H * WALL, W + 80 + 2 * OX, H)
  c.save()
  c.beginPath()
  c.rect(-40 - OX, H * WALL, W + 80 + 2 * OX, H)
  c.clip()
  c.fillStyle = '#238a44'
  for (let i = -40; i < 40; i += 2) {
    c.beginPath()
    c.moveTo(W * 0.5, H * 0.84)
    c.lineTo(W * (0.5 + i * 0.14), H * WALL)
    c.lineTo(W * (0.5 + (i + 1) * 0.14), H * WALL)
    c.fill()
  }
  c.restore()
  // wall
  c.fillStyle = '#0b1c4d'
  c.fillRect(-40 - OX, H * (WALL - 0.022), W + 80 + 2 * OX, H * 0.03)
  c.fillStyle = YEL
  c.fillRect(-40 - OX, H * (WALL - 0.022), W + 80 + 2 * OX, 3)
  // dirt and infield
  const [h, f, s, th] = BASES.map(([x, y]) => [x * W, y * H] as XY)
  c.fillStyle = '#b3743f'
  c.beginPath()
  c.moveTo(h[0], h[1] + H * 0.05)
  c.lineTo(f[0] + W * 0.12, f[1])
  c.quadraticCurveTo(s[0], s[1] - H * 0.09, th[0] - W * 0.12, th[1])
  c.closePath()
  c.fill()
  c.fillStyle = '#238a44'
  c.beginPath()
  c.moveTo(h[0], h[1] - H * 0.035)
  c.lineTo(f[0] - W * 0.09, f[1])
  c.lineTo(s[0], s[1] + H * 0.025)
  c.lineTo(th[0] + W * 0.09, th[1])
  c.closePath()
  c.fill()
  c.fillStyle = '#b3743f'
  c.beginPath()
  c.ellipse(W * 0.5, H * 0.668, W * 0.06, H * 0.011, 0, 0, 7)
  c.fill()
  // foul lines
  c.strokeStyle = 'rgba(255,255,255,.85)'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(W * 1.383, H * WALL)
  c.lineTo(...h)
  c.lineTo(-W * 0.383, H * WALL)
  c.stroke()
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
const size = (H: number, y: number) => H * (0.045 + (y - 0.5) * 0.1)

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
  c.globalCompositeOperation = 'lighter'
  for (let b = 0; b < n; b++) {
    const t0 = from + ((to - from) * b) / n
    const a = t - t0
    if (a < -0.35 || a > 1.5) continue
    const x = W * (0.12 + 0.76 * draw(seed, b * 3))
    const y = H * (0.07 + 0.27 * draw(seed, b * 3 + 1))
    const col = [YEL, '#60a5fa', '#ffffff', '#f87171', '#4ade80', '#c084fc'][Math.floor(draw(seed, b * 3 + 2) * 6)]
    if (a < 0) {
      // the rocket on its way up
      c.strokeStyle = '#ffe9a8'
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
    c.lineWidth = 2.4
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
      c.arc(px, py, 2.6, 0, 7)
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
  c.fillStyle = YEL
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
    wipe(c, W, H, u, p.final ? '#0b1c4d' : BLUE)
    if (p.final) {
      rays(c, W, H, W / 2, H * 0.4, u, 0.13 * ease(u - 0.2))
      fireworks(c, W, H, u, p.seed + 3, 0.5, FINAL, 11)
      confetti(c, W, H, u, p.seed)
      if (u > 0.3) text(c, p.final.big, W / 2, H * 0.4, W * 0.19, W * 0.88, YEL, '#050d2b', -0.06, back((u - 0.3) / 0.4) * (1 + 0.03 * Math.sin(u * 7)))
      if (u > 0.6) text(c, p.final.sub, W / 2, H * 0.51, W * 0.13, W * 0.8, '#fff', '#050d2b', -0.06, back((u - 0.6) / 0.35))
    } else if (p.next) {
      const s = back((u - 0.25) / 0.35)
      if (u > 0.25) {
        text(c, p.next.top, W / 2, H * 0.38, W * 0.08, W * 0.8, YEL, '#0b1c4d', -0.06, s)
        text(c, p.next.big, W / 2, H * 0.47, W * 0.17, W * 0.88, '#fff', '#0b1c4d', -0.06, s)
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
  if (hr && t > 1.2) rays(c, W, H, W / 2, H * 0.2, t, 0.16)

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
  const spot: XY = p.kind === 'OUT' ? (ground ? [0.3, 0.575] : [0.5 + d * 0.3, 0.505]) : p.kind === '1B' ? [0.5 + d * 0.27, 0.485] : [0.5 + d * 0.44, 0.455]
  for (const [x, y] of [[0.5, 0.672], [0.3, 0.575], [0.7, 0.575], [0.86, 0.615], [0.14, 0.615]] as XY[]) if (!(ground && x === 0.3)) man(c, x * W, y * H, size(H, y) * 0.8, '#64748b', 0, x > 0.5 ? -1 : 1)
  if (!hr) {
    const chase = p.kind === 'OUT' ? 1 : clamp((t - 0.5) / 0.9)
    man(c, W * (spot[0] - d * 0.13 * (1 - chase)), H * spot[1], size(H, spot[1]) * 0.95, '#64748b', chase < 1 ? t * 18 : 0, d, p.kind === 'OUT' && !ground)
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
      text(c, a, W / 2, H * 0.135, W * 0.27, W * 0.9, YEL, '#b91c1c', -0.09, big(t - 1.25))
      if (t > 1.42) text(c, b, W / 2, H * 0.25, W * 0.27, W * 0.9, '#fff', '#b91c1c', -0.09, big(t - 1.42))
      if (t > 1.9) text(c, p.walkoff ? 'WALK-OFF WINNER' : p.runs === 1 ? '1 RUN' : `${p.runs} RUNS`, W / 2, H * 0.34, W * 0.1, W * 0.8, YEL, '#050d2b', -0.09, back((t - 1.9) / 0.3))
    }
  } else {
    const at = p.kind === 'OUT' ? 0.8 : 0.5
    if (t > at) {
      const u = t - at
      const s = u < 0.18 ? 2.4 - 1.4 * ease(u / 0.18) : 1
      text(c, p.kind === 'OUT' ? 'OUT!' : p.kind === '1B' ? 'SINGLE!' : 'DOUBLE!', W / 2, H * 0.17, W * 0.24, W * 0.88, p.kind === 'OUT' ? '#ff5a4f' : p.kind === '2B' ? YEL : '#fff', '#050d2b', -0.08, s)
      const sub = p.walkoff ? 'WALK-OFF WINNER' : p.kind === 'OUT' ? `${p.outs} ${p.outs === 1 ? 'OUT' : 'OUTS'}` : p.runs ? `${p.runs} ${p.runs === 1 ? 'RUN SCORES' : 'RUNS SCORE'}` : ''
      if (sub && u > 0.3) text(c, sub, W / 2, H * 0.275, W * 0.095, W * 0.8, p.kind === 'OUT' ? '#fff' : YEL, '#050d2b', -0.08, back((u - 0.3) / 0.25))
      if (p.runs && u > 0.3) fireworks(c, W, H, u, p.seed, 0.5, 1.2, 2)
    }
  }
  c.restore()
}
