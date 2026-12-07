import type { Widget } from './widgets'

const hit = (a: Widget, b: Widget) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/**
 * Place `moved` and make room for it, like a dashboard grid:
 * - resizing sideways squeezes the neighbor it runs into (down to 4 units wide),
 * - anything still overlapping is pushed down,
 * - then everything else floats up to close gaps.
 */
export function arrange(start: Widget[], moved: Widget, mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'): Widget[] {
  const orig = start.find((w) => w.id === moved.id)!
  const ws = start.map((w) => (w.id === moved.id ? moved : { ...w }))
  const others = ws.filter((w) => w.id !== moved.id)

  if (mode !== 'move') {
    for (const b of others) {
      if (!hit(moved, b)) continue
      if (mode.includes('e') && b.x >= orig.x + orig.w - 0 && b.x + b.w - (moved.x + moved.w) >= 4) {
        b.w = b.x + b.w - (moved.x + moved.w)
        b.x = moved.x + moved.w
      } else if (mode.includes('w') && b.x + b.w <= orig.x && moved.x - b.x >= 4) {
        b.w = moved.x - b.x
      }
    }
  }

  // push down anything overlapping, cascading
  const queue: Widget[] = [moved]
  let guard = 0
  while (queue.length && guard++ < 500) {
    const a = queue.shift()!
    for (const b of others) {
      if (b === a || !hit(a, b)) continue
      b.y = a.y + a.h
      queue.push(b)
    }
  }

  // float up (moved stays where the coach put it)
  const order = [...others].sort((a, b) => a.y - b.y || a.x - b.x)
  for (const b of order) {
    while (b.y > 0) {
      const t = { ...b, y: b.y - 1 }
      if (ws.some((o) => o.id !== b.id && hit(t, o))) break
      b.y--
    }
  }
  return ws
}

/** Lowest row used on the page. */
export const bottomOf = (ws: Widget[]) => ws.reduce((m, w) => Math.max(m, w.y + w.h), 0)

/** Float every chart up to close gaps (keeps their order). */
export function compact(start: Widget[]): Widget[] {
  const ws = start.map((w) => ({ ...w }))
  for (const b of [...ws].sort((a, c) => a.y - c.y || a.x - c.x)) {
    while (b.y > 0) {
      const t = { ...b, y: b.y - 1 }
      if (ws.some((o) => o.id !== b.id && hit(t, o))) break
      b.y--
    }
  }
  return ws
}

/** Drop a chart onto a page at its own x/y, making room around it. */
export const placeOn = (ws: Widget[], chart: Widget) => arrange([...ws, chart], chart, 'move')
