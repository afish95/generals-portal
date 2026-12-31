'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCw } from 'lucide-react'
import { drawBody3, line, sizeTo, type P3 } from '@/components/mechanics/MechReplay'
import { CloseX } from '@/components/ui'
import { useBackClose } from '@/lib/backNav'
import { bodySizePx, ki, sides, type Clip } from '@/lib/mechanics'
import { buildScene, type V3 } from '@/lib/mechScene'
import { alsoAt, asEvents, type SwingEv } from '@/lib/swing'
import { usePageLock } from '@/lib/usePageLock'

/** His 3D figure through the swing. The two phones are lined up on contact; the shared 3D builder wants foot plant. */
export function swingScene(clip: Clip, ev: SwingEv, behind: { clip: Clip; ct: number } | undefined, bats: 'R' | 'L', heightIn: number) {
  const front = behind ? { clip: behind.clip, ev: { pkh: 0, fp: alsoAt(clip, ev, behind, ev.fp), br: behind.ct } } : null
  return buildScene({ side: clip, ev: asEvents(ev), front, throws: bats, heightIn, sizePx: bodySizePx(clip, ev.load), flat: true })
}

/** 3D replay of the first swing, built from both phones. Toward the pitcher is +x; +z is his chest side for a righty. */
export default function SwingReplay({ clip, ev, behind, bats, heightIn, onClose }: { clip: Clip; ev: SwingEv; behind?: { clip: Clip; ct: number }; bats: 'R' | 'L'; heightIn: number; onClose: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  useBackClose(onClose)
  const F = clip.frames
  const VIEWS = useMemo(
    () => [
      { key: 'Side', yaw: bats === 'R' ? 0 : Math.PI, pitch: 0.08 },
      { key: 'Behind', yaw: Math.PI / 2, pitch: 0.08 },
      { key: 'Top', yaw: bats === 'R' ? 0 : Math.PI, pitch: 1.45 },
      { key: 'Free', yaw: bats === 'R' ? 0.6 : Math.PI - 0.6, pitch: 0.28 },
    ],
    [bats],
  )
  const [view, setView] = useState(VIEWS[3])
  const [i, setI] = useState(ev.load)
  const [playing, setPlaying] = useState(true)
  const cv = useRef<HTMLCanvasElement | null>(null)
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)
  const scene = useMemo(() => swingScene(clip, ev, behind, bats, heightIn), [clip, ev, behind, bats, heightIn])
  const s = useMemo(() => sides(bats), [bats])
  const mid = useMemo(() => {
    const hip = (k: number) => (scene.frames[k][ki(23)].x + scene.frames[k][ki(24)].x) / 2
    return (hip(ev.load) + hip(ev.ct)) / 2
  }, [scene, ev])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    let t = F[i].t
    const step = (now: number) => {
      // quarter speed
      t += Math.min(0.05, (now - last) / 1000) * 0.25
      last = now
      let j = 0
      while (j < F.length - 1 && F[j + 1].t <= t) j++
      setI(j)
      if (j >= F.length - 1) return setPlaying(false)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  useEffect(() => {
    const c = cv.current
    if (!c) return
    const paint = () => {
      const dpr = window.devicePixelRatio || 1
      const W = c.clientWidth
      const H = c.clientHeight
      sizeTo(c, Math.round(W * dpr), Math.round(H * dpr))
      const g = c.getContext('2d')
      if (!g) return
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W, H)
      const [cy, sy, cp, sp] = [Math.cos(view.yaw), Math.sin(view.yaw), Math.cos(view.pitch), Math.sin(view.pitch)]
      const scale = Math.min(W / 2.3, H / 2.5)
      const D = 5.5
      const proj = (p: V3): P3 => {
        const x = p.x - mid
        const xr = x * cy + p.z * sy
        const zr = -x * sy + p.z * cy
        const yr = (p.y - 0.85) * cp - zr * sp
        const near = zr * cp + (p.y - 0.85) * sp
        const k = D / Math.max(1.8, D - near)
        return { x: W / 2 + xr * scale * k, y: H * 0.47 - yr * scale * k, z: near, s: k }
      }
      const at = (x: number, z: number) => proj({ x: mid + x, y: 0, z })
      g.lineWidth = 1
      g.strokeStyle = '#334155'
      for (let n = -5; n <= 5; n++) {
        line(g, at(n * 0.25, -1.25), at(n * 0.25, 1.25))
        line(g, at(-1.25, n * 0.25), at(1.25, n * 0.25))
      }
      // toward the pitcher
      g.strokeStyle = '#64748b'
      g.lineWidth = 2.5
      line(g, at(-1.25, 0), at(1.25, 0))
      line(g, at(1.25, 0), at(1.1, 0.09))
      line(g, at(1.25, 0), at(1.1, -0.09))
      // where his hips have been
      g.strokeStyle = '#38bdf8'
      g.lineWidth = 3
      g.setLineDash([5, 5])
      g.beginPath()
      for (let k = ev.load; k <= Math.max(ev.load, Math.min(i, ev.ct)); k++) {
        const w = scene.frames[k]
        const q = proj({ x: (w[ki(23)].x + w[ki(24)].x) / 2, y: (w[ki(23)].y + w[ki(24)].y) / 2, z: (w[ki(23)].z + w[ki(24)].z) / 2 })
        if (k === ev.load) g.moveTo(q.x, q.y)
        else g.lineTo(q.x, q.y)
      }
      g.stroke()
      g.setLineDash([])
      const B = scene.frames[i]
      drawBody3(g, B.map(proj), s, 6.5, proj(scene.heads[i]), scene.headR * scale)
    }
    paint()
    const re = new ResizeObserver(paint)
    re.observe(c)
    return () => re.disconnect()
  }, [i, view, scene, s, ev, mid])

  const jump = (k: number) => {
    setPlaying(false)
    setI(Math.max(0, Math.min(F.length - 1, k)))
  }
  const when = i === ev.load ? 'Load' : i === ev.fp ? 'Foot Plant' : i === ev.ct ? 'Contact' : `${(F[i].t - F[ev.ct].t).toFixed(2)} s`
  return createPortal(
    <div ref={page} className="gen-page fixed inset-0 z-[75] bg-[#0b1020] text-white flex flex-col overflow-y-auto">
      <div className="sticky top-0 z-30 bg-[#0b1020] flex items-center px-4 pb-2.5" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
        <div className="flex-1">
          <div className="text-[11px] font-extrabold tracking-wider text-blue-300">SWING DESIGN</div>
          <div className="text-2xl font-black">3D Replay</div>
        </div>
        <CloseX onClick={onClose} tone="dark" />
      </div>
      <div className="relative mx-3.5 rounded-2xl overflow-hidden bg-slate-900" style={{ height: 'min(62vh, max(360px, 62vw))' }}>
        <canvas
          ref={cv}
          className="absolute inset-0 w-full h-full touch-none"
          role="img"
          aria-label="3D stick figure of the swing"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch }
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (d) setView({ yaw: d.yaw - (e.clientX - d.x) * 0.01, pitch: Math.max(-0.1, Math.min(1.5, d.pitch + (e.clientY - d.y) * 0.01)), key: 'Free' })
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        <div className="absolute left-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-xs font-black tabular-nums">{when}</div>
        <div className="absolute right-3 top-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-extrabold text-slate-300 pointer-events-none">
          <RotateCw className="w-3.5 h-3.5" /> Drag to Rotate
        </div>
        <div className="absolute left-2.5 right-2.5 bottom-2.5 grid grid-cols-4 gap-1.5">
          {VIEWS.map((p) => (
            <button key={p.key} type="button" onClick={() => setView(p)} className={`h-9 rounded-lg text-xs font-black cursor-pointer ${view.key === p.key ? 'bg-white text-[#0b1020]' : 'bg-black/55'}`}>
              {p.key}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5 mx-3.5 mt-3">
        {([['Load', ev.load], ['Foot Plant', ev.fp], ['Contact', ev.ct]] as const).map(([t, k]) => (
          <button key={t} type="button" onClick={() => jump(k)} className={`h-10 rounded-xl text-[13px] font-black cursor-pointer ${i === k ? 'bg-[#ffd447] text-[#1a1a1a]' : 'bg-white/10'}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="mx-4 mt-3">
        <input type="range" min={0} max={F.length - 1} value={i} onChange={(e) => jump(Number(e.target.value))} aria-label="Frame" className="w-full accent-white" />
      </div>
      <div className="flex items-center justify-center gap-3.5 mt-2" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
        <button type="button" aria-label="Back one frame" onClick={() => jump(i - 1)} className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer"><ChevronLeft className="w-5 h-5" /></button>
        <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={() => (i >= F.length - 1 ? (setI(Math.max(0, ev.load - 20)), setPlaying(true)) : setPlaying(!playing))} className="w-14 h-14 rounded-full bg-[#1746b8] flex items-center justify-center cursor-pointer">
          {playing ? <Pause className="w-6 h-6" fill="currentColor" /> : <Play className="w-6 h-6" fill="currentColor" />}
        </button>
        <button type="button" aria-label="Forward one frame" onClick={() => jump(i + 1)} className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer"><ChevronRight className="w-5 h-5" /></button>
        <span className="px-2.5 py-1.5 rounded-lg bg-white/10 text-xs font-black">¼×</span>
      </div>
    </div>,
    document.body,
  )
}
