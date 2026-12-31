'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCw } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { usePageLock } from '@/lib/usePageLock'
import { paintMoment } from '@/lib/pose'
import { BUCKETS, KEY_LEGEND, angle, armSlotAt, bodySizePx, cleanAndFilterClip, comX, elbowHeight, hipMid, kneeAt, ki, merIndex, rubberPoint, shMid, sides, steady, strideAt, torsoLean, type Clip, type Events, METRICS, fmtElite } from '@/lib/mechanics'
import { ghostBody, type Body, type GhostKey } from '@/lib/mechGhost'
import { buildScene, type Scene, type V3 } from '@/lib/mechScene'

const COL = Object.fromEntries(BUCKETS.map((b) => [b.name, b.color])) as Record<string, string>
const GREY = '#cbd5e1'
/** Side, Top and Free look from his chest side, like Phone #1: 3B for a righty, 1B for a lefty */
const presetsFor = (throws: 'R' | 'L'): { key: string; yaw: number; pitch: number }[] => [
  { key: 'Side', yaw: throws === 'R' ? 0 : Math.PI, pitch: 0.08 },
  { key: 'Front', yaw: -Math.PI / 2, pitch: 0.08 },
  { key: 'Top', yaw: throws === 'R' ? 0 : Math.PI, pitch: 1.45 },
  { key: 'Free', yaw: throws === 'R' ? -0.65 : 0.65 - Math.PI, pitch: 0.3 },
]

type Card = 'tilt' | 'side' | 'knee' | 'stride' | 'elbow' | 'slot' | 'hips'
const CARDS: { key: Card; name: string; cam: 'side' | 'front'; avg: string }[] = [
  { key: 'tilt', name: 'Torso Forward Tilt', cam: 'side', avg: 'FP 1° · Layback 25°' },
  { key: 'side', name: 'Torso Side Bend', cam: 'front', avg: 'FP −2° · Layback 23°' },
  { key: 'knee', name: 'Front Knee', cam: 'side', avg: 'Straightens 10° FP → BR' },
  { key: 'stride', name: 'Stride', cam: 'side', avg: '78% of height' },
  { key: 'elbow', name: 'Elbow Height', cam: 'side', avg: 'FP 84°' },
  { key: 'slot', name: 'Arm Slot', cam: 'front', avg: '' },
  { key: 'hips', name: 'Body Speed', cam: 'side', avg: 'PKH 0.33 · Max 2.72 m/s' },
]

/** 3D replay of the side clip (MediaPipe world joints + hip travel), with a video + skeleton view while the clip is still on this phone. */
type VidSrc = { video: HTMLVideoElement; clip: Clip; ev: Events }

