'use client'

import { useEffect, useMemo, useRef } from 'react'
import { BUCKETS, METRICS, bodySizePx, cleanAndFilterClip, fmt, fmtElite, ki, sides, unpackClip, type MechResult } from '@/lib/mechanics'
import { GHOSTS, ghostBody, ghostFrame, sideBody, type Body, type GhostKey } from '@/lib/mechGhost'

const COL = Object.fromEntries(BUCKETS.map((b) => [b.name, b.color])) as Record<string, string>
/** The average is always white: every body color already means something */
const AVG = '#ffffff'
type P2 = { x: number; y: number }

/** His body at the moment a number is read, with a shadow of the same body at the 90 mph average. Only that one part moves. */
export default function AvgShadow({ k, result, still }: { k: GhostKey; result: MechResult; /** 0–1: hold the shadow part way, no movement */ still?: number }) {
  const cv = useRef<HTMLCanvasElement | null>(null)
  const m = METRICS.find((x) => x.key === k)!
  const v = result.metrics[k]!
  const saved = result.skeleton?.side
  const d = useMemo(() => {
    if (!saved) return null
    const clip = cleanAndFilterClip(unpackClip(saved))
    const ev = saved.ev
    const s = sides(result.throws)
    const i = ghostFrame(k, clip, ev)
    const f = clip.frames
    const dirX: 1 | -1 = f[ev.fp].p[s.lead.an].x >= f[ev.fp].p[s.back.an].x ? 1 : -1
    const you = sideBody(clip, i, dirX)
    const size = bodySizePx(clip, ev.pkh)
    const at = (u: number) => ghostBody(k, you, s, v + (m.elite - v) * (1 - u), size)!
    // the back foot at leg lift marks the rubber end of the stride
    return { s, you, at, size }
  }, [saved, k, v, m, result.throws])

  useEffect(() => {
    const c = cv.current
    if (!c || !d) return
    let raf = 0
    const t0 = performance.now()
    const paint = (u: number) => draw(c, d.you, d.at(u), d.s, k, m, v, d.size, u)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const tick = (t: number) => {
      const x = Math.min(1, Math.max(0, (t - t0 - 250) / 900))
      paint(1 - (1 - x) ** 3)
      if (x < 1) raf = requestAnimationFrame(tick)
    }
    if (still != null || calm) paint(still ?? 1)
    else raf = requestAnimationFrame(tick)
    const re = new ResizeObserver(() => paint(still ?? 1))
    re.observe(c)
    return () => {
      cancelAnimationFrame(raf)
      re.disconnect()
    }
  }, [d, k, m, v, still])
  if (!d) return <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
  const gap = v - m.elite
  const near = Math.abs(gap) < (m.unit === '%' ? 1 : 1.5)
  const words = k === 'knee_ext' ? `${v < 0 ? 'Bends' : 'Straightens'} ${Math.abs(Math.round(v))}°. The 90 mph average straightens ${m.elite}°` : near ? 'Right at the 90 mph average' : `${Math.abs(Math.round(gap))}${m.unit === '%' ? '% of height' : '°'} ${m.key === 'stride' ? (gap < 0 ? 'shorter' : 'longer') : gap < 0 ? 'less' : 'more'} than the 90 mph average`
  return (
    <figure className="rounded-2xl overflow-hidden bg-[#0b1020] text-white">
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5 text-[13px] font-extrabold">
        <span>{GHOSTS[k].when}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1.5"><i className="w-3 h-1.5 rounded-full" style={{ background: COL[m.bucket] }} /> You {fmt(m, v)}</span>
          <span className="flex items-center gap-1.5"><i className="w-3 h-1.5 rounded-full bg-white/60" /> 90 mph avg {fmtElite(m)}</span>
        </span>
      </div>
      <canvas ref={cv} role="img" aria-label={`${m.name} at ${GHOSTS[k].when.toLowerCase()}: you ${fmt(m, v)}, 90 mph average ${fmtElite(m)}`} className="block w-full h-64 min-[700px]:h-80" />
      <figcaption className="px-3 pb-3 text-center text-[13px] font-bold text-blue-100">{words}</figcaption>
    </figure>
  )
}

