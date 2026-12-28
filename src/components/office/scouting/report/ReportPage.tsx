'use client'

import { useRef } from 'react'
import { GU, pageInches, WidgetBody, type Page, type Widget, type WidgetCtx } from './widgets'
import { arrange, bottomOf, compact } from './layout'

type Mode = 'move' | 'nw' | 'ne' | 'sw' | 'se'
type Drag = { id: string; mode: Mode; sx: number; sy: number; start: Widget; layout: Widget[]; gx: number; gy: number; outside: boolean }
export type DropOut = { chart: Widget; rest: Widget[]; clientX: number; clientY: number; gx: number; gy: number }

/**
 * One printable page. Laid out at 96 px per inch (CSS inches), then scaled to fit the screen.
 * Editable: tap a chart to select it (Shift/⌘ or Select Multiple to add more), drag it to move (even onto another page),
 * pull a corner to resize. Everything snaps to a ¼-inch grid and other charts make room.
 */
/** Built-in print margin: the chart grid sits inside a safe area so charts at the edge never get cut off by the printer
 *  (the grid shrinks a touch to fit). Pocket-card sheets already have their own cut margins. */
export function pageFrame(page: Page, scale = 1) {
  const { w: wi, h: hi } = pageInches(page)
  const marginIn = page.widgets.length > 0 && page.widgets.every((w) => w.type === 'pocketcard') ? 0 : Math.min(wi, hi) >= 7 ? 0.3 : 0.18
  const k = Math.min((wi - 2 * marginIn) / wi, (hi - 2 * marginIn) / hi)
  return { marginIn, k, unit: GU * scale * k, pad: marginIn * 96 * scale }
}

