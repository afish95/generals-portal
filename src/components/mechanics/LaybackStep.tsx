'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { paintMoment } from '@/lib/pose'
import { LAYBACK_GOAL, LAYBACK_OFF, clipHeightPx, laybackAt, merIndex, sides, type ArmTap, type Clip, type Events, type Layback } from '@/lib/mechanics'
import type { RubberFit } from '@/lib/rubber'
import { usePicView } from './usePicView'
import ZoomNote from './ZoomNote'

export type LaybackMark = ArmTap & { touched: boolean }

const DOTS = [
  ['sh', 'Shoulder', '#fb923c', 'Middle of the ball joint'],
  ['el', 'Elbow', '#ffd447', 'Middle of the bend'],
  ['wr', 'Wrist', '#38bdf8', 'Where the hand bends'],
] as const

/** Where each dot goes: the arm at full layback, bones showing, facing the way he throws */
function JointGuide({ home }: { home: 1 | -1 }) {
  const bone = { fill: '#f8fafc', stroke: '#64748b', strokeWidth: 1.2, strokeLinejoin: 'round' as const }
  return (
    <div className="mx-3.5 mt-3 rounded-2xl px-3 py-2.5 bg-white/10 flex items-center gap-3">
      <svg viewBox="0 0 200 150" className="w-[46%] shrink-0" style={{ transform: home < 0 ? 'scaleX(-1)' : undefined }} role="img" aria-label="Where the shoulder, elbow and wrist dots go">
        {/* body */}
        <g fill="#3b4a6b">
          <ellipse cx="163" cy="42" rx="19" ry="23" />
          <path d="M150 58 L172 60 L170 82 L146 82 Z" />
          <path d="M118 88 Q122 74 146 74 L166 78 Q180 92 180 118 L178 150 L104 150 Q112 118 118 88 Z" />
        </g>
        <path d="M137 98 L135 45 L56 27" fill="none" stroke="#7d8db0" strokeWidth="27" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M56 27 L28 32" fill="none" stroke="#7d8db0" strokeWidth="19" strokeLinecap="round" />
        {/* shoulder blade and collarbone */}
        <path d="M130 90 L114 100 L120 132 L134 108 Z" {...bone} opacity="0.75" />
        <path d="M143 89 Q156 82 170 88 L169 92 Q156 87 144 94 Z" {...bone} opacity="0.75" />
        {/* upper arm: ball at the shoulder, hinge at the elbow */}
        <path d="M133 90 L132 56 Q125 52 127 45 L144 45 Q145 52 139 56 L141 90 Z" {...bone} />
        <circle cx="137" cy="95" r="9.5" {...bone} />
        {/* forearm: two bones, the point of the elbow behind the hinge */}
        <path d="M143 36 Q148 45 141 49 L128 46 L62 32 L63 27 L128 38 Z" {...bone} />
        <path d="M128 36 L126 31 L64 18 L61 24 L122 36 Z" {...bone} />
        {/* hand */}
        <path d="M54 20 L44 21 L42 32 L52 33 Z" {...bone} />
        <path d="M41 22 L25 25 M41 26 L22 30 M41 29 L23 35 M42 32 L28 39" stroke="#f8fafc" strokeWidth="3" strokeLinecap="round" />
        {([[137, 95], [135, 44], [57, 26]] as const).map(([x, y], i) => (
          <g key={x}>
            <circle cx={x} cy={y} r="7.5" fill={DOTS[i][2]} stroke="#0b1020" strokeWidth="2" />
            <circle cx={x} cy={y} r="1.8" fill="#0b1020" />
          </g>
        ))}
      </svg>
      <div className="space-y-2 min-w-0">
        {DOTS.map(([k, name, color, where]) => (
          <div key={k} className="flex items-start gap-2">
            <span className="w-3 h-3 mt-0.5 rounded-full shrink-0" style={{ background: color }} />
            <div className="leading-tight">
              <div className="text-[13px] font-black">{name}</div>
              <div className="text-[11px] font-bold text-slate-300">{where}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Step 6: the arm at full layback in the side video. The tracker loses it in the blur, so Coach sets shoulder, elbow and hand. */
export default function LaybackStep({ clip, ev, video, throws, heightIn, fit, value, onChange }: { clip: Clip; ev: Events; video: HTMLVideoElement; throws: 'R' | 'L'; heightIn: number; fit: RubberFit | null; value: LaybackMark | null; onChange: (m: LaybackMark) => void }) {
  const W = clip.width
  const H = clip.height
  const s = sides(throws)
  const F = clip.frames
  const [frame, setFrame] = useState(value?.frame ?? merIndex(F, ev))
  const full = useRef<HTMLCanvasElement | null>(null)
  const cv = useRef<HTMLCanvasElement | null>(null)
  const svg = useRef<SVGSVGElement | null>(null)
  const drag = useRef<{ k: 'sh' | 'el' | 'wr'; x: number; y: number; at: { x: number; y: number }; was: LaybackMark } | null>(null)
  const w = Math.min(W, clipHeightPx(clip, ev.pkh) * 0.62)
  const h = w * 0.75
  const c0 = F[frame].p[s.arm.sh]
  // the arm trails him: leave the room on that side
  const home = F[ev.fp].p[s.lead.an].x >= F[ev.fp].p[s.back.an].x ? 1 : -1
  const base = { x: Math.max(0, Math.min(W - w, c0.x - w / 2 - home * w * 0.14)), y: Math.max(0, Math.min(H - h, c0.y - h * 0.45)), w, h }

  const pic = usePicView(base, W, H, () => !!drag.current, () => {
    onChange(drag.current!.was)
    drag.current = null
  })
  const box = pic.box

  // Another frame: start from the tracker's dots there, unless he already set them on it
  useEffect(() => {
    if (value?.frame === frame) return
    const p = F[frame].p
    onChange({ frame, sh: { ...p[s.arm.sh] }, el: { ...p[s.arm.el] }, wr: { ...p[s.arm.wr] }, touched: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame])

  const draw = useRef(() => {})
  const painted = useRef(-1)
  useLayoutEffect(() => {
    draw.current = () => {
      const c = cv.current
      if (c && full.current) c.getContext('2d')?.drawImage(full.current, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height)
    }
    if (painted.current === frame) draw.current()
  }, [box.x, box.y, box.w, box.h, frame])
  useEffect(() => {
    let off = false
    const c = full.current || document.createElement('canvas')
    full.current = c
    c.width = W
    c.height = H
    // straight from the video: the kept pictures are smaller
    paintMoment({ ct: F[frame].ct }, video, clip.way, c, () => off).then(() => {
      if (off) return
      painted.current = frame
      draw.current()
    })
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, video])

  const down = (e: React.PointerEvent, k: 'sh' | 'el' | 'wr') => {
    if (!value) return
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    drag.current = { k, x: e.clientX, y: e.clientY, at: value[k], was: value }
  }
  // the dot moves as far as the finger does, so the finger never has to cover it
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !value) return
    const k = box.w / svg.current!.getBoundingClientRect().width
    onChange({ ...value, touched: true, [d.k]: { x: d.at.x + (e.clientX - d.x) * k, y: d.at.y + (e.clientY - d.y) * k } })
  }
  const up = () => (drag.current = null)
  const read: Layback | null = value?.frame === frame && value.touched ? laybackAt(clip, ev, s, heightIn, value, fit) : null
  const r = box.w / 34
  const step = (d: number) => setFrame(Math.max(ev.fp, Math.min(F.length - 1, frame + d)))

  if (!fit) return <div className="mx-3.5 mt-3 rounded-2xl px-4 py-6 bg-white/10 text-sm font-extrabold text-center">Set the Rubber Corners first. Layback needs them.</div>

  return (
    <>
      <div {...pic.on} className="relative mx-3.5 mt-3 rounded-2xl overflow-hidden bg-black touch-none select-none" style={{ aspectRatio: '4 / 3' }}>
        <canvas ref={cv} width={960} height={720} className="absolute inset-0 w-full h-full" aria-hidden="true" />
        {value?.frame === frame && (
          <svg ref={svg} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="absolute inset-0 w-full h-full touch-none" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <polyline points={DOTS.map(([k]) => `${value[k].x},${value[k].y}`).join(' ')} fill="none" stroke="#fff" strokeWidth={r * 0.16} strokeLinejoin="round" />
            {DOTS.map(([k, name, color]) => (
              <g key={k} aria-label={name} onPointerDown={(e) => down(e, k)} style={{ cursor: 'grab' }}>
                <circle cx={value[k].x} cy={value[k].y} r={r * 2.2} fill="transparent" />
                <circle cx={value[k].x} cy={value[k].y} r={r * 0.8} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={r * 0.24} />
                <circle cx={value[k].x} cy={value[k].y} r={r * 0.15} fill={color} />
                <text x={value[k].x} y={value[k].y + r * 2.1} fontSize={r * 1.05} fontWeight={900} textAnchor="middle" fill={color} stroke="#0b1020" strokeWidth={r * 0.28} paintOrder="stroke">
                  {name}
                </text>
              </g>
            ))}
          </svg>
        )}
        <div className="absolute left-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-xs font-black pointer-events-none">Layback · Phone Location #1</div>
        <ZoomNote moved={pic.moved} onReset={pic.reset} />
      </div>
      <div className="flex items-center justify-center gap-3 mt-3">
        <button type="button" aria-label="Back one frame" onClick={() => step(-1)} className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-xs font-extrabold text-slate-300 w-44 text-center">Find his farthest layback</span>
        <button type="button" aria-label="Forward one frame" onClick={() => step(1)} className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
      <div className="mx-3.5 mt-3 rounded-2xl px-4 py-3 bg-white/10">
        {read ? (
          <>
            <div className="text-sm font-black">
              Layback {Math.round(read.deg - LAYBACK_OFF)}–{Math.round(read.deg + LAYBACK_OFF)}°
            </div>
            <div className="text-xs font-bold text-slate-300 mt-0.5">
              Goal {LAYBACK_GOAL}°+ · 90 mph avg 186° · Elbow {read.push ? 'in front of shoulder' : 'in line'}
            </div>
          </>
        ) : (
          <div className="text-xs font-extrabold text-slate-200">{value?.touched ? 'Those dots don’t make an arm yet.' : 'Move the dots onto his arm.'}</div>
        )}
      </div>
      <JointGuide home={home} />
    </>
  )
}