const mid = (a: P2, b: P2): P2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
function draw(c: HTMLCanvasElement, you: Body, avg: Body, s: ReturnType<typeof sides>, k: GhostKey, m: (typeof METRICS)[number], v: number, size: number, u: number) {
  const dpr = window.devicePixelRatio || 1
  const W = c.clientWidth
  const H = c.clientHeight
  if (!W || !H) return
  if (c.width !== Math.round(W * dpr)) c.width = Math.round(W * dpr)
  if (c.height !== Math.round(H * dpr)) c.height = Math.round(H * dpr)
  const g = c.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, W, H)
  const part = GHOSTS[k].part
  // Frame what changes: the arm and chest up close, the whole body for the stride and knee
  const near = part === 'arm' ? [0, 11, 12, 13, 14, 15, 16, 23, 24].map(ki) : you.P.map((_, j) => j)
  const all = [...near.map((j) => you.P[j]), ...near.map((j) => avg.P[j]), you.head, avg.head]
  const pad = size * 0.09
  const x0 = Math.min(...all.map((p) => p.x)) - pad
  const x1 = Math.max(...all.map((p) => p.x)) + pad
  const y0 = Math.min(...all.map((p) => p.y)) - pad * (part === 'arm' ? 0.4 : 0.6)
  const y1 = Math.max(...all.map((p) => p.y)) + pad
  const sc = Math.min(W / (x1 - x0), H / (y1 - y0))
  const to = (p: P2): P2 => ({ x: W / 2 + (p.x - (x0 + x1) / 2) * sc, y: H / 2 - (p.y - (y0 + y1) / 2) * sc })
  const w = Math.max(5, size * sc * 0.02)
  const Y = you.P.map(to)
  const A = avg.P.map(to)
  const L = s.glove.sh === ki(11)
  const [gEl, gWr, bHeel, bToe] = L ? [13, 15, 30, 32].map(ki) : [14, 16, 29, 31].map(ki)
  const hip = (P: P2[]) => mid(P[ki(23)], P[ki(24)])
  const nk = (P: P2[]) => mid(P[ki(11)], P[ki(12)])
  const bones = (P: P2[], head: P2): [P2, P2, string][] => [
    [P[s.back.hip], P[s.back.kn], '#cbd5e1'], [P[s.back.kn], P[s.back.an], '#cbd5e1'], [P[s.back.an], P[bToe], '#cbd5e1'], [P[s.back.an], P[bHeel], '#cbd5e1'],
    [P[s.glove.sh], P[gEl], '#cbd5e1'], [P[gEl], P[gWr], '#cbd5e1'], [nk(P), head, '#cbd5e1'],
    [hip(P), nk(P), COL.Posture], [P[ki(11)], P[ki(12)], COL.Posture], [P[ki(23)], P[ki(24)], COL.Posture],
    [P[s.lead.hip], P[s.lead.kn], COL.Block], [P[s.lead.kn], P[s.lead.an], COL.Block], [P[s.lead.an], P[s.lead.toe], COL.Block],
    [P[s.arm.sh], P[s.arm.el], COL['Arm Action']], [P[s.arm.el], P[s.arm.wr], COL['Arm Action']],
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
  const dot = (p: P2, r: number, col: string) => {
    g.fillStyle = col
    g.beginPath()
    g.arc(p.x, p.y, r, 0, 7)
    g.fill()
  }
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const headR = size * sc * 0.055
  const [yh, ah] = [to(you.head), to(avg.head)]
  // the ground under his feet
  const floor = Math.max(...[s.lead.an, s.lead.heel, s.lead.toe, s.back.an, bHeel, bToe].map((j) => Y[j].y)) + w
  if (part !== 'arm') seg({ x: 0, y: floor }, { x: W, y: floor }, '#334155', 2)

  // 1. Shadow: one soft shape of everything that moved
  const moved = bones(A, ah).filter((b, n) => {
    const o = bones(Y, yh)[n]
    return Math.hypot(b[0].x - o[0].x, b[0].y - o[0].y) + Math.hypot(b[1].x - o[1].x, b[1].y - o[1].y) > 0.5 || part === 'stride'
  })
  g.strokeStyle = 'rgba(255,255,255,0.2)'
  g.lineWidth = w * 2.1
  g.beginPath()
  moved.forEach(([a, b]) => (g.moveTo(a.x, a.y), g.lineTo(b.x, b.y)))
  if (part !== 'arm') (g.moveTo(ah.x + headR * 0.55, ah.y), g.arc(ah.x, ah.y, headR * 0.55, 0, 7))
  g.stroke()

  // 2. Him
  bones(Y, yh).forEach(([a, b]) => seg(a, b, '#0b1020', w + 3))
  bones(Y, yh).forEach(([a, b, col]) => seg(a, b, col, w))
  dot(yh, headR, '#cbd5e1')

  // 3. The part being compared: solid = him, yellow = the average
  const main = (P: P2[]): [P2, P2][] =>
    part === 'trunk' ? [[hip(P), nk(P)]] : part === 'arm' ? [[P[s.arm.sh], P[s.arm.el]], [P[s.arm.el], P[s.arm.wr]]] : part === 'knee' ? [[P[s.lead.hip], P[s.lead.kn]], [P[s.lead.kn], P[s.lead.an]]] : []
  main(A).forEach(([a, b]) => seg(a, b, 'rgba(255,255,255,0.62)', w * 1.7))
  main(Y).forEach(([a, b]) => (seg(a, b, '#0b1020', w * 1.5 + 3), seg(a, b, COL[m.bucket], w * 1.5)))
  ;[s.lead.kn, s.lead.an, s.back.kn, s.back.an, s.arm.sh, s.arm.el, s.arm.wr].forEach((j) => dot(Y[j], w * 0.45, '#fff'))

  const tag = (p: P2, t: string, bg: string, fg: string, side: -1 | 1 = 1) => {
    g.font = '800 14px Inter, system-ui, sans-serif'
    const tw = g.measureText(t).width + 16
    let x = side > 0 ? p.x : p.x - tw
    x = Math.max(6, Math.min(W - tw - 6, x))
    const y = Math.max(6, Math.min(H - 30, p.y - 12))
    g.fillStyle = bg
    g.beginPath()
    g.roundRect(x, y, tw, 24, 8)
    g.fill()
    g.fillStyle = fg
    g.fillText(t, x + 8, y + 17)
  }
  const shown = u > 0.02
  if (part === 'stride') {
    const y = floor + 2
    const x = (P: P2[]) => P[s.lead.an].x
    seg({ x: Y[s.back.an].x, y }, { x: x(Y), y }, COL.Block, 5)
    if (shown) seg({ x: x(Y), y }, { x: x(A), y }, AVG, 5, [2, 9])
    tag({ x: x(Y) - 6, y: y - 22 }, `${Math.round(v)}%`, COL.Block, '#0b1020', -1)
    if (shown) tag({ x: x(A) + 8, y: y - 22 }, fmtElite(m), AVG, '#0b1020')
    return
  }
  // The gap as an arc, from his line to the average's
  const [c0, ye, ae] = part === 'trunk' ? [hip(Y), nk(Y), nk(A)] : part === 'arm' ? [Y[s.arm.sh], Y[s.arm.el], A[s.arm.el]] : [Y[s.lead.kn], Y[s.lead.hip], A[s.lead.hip]]
  const r = Math.hypot(ye.x - c0.x, ye.y - c0.y)
  const an = (p: P2) => Math.atan2(p.y - c0.y, p.x - c0.x)
  if (part === 'trunk') seg(c0, { x: c0.x, y: c0.y - r * 1.12 }, 'rgba(255,255,255,0.55)', 2, [5, 6])
  if (shown) {
    let da = an(ae) - an(ye)
    while (da > Math.PI) da -= 2 * Math.PI
    while (da < -Math.PI) da += 2 * Math.PI
    g.strokeStyle = AVG
    g.lineWidth = 3
    g.beginPath()
    g.arc(c0.x, c0.y, r * (part === 'trunk' ? 1.08 : 0.72), an(ye), an(ye) + da, da < 0)
    g.stroke()
  }
  const num = (x: number) => (k === 'knee_ext' ? `${x > 0 ? '+' : ''}${Math.round(x)}°` : `${Math.round(x)}°`)
  // each number sits on its own side, clear of the other line
  const lean: -1 | 1 = ye.x >= ae.x ? 1 : -1
  const low = ye.y >= ae.y ? 1 : -1
  const L1 = part === 'arm' ? { x: ye.x, y: ye.y + low * w * 3.4 + (low > 0 ? 6 : -6) } : part === 'knee' ? { x: Y[s.lead.kn].x + 14, y: Y[s.lead.kn].y + 8 } : { x: ye.x + lean * 20, y: ye.y + 26 }
  const L2 = part === 'arm' ? { x: ae.x - w * 1.6, y: ae.y - low * w * 2 } : part === 'knee' ? { x: ae.x - 16, y: (ae.y + c0.y) / 2 - 14 } : { x: ae.x - lean * 20, y: ae.y + 26 }
  tag(L1, num(v), COL[m.bucket], '#0b1020', part === 'arm' ? 1 : part === 'trunk' ? lean : 1)
  if (shown) tag(L2, num(m.elite), AVG, '#0b1020', part === 'arm' ? -1 : part === 'trunk' ? (-lean as -1 | 1) : -1)
}
