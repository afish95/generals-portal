'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCw } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { paintFrame, seek } from '@/lib/pose'
import { BUCKETS, KEY_LEGEND, angle, heightPx, hipMid, ki, shMid, sides, torsoLean, type Clip, type Events, type Frame, type Pt } from '@/lib/mechanics'

type V3 = { x: number; y: number; z: number }
const COL = Object.fromEntries(BUCKETS.map((b) => [b.name, b.color])) as Record<string, string>
const GREY = '#cbd5e1'
const PRESETS: { key: string; yaw: number; pitch: number }[] = [
  { key: 'Side', yaw: 0, pitch: 0.08 },
  { key: 'Front', yaw: -Math.PI / 2, pitch: 0.08 },
  { key: 'Top', yaw: 0, pitch: 1.45 },
  { key: 'Free', yaw: -0.65, pitch: 0.3 },
]

/** Smooth joint tracks over neighboring frames (weights 1..r+1..1) so the figure doesn't jitter. Display only. */
function smoothFrames(F: Frame[], r: number): Frame[] {
  if (r < 1 || F.length < 3) return F
  const avg = (get: (f: Frame) => Pt[] | undefined, i: number, k: number) => {
    let x = 0
    let y = 0
    let zz = 0
    let w = 0
    for (let d = -r; d <= r; d++) {
      const f = F[i + d]
      const q = f && get(f)?.[k]
      if (!q) continue
      const wt = r + 1 - Math.abs(d)
      x += q.x * wt
      y += q.y * wt
      zz += (q.z || 0) * wt
      w += wt
    }
    return { x: x / w, y: y / w, z: zz / w }
  }
  return F.map((f, i) => ({
    ...f,
    p: f.p.map((q, k) => ({ ...q, ...avg((g) => g.p, i, k) })),
    w: f.w ? f.w.map((q, k) => ({ ...q, ...avg((g) => g.w, i, k) })) : f.w,
  }))
}

type Card = 'tilt' | 'side' | 'knee' | 'stride' | 'elbow' | 'hips'
const CARDS: { key: Card; name: string; cam: 'side' | 'front'; avg: string }[] = [
  { key: 'tilt', name: 'Torso Forward Tilt', cam: 'side', avg: 'FP 1° · Layback 25°' },
  { key: 'side', name: 'Torso Side Bend', cam: 'front', avg: 'FP −2° · Layback 23°' },
  { key: 'knee', name: 'Front Knee', cam: 'side', avg: 'Straightens 10° FP → BR' },
  { key: 'stride', name: 'Stride', cam: 'side', avg: '78% of height' },
  { key: 'elbow', name: 'Elbow Height', cam: 'front', avg: 'FP 84°' },
  { key: 'hips', name: 'Hip Speed', cam: 'side', avg: 'PKH 0.33 · Max 2.72 m/s' },
]

/** 3D replay of the side clip (MediaPipe world joints + hip travel), with a video + skeleton view while the clip is still on this phone. */
type VidSrc = { video: HTMLVideoElement; clip: Clip; ev: Events }

