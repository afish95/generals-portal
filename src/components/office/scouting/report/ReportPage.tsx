'use client'

import { useRef } from 'react'
import { GU, pageInches, WidgetBody, type Page, type Widget, type WidgetCtx } from './widgets'
import { arrange, bottomOf } from './layout'

type Drag = { id: string; mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'; sx: number; sy: number; start: Widget; layout: Widget[] }

/**
 * One printable page. Laid out at 96 px per inch (CSS inches), then scaled to fit the screen.
 * Editable: tap a card to select it, drag it to move, pull a corner to resize. Everything snaps to a ¼-inch grid.
 */
export default function ReportPage({
  page,
  ctx,
  scale = 1,
  editable = false,
  selectedId = null,
  onSelect,
  onChange,
  onBegin,
}: {
  page: Page
  ctx: WidgetCtx
  scale?: number
  editable?: boolean
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  /** The whole page's widgets after a move/resize (others pushed aside) */
  onChange?: (ws: Widget[]) => void
  /** A move/resize is starting (for undo) */
  onBegin?: () => void
}) {
  const { w: wi, h: hi } = pageInches(page)
  const cols = wi * 4
  const rows = hi * 4
  const drag = useRef<Drag | null>(null)

  const down = (e: React.PointerEvent, w: Widget, mode: Drag['mode']) => {
    if (!editable) return
    e.stopPropagation()
    onSelect?.(w.id)
    if (selectedId !== w.id && mode === 'move') return // first tap only selects (keeps page scrolling on phones)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { id: w.id, mode, sx: e.clientX, sy: e.clientY, start: { ...w }, layout: page.widgets.map((x) => ({ ...x })) }
    onBegin?.()
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = Math.round((e.clientX - d.sx) / (GU * scale))
    const dy = Math.round((e.clientY - d.sy) / (GU * scale))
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
  const up = () => {
    drag.current = null
  }

  const over = editable && bottomOf(page.widgets) > rows
  return (
    <div style={{ width: wi * 96 * scale, height: hi * 96 * scale }} className="relative">
      {over && <div className="absolute left-0 right-0 z-20 text-center text-[11px] font-extrabold text-white bg-red-600/90 py-0.5 pointer-events-none" style={{ top: hi * 96 * scale - 18 }}>Cards run past the page. Shrink or move them.</div>}
      <div
        className="absolute left-0 top-0 bg-white origin-top-left shadow-sm print:shadow-none overflow-hidden"
        style={{ width: wi * 96, height: hi * 96, transform: `scale(${scale})` }}
        onPointerDown={() => editable && onSelect?.(null)}
      >
        {editable && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundImage: 'linear-gradient(#eef2f7 1px, transparent 1px), linear-gradient(90deg, #eef2f7 1px, transparent 1px)', backgroundSize: `${GU}px ${GU}px` }}
          />
        )}
        {page.widgets.map((w) => {
          const sel = editable && selectedId === w.id
          return (
            <div
              key={w.id}
              onPointerDown={(e) => down(e, w, 'move')}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              className={`absolute ${editable ? 'cursor-move' : ''} ${sel ? 'outline outline-2 outline-[#1746b8] z-10' : editable ? 'hover:outline hover:outline-1 hover:outline-blue-300' : ''}`}
              style={{
                left: w.x * GU,
                top: w.y * GU,
                width: w.w * GU,
                height: w.h * GU,
                touchAction: sel ? 'none' : 'auto',
                fontSize: 11 * (w.props.font ?? 1),
              }}
            >
              <div className={`w-full h-full overflow-hidden ${w.props.border ? 'border border-slate-300 rounded-[6px] p-[6px]' : 'p-[3px]'}`} style={{ background: w.props.bg || '#ffffff' }}>
                <WidgetBody w={w} ctx={ctx} />
              </div>
              {sel &&
                (['nw', 'ne', 'sw', 'se'] as const).map((c) => (
                  <span
                    key={c}
                    onPointerDown={(e) => down(e, w, c)}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={up}
                    className="absolute bg-white border-2 border-[#1746b8] rounded-sm"
                    style={{
                      width: 14 / scale,
                      height: 14 / scale,
                      left: c.includes('w') ? -7 / scale : undefined,
                      right: c.includes('e') ? -7 / scale : undefined,
                      top: c.includes('n') ? -7 / scale : undefined,
                      bottom: c.includes('s') ? -7 / scale : undefined,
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
  )
}
