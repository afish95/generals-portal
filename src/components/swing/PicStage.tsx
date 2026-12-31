'use client'

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import ZoomNote from '@/components/mechanics/ZoomNote'
import { picSize, usePicView, type Box } from '@/components/mechanics/usePicView'
import type { Clip } from '@/lib/mechanics'
import { paintMoment } from '@/lib/pose'
import type { XY } from '@/lib/rubber'

export type Dot = { p: XY; color: string; /** drawn, but can't be moved */ still?: boolean }

/**
 * One frame of a video to mark on: pinch to zoom, drag to look around, tap to place a dot, drag a dot to fix it.
 * The kept picture shows right away, then the full-size one from the video, so scrubbing is quick and marking is sharp.
 */
export default function PicStage({ clip, video, i, base, tall, dim, dots = [], onDot, onTap, label, corner, children }: {
  clip: Clip
  video: HTMLVideoElement
  i: number
  base: Box
  /** height ÷ width of the window */
  tall: number
  dim?: boolean
  dots?: Dot[]
  /** done = the finger lifted */
  onDot?: (k: number, to: XY, done: boolean) => void
  onTap?: (p: XY) => void
  label: string
  corner?: ReactNode
  /** lines under the dots, in picture px. r = a size that looks the same at any zoom */
  children?: (r: number) => ReactNode
}) {
  const W = clip.width
  const H = clip.height
  const full = useRef<HTMLCanvasElement | null>(null)
  const cv = useRef<HTMLCanvasElement | null>(null)
  const drag = useRef<{ k: number; x: number; y: number; at: XY; to: XY } | null>(null)
  const tap = useRef<{ x: number; y: number; t: number; many: boolean } | null>(null)
  const look = usePicView(base, W, H, () => !!drag.current, () => {
    const d = drag.current
    if (d) onDot?.(d.k, d.at, true)
    drag.current = null
  }, tall)
  const box = look.box
  const draw = useRef(() => {})
  useLayoutEffect(() => {
    draw.current = () => {
      const c = cv.current
      if (c && full.current) c.getContext('2d')?.drawImage(full.current, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height)
    }
    draw.current()
  }, [box.x, box.y, box.w, box.h])
  const f = clip.frames[i]
  useEffect(() => {
    if (!f) return
    let off = false
    const c = full.current || document.createElement('canvas')
    full.current = c
    sized(c, W, H)
    const sharp = () => paintMoment({ ct: f.ct }, video, clip.way, c, () => off).then(() => !off && draw.current()).catch(() => {})
    let wait: ReturnType<typeof setTimeout> | undefined
    if (f.shot) {
      paintMoment(f, video, clip.way, c, () => off).then(() => !off && draw.current())
      wait = setTimeout(sharp, 160)
    } else sharp()
    return () => {
      off = true
      clearTimeout(wait)
    }
  }, [f, video, clip.way, W, H])

  const r = box.w / 32
  const k = (e: React.PointerEvent) => box.w / e.currentTarget.getBoundingClientRect().width
  const wide = 960
  return (
    <div
      {...look.on}
      onPointerDown={(e) => {
        if ((e.target as Element).closest('button')) return
        tap.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, many: !!tap.current }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (d) {
          // the dot moves as far as the finger does, so the finger never has to cover it
          const s = k(e)
          d.to = { x: d.at.x + (e.clientX - d.x) * s, y: d.at.y + (e.clientY - d.y) * s }
          onDot?.(d.k, d.to, false)
        }
        look.on.onPointerMove(e)
      }}
      onPointerUp={(e) => {
        const d = drag.current
        const q = tap.current
        tap.current = null
        if (d) {
          drag.current = null
          onDot?.(d.k, d.to, true)
        } else if (onTap && q && !q.many && Math.hypot(e.clientX - q.x, e.clientY - q.y) < 7 && e.timeStamp - q.t < 500) {
          const b = e.currentTarget.getBoundingClientRect()
          onTap({ x: box.x + ((e.clientX - b.left) / b.width) * box.w, y: box.y + ((e.clientY - b.top) / b.height) * box.h })
        }
        look.on.onPointerUp(e)
      }}
      onPointerCancel={(e) => {
        const d = drag.current
        drag.current = null
        tap.current = null
        if (d) onDot?.(d.k, d.to, true)
        look.on.onPointerCancel(e)
      }}
      className="relative mx-auto mt-3 rounded-2xl overflow-hidden bg-black touch-none select-none"
      style={picSize(1 / tall)}
    >
      <canvas ref={cv} width={wide} height={Math.round(wide * tall)} className={`absolute inset-0 w-full h-full ${dim ? 'opacity-65' : ''}`} aria-hidden="true" />
      <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="absolute inset-0 w-full h-full touch-none">
        {children?.(r)}
        {dots.map((d, n) => (
          <g
            key={n}
            style={{ cursor: d.still ? 'default' : 'grab', pointerEvents: d.still ? 'none' : 'auto' }}
            onPointerDown={(e) => {
              drag.current = { k: n, x: e.clientX, y: e.clientY, at: d.p, to: d.p }
            }}
          >
            <circle cx={d.p.x} cy={d.p.y} r={r * 2.2} fill="transparent" />
            <circle cx={d.p.x} cy={d.p.y} r={r * (d.still ? 0.4 : 0.85)} fill={d.still ? d.color : 'rgba(0,0,0,.15)'} stroke={d.still ? '#0b1020' : d.color} strokeWidth={r * (d.still ? 0.1 : 0.22)} />
            {!d.still && <circle cx={d.p.x} cy={d.p.y} r={r * 0.14} fill="#fff" />}
          </g>
        ))}
      </svg>
      <div className="absolute left-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-xs font-black pointer-events-none">{label}</div>
      {corner}
      <ZoomNote moved={look.moved} onReset={look.reset} />
    </div>
  )
}

/** Only resize a canvas when it really changed: resizing clears it */
function sized(c: HTMLCanvasElement, w: number, h: number) {
  if (c.width !== w) c.width = w
  if (c.height !== h) c.height = h
}