export default function MechReplay({
  clip,
  ev,
  throws,
  heightIn,
  tilts,
  videos,
  front,
  onClose,
}: {
  clip: Clip
  ev: Events
  throws: 'R' | 'L'
  heightIn: number
  tilts: { pkh?: number; fp?: number; br?: number }
  /** The real videos (only while the check is open; videos never leave the phone) */
  videos?: { side?: VidSrc; front?: VidSrc }
  /** The behind clip's skeleton (for side bend and elbow height), saved with every check */
  front?: { clip: Clip; ev: Events }
  onClose: () => void
}) {
  const s = sides(throws)
  const F = clip.frames
  // Smoothed copies for drawing (3D a little more than the video overlay)
  const F3 = useMemo(() => smoothFrames(F, 3), [F])
  const F2 = useMemo(() => smoothFrames(F, 1), [F])
  const fClip = front?.clip || videos?.front?.clip
  const B2 = useMemo(() => (fClip ? smoothFrames(fClip.frames, 1) : null), [fClip])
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
  const cv = useRef<HTMLCanvasElement | null>(null)
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)

  // World skeletons placed on the mound: home is +X, up is +Y
  const world = useMemo(() => {
    const f0 = F[0]
    const dirX = F[ev.fp].p[s.lead.an].x >= F[ev.fp].p[s.back.an].x ? 1 : -1
    const H = heightPx(f0) || 1
    const m = (heightIn * 0.0254) / H
    const ground = Math.max(f0.p[ki(27)].y, f0.p[ki(28)].y)
    const x0 = Math.min(f0.p[ki(27)].x * dirX, f0.p[ki(28)].x * dirX)
    return F3.map((f) => {
      const hm = hipMid(f)
      const T = { x: (hm.x * dirX - x0) * m, y: (ground - hm.y) * m }
      const pts: V3[] = f.w && f.w.length
        ? f.w.map((p: Pt) => ({ x: p.x * dirX + T.x, y: -p.y + T.y, z: -(p.z || 0) }))
        : f.p.map((p: Pt) => ({ x: (p.x * dirX - x0) * m, y: (ground - p.y) * m, z: 0 }))
      return pts
    })
  }, [F, F3, ev.fp, heightIn, s.lead.an, s.back.an])

  // ---- Measurement cards: live values on every frame, drawn on the figure ----
  const dirX: 1 | -1 = F[ev.fp].p[s.lead.an].x >= F[ev.fp].p[s.back.an].x ? 1 : -1
  const gloveX: 1 | -1 = throws === 'R' ? -1 : 1 // behind view
  const H0 = heightPx(F[0]) || 1
  const mPerPx = (heightIn * 0.0254) / H0
  const merIdx = (() => {
    let k = ev.br
    while (k > ev.fp && F[ev.br].t - F[k].t < 0.03) k--
    return k
  })()
  const val = (c: Card, k: number): number | null => {
    const f = F2[k]
    if (!f) return null
    if (c === 'tilt') return torsoLean(f, dirX)
    if (c === 'knee') return angle(f.p[s.lead.hip], f.p[s.lead.kn], f.p[s.lead.an])
    if (c === 'stride') return (Math.abs(f.p[s.lead.an].x - f.p[s.back.an].x) / H0) * 100
    if (c === 'hips') {
      const a = Math.max(0, k - 3)
      const b = Math.min(F2.length - 1, k + 3)
      const dt = F2[b].t - F2[a].t
      return dt > 0 ? ((hipMid(F2[b]).x - hipMid(F2[a]).x) * dirX * mPerPx) / dt : null
    }
    if (!B2) return null
    const g = B2[frontAt(k)]
    if (!g) return null
    if (c === 'side') return torsoLean(g, gloveX)
    const sh = g.p[s.arm.sh]
    const hm = hipMid(g)
    const sm = shMid(g)
    return angle({ ...sh, x: sh.x + (hm.x - sm.x), y: sh.y + (hm.y - sm.y) }, sh, g.p[s.arm.el])
  }
  const fmtV = (c: Card, v: number | null) => (v == null || !isFinite(v) ? '–' : c === 'stride' ? `${Math.round(v)}%` : c === 'hips' ? `${v.toFixed(2)} m/s` : `${Math.round(v)}°`)
  const moments: Record<Card, [string, number][]> = {
    tilt: [['PKH', ev.pkh], ['FP', ev.fp], ['Layback', merIdx], ['BR', ev.br]],
    side: [['PKH', ev.pkh], ['FP', ev.fp], ['Layback', merIdx], ['BR', ev.br]],
    knee: [['FP', ev.fp], ['BR', ev.br]],
    stride: [['FP', ev.fp]],
    elbow: [['FP', ev.fp], ['BR', ev.br]],
    hips: [['PKH', ev.pkh], ['FP', ev.fp]],
  }
  const cardDef = CARDS.find((c) => c.key === card)!
  /** Draw the chosen card on a 2D figure (P maps joints to screen points) */
  const drawCard = (g: CanvasRenderingContext2D, P: (k: number) => P2, v: number | null, scale: number) => {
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
      label(g, t.x + 8, t.y - 6, txt, COL.Posture, '#0b1020')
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
  useEffect(() => {
    if (!playing) return
    let alive = true
    let raf = 0
    if (!src) {
      let last = performance.now()
      let t = F[i].t
      const step = (now: number) => {
        t += ((now - last) / 1000) * 0.25
        last = now
        let j = i
        while (j < F.length - 1 && F[j + 1].t <= t) j++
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
    c.width = Math.round(C.width * k)
    c.height = Math.round(C.height * k)
    let off = false
    seek(src.video, f.ct).then(() => {
      if (off) return
      paintFrame(src.video, C.way, c)
      const dpr = window.devicePixelRatio || 1
      const W = o.clientWidth
      const Hh = o.clientHeight
      o.width = W * dpr
      o.height = Hh * dpr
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
    c.width = W * dpr
    c.height = Hh * dpr
    const g = c.getContext('2d')
    if (!g) return
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, Hh)
    const cy = Math.cos(view.yaw)
    const sy = Math.sin(view.yaw)
    const cp = Math.cos(view.pitch)
    const sp = Math.sin(view.pitch)
    const scale = Math.min(W, Hh) / 2.6
    const proj = (p: V3) => {
      const x = p.x - 1
      const xr = x * cy + p.z * sy
      const zr = -x * sy + p.z * cy
      const yr = p.y * cp - zr * sp
      return { x: W / 2 + xr * scale, y: Hh * 0.72 - yr * scale }
    }
    // Ground grid, rubber (square to home) and the line to home
    g.lineWidth = 1
    g.strokeStyle = '#334155'
    for (let x = -0.5; x <= 2.51; x += 0.25) line(g, proj({ x, y: 0, z: -1 }), proj({ x, y: 0, z: 1 }))
    for (let z = -1; z <= 1.01; z += 0.25) line(g, proj({ x: -0.5, y: 0, z }), proj({ x: 2.5, y: 0, z }))
    g.strokeStyle = '#64748b'
    g.lineWidth = 2
    line(g, proj({ x: 0, y: 0, z: 0 }), proj({ x: 2.5, y: 0, z: 0 }))
    g.strokeStyle = '#fff'
    g.lineWidth = 5
    line(g, proj({ x: 0, y: 0, z: -0.3 }), proj({ x: 0, y: 0, z: 0.3 }))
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
    // Ghost torsos at the key frames
    const ghosts: [number, string, number | undefined][] = [
      [ev.pkh, 'PKH', tilts.pkh],
      [ev.fp, 'FP', tilts.fp],
      [ev.br, 'BR', tilts.br],
    ]
    if (card === 'tilt') ghosts.forEach(([k, lab, tv]) => {
      const w = world[k]
      const h = proj(hip(k))
      const sh = proj({ x: (w[ki(11)].x + w[ki(12)].x) / 2, y: (w[ki(11)].y + w[ki(12)].y) / 2, z: (w[ki(11)].z + w[ki(12)].z) / 2 })
      g.globalAlpha = k === i ? 1 : 0.35
      g.strokeStyle = COL.Posture
      g.lineWidth = 6
      line(g, h, sh)
      g.globalAlpha = 1
      dot(g, h, 6, COL.CoG)
      label(g, sh.x + 6, sh.y - 10, `${lab}${tv != null ? ` ${Math.round(tv)}°` : ''}`, k === i ? COL.Posture : 'rgba(251,191,36,0.35)', k === i ? '#0b1020' : '#fde68a')
    })
    const P = world[i].map(proj)
    drawBody(g, (k) => P[k], s, 6)
    drawCard(g, (k) => P[k], val(card, i), 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, view, mode, world, F, clip.width, clip.height, ev, s, tilts, src, srcIdx, card])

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

  return (
    <div className="fixed inset-0 z-[75] bg-[#0b1020] text-white flex flex-col overflow-y-auto">
      <div className="flex items-center px-4 pt-4 pb-2.5" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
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
      <div className="relative mx-3.5 rounded-2xl overflow-hidden bg-slate-900" style={{ height: 'min(56vh, 440px)' }}>
        {src && <canvas ref={vcv} className="absolute inset-0 w-full h-full object-contain" aria-hidden="true" />}
        {src && <div className="absolute right-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-extrabold">{mode === 'side' ? 'Phone Location #1 · Chest Side' : 'Phone Location #2 · Behind'}</div>}
        {!videos?.side && !videos?.front && mode === '3d' && <div className="absolute left-3 bottom-14 text-[10px] font-semibold text-slate-400">Videos stay on the phone that filmed them, so saved reports replay the skeleton only.</div>}
        <canvas ref={cv} className="absolute inset-0 w-full h-full touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} />
        <div className="absolute left-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-xs font-black">{i === ev.pkh ? 'PKH' : i === ev.fp ? 'FP' : i === ev.br ? 'BR' : `${(F[i].t - F[0].t).toFixed(2)} s`}</div>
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
      <div className="mx-3.5 mt-3.5">
        <div className="relative h-9">
          <input type="range" min={0} max={F.length - 1} value={i} onChange={(e) => jump(Number(e.target.value))} aria-label="Frame" className="absolute inset-x-0 top-3 w-full accent-white" />
          {([['PKH', ev.pkh], ['FP', ev.fp], ['BR', ev.br]] as [string, number][]).map(([lab, k]) => (
            <button key={lab} type="button" onClick={() => jump(k)} className="absolute -top-0.5 -translate-x-1/2 text-[10px] font-black text-blue-200 cursor-pointer" style={{ left: pos(k) }}>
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
                  if (mode === '3d') setView(c.cam === 'front' ? { yaw: PRESETS[1].yaw, pitch: PRESETS[1].pitch, key: 'Front' } : { yaw: PRESETS[0].yaw, pitch: PRESETS[0].pitch, key: 'Side' })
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
                <div className={`text-[10px] font-semibold mt-1.5 ${on ? 'text-slate-500' : 'text-slate-400'}`}>90 mph avg: {c.avg}</div>
              </button>
            )
          })}
        </div>
        {mode !== '3d' && cardDef.cam !== mode && <div className="px-4 pt-1 text-[11px] font-semibold text-slate-400">{cardDef.name} is measured on Video #{cardDef.cam === 'side' ? 1 : 2}.</div>}
      </div>
    </div>
  )
}

type P2 = { x: number; y: number }
function line(g: CanvasRenderingContext2D, a: P2, b: P2) {
  g.beginPath()
  g.moveTo(a.x, a.y)
  g.lineTo(b.x, b.y)
  g.stroke()
}
function dot(g: CanvasRenderingContext2D, p: P2, r: number, c: string) {
  g.fillStyle = c
  g.beginPath()
  g.arc(p.x, p.y, r, 0, Math.PI * 2)
  g.fill()
}
function label(g: CanvasRenderingContext2D, x: number, y: number, t: string, bg: string, fg: string) {
  g.font = '900 11px Inter, system-ui, sans-serif'
  const w = g.measureText(t).width + 12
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
