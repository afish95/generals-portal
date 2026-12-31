'use client'

import { useEffect, useMemo, useRef } from 'react'
import { bodySizePx, ki, sides, type Clip, type Side } from '@/lib/mechanics'
import { sideBody, type Body } from '@/lib/mechGhost'
import { ATTACK_ZONE, BODY, deg, wayOf, type SwingEv } from '@/lib/swing'

export type ShadowKey = 'fwd' | 'stride' | 'lift' | 'bend'
type P2 = { x: number; y: number }
const COL: Record<ShadowKey, string> = { fwd: '#38bdf8', stride: '#f97316', lift: '#f97316', bend: '#fbbf24' }
const WHEN: Record<ShadowKey, string> = { fwd: 'Foot Plant', stride: 'Foot Plant', lift: 'Highest Knee', bend: 'Contact · Phone #2' }
export const shadowText = (k: ShadowKey, v: number) => (k === 'fwd' ? `${v.toFixed(0)} in` : k === 'stride' ? `${Math.round(v)}%` : deg(v))

/** His body with only the measured part moved to the average. `unit` = figure units per inch, tall = his height in figure units */
function ghost(k: ShadowKey, b: Body, s: Side, gap: number, unit: number, tall: number): Body {
  const P = b.P.map((p) => ({ ...p }))
  let head = { ...b.head }
  const lead = [s.lead.an, s.lead.heel, s.lead.toe]
  const rear = [27, 28, 29, 30, 31, 32].map(ki).filter((j) => !lead.includes(j))
  const knees = () =>
    [s.lead, s.back].forEach(({ hip, kn, an }) => {
      // each knee keeps its bend between the hip and the foot
      const a = { x: b.P[an].x - b.P[hip].x, y: b.P[an].y - b.P[hip].y }
      const q = { x: b.P[kn].x - b.P[hip].x, y: b.P[kn].y - b.P[hip].y }
      const c = { x: P[an].x - P[hip].x, y: P[an].y - P[hip].y }
      const n = a.x * a.x + a.y * a.y || 1
      const re = (c.x * a.x + c.y * a.y) / n
      const im = (c.y * a.x - c.x * a.y) / n
      P[kn] = { ...P[kn], x: P[hip].x + q.x * re - q.y * im, y: P[hip].y + q.x * im + q.y * re }
    })
  if (k === 'fwd' || k === 'stride') {
    const far = k === 'fwd' ? gap * unit : (gap / 100) * tall
    const body = k === 'fwd' ? far : far / 2
    P.forEach((p, j) => {
      if (rear.includes(j)) return
      P[j] = { ...p, x: p.x + (lead.includes(j) ? (k === 'stride' ? far : 0) : body) }
    })
    head = { ...head, x: head.x + body }
    knees()
  } else if (k === 'lift') {
    const thigh = 0.245 * tall
    const now = (P[s.lead.hip].y - P[s.lead.kn].y) / thigh
    const a = (Math.acos(Math.max(-1, Math.min(1, now))) * 180) / Math.PI + gap
    const up = (now - Math.cos((a * Math.PI) / 180)) * thigh
    ;[s.lead.kn, ...lead].forEach((j) => (P[j] = { ...P[j], y: P[j].y + up }))
  } else {
    const h = { x: (P[ki(23)].x + P[ki(24)].x) / 2, y: (P[ki(23)].y + P[ki(24)].y) / 2 }
    const r = (gap * Math.PI) / 180
    const turn = <T extends P2>(p: T): T => ({ ...p, x: h.x + (p.x - h.x) * Math.cos(r) + (p.y - h.y) * Math.sin(r), y: h.y + (p.y - h.y) * Math.cos(r) - (p.x - h.x) * Math.sin(r) })
    ;[0, 11, 12, 13, 14, 15, 16].map(ki).forEach((j) => (P[j] = turn(P[j])))
    head = turn(head)
  }
  return { P, head }
}