export default function MechReplay({
  clip,
  ev,
  throws,
  heightIn,
  tilts,
  onMound,
  videos,
  front,
  onClose,
}: {
  clip: Clip
  ev: Events
  throws: 'R' | 'L'
  heightIn: number
  tilts: { pkh?: number; fp?: number; br?: number }
  /** Stride and body speed from the marked rubber: the live numbers are scaled to end on the report's */
  onMound?: { stride?: number; speed?: number; tilts?: { fp?: number; mer?: number; br?: number } }
  /** The real videos (only while the check is open; videos never leave the phone) */
  videos?: { side?: VidSrc; front?: VidSrc }
  /** The behind clip's skeleton (for side bend and elbow height), saved with every check */
  front?: { clip: Clip; ev: Events }
  onClose: () => void
}) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  useBackClose(onClose)
  const s = sides(throws)
  const PRESETS = presetsFor(throws)
  const F = clip.frames
  // Tracks are already cleaned when the video is read, so the numbers here match the report exactly
  const F2 = F
  const fClip = front?.clip || videos?.front?.clip
  const fEv = front?.ev || videos?.front?.ev
  const B2 = fClip ? fClip.frames : null
  const [card, setCard] = useState<Card>('tilt')
  const [i, setI] = useState(ev.fp)
  const [mode, setMode] = useState<'3d' | 'side' | 'front'>('3d')
  const vcv = useRef<HTMLCanvasElement | null>(null)
  const src = mode === '3d' ? null : videos?.[mode] || null
  /** Frame of the chosen video that lines up with replay frame i (lined up on foot plant) */
  /** Behind-clip frame that lines up with side frame k (matched on foot plant) */
  const frontAt = (k: number) => {
    const fc = front || (videos?.front ? { clip: videos.front.clip, ev: videos.front.ev } : null)
    if (!fc) return 0
    const G = fc.clip.frames
    // layback: the same frame the report measured, so both show the same number
    if (k === merIndex(F, ev)) return merIndex(G, fc.ev)
    const t = F[k].t - F[ev.fp].t + (G[fc.ev.fp]?.t ?? 0)
    let best = 0
    G.forEach((g, j) => {
      if (Math.abs(g.t - t) < Math.abs(G[best].t - t)) best = j
    })
    return best
  }
  const srcIdx = !src ? 0 : mode === 'side' ? i : frontAt(i)
  const [view, setView] = useState({ yaw: PRESETS[3].yaw, pitch: PRESETS[3].pitch, key: 'Free' })
  const [playing, setPlaying] = useState(false)
  /** shadow of the 90 mph average over his body, at the moments it's measured */
  const [avg, setAvg] = useState(false)
  const cv = useRef<HTMLCanvasElement | null>(null)
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)

  // The 3D scene: both phones combined, bones held to one length, feet on the slope. Home is +X, up is +Y.
  // (Saved checks come back as fps 0 and older ones were never cleaned, so clean those first.)
  const scene = useMemo<Scene>(() => {
    const ready = (c: Clip) => (c.fps === 0 ? cleanAndFilterClip(c) : c)
    return buildScene({ side: ready(clip), ev, front: fClip && fEv ? { clip: ready(fClip), ev: fEv } : null, throws, heightIn })
  }, [clip, ev, fClip, fEv, throws, heightIn])

  // ---- Measurement cards: live values on every frame, drawn on the figure ----
  const dirX: 1 | -1 = F[ev.fp].p[s.lead.an].x >= F[ev.fp].p[s.back.an].x ? 1 : -1
  const gloveX: 1 | -1 = throws === 'R' ? -1 : 1 // behind view
  const H0 = bodySizePx(clip, ev.pkh)
  const mPerPx = (heightIn * 0.0254) / H0
  const rubber = rubberPoint(F, ev, s)
  const merIdx = merIndex(F, ev)
  // Arm slot: the same frame the report measured, found on this clip by lining up foot plant
  const slot = fClip && fEv ? armSlotAt(fClip, fEv, s, throws) : null
  const slotT = slot && fClip && fEv ? F[ev.fp].t + fClip.frames[slot.i].t - fClip.frames[fEv.fp].t : F[ev.br].t
  const slotIdx = F.reduce((b, f, k) => (Math.abs(f.t - slotT) < Math.abs(F[b].t - slotT) ? k : b), ev.br)
  // At release the two phones can sit a few frames apart, which bends the 3D arm. For the Arm Slot card, draw that one
  // frame's arm from the behind view it was measured on, keeping his bone lengths.
  const world = scene.frames.slice()
  if (card === 'slot' && slot && fClip && world[slotIdx]) {
    const W = world[slotIdx].map((q) => ({ ...q }))
    const q = fClip.frames[slot.i]
    const [sh, el, wr] = [s.arm.sh, s.arm.el, s.arm.wr]
    const gap = (a: number, b: number) => Math.hypot(W[a].x - W[b].x, W[a].y - W[b].y, W[a].z - W[b].z)
    const [up, fore] = [gap(sh, el), gap(el, wr)]
    const px = Math.hypot(q.p[wr].x - q.p[sh].x, q.p[wr].y - q.p[sh].y) || 1
    // the arm is close to straight and mostly side-on to Phone #2 here, reaching a little toward home
    const m = (0.9 * (up + fore)) / px
    const put = (from: number, to: number, bone: number) => {
      let y = (q.p[from].y - q.p[to].y) * m
      let z = (q.p[to].x - q.p[from].x) * m
      const flat = Math.hypot(y, z)
      if (flat > bone) {
        y *= bone / flat
        z *= bone / flat
      }
      W[to] = { x: W[from].x + Math.sqrt(Math.max(0, bone * bone - y * y - z * z)), y: W[from].y + y, z: W[from].z + z }
    }
    put(sh, el, up)
    put(el, wr, fore)
    world[slotIdx] = W
  }
  const speedAt = (k: number): number | null => {
    const a = Math.max(0, k - 3)
    const b = Math.min(F2.length - 1, k + 3)
    const dt = F2[b].t - F2[a].t
    return dt > 0 ? ((comX(F2[b]) - comX(F2[a])) * dirX * mPerPx) / dt : null
  }
  const strideK = onMound?.stride ? onMound.stride / (strideAt(F[ev.fp], rubber, s, H0) || onMound.stride) : 1
  const speedK = (() => {
    if (!onMound?.speed) return 1
    let top = 0
    for (let q = ev.pkh; q <= ev.fp; q++) top = Math.max(top, speedAt(q) ?? 0)
    return top > 0.5 ? onMound.speed / top : 1
  })()
  // Marked rubber: the report's tilts allow for the phone's spot, so ease the live number onto them between the key moments
  const tiltGap = (k: number) => {
    if (!onMound?.tilts) return 0
    const at: [number, number][] = [[ev.pkh, 0]]
    ;([[ev.fp, onMound.tilts.fp], [merIdx, onMound.tilts.mer], [ev.br, onMound.tilts.br]] as [number, number | undefined][]).forEach(([q, v]) => {
      if (v != null && q > at[at.length - 1][0]) at.push([q, v - steady(F2, q, (f) => torsoLean(f, dirX))])
    })
    for (let i = 1; i < at.length; i++) if (k <= at[i][0]) return at[i - 1][1] + ((at[i][1] - at[i - 1][1]) * Math.max(0, k - at[i - 1][0])) / (at[i][0] - at[i - 1][0])
    return at[at.length - 1][1]
  }
  const val = (c: Card, k: number): number | null => {
    const f = F2[k]
    if (!f) return null
    if (c === 'tilt') return steady(F2, k, (q) => torsoLean(q, dirX)) + tiltGap(k)
    if (c === 'elbow') return steady(F2, k, (q) => elbowHeight(q, s))
    if (c === 'knee' && (k === ev.fp || k === ev.br)) return kneeAt(F2, s, k, k === ev.fp ? 'fp' : 'br')
    if (c === 'knee') return steady(F2, k, (q) => angle(q.p[s.lead.hip], q.p[s.lead.kn], q.p[s.lead.an]))
    if (c === 'stride') return strideAt(f, rubber, s, H0) * strideK
    if (c === 'hips') return (speedAt(k) ?? NaN) * speedK
    if (!B2) return null
    const gi = frontAt(k)
    if (!B2[gi]) return null
    if (c === 'side') return steady(B2, gi, (q) => torsoLean(q, gloveX))
    if (c === 'slot') {
      if (k === slotIdx && slot) return slot.deg
      const sh = B2[gi].p[s.arm.sh]
      const wr = B2[gi].p[s.arm.wr]
      const x = (wr.x - sh.x) * -gloveX
      return x > 0 ? (Math.atan2(sh.y - wr.y, x) * 180) / Math.PI : null
    }
    return null
  }
  const fmtV = (c: Card, v: number | null) => (v == null || !isFinite(v) ? '–' : c === 'stride' ? `${Math.round(v)}%` : c === 'hips' ? `${v.toFixed(2)} m/s` : `${Math.round(v)}°`)
  const moments: Record<Card, [string, number][]> = {
    tilt: [['PKH', ev.pkh], ['FP', ev.fp], ['Layback', merIdx], ['BR', ev.br]],
    side: [['PKH', ev.pkh], ['FP', ev.fp], ['Layback', merIdx], ['BR', ev.br]],
    knee: [['FP', ev.fp], ['BR', ev.br]],
    stride: [['FP', ev.fp]],
    elbow: [['FP', ev.fp], ['BR', ev.br]],
    slot: [['BR', slotIdx]],
    hips: [['PKH', ev.pkh], ['FP', ev.fp]],
  }
  const cardDef = CARDS.find((c) => c.key === card)!
  /** Draw the chosen card on a 2D figure (P maps joints to screen points) */
  const drawCard = (g: CanvasRenderingContext2D, P: (k: number) => P2, v: number | null, scale: number, left = false) => {
    const mid = (a: number, b: number) => ({ x: (P(a).x + P(b).x) / 2, y: (P(a).y + P(b).y) / 2 })
    const txt = fmtV(card, v)
    g.lineCap = 'round'
    if (card === 'tilt' || card === 'side') {
      const h = mid(ki(23), ki(24))
      const t = mid(ki(11), ki(12))
      const len = Math.hypot(t.x - h.x, t.y - h.y)
      g.setLineDash([6, 6])
      g.strokeStyle = '#fff'
      g.lineWidth = 2
      line(g, h, { x: h.x, y: h.y - len })
      g.setLineDash([])
      g.strokeStyle = COL.Posture
      g.lineWidth = 7 * scale
      line(g, h, t)
      label(g, t.x + (left ? -8 : 8), t.y - 6, txt, COL.Posture, '#0b1020', left)
    } else if (card === 'knee') {
      g.strokeStyle = COL.Block
      g.lineWidth = 8 * scale
      line(g, P(s.lead.hip), P(s.lead.kn))
      line(g, P(s.lead.kn), P(s.lead.an))
      label(g, P(s.lead.kn).x + 10, P(s.lead.kn).y, txt, COL.Block, '#0b1020')
    } else if (card === 'stride') {
      const a = P(s.back.an)
      const b = P(s.lead.an)
      g.strokeStyle = COL.Block
      g.lineWidth = 4 * scale
      line(g, a, b)
      dot(g, a, 5, COL.Block)
      dot(g, b, 5, COL.Block)
      label(g, (a.x + b.x) / 2 - 18, Math.max(a.y, b.y) + 22, txt, COL.Block, '#0b1020')
    } else if (card === 'slot') {
      const sh = P(s.arm.sh)
      const wr = P(s.arm.wr)
      g.setLineDash([6, 6])
      g.strokeStyle = '#fff'
      g.lineWidth = 2
      line(g, sh, { x: sh.x + (wr.x - sh.x), y: sh.y })
      g.setLineDash([])
      g.strokeStyle = COL['Arm Action']
      g.lineWidth = 6 * scale
      line(g, sh, wr)
      dot(g, sh, 5, COL['Arm Action'])
      label(g, wr.x + 8, wr.y - 6, txt, COL['Arm Action'], '#0b1020')
    } else if (card === 'elbow') {
      const sh = P(s.arm.sh)
      const h = mid(ki(23), ki(24))
      const t = mid(ki(11), ki(12))
      g.setLineDash([6, 6])
      g.strokeStyle = '#fff'
      g.lineWidth = 2
      line(g, sh, { x: sh.x + (h.x - t.x), y: sh.y + (h.y - t.y) })
      g.setLineDash([])
      g.strokeStyle = COL['Arm Action']
      g.lineWidth = 8 * scale
      line(g, sh, P(s.arm.el))
      label(g, P(s.arm.el).x + 8, P(s.arm.el).y - 6, txt, COL['Arm Action'], '#0b1020')
    } else {
      const h = mid(ki(23), ki(24))
      dot(g, h, 7, COL.CoG)
      label(g, h.x + 10, h.y + 4, txt, COL.CoG, '#0b1020')
    }
  }

  // Play at quarter speed. With a real video showing, wait for each frame to be painted
  // before moving on, so the skeleton never runs ahead of the picture.
  const painted = useRef(-1)
  const shadow = useRef(avg)
  shadow.current = avg
  useEffect(() => {
    if (!playing) return
    let alive = true
    let raf = 0
    if (!src) {
      let last = performance.now()
      let t = F[i].t
      // with the shadow on, hold at every moment it shows, long enough to compare
      const stops = [...new Set([ev.fp, merIdx, ev.br])].filter((k) => k > i).sort((a, b) => a - b)
      let hold = 0
      const step = (now: number) => {
        if (now < hold) {
          last = now
          raf = requestAnimationFrame(step)
          return
        }
        t += ((now - last) / 1000) * 0.25
        last = now
        let j = i
        while (j < F.length - 1 && F[j + 1].t <= t) j++
        if (stops.length && j >= stops[0]) {
          const at = stops.shift()!
          if (shadow.current) {
            j = at
            t = F[at].t
            hold = now + 2500
          }
        }
        if (j >= F.length - 1) {
          setI(F.length - 1)
          setPlaying(false)
          return
        }
        setI(j)
        raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
      return () => cancelAnimationFrame(raf)
    }
    ;(async () => {
      let j = i
      while (alive && j < F.length - 1) {
        const t0 = performance.now()
        j++
        setI(j)
        const want = mode === 'side' ? j : frontAt(j)
        while (alive && painted.current !== want && performance.now() - t0 < 600) await new Promise((r) => setTimeout(r, 8))
        const wait = (F[j].t - F[j - 1].t) * 4000 - (performance.now() - t0)
        if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      }
      if (alive) setPlaying(false)
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  // Video modes: paint the real frame, then the skeleton and card on top of that same frame
  useEffect(() => {
    const c = vcv.current
    const o = cv.current
    const C = src?.clip
    const f = C?.frames[srcIdx]
    if (!src || !C || !c || !o || f?.ct == null) return
    const k = Math.min(1, 900 / Math.max(C.width, C.height))
    sizeTo(c, Math.round(C.width * k), Math.round(C.height * k))
    let off = false
    paintMoment(f, src.video, C.way, c, () => off).then(() => {
      if (off) return
      const dpr = window.devicePixelRatio || 1
      const W = o.clientWidth
      const Hh = o.clientHeight
      sizeTo(o, Math.round(W * dpr), Math.round(Hh * dpr))
      const g = o.getContext('2d')
      if (!g) return
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W, Hh)
      const sc = Math.min(W / C.width, Hh / C.height)
      const ox = (W - C.width * sc) / 2
      const oy = (Hh - C.height * sc) / 2
      const SF = mode === 'side' ? F2 : B2 || C.frames
      const fr = SF[srcIdx] || f
      const Pp = (j: number) => ({ x: ox + fr.p[j].x * sc, y: oy + fr.p[j].y * sc })
      drawBody(g, Pp, s, 4)
      if (cardDef.cam === mode) drawCard(g, Pp, val(card, i), 0.8)
      painted.current = srcIdx
    })
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, srcIdx, card])

  useEffect(() => {
    const c = cv.current
    if (!c || src) return
    const dpr = window.devicePixelRatio || 1
    const W = c.clientWidth
    const Hh = c.clientHeight
    sizeTo(c, Math.round(W * dpr), Math.round(Hh * dpr))
    const g = c.getContext('2d')
    if (!g) return
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, Hh)
    const cy = Math.cos(view.yaw)
    const sy = Math.sin(view.yaw)
    const cp = Math.cos(view.pitch)
    const sp = Math.sin(view.pitch)
    // wide enough for leg lift through landing without cutting him off
    const scale = Math.min(W / 3.4, Hh / 2.8)
    // Slight perspective: nearer parts draw a little bigger
    const D = 5.5
    const proj = (p: V3): P3 => {
      const x = p.x - 1
      const xr = x * cy + p.z * sy
      const zr = -x * sy + p.z * cy
      const yr = p.y * cp - zr * sp
      const near = zr * cp + p.y * sp
      const k = D / Math.max(1.8, D - near)
      return { x: W / 2 + xr * scale * k, y: Hh * 0.72 - yr * scale * k, z: near, s: k }
    }
    const onGround = (x: number, z: number) => proj({ x, y: scene.groundY(x), z })
    // Mound surface, rubber (square to home) and the line to home
    g.lineWidth = 1
    g.strokeStyle = '#334155'
    for (let x = -0.5; x <= 2.51; x += 0.25) line(g, onGround(x, -1), onGround(x, 1))
    for (let z = -1; z <= 1.01; z += 0.25) for (let x = -0.5; x < 2.49; x += 0.25) line(g, onGround(x, z), onGround(x + 0.25, z))
    g.strokeStyle = '#64748b'
    g.lineWidth = 2
    for (let x = 0; x < 2.49; x += 0.25) line(g, onGround(x, 0), onGround(x + 0.25, 0))
    g.strokeStyle = '#fff'
    g.lineWidth = 5
    line(g, onGround(0, -0.3), onGround(0, 0.3))
    // CoG: hip path with PKH / FP / BR dots
    const hip = (k: number) => {
      const w = world[k]
      return { x: (w[ki(23)].x + w[ki(24)].x) / 2, y: (w[ki(23)].y + w[ki(24)].y) / 2, z: (w[ki(23)].z + w[ki(24)].z) / 2 }
    }
    g.setLineDash([5, 5])
    g.strokeStyle = COL.CoG
    g.lineWidth = 3
    g.beginPath()
    world.forEach((_, k) => {
      const q = proj(hip(k))
      if (k === 0) g.moveTo(q.x, q.y)
      else g.lineTo(q.x, q.y)
    })
    g.stroke()
    g.setLineDash([])
    // Lefties from his chest side move right to left, so labels flip too
    const homeLeft = cy < -0.3
    // Ghost torsos at the key frames
    const ghosts: [number, string, number | undefined][] = [
      [ev.pkh, 'PKH', tilts.pkh],
      [ev.fp, 'FP', tilts.fp],
      [ev.br, 'BR', tilts.br],
    ]
    // one comparison at a time: his other moments step aside for the average
    if (card === 'tilt' && !avg) ghosts.forEach(([k, lab, tv]) => {
      const w = world[k]
      const h = proj(hip(k))
      const sh = proj({ x: (w[ki(11)].x + w[ki(12)].x) / 2, y: (w[ki(11)].y + w[ki(12)].y) / 2, z: (w[ki(11)].z + w[ki(12)].z) / 2 })
      g.globalAlpha = k === i ? 1 : 0.35
      g.strokeStyle = COL.Posture
      g.lineWidth = 6
      line(g, h, sh)
      g.globalAlpha = 1
      dot(g, h, 6, COL.CoG)
      // the frame being looked at already shows its live number
      if (k !== i) label(g, sh.x + (homeLeft ? -6 : 6), sh.y - 10, `${lab}${tv != null ? ` ${Math.round(tv)}°` : ''}`, 'rgba(251,191,36,0.35)', '#fde68a', homeLeft)
    })
    // Shadow on the ground, then the body from back to front
    const W3 = world[i]
    const flat = W3.map((p) => onGround(p.x, p.z))
    g.strokeStyle = 'rgba(0,0,0,0.28)'
    g.lineCap = 'round'
    g.lineWidth = 7
    g.beginPath()
    bodySegs(s, 6).forEach(({ a, b }) => {
      const p = midOf(flat, a)
      const q = midOf(flat, b)
      g.moveTo(p.x, p.y)
      g.lineTo(q.x, q.y)
    })
    g.stroke()
    const P = W3.map(proj)
    let tags = () => {}
    if (avg) {
      const size = heightIn * 0.0254
      let G: Body | null = { P: W3, head: scene.heads[i] }
      const main: [number[], number[]][] = []
      const move = (k: GhostKey, v: number | null) => {
        if (G && v != null && isFinite(v)) G = ghostBody(k, G, s, v, size)
      }
      const trunk: [number[], number[]] = [[ki(23), ki(24)], [ki(11), ki(12)]]
      if (i === ev.fp && card === 'stride') move('stride', val('stride', i))
      else if (i === ev.fp) {
        move('shoulder_abd_fp', val('elbow', i))
        move('torso_tilt_fp', val('tilt', i))
        main.push(trunk, [[s.arm.sh], [s.arm.el]], [[s.arm.el], [s.arm.wr]])
      } else if (i === merIdx) {
        move('torso_tilt_mer', val('tilt', i))
        main.push(trunk)
      } else if (i === ev.br) {
        move('knee_ext', (val('knee', ev.br) ?? NaN) - (val('knee', ev.fp) ?? NaN))
        main.push([[s.lead.hip], [s.lead.kn]], [[s.lead.kn], [s.lead.an]])
      } else G = null
      if (G) {
        const A = G.P.map(proj)
        const h = proj(G.head)
        const path = (list: [number[], number[]][], color: string, lw: number) => {
          g.strokeStyle = color
          g.lineWidth = lw
          g.beginPath()
          list.forEach(([a, b]) => {
            const p = midOf(A, a)
            const q = midOf(A, b)
            g.moveTo(p.x, p.y)
            g.lineTo(q.x, q.y)
          })
          if (list !== main) {
            const r = scene.headR * scale * 0.6
            g.moveTo(h.x + r, h.y)
            g.arc(h.x, h.y, r, 0, Math.PI * 2)
          }
          g.stroke()
        }
        g.lineJoin = 'round'
        path(bodySegs(s, 6).map((q) => [q.a, q.b]), 'rgba(255,255,255,0.2)', 15)
        path(main, 'rgba(255,255,255,0.6)', 12)
        const flip = homeLeft ? -1 : 1
        const nk = midOf(A, [ki(11), ki(12)])
        const avgOf = (k: GhostKey) => fmtElite(METRICS.find((m) => m.key === k)!)
        // over his body, so a number never hides behind it
        tags = () => {
          if (i === ev.fp && card !== 'stride') {
            const e = A[s.arm.wr]
            label(g, e.x - 10 * flip, e.y - 8, `Arm ${avgOf('shoulder_abd_fp')}`, '#fff', '#0b1020', !homeLeft)
            label(g, nk.x - 14 * flip, nk.y + 46, `Tilt ${avgOf('torso_tilt_fp')}`, '#fff', '#0b1020', !homeLeft)
          } else if (i === ev.br) label(g, A[s.lead.kn].x + 14 * flip, A[s.lead.kn].y + 4, `Knee +${avgOf('knee_ext')}`, '#fff', '#0b1020', homeLeft)
          else if (i === merIdx) label(g, nk.x - 14 * flip, nk.y + 46, `Tilt ${avgOf('torso_tilt_mer')}`, '#fff', '#0b1020', !homeLeft)
        }
      }
    }
    drawBody3(g, P, s, 6, proj(scene.heads[i]), scene.headR * scale)
    drawCard(g, (k) => P[k], val(card, i), 1, homeLeft)
    tags()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, view, mode, scene, F, clip.width, clip.height, ev, s, tilts, src, srcIdx, card, avg])

  const onDown = (e: React.PointerEvent) => {
    if (mode !== '3d') return
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch }
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    setView({ yaw: d.yaw - (e.clientX - d.x) * 0.01, pitch: Math.max(-0.1, Math.min(1.5, d.pitch + (e.clientY - d.y) * 0.01)), key: 'Free' })
  }
  const total = F[F.length - 1].t - F[0].t || 1
  const pos = (k: number) => `${((F[k].t - F[0].t) / total) * 100}%`
  const jump = (k: number) => {
    setPlaying(false)
    setI(Math.max(0, Math.min(F.length - 1, k)))
  }

  return createPortal(
    <div ref={page} className="gen-page fixed inset-0 z-[75] bg-[#0b1020] text-white flex flex-col overflow-y-auto">
      <div className="sticky top-0 z-30 bg-[#0b1020] flex items-center px-4 pt-4 pb-2.5" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
        <div className="flex-1">
          <div className="text-[11px] font-extrabold tracking-wider text-blue-300">MECHANICS CHECK</div>
          <div className="text-2xl font-black">Replay</div>
        </div>
        <CloseX onClick={onClose} tone="dark" />
      </div>
      <div className="flex gap-2 px-3.5 pb-2.5 items-center">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/10 w-[210px]">
          {(['3d', 'side', 'front'] as const).map((m) => (
            <button key={m} type="button" disabled={m !== '3d' && !videos?.[m]} onClick={() => setMode(m)} className={`h-8 rounded-lg text-[11px] font-black cursor-pointer disabled:opacity-40 leading-tight ${mode === m ? 'bg-white text-[#0b1020]' : ''}`}>
              {m === '3d' ? '3D' : m === 'side' ? 'Video #1' : 'Video #2'}
            </button>
          ))}
        </div>
        <div className="flex-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] font-extrabold text-slate-300">
          {BUCKETS.map((b) => (
            <span key={b.name}>
              <span className="inline-block w-2.5 h-1 rounded-sm align-[2px]" style={{ background: b.color }} /> {b.name}
            </span>
          ))}
        </div>
      </div>
      <div className="relative mx-3.5 rounded-2xl overflow-hidden bg-slate-900" style={{ height: 'min(56vh, max(440px, 62vw))' }}>
        {src && <canvas ref={vcv} className="absolute inset-0 w-full h-full object-contain" aria-hidden="true" />}
        {src && <div className="absolute right-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-extrabold">{mode === 'side' ? 'Phone Location #1 · Chest Side' : 'Phone Location #2 · Behind'}</div>}
        <canvas ref={cv} className="absolute inset-0 w-full h-full touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} />
        <div className="absolute left-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-xs font-black">{avg && mode === '3d' && [ev.fp, merIdx, ev.br].includes(i) ? (i === ev.fp ? 'Foot Plant' : i === ev.br ? 'Release' : 'Layback') : i === ev.pkh ? 'PKH' : i === ev.fp ? 'FP' : i === ev.br ? 'BR' : `${(F[i].t - F[0].t).toFixed(2)} s`}</div>
        {mode === '3d' && (
          <>
            <div className="absolute right-3 top-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-extrabold text-slate-300">
              <RotateCw className="w-3.5 h-3.5" /> Drag to Rotate
            </div>
            <div className="absolute left-2.5 right-2.5 bottom-2.5 grid grid-cols-4 gap-1.5">
              {PRESETS.map((p) => (
                <button key={p.key} type="button" onClick={() => setView({ yaw: p.yaw, pitch: p.pitch, key: p.key })} className={`h-8 rounded-lg text-[11px] font-black cursor-pointer ${view.key === p.key ? 'bg-white text-[#0b1020]' : 'bg-black/55'}`}>
                  {p.key}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {mode === '3d' && (
        <button
          type="button"
          aria-pressed={avg}
          onClick={() => {
            if (!avg && ![ev.fp, merIdx, ev.br].includes(i)) jump(card === 'knee' ? ev.br : ev.fp)
            setAvg(!avg)
          }}
          className={`mx-3.5 mt-2 min-h-11 rounded-2xl text-[13px] font-black flex items-center justify-center gap-2 cursor-pointer ${avg ? 'bg-white text-[#0b1020]' : 'bg-white/10'}`}
        >
          <span className={`w-3 h-1.5 rounded-full ${avg ? 'bg-slate-400' : 'bg-white/60'}`} /> {avg ? 'Hide 90 MPH Avg' : 'Show 90 MPH Avg'}
        </button>
      )}
      {!videos?.side && !videos?.front && mode === '3d' && <div className="mx-4 mt-2 text-[11px] font-semibold text-slate-400">Videos stay on the phone that filmed them, so saved reports replay the skeleton and keep one foot plant picture.</div>}
      <div className="mx-3.5 mt-3.5">
        <div className="relative h-9">
          <input type="range" min={0} max={F.length - 1} value={i} onChange={(e) => jump(Number(e.target.value))} aria-label="Frame" className="absolute inset-x-0 top-3 w-full accent-white" />
          {([['PKH', ev.pkh], ['FP', ev.fp], ['BR', ev.br]] as [string, number][]).map(([lab, k]) => (
            <button key={lab} type="button" onClick={() => jump(k)} className={`absolute -top-0.5 ${lab === 'FP' ? '-translate-x-full pr-0.5' : lab === 'BR' ? 'pl-0.5' : '-translate-x-1/2'} text-[10px] font-black text-blue-200 cursor-pointer`} style={{ left: pos(k) }}>
              {lab}
            </button>
          ))}
        </div>
        <div className="text-center text-[11px] font-bold text-slate-400">{KEY_LEGEND.split(' · AE')[0]}</div>
        <div className="flex items-center justify-center gap-3.5 mt-2">
          <button type="button" aria-label="Back one frame" onClick={() => jump(i - 1)} className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={() => (i >= F.length - 1 ? (setI(0), setPlaying(true)) : setPlaying(!playing))} className="w-14 h-14 rounded-full bg-[#1746b8] flex items-center justify-center cursor-pointer">
            {playing ? <Pause className="w-6 h-6" fill="currentColor" /> : <Play className="w-6 h-6" fill="currentColor" />}
          </button>
          <button type="button" aria-label="Forward one frame" onClick={() => jump(i + 1)} className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
            <ChevronRight className="w-5 h-5" />
          </button>
          <span className="px-2.5 py-1.5 rounded-lg bg-white/10 text-xs font-black">¼×</span>
        </div>
      </div>
      <div className="mt-3 mb-6">
        <div className="px-4 text-[11px] font-black tracking-wider text-slate-400">MEASUREMENTS · TAP ONE TO SHOW IT</div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar px-3.5 pt-2 pb-1 snap-x">
          {CARDS.map((c) => {
            const on = c.key === card
            const need = c.cam === 'front' && !B2
            return (
              <button
                key={c.key}
                type="button"
                disabled={need}
                aria-pressed={on}
                onClick={() => {
                  setCard(c.key)
                  if (c.key === 'slot') {
                    // only means something at release, seen from behind
                    setPlaying(false)
                    setI(slotIdx)
                  }
                  if (mode === '3d') setView(c.key === 'slot' ? { yaw: Math.PI / 2, pitch: 0.08, key: 'Behind' } : c.cam === 'front' ? { yaw: PRESETS[1].yaw, pitch: PRESETS[1].pitch, key: 'Front' } : { yaw: PRESETS[0].yaw, pitch: PRESETS[0].pitch, key: 'Side' })
                  else if (videos?.[c.cam]) setMode(c.cam)
                }}
                className={`snap-start shrink-0 w-[168px] text-left rounded-2xl p-3 cursor-pointer disabled:opacity-40 ${on ? 'bg-white text-[#0b1020]' : 'bg-white/10'}`}
              >
                <div className="text-[13px] font-black leading-tight">{c.name}</div>
                <div className={`text-[10px] font-bold ${on ? 'text-slate-500' : 'text-slate-400'}`}>
                  {c.cam === 'side' ? 'Phone #1' : 'Phone #2'} · Now {fmtV(c.key, val(c.key, i))}
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 mt-2">
                  {moments[c.key].map(([lab, k]) => (
                    <span
                      key={lab}
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation()
                        setCard(c.key)
                        jump(k)
                      }}
                      className={`rounded-lg px-1.5 py-1 ${i === k ? 'bg-amber-400 text-[#0b1020]' : on ? 'bg-slate-100' : 'bg-white/10'}`}
                    >
                      <span className="block text-[9px] font-black opacity-70">{lab}</span>
                      <span className="block text-sm font-black tabular-nums">{fmtV(c.key, val(c.key, k))}</span>
                    </span>
                  ))}
                </div>
                <div className={`text-[10px] font-semibold mt-1.5 ${on ? 'text-slate-500' : 'text-slate-400'}`}>{c.avg ? `90 mph avg: ${c.avg}` : '0° = sidearm · no mph'}</div>
              </button>
            )
          })}
        </div>
        {mode !== '3d' && cardDef.cam !== mode && <div className="px-4 pt-1 text-[11px] font-semibold text-slate-400">{cardDef.name} is measured on Video #{cardDef.cam === 'side' ? 1 : 2}.</div>}
      </div>
    </div>,
    document.body,
  )
}

type P2 = { x: number; y: number }
/** A projected point: z = how near to the viewer, s = perspective size */
export type P3 = P2 & { z: number; s: number }
/** Only resize a canvas when it really changed: resizing throws away and rebuilds its memory */
export function sizeTo(c: HTMLCanvasElement, w: number, h: number) {
  if (c.width !== w) c.width = w
  if (c.height !== h) c.height = h
}
/** Every body line, colored by area. a and b are one joint, or two joints to use the middle of. */
function bodySegs(s: ReturnType<typeof sides>, w: number): { a: number[]; b: number[]; c: string; w: number }[] {
  const L = s.glove.sh === ki(11)
  const gEl = L ? ki(13) : ki(14)
  const gWr = L ? ki(15) : ki(16)
  const back = L ? { heel: ki(30), toe: ki(32) } : { heel: ki(29), toe: ki(31) }
  const seg = (a: number | number[], b: number | number[], c: string, lw = w) => ({ a: [a].flat(), b: [b].flat(), c, w: lw })
  return [
    seg(s.back.hip, s.back.kn, GREY),
    seg(s.back.kn, s.back.an, GREY),
    seg(s.back.an, back.toe, GREY, w - 2),
    seg(s.glove.sh, gEl, GREY, w - 1),
    seg(gEl, gWr, GREY, w - 1),
    seg([ki(23), ki(24)], [ki(11), ki(12)], COL.Posture, w + 1),
    seg(ki(11), ki(12), COL.Posture),
    seg(ki(23), ki(24), COL.Posture, w - 1),
    seg(s.lead.hip, s.lead.kn, COL.Block),
    seg(s.lead.kn, s.lead.an, COL.Block),
    seg(s.lead.an, s.lead.toe, COL.Block, w - 2),
    seg(s.arm.sh, s.arm.el, COL['Arm Action']),
    seg(s.arm.el, s.arm.wr, COL['Arm Action']),
  ]
}
const midOf = (P: P3[], k: number[]): P3 => {
  const n = k.length
  const sum = k.reduce((q, j) => ({ x: q.x + P[j].x / n, y: q.y + P[j].y / n, z: q.z + P[j].z / n, s: q.s + P[j].s / n }), { x: 0, y: 0, z: 0, s: 0 })
  return sum
}
/** The 3D figure: farthest parts first, each with a dark edge, so crossing limbs read clearly from any angle */
export function drawBody3(g: CanvasRenderingContext2D, P: P3[], s: ReturnType<typeof sides>, w: number, head: P3, headR: number) {
  const items: { z: number; draw: () => void }[] = bodySegs(s, w).map((q) => {
    const a = midOf(P, q.a)
    const b = midOf(P, q.b)
    const k = (a.s + b.s) / 2
    return {
      z: (a.z + b.z) / 2,
      draw: () => {
        g.strokeStyle = '#0b1020'
        g.lineWidth = q.w * k + 2.5
        line(g, a, b)
        g.strokeStyle = q.c
        g.lineWidth = q.w * k
        line(g, a, b)
      },
    }
  })
  // Neck, a life-size head, and a small nose so you can see where he's looking
  const nose = P[ki(0)]
  const neck = midOf(P, [ki(11), ki(12)])
  const r = headR * head.s
  const stroke = (a: P2, b: P2, lw: number, c: string) => {
    g.strokeStyle = '#0b1020'
    g.lineWidth = lw + 2.5
    line(g, a, b)
    g.strokeStyle = c
    g.lineWidth = lw
    line(g, a, b)
  }
  items.push({ z: (neck.z + head.z) / 2 - 0.02, draw: () => stroke(neck, head, w * head.s, GREY) })
  items.push({ z: head.z, draw: () => { dot(g, head, r + 1.5, '#0b1020'); dot(g, head, r, GREY) } })
  items.push({ z: nose.z, draw: () => { dot(g, nose, r * 0.3 + 1.5, '#0b1020'); dot(g, nose, r * 0.3, '#fff') } })
  ;[s.lead.hip, s.lead.kn, s.lead.an, s.back.kn, s.back.an, s.arm.sh, s.arm.el, s.arm.wr, s.glove.sh].forEach((k) => items.push({ z: P[k].z + 0.03, draw: () => dot(g, P[k], 3.5 * P[k].s, '#fff') }))
  g.lineCap = 'round'
  g.lineJoin = 'round'
  items.sort((a, b) => a.z - b.z).forEach((q) => q.draw())
}
export function line(g: CanvasRenderingContext2D, a: P2, b: P2) {
  g.beginPath()
  g.moveTo(a.x, a.y)
  g.lineTo(b.x, b.y)
  g.stroke()
}
export function dot(g: CanvasRenderingContext2D, p: P2, r: number, c: string) {
  g.fillStyle = c
  g.beginPath()
  g.arc(p.x, p.y, r, 0, Math.PI * 2)
  g.fill()
}
/** left = put the label on the left side of x */
export function label(g: CanvasRenderingContext2D, x: number, y: number, t: string, bg: string, fg: string, left = false) {
  g.font = '900 11px Inter, system-ui, sans-serif'
  const w = g.measureText(t).width + 12
  if (left) x -= w
  g.fillStyle = bg
  g.beginPath()
  g.roundRect(x, y - 13, w, 19, 6)
  g.fill()
  g.fillStyle = fg
  g.fillText(t, x + 6, y + 1)
}
/** Body lines color-coded by bucket: torso = Posture, lead leg = Block, throwing arm = Arm Action */
function drawBody(g: CanvasRenderingContext2D, P: (k: number) => P2, s: ReturnType<typeof sides>, w: number) {
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const seg = (a: number, b: number, c: string, lw = w) => {
    g.strokeStyle = c
    g.lineWidth = lw
    line(g, P(a), P(b))
  }
  const mid = (a: number, b: number) => ({ x: (P(a).x + P(b).x) / 2, y: (P(a).y + P(b).y) / 2 })
  // back leg + glove arm (grey)
  seg(s.back.hip, s.back.kn, GREY)
  seg(s.back.kn, s.back.an, GREY)
  const gEl = s.glove.sh === ki(11) ? ki(13) : ki(14)
  const gWr = s.glove.sh === ki(11) ? ki(15) : ki(16)
  seg(s.glove.sh, gEl, GREY, w - 1)
  seg(gEl, gWr, GREY, w - 1)
  // torso (Posture)
  g.strokeStyle = COL.Posture
  g.lineWidth = w + 1
  line(g, mid(ki(23), ki(24)), mid(ki(11), ki(12)))
  seg(ki(11), ki(12), COL.Posture)
  seg(ki(23), ki(24), COL.Posture, w - 1)
  // lead leg (Block)
  seg(s.lead.hip, s.lead.kn, COL.Block)
  seg(s.lead.kn, s.lead.an, COL.Block)
  seg(s.lead.an, s.lead.toe, COL.Block, w - 2)
  // throwing arm (Arm Action)
  seg(s.arm.sh, s.arm.el, COL['Arm Action'])
  seg(s.arm.el, s.arm.wr, COL['Arm Action'])
  // head + joints
  const nose = P(ki(0))
  dot(g, nose, w * 1.8, GREY)
  ;[s.lead.hip, s.lead.kn, s.lead.an, s.back.kn, s.back.an, s.arm.sh, s.arm.el, s.arm.wr, s.glove.sh].forEach((k) => dot(g, P(k), 3.5, '#fff'))
}
