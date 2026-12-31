import { useRef, useState } from 'react'

export type Box = { x: number; y: number; w: number; h: number }

/**
 * Pinch to zoom and drag to move, for the close-up steps (Rubber Corners, Layback). It moves the window onto the full-size
 * picture, so it stays sharp and can go out past the first close-up. Leaving the step forgets it.
 * dragging: a dot is being dragged. dropDot: put that dot back, a second finger landed so it's a pinch.
 */
export function usePicView(base: Box, W: number, H: number, dragging: () => boolean, dropDot: () => void, /** height ÷ width of the window */ tall = 0.75) {
  const [view, setView] = useState<Box | null>(null)
  const box = view ?? base
  const pts = useRef(new Map<number, { x: number; y: number }>())
  // where the fingers and the window were when this gesture began
  const from = useRef<{ x: number; y: number; d: number; box: Box; two: boolean } | null>(null)

  const start = () => {
    const ps = [...pts.current.values()].slice(0, 2)
    from.current = ps.length ? { ...middle(ps), box, two: ps.length === 2 } : null
  }
  const on = {
    onPointerDownCapture: (e: React.PointerEvent) => {
      if ((e.target as Element).closest('button')) return
      pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
      if (pts.current.size > 1) {
        // the second finger may have landed on a dot too
        e.stopPropagation()
        if (dragging()) dropDot()
      }
      start()
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!pts.current.has(e.pointerId)) return
      pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const f = from.current
      if (!f || dragging()) return
      const now = middle([...pts.current.values()].slice(0, 2))
      const r = e.currentTarget.getBoundingClientRect()
      if (!f.two && Math.hypot(now.x - f.x, now.y - f.y) < 4 && !view) return
      const w = Math.max(W * 0.05, Math.min(W, H / tall, f.two ? (f.box.w * f.d) / Math.max(1, now.d) : f.box.w))
      const h = w * tall
      // the spot under the fingers stays under them
      const px = f.box.x + ((f.x - r.left) / r.width) * f.box.w
      const py = f.box.y + ((f.y - r.top) / r.height) * f.box.h
      setView({ x: clamp(px - ((now.x - r.left) / r.width) * w, W - w), y: clamp(py - ((now.y - r.top) / r.height) * h, H - h), w, h })
    },
    onPointerUp: (e: React.PointerEvent) => {
      pts.current.delete(e.pointerId)
      start()
    },
    onPointerCancel: (e: React.PointerEvent) => {
      pts.current.delete(e.pointerId)
      start()
    },
  }
  return { box, moved: !!view, reset: () => setView(null), on }
}

const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v))
const middle = (ps: { x: number; y: number }[]) =>
  ps.length === 2 ? { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2, d: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) } : { x: ps[0].x, y: ps[0].y, d: 0 }

/** A picture's box on any screen: as wide as it can be without getting taller than 58% of the screen. Its shape never changes. */
export const picSize = (shape: number) => ({ aspectRatio: String(shape), width: `min(100% - 28px, max(240px, ${(58 * shape).toFixed(2)}vh))` })