/** His body at the moment a number is read, with a white shadow of the same body at the average */
export default function SwingShadow({ k, value, clip, ev, at, bats, heightIn }: { k: ShadowKey; value: number; clip: Clip; ev: SwingEv; /** frame to show */ at: number; bats: 'R' | 'L'; heightIn: number }) {
  const cv = useRef<HTMLCanvasElement | null>(null)
  const avg = BODY[k].avg
  const d = useMemo(() => {
    const s = sides(bats)
    const you = sideBody(clip, at, wayOf(bats))
    const tall = bodySizePx(clip, Math.min(ev.load, clip.frames.length - 1))
    return { s, you, tall, to: (u: number) => ghost(k, you, s, (avg - value) * u, tall / heightIn, tall) }
  }, [clip, ev.load, at, bats, heightIn, k, avg, value])
  useEffect(() => {
    const c = cv.current
    if (!c) return
    let raf = 0
    const t0 = performance.now()
    const paint = (u: number) => draw(c, d.you, d.to(u), d.s, k, value, avg, d.tall, u)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const tick = (t: number) => {
      const x = Math.min(1, Math.max(0, (t - t0 - 250) / 900))
      paint(1 - (1 - x) ** 3)
      if (x < 1) raf = requestAnimationFrame(tick)
    }
    if (calm) paint(1)
    else raf = requestAnimationFrame(tick)
    const re = new ResizeObserver(() => paint(1))
    re.observe(c)
    return () => {
      cancelAnimationFrame(raf)
      re.disconnect()
    }
  }, [d, k, value, avg])
  const gap = value - avg
  const words = Math.abs(gap) < (k === 'fwd' ? 0.75 : 1.5) ? 'Right at the average' : k === 'fwd' ? `Your body moves ${Math.abs(gap).toFixed(0)} in ${gap < 0 ? 'less' : 'more'} than average` : k === 'stride' ? `${Math.abs(Math.round(gap))}% of height ${gap < 0 ? 'shorter' : 'longer'} than average` : `${Math.abs(Math.round(gap))}° ${gap < 0 ? 'less' : 'more'} than average`
  return (
    <figure className="mt-2 rounded-2xl overflow-hidden bg-[#0b1020] text-white">
      <Key when={WHEN[k]} color={COL[k]} you={shadowText(k, value)} avg={shadowText(k, avg)} />
      <canvas ref={cv} role="img" aria-label={`${WHEN[k]}: you ${shadowText(k, value)}, average ${shadowText(k, avg)}`} className="block w-full h-64 min-[700px]:h-80" />
      <figcaption className="px-3 pb-3 text-center text-[13px] font-bold text-blue-100">{words}</figcaption>
    </figure>
  )
}
const Key = ({ when, color, you, avg, name = 'Average' }: { when: string; color: string; you: string; avg: string; name?: string }) => (
  <div className="flex items-center justify-between flex-wrap gap-x-3 px-3 pt-2.5 text-[13px] font-extrabold">
    <span>{when}</span>
    <span className="flex items-center gap-3">
      <span className="flex items-center gap-1.5"><i className="w-3 h-1.5 rounded-full" style={{ background: color }} /> You {you}</span>
      <span className="flex items-center gap-1.5"><i className="w-3 h-1.5 rounded-full bg-white/60" /> {name} {avg}</span>
    </span>
  </div>
)

