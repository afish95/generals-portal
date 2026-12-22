'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCw } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { paintFrame, seek } from '@/lib/pose'
import { BUCKETS, KEY_LEGEND, heightPx, hipMid, ki, sides, type Clip, type Events, type Pt } from '@/lib/mechanics'

type V3 = { x: number; y: number; z: number }
const COL = Object.fromEntries(BUCKETS.map((b) => [b.name, b.color])) as Record<string, string>
const GREY = '#cbd5e1'
const PRESETS: { key: string; yaw: number; pitch: number }[] = [
  { key: 'Side', yaw: 0, pitch: 0.08 },
  { key: 'Front', yaw: -Math.PI / 2, pitch: 0.08 },
  { key: 'Top', yaw: 0, pitch: 1.45 },
  { key: 'Free', yaw: -0.65, pitch: 0.3 },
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
  onClose,
}: {
  clip: Clip
  ev: Events
  throws: 'R' | 'L'
  heightIn: number
  tilts: { pkh?: number; fp?: number; br?: number }
  /** The real videos (only while the check is open; videos never leave the phone) */
  videos?: { side?: VidSrc; front?: VidSrc }
  onClose: () => void
}) {
  const s = sides(throws)
  const F = clip.frames
  const [i, setI] = useState(ev.fp)
  const [mode, setMode] = useState<'3d' | 'side' | 'front'>('3d')
  const vcv = useRef<HTMLCanvasElement | null>(null)
  const src = mode === '3d' ? null : videos?.[mode] || null
  /** Frame of the chosen video that lines up with replay frame i (lined up on foot plant) */
  const srcIdx = (() => {
    if (!src) return 0
    if (mode === 'side') return i
    const G = src.clip.frames
    const t = F[i].t - F[ev.fp].t + (G[src.ev.fp]?.t ?? 0)
    let best = 0
    G.forEach((g, k) => {
      if (Math.abs(g.t - t) < Math.abs(G[best].t - t)) best = k
    })
    return best
  })()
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
    return F.map((f) => {
      const hm = hipMid(f)
      const T = { x: (hm.x * dirX - x0) * m, y: (ground - hm.y) * m }
      const pts: V3[] = f.w && f.w.length
        ? f.w.map((p: Pt) => ({ x: p.x * dirX + T.x, y: -p.y + T.y, z: -(p.z || 0) }))
        : f.p.map((p: Pt) => ({ x: (p.x * dirX - x0) * m, y: (ground - p.y) * m, z: 0 }))
      return pts
    })
  }, [F, ev.fp, heightIn, s.lead.an, s.back.an])

  // Play at quarter speed
  useEffect(() => {
    if (!playing) return
    let raf = 0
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  // Video modes: paint the real frame (same way the tracker read it, so the skeleton lines up)
  useEffect(() => {
    const c = vcv.current
    const f = src?.clip.frames[srcIdx]
    if (!src || !c || f?.ct == null) return
    const k = Math.min(1, 900 / Math.max(src.clip.width, src.clip.height))
    c.width = Math.round(src.clip.width * k)
    c.height = Math.round(src.clip.height * k)
    let off = false
    seek(src.video, f.ct).then(() => !off && paintFrame(src.video, src.clip.way, c))
    return () => {
      off = true
    }
  }, [src, srcIdx])

  useEffect(() => {
    const c = cv.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    const W = c.clientWidth
    const Hh = c.clientHeight
    c.width = W * dpr
    c.height = Hh * dpr
    const g = c.getContext('2d')
    if (!g) return
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, Hh)
    if (src) {
      // 2D skeleton over the real video frame
      const C = src.clip
      const sc = Math.min(W / C.width, Hh / C.height)
      const ox = (W - C.width * sc) / 2
      const oy = (Hh - C.height * sc) / 2
      const P = C.frames[srcIdx].p.map((p) => ({ x: ox + p.x * sc, y: oy + p.y * sc }))
      drawBody(g, (k) => P[k], s, 4)
      return
    }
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
    ghosts.forEach(([k, lab, tv]) => {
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
  }, [i, view, mode, world, F, clip.width, clip.height, ev, s, tilts, src, srcIdx])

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
      <div className="mx-3.5 mt-3 mb-6 px-3 py-2.5 rounded-xl bg-amber-400/15">
        <div className="text-[11px] font-black tracking-wider text-amber-200">TORSO FORWARD TILT</div>
        <div className="grid grid-cols-3 gap-2 mt-1.5">
          {([['PKH', tilts.pkh, ev.pkh], ['FP', tilts.fp, ev.fp], ['BR', tilts.br, ev.br]] as [string, number | undefined, number][]).map(([lab, v, k]) => (
            <button key={lab} type="button" onClick={() => jump(k)} className="text-left cursor-pointer">
              <div className={`text-[11px] font-extrabold ${i === k ? 'text-amber-400' : 'text-slate-300'}`}>{lab}</div>
              <div className="text-[17px] font-black tabular-nums">
                {v == null ? '–' : `${Math.round(v)}°`}
                {lab === 'FP' && <span className="text-[11px] text-orange-300"> / 1°</span>}
              </div>
            </button>
          ))}
        </div>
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
