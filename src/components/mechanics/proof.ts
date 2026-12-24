import { paintMoment } from '@/lib/pose'
import type { Clip, Events, Proof, Side } from '@/lib/mechanics'
import type { XY } from '@/lib/rubber'
import { slideOf, type RubberMark } from './RubberStep'

/**
 * What the numbers were read from, saved with the check: the side view at foot plant, a sharp close-up of the rubber,
 * and the corners. So a number that looks wrong can be looked at later, without the video.
 */
export async function takeProof(c: Clip, ev: Events, s: Side, video: HTMLVideoElement, slab: RubberMark): Promise<Proof | undefined> {
  const f = c.frames[ev.fp]
  if (!f) return undefined
  const full = document.createElement('canvas')
  full.width = c.width
  full.height = c.height
  await paintMoment({ ct: f.ct }, video, c.way, full, () => false)
  // the corners were set on another frame: move them with the phone
  const by = slab.toPlant?.frame === ev.fp ? slab.toPlant.by : slideOf(c, slab.frame, ev.fp)
  const q: XY[] = slab.corners.map((p) => ({ x: p.x + by.x, y: p.y + by.y }))
  const cut = (x: number, y: number, w: number, h: number, W: number) => {
    const o = document.createElement('canvas')
    o.width = Math.round(Math.min(W, w))
    o.height = Math.round((o.width * h) / w)
    o.getContext('2d')?.drawImage(full, x, y, w, h, 0, 0, o.width, o.height)
    return o.toDataURL('image/jpeg', 0.62)
  }
  const xs = q.map((p) => p.x)
  const w = Math.min(c.width, Math.max(c.width * 0.12, (Math.max(...xs) - Math.min(...xs)) * 1.6))
  const h = Math.min(c.height, w * 0.75)
  const mid = { x: xs.reduce((t, x) => t + x, 0) / 4, y: q.reduce((t, p) => t + p.y, 0) / 4 }
  const box = { x: Math.max(0, Math.min(c.width - w, mid.x - w / 2)), y: Math.max(0, Math.min(c.height - h, mid.y - h / 2)), w, h }
  const n = (p: XY) => ({ x: +(p.x / c.width).toFixed(4), y: +(p.y / c.height).toFixed(4) })
  return {
    fp: cut(0, 0, c.width, c.height, 960),
    rubber: cut(box.x, box.y, box.w, box.h, 420),
    box: [box.x / c.width, box.y / c.height, box.w / c.width, box.h / c.height].map((v) => +v.toFixed(4)),
    corners: q.map(n),
    ankle: n(f.p[s.lead.an]),
    off: slab.fit ? +slab.fit.off.toFixed(1) : undefined,
    cost: slab.fit ? +slab.fit.cost.toFixed(1) : undefined,
    ratio: +(c.width / c.height).toFixed(4),
  }
}

// ----- The last rubber corners, for the next pitch filmed from the same spot -----
const KEY = 'generals.rubberSpot'
const HOURS = 3
export function keepSpot(corners: XY[], W: number, H: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), W, H, corners }))
  } catch {}
}
export function lastSpot(W: number, H: number): XY[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null')
    return v && v.W === W && v.H === H && Date.now() - v.at < HOURS * 36e5 && v.corners?.length === 4 ? v.corners : null
  } catch {
    return null
  }
}