function draw(c: HTMLCanvasElement, you: Body, avg: Body, s: Side, k: ShadowKey, v: number, goal: number, size: number, u: number) {
  const dpr = window.devicePixelRatio || 1
  const W = c.clientWidth
  const H = c.clientHeight
  if (!W || !H) return
  if (c.width !== Math.round(W * dpr)) c.width = Math.round(W * dpr)
  if (c.height !== Math.round(H * dpr)) c.height = Math.round(H * dpr)
  const g = c.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, W, H)
  const all = [...you.P, ...avg.P, you.head, avg.head]
  const pad = size * 0.09
  const [x0, x1] = [Math.min(...all.map((p) => p.x)) - pad, Math.max(...all.map((p) => p.x)) + pad]
  const [y0, y1] = [Math.min(...all.map((p) => p.y)) - pad, Math.max(...all.map((p) => p.y)) + pad]
  const sc = Math.min(W / (x1 - x0), (H - 34) / (y1 - y0))
  const to = (p: P2): P2 => ({ x: W / 2 + (p.x - (x0 + x1) / 2) * sc, y: (H - 34) / 2 - (p.y - (y0 + y1) / 2) * sc })
  const w = Math.max(5, size * sc * 0.02)
  const [Y, A] = [you.P.map(to), avg.P.map(to)]
  const [yh, ah] = [to(you.head), to(avg.head)]
  const mid = (P: P2[], a: number, b: number): P2 => ({ x: (P[ki(a)].x + P[ki(b)].x) / 2, y: (P[ki(a)].y + P[ki(b)].y) / 2 })
  const grey = '#cbd5e1'
  const L = s.lead.an === ki(27)
  const bToe = ki(L ? 32 : 31)
  const bones = (P: P2[], head: P2): [P2, P2, string][] => [
    [P[s.back.hip], P[s.back.kn], grey], [P[s.back.kn], P[s.back.an], grey], [P[s.back.an], P[bToe], grey],
    [P[ki(11)], P[ki(13)], '#38bdf8'], [P[ki(13)], P[ki(15)], '#38bdf8'], [P[ki(12)], P[ki(14)], '#38bdf8'], [P[ki(14)], P[ki(16)], '#38bdf8'],
    [mid(P, 11, 12), head, grey], [mid(P, 23, 24), mid(P, 11, 12), '#fbbf24'], [P[ki(11)], P[ki(12)], '#fbbf24'], [P[ki(23)], P[ki(24)], '#fbbf24'],
    [P[s.lead.hip], P[s.lead.kn], '#f97316'], [P[s.lead.kn], P[s.lead.an], '#f97316'], [P[s.lead.an], P[s.lead.toe], '#f97316'],
  ]
  const seg = (a: P2, b: P2, col: string, lw: number, dash: number[] = []) => {
    g.setLineDash(dash)
    g.strokeStyle = col
    g.lineWidth = lw
    g.beginPath()
    g.moveTo(a.x, a.y)
    g.lineTo(b.x, b.y)
    g.stroke()
    g.setLineDash([])
  }
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const headR = size * sc * 0.055
  const floor = Math.max(...[27, 28, 29, 30, 31, 32].map((j) => Y[ki(j)].y)) + w
  seg({ x: 0, y: floor }, { x: W, y: floor }, '#334155', 2)
  // 1. Shadow: one soft shape
  g.strokeStyle = 'rgba(255,255,255,0.24)'
  g.lineWidth = w * 2.1
  g.beginPath()
  const mine = bones(Y, yh)
  bones(A, ah).forEach(([a, b], n) => {
    const o = mine[n]
    if (Math.hypot(a.x - o[0].x, a.y - o[0].y) + Math.hypot(b.x - o[1].x, b.y - o[1].y) < 0.5) return
    g.moveTo(a.x, a.y)
    g.lineTo(b.x, b.y)
  })
  if (k !== 'lift') {
    g.moveTo(ah.x + headR * 0.55, ah.y)
    g.arc(ah.x, ah.y, headR * 0.55, 0, 7)
  }
  g.stroke()
  // 2. Him
  mine.forEach(([a, b]) => seg(a, b, '#0b1020', w + 3))
  mine.forEach(([a, b, col]) => seg(a, b, col, w))
  g.fillStyle = grey
  g.beginPath()
  g.arc(yh.x, yh.y, headR, 0, 7)
  g.fill()
  // 3. The gap
  const tag = (p: P2, t: string, bg: string, side: -1 | 1) => {
    g.font = '800 14px Inter, system-ui, sans-serif'
    const tw = g.measureText(t).width + 16
    const x = Math.max(6, Math.min(W - tw - 6, side > 0 ? p.x : p.x - tw))
    const y = Math.max(6, Math.min(H - 28, p.y - 12))
    g.fillStyle = bg
    g.beginPath()
    g.roundRect(x, y, tw, 24, 8)
    g.fill()
    g.fillStyle = '#0b1020'
    g.fillText(t, x + 8, y + 17)
  }
  const less: -1 | 1 = v <= goal ? -1 : 1
  const shown = u > 0.02
  if (k === 'stride') {
    const y = floor + 6
    seg({ x: Y[s.back.an].x, y }, { x: Y[s.lead.an].x, y }, COL.stride, 5)
    if (shown) seg({ x: Y[s.lead.an].x, y }, { x: A[s.lead.an].x, y }, '#fff', 5, [2, 9])
    tag({ x: Y[s.lead.an].x + less * 4, y: y + 16 }, shadowText(k, v), COL.stride, less)
    if (shown) tag({ x: A[s.lead.an].x - less * 4, y: y + 16 }, shadowText(k, goal), '#fff', -less as -1 | 1)
  } else if (k === 'fwd') {
    const [p, q] = [mid(Y, 23, 24), mid(A, 23, 24)]
    seg({ x: p.x, y: p.y }, { x: p.x, y: floor }, COL.fwd, 2, [5, 6])
    seg({ x: q.x, y: q.y }, { x: q.x, y: floor }, '#fff', 2, [5, 6])
    tag({ x: p.x + less * 4, y: floor + 20 }, shadowText(k, v), COL.fwd, less)
    if (shown) tag({ x: q.x - less * 4, y: floor + 20 }, shadowText(k, goal), '#fff', -less as -1 | 1)
  } else if (k === 'lift') {
    const [p, q] = [Y[s.lead.kn], A[s.lead.kn]]
    const far = Math.abs(p.y - q.y) < 28 ? 16 - Math.abs(p.y - q.y) / 2 : 0
    tag({ x: p.x + 14, y: p.y + (v < goal ? far : -far) }, shadowText(k, v), COL.lift, 1)
    if (shown) tag({ x: q.x + 14, y: q.y - (v < goal ? far : -far) }, shadowText(k, goal), '#fff', 1)
  } else {
    const [h, p, q] = [mid(Y, 23, 24), mid(Y, 11, 12), mid(A, 11, 12)]
    seg(h, { x: h.x, y: h.y - Math.hypot(p.x - h.x, p.y - h.y) * 1.1 }, 'rgba(255,255,255,.55)', 2, [5, 6])
    tag({ x: p.x + less * 22, y: p.y + 30 }, shadowText(k, v), COL.bend, less)
    if (shown) tag({ x: q.x - less * 22, y: q.y + 30 }, shadowText(k, goal), '#fff', -less as -1 | 1)
  }
}

