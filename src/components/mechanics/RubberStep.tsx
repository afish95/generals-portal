'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { paintMoment } from '@/lib/pose'
import { footAndNose, oddStride, rubberPoint, sideMetrics, sides, stillClip, strideOnMound, type Clip, type Events } from '@/lib/mechanics'
import { fitRubber, oddCorners, orderCorners, type RubberFit, type XY } from '@/lib/rubber'
import { usePicView } from './usePicView'
import ZoomNote from './ZoomNote'
import { lastSpot } from './proof'
import { findRubber, rubberMove, snapRubber, type Pic } from '@/lib/rubberFind'

export type RubberMark = { corners: XY[]; frame: number; fit: RubberFit | null; /** how far the rubber moved from this frame to foot plant, px */ toPlant?: { frame: number; by: XY } }

/** Step 5: the rubber's four corners in the side video. The app finds them; drag any that are off. */
export default function RubberStep({ clip, ev, video, throws, heightIn, value, onChange }: { clip: Clip; ev: Events; video: HTMLVideoElement; throws: 'R' | 'L'; heightIn: number; value: RubberMark | null; onChange: (r: RubberMark | null) => void }) {
  const W = clip.width
  const H = clip.height
  const s = useMemo(() => sides(throws), [throws])
  const F = clip.frames
  // his back foot is off the rubber by release
  const [frame, setFrame] = useState(value?.frame ?? ev.br)
  const full = useRef<HTMLCanvasElement | null>(null)
  const pic = useRef<Pic | null>(null)
  /** the same view at foot plant: his front foot is measured there, so the rubber has to be too */
  const plant = useRef<Pic | null>(null)
  const cv = useRef<HTMLCanvasElement | null>(null)
  const svg = useRef<SVGSVGElement | null>(null)
  const drag = useRef<{ k: number; x: number; y: number; at: XY; was: RubberMark } | null>(null)
  const [found, setFound] = useState(true)
  const [same, setSame] = useState(false)
  const near = rubberPoint(stillClip(clip, frame).frames, ev, s)
  const viewOf = (q: XY[] | null) => {
    const cx = q ? q.reduce((t, p) => t + p.x, 0) / 4 : near.x
    const cy = q ? q.reduce((t, p) => t + p.y, 0) / 4 : near.y + H * 0.06
    const size = q ? Math.max(...q.map((p) => p.x)) - Math.min(...q.map((p) => p.x)) : W * 0.16
    const w = Math.min(W, Math.max(W * 0.14, size * 1.7))
    const h = w * 0.75
    return { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: Math.max(0, Math.min(H - h, cy - h / 2)), w, h }
  }
  const [base, setBase] = useState(() => viewOf(value?.corners ?? null))
  const look = usePicView(base, W, H, () => !!drag.current, () => {
    onChange(drag.current!.was)
    drag.current = null
  })
  const box = look.box
  const corners = value?.corners ?? null

  const put = useCallback(
    (q: XY[], at: number) => {
      const o = footAndNose(stillClip(clip, at), ev)
      const flip = F[ev.fp].p[s.lead.an].x < F[ev.fp].p[s.back.an].x
      const fit = fitRubber({ corners: q, ...o, heightIn, W, H, flip })
      const by = pic.current && plant.current ? rubberMove(pic.current, plant.current, q, slideOf(clip, at, ev.fp)) : null
      const toPlant = by ? { frame: ev.fp, by } : undefined
      onChange({ corners: q, frame: at, fit: fit && { ...fit, nudge: nudgeFor(clip, at, ev.fp, toPlant) }, toPlant })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clip, ev, heightIn],
  )

  // The real picture at full size: found corners once, then only repainted
  const draw = useRef(() => {})
  useLayoutEffect(() => {
    draw.current = () => {
      const c = cv.current
      if (c && pic.current && full.current) c.getContext('2d')?.drawImage(full.current, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height)
    }
    draw.current()
  }, [box.x, box.y, box.w, box.h])
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  }, [value])
  useEffect(() => {
    const f = F[frame]
    if (!f) return
    let off = false
    const c = full.current || document.createElement('canvas')
    full.current = c
    c.width = W
    c.height = H
    // straight from the video: the kept pictures are smaller
    const first = async () => {
      if (!plant.current && F[ev.fp]) {
        await paintMoment({ ct: F[ev.fp].ct }, video, clip.way, c, () => off).catch(() => {})
        if (!off) plant.current = c.getContext('2d', { willReadFrequently: true })?.getImageData(0, 0, W, H) ?? null
      }
      if (!off) await paintMoment({ ct: f.ct }, video, clip.way, c, () => off)
    }
    first().then(() => {
      if (off) return
      const g = c.getContext('2d', { willReadFrequently: true })
      if (!g) return
      pic.current = g.getImageData(0, 0, W, H)
      if (!latest.current) {
        const seen = findRubber(pic.current, near)
        // same phone spot as the last pitch: start from those corners, fixes included
        const last = lastSpot(W, H)
        const kept = last && sameSpot(pic.current, last, seen, near) ? snapRubber(pic.current, last) : null
        setSame(!!kept)
        const q = kept ?? seen
        setFound(!!q)
        const w = W * 0.035
        const start = q ?? [{ x: near.x - w, y: near.y }, { x: near.x + w, y: near.y }, { x: near.x + w, y: near.y + w * 1.6 }, { x: near.x - w, y: near.y + w * 1.6 }]
        setBase(viewOf(q))
        put(start, frame)
      } else if (latest.current.frame === frame && latest.current.toPlant?.frame !== ev.fp) put(latest.current.corners, frame) // foot plant was moved since
      draw.current()
    })
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, video])

  const down = (e: React.PointerEvent, k: number) => {
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    drag.current = { k, x: e.clientX, y: e.clientY, at: corners![k], was: value! }
  }
  // the dot moves as far as the finger does, so the finger never has to cover it
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !corners || !value) return
    const r = svg.current!.getBoundingClientRect()
    const k = box.w / r.width
    const to = { x: d.at.x + (e.clientX - d.x) * k, y: d.at.y + (e.clientY - d.y) * k }
    onChange({ ...value, corners: corners.map((p, i) => (i === d.k ? to : p)) })
  }
  const up = () => {
    if (!drag.current || !corners) return
    drag.current = null
    setFound(true)
    setSame(false)
    put(pic.current ? snapRubber(pic.current, corners) : corners, frame)
  }
  const fit = value?.fit
  const stride = fit ? strideOnMound(fit, stillClip(clip, value!.frame), ev, s, heightIn) : null
  const ok = !!fit && fit.off < 7 && stride != null
  const speed = useMemo(() => (value?.fit ? sideMetrics(clip, ev, s, heightIn, value.fit, value.frame).cog_velo : null), [value?.fit, value?.frame, clip, ev, heightIn, s])
  const badDots = ok && oddCorners(fit!)
  const odd = ok && (badDots || oddStride(stride, speed))
  const loop = corners ? orderCorners(corners, false) : []
  const r = box.w / 32
  const step = (d: number) => setFrame(Math.max(0, Math.min(F.length - 1, frame + d)))
  const ft = (m: number) => (m / 0.3048).toFixed(0)

  return (
    <>
      <div {...look.on} className="relative mx-3.5 mt-3 rounded-2xl overflow-hidden bg-black touch-none select-none" style={{ aspectRatio: '4 / 3' }}>
        <canvas ref={cv} width={960} height={720} className="absolute inset-0 w-full h-full" aria-hidden="true" />
        <svg ref={svg} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="absolute inset-0 w-full h-full touch-none" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {loop.length === 4 && <polygon points={loop.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#ffd447" strokeWidth={r * 0.18} />}
          {(corners || []).map((p, k) => (
            <g key={k} onPointerDown={(e) => down(e, k)} style={{ cursor: 'grab' }}>
              <circle cx={p.x} cy={p.y} r={r * 2.4} fill="transparent" />
              <circle cx={p.x} cy={p.y} r={r * 0.85} fill="rgba(23,70,184,.25)" stroke="#fff" strokeWidth={r * 0.22} />
              <circle cx={p.x} cy={p.y} r={r * 0.16} fill="#fff" />
            </g>
          ))}
        </svg>
        <div className="absolute left-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-xs font-black pointer-events-none">Rubber Corners · Phone Location #1</div>
        <ZoomNote moved={look.moved} onReset={look.reset} />
      </div>
      <div className="flex items-center justify-center gap-3 mt-3">
        <button type="button" aria-label="Back one frame" onClick={() => step(-1)} className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-xs font-extrabold text-slate-300 w-44 text-center">{same ? 'Same spot as last pitch. Check the corners' : found ? 'Drag any dot that’s off a corner' : 'Drag a dot to each corner'}</span>
        <button type="button" aria-label="Forward one frame" onClick={() => step(1)} className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
      <div className={`mx-3.5 mt-3 rounded-2xl px-4 py-3 flex items-center gap-3 ${ok && !odd ? 'bg-emerald-500/20' : 'bg-amber-400/15 border border-amber-300/50'}`}>
        {odd ? (
          <div>
            <div className="text-sm font-black text-amber-100">{badDots ? 'These corners look off' : `Stride ${Math.round(stride!)}% doesn’t fit his body speed`}</div>
            <div className="text-xs font-bold text-amber-100/90 mt-0.5">
              Check the 4 corners, then his height ({Math.floor(heightIn / 12)}&apos;{+(heightIn % 12).toFixed(1)}&quot;).
            </div>
          </div>
        ) : ok ? (
          <>
            <div className="flex-1">
              <div className="text-sm font-black">Stride {Math.round(stride!)}%</div>
              <div className="text-xs font-bold text-slate-300 mt-0.5">
                Phone was {ft(fit!.phone.z)} ft away{fit!.phone.x < -0.3 ? ` and ${ft(-fit!.phone.x)} ft behind the rubber. Film from in front of it` : ''}
              </div>
            </div>
            <span className="text-lg font-black text-emerald-300">✓</span>
          </>
        ) : (
          <div className="text-xs font-extrabold text-amber-100">The dots don’t match a rubber yet.</div>
        )}
      </div>
    </>
  )
}

/** How far the background slid from one frame to another, px */
export const slideOf = (c: Clip, from: number, to: number): XY => {
  const a = c.frames[from]?.slid
  const b = c.frames[to]?.slid
  return a && b ? { x: b.x - a.x, y: b.y - a.y } : { x: 0, y: 0 }
}
/** His feet are already moved with the background; this is what's left to move them with the mound */
export const nudgeFor = (c: Clip, at: number, fp: number, toPlant?: { frame: number; by: XY }): XY | undefined => {
  if (!toPlant || toPlant.frame !== fp) return undefined
  const s = slideOf(c, at, fp)
  return { x: s.x - toPlant.by.x, y: s.y - toPlant.by.y }
}

/** Is the rubber still where it was last pitch? The finder has to agree, or, if it sees nothing, the old corners must still hold a bright slab. */
function sameSpot(pic: Pic, last: XY[], seen: XY[] | null, near: XY) {
  const W = pic.width
  const mid = (q: XY[]) => ({ x: q.reduce((t, p) => t + p.x, 0) / 4, y: q.reduce((t, p) => t + p.y, 0) / 4 })
  const c = mid(last)
  if (Math.hypot(c.x - near.x, c.y - near.y) > W * 0.12) return false
  if (seen) return last.every((p) => Math.min(...seen.map((q) => Math.hypot(p.x - q.x, p.y - q.y))) < W * 0.02)
  const lum = (x: number, y: number) => {
    const k = (Math.max(0, Math.min(pic.height - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)))) * 4
    return (pic.data[k] + pic.data[k + 1] + pic.data[k + 2]) / 3
  }
  // just inside each side vs just outside it
  const good = last.map((a, i) => {
    const b = last[(i + 1) % 4]
    let n = 0
    for (let j = 1; j < 10; j++) {
      const p = { x: a.x + ((b.x - a.x) * j) / 10, y: a.y + ((b.y - a.y) * j) / 10 }
      const L = Math.hypot(c.x - p.x, c.y - p.y) || 1
      const d = { x: ((c.x - p.x) / L) * 5, y: ((c.y - p.y) / L) * 5 }
      if (lum(p.x + d.x, p.y + d.y) - lum(p.x - d.x, p.y - d.y) > 18) n++
    }
    return n >= 5
  })
  return good.filter(Boolean).length >= 3
}