export default function ReportPage({
  page,
  ctx,
  scale = 1,
  editable = false,
  selectedIds = [],
  multi = false,
  highlight = false,
  onSelect,
  onChange,
  onBegin,
  onDragAt,
  onDropOut,
}: {
  page: Page
  ctx: WidgetCtx
  scale?: number
  editable?: boolean
  selectedIds?: string[]
  /** Taps add/remove from the selection instead of replacing it */
  multi?: boolean
  /** Another page's chart is being dragged over this page */
  highlight?: boolean
  onSelect?: (id: string | null, additive: boolean) => void
  /** The whole page's charts after a move/resize (others pushed aside) */
  onChange?: (ws: Widget[]) => void
  /** A move/resize is starting (for undo) */
  onBegin?: () => void
  /** Pointer position while dragging a chart (null when the drag ends) */
  onDragAt?: (p: { x: number; y: number } | null) => void
  /** A chart was dropped outside this page; return true if another page took it */
  onDropOut?: (d: DropOut) => boolean
}) {
  const { w: wi, h: hi } = pageInches(page)
  const cols = wi * 4
  const rows = hi * 4
  const { marginIn, k, unit, pad } = pageFrame(page, scale)
  const drag = useRef<Drag | null>(null)
  const box = useRef<HTMLDivElement>(null)

  const inside = (cx: number, cy: number) => {
    const r = box.current?.getBoundingClientRect()
    return !!r && cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom
  }

  const down = (e: React.PointerEvent, w: Widget, mode: Mode) => {
    if (!editable) return
    e.stopPropagation()
    const additive = multi || e.shiftKey || e.metaKey || e.ctrlKey
    if (additive) return onSelect?.(w.id, true)
    const already = selectedIds.includes(w.id)
    if (!already) onSelect?.(w.id, false)
    if (!already && mode === 'move') return // first tap only selects (keeps page scrolling on phones)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const r = box.current!.getBoundingClientRect()
    const gx = Math.floor((e.clientX - r.left - pad) / unit) - w.x
    const gy = Math.floor((e.clientY - r.top - pad) / unit) - w.y
    drag.current = { id: w.id, mode, sx: e.clientX, sy: e.clientY, start: { ...w }, layout: page.widgets.map((x) => ({ ...x })), gx, gy, outside: false }
    onBegin?.()
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (d.mode === 'move') {
      onDragAt?.({ x: e.clientX, y: e.clientY })
      d.outside = !inside(e.clientX, e.clientY)
      if (d.outside) return // hovering another page: leave this page as it was
    }
    const dx = Math.round((e.clientX - d.sx) / unit)
    const dy = Math.round((e.clientY - d.sy) / unit)
    const s = d.start
    let { x, y, w, h } = s
    if (d.mode === 'move') {
      x = Math.max(0, Math.min(cols - w, s.x + dx))
      y = Math.max(0, s.y + dy)
    } else {
      if (d.mode.includes('e')) w = Math.max(2, Math.min(cols - s.x, s.w + dx))
      if (d.mode.includes('s')) h = Math.max(2, s.h + dy)
      if (d.mode.includes('w')) {
        const nx = Math.max(0, Math.min(s.x + s.w - 2, s.x + dx))
        w = s.w + (s.x - nx)
        x = nx
      }
      if (d.mode.includes('n')) {
        const ny = Math.max(0, Math.min(s.y + s.h - 2, s.y + dy))
        h = s.h + (s.y - ny)
        y = ny
      }
    }
    onChange?.(arrange(d.layout, { ...s, x, y, w, h }, d.mode))
  }
  const up = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    onDragAt?.(null)
    if (!d || d.mode !== 'move' || !d.outside) return
    const rest = compact(d.layout.filter((x) => x.id !== d.id))
    const took = onDropOut?.({ chart: d.start, rest, clientX: e.clientX, clientY: e.clientY, gx: d.gx, gy: d.gy })
    if (!took) onChange?.(d.layout) // dropped on nothing: put it back
  }

  const over = editable && bottomOf(page.widgets) > rows
  return (
    <div ref={box} data-page-id={page.id} style={{ width: wi * 96 * scale, height: hi * 96 * scale }} className={`gen-exact relative ${highlight ? 'ring-4 ring-[#1746b8]/60' : ''}`}>
      {over && <div className="absolute left-0 right-0 z-20 text-center text-[11px] font-extrabold text-white bg-red-600/90 py-0.5 pointer-events-none" style={{ top: hi * 96 * scale - 18 }}>Charts run past the page. Shrink or move them.</div>}
      <div
        className="absolute left-0 top-0 bg-white origin-top-left shadow-sm print:shadow-none overflow-hidden"
        style={{ width: wi * 96, height: hi * 96, transform: `scale(${scale})` }}
        onPointerDown={() => editable && !multi && onSelect?.(null, false)}
      >
        {editable && marginIn > 0 && (
          <div className="absolute pointer-events-none border border-dashed border-rose-200" style={{ left: marginIn * 96, top: marginIn * 96, right: marginIn * 96, bottom: marginIn * 96 }} title="Print margin" />
        )}
        <div className="absolute left-0 top-0" style={{ width: wi * 96, height: hi * 96, transform: `translate(${marginIn * 96}px, ${marginIn * 96}px) scale(${k})`, transformOrigin: '0 0' }}>
        {editable && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundImage: 'linear-gradient(#eef2f7 1px, transparent 1px), linear-gradient(90deg, #eef2f7 1px, transparent 1px)', backgroundSize: `${GU}px ${GU}px` }}
          />
        )}
        {page.widgets.map((w) => {
          const sel = editable && selectedIds.includes(w.id)
          const solo = sel && selectedIds.length === 1
          return (
            <div
              key={w.id}
              onPointerDown={(e) => down(e, w, 'move')}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              className={`absolute ${editable ? 'cursor-move' : ''} ${sel ? `outline outline-2 ${solo ? 'outline-[#1746b8]' : 'outline-amber-500 outline-dashed'} z-10` : editable ? 'hover:outline hover:outline-1 hover:outline-blue-300' : ''}`}
              style={{ left: w.x * GU, top: w.y * GU, width: w.w * GU, height: w.h * GU, touchAction: sel ? 'none' : 'auto', fontSize: 11 * (w.props.font ?? 1) }}
            >
              <div className={`w-full h-full overflow-hidden ${w.type === 'pocketcard' ? '' : w.props.border ? 'border border-slate-300 rounded-[6px] p-[6px]' : 'p-[3px]'}`} style={{ background: w.props.bg || '#ffffff' }}>
                <WidgetBody w={w} ctx={ctx} />
              </div>
              {solo &&
                (['nw', 'ne', 'sw', 'se'] as const).map((c) => (
                  <span
                    key={c}
                    onPointerDown={(e) => down(e, w, c)}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={up}
                    className="absolute bg-white border-2 border-[#1746b8] rounded-sm"
                    style={{
                      width: 14 / (scale * k),
                      height: 14 / (scale * k),
                      left: c.includes('w') ? -7 / (scale * k) : undefined,
                      right: c.includes('e') ? -7 / (scale * k) : undefined,
                      top: c.includes('n') ? -7 / (scale * k) : undefined,
                      bottom: c.includes('s') ? -7 / (scale * k) : undefined,
                      cursor: c === 'nw' || c === 'se' ? 'nwse-resize' : 'nesw-resize',
                      touchAction: 'none',
                    }}
                  />
                ))}
            </div>
          )
        })}
        </div>
      </div>
    </div>
  )
}