/** The barrel's path into the ball, against the zone that matches the pitch */
export function PathPicture({ value }: { value: number }) {
  const [lo, hi] = ATTACK_ZONE
  const o = { x: 200, y: 104 }
  const at = (d: number, r: number) => ({ x: o.x + Math.cos((d * Math.PI) / 180) * r, y: o.y - Math.sin((d * Math.PI) / 180) * r })
  const R = 170
  const [a, b, c, d] = [at(lo, R), at(hi, R), at(lo + 180, R), at(hi + 180, R)]
  const v = Math.max(-30, Math.min(35, value))
  const [p, q] = [at(v + 180, 150), at(v, 150)]
  const good = value >= lo && value <= hi
  const col = good ? '#3ccb6c' : '#ef6a6a'
  return (
    <figure className="mt-2 rounded-2xl overflow-hidden bg-[#0b1020] text-white">
      <Key when="Into Contact" color={col} you={deg(value)} avg={`${deg(lo)} to ${hi}°`} name="Goal" />
      <svg viewBox="0 0 400 200" className="block w-full max-h-72" role="img" aria-label={`Bat path into contact: ${deg(value)}. Goal ${deg(lo)} to ${hi} degrees.`}>
        <path d={`M${c.x} ${c.y}L${a.x} ${a.y}L${b.x} ${b.y}L${d.x} ${d.y}Z`} fill="#fff" opacity=".2" />
        <path d={`M${p.x} ${p.y}L${q.x} ${q.y}`} stroke={col} strokeWidth="9" strokeLinecap="round" />
        <path d={`M${q.x} ${q.y}l-16 -9m16 9l-14 12`} stroke={col} strokeWidth="6" strokeLinecap="round" transform={`rotate(${-v} ${q.x} ${q.y})`} />
        <circle cx={o.x} cy={o.y} r="13" fill="#fff" />
        <path d={`M${o.x - 6} ${o.y - 11}q6 11 0 22M${o.x + 6} ${o.y - 11}q-6 11 0 22`} stroke="#dc2626" strokeWidth="1.8" fill="none" />
        <text x="388" y="190" textAnchor="end" fontSize="13" fontWeight="800" fill="#93c5fd">Pitcher →</text>
      </svg>
      <figcaption className="px-3 pb-3 text-center text-[13px] font-bold text-blue-100">{good ? 'Your barrel matches the pitch' : value < lo ? 'Your barrel is chopping down through the ball' : 'Your barrel is climbing steeply through the ball'}</figcaption>
    </figure>
  )
}
