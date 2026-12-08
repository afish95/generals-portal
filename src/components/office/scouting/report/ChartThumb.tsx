'use client'

import { memo } from 'react'
import { catalogOf, GU, WidgetBody, type Widget, type WidgetCtx, type WType } from './widgets'

const BOX_W = 112
const BOX_H = 76

/** Small live preview of a chart for the + Chart picker: the real chart at its default size, shrunk to fit. */
function ChartThumbInner({ type, ctx }: { type: WType; ctx: WidgetCtx }) {
  const c = catalogOf(type)
  const w: Widget = { id: `thumb-${type}`, type, x: 0, y: 0, w: c.w, h: c.h, props: { border: type !== 'title', slot: c.perPlayer || c.slot ? 1 : undefined, pos: type === 'pocketcard' ? 'SS' : undefined } }
  const pw = c.w * GU
  const ph = c.h * GU
  const k = Math.min(BOX_W / pw, BOX_H / ph)
  return (
    <span className="relative shrink-0 rounded-md bg-slate-100 border border-slate-200 overflow-hidden pointer-events-none block" style={{ width: BOX_W, height: BOX_H }} aria-hidden="true">
      <span className="absolute left-1/2 top-1/2 block" style={{ width: pw, height: ph, transform: `translate(-50%, -50%) scale(${k})`, fontSize: 11 }}>
        <span className={`block w-full h-full overflow-hidden bg-white ${type === 'pocketcard' ? '' : 'border border-slate-300 rounded-[6px] p-[6px]'}`}>
          <WidgetBody w={w} ctx={ctx} />
        </span>
      </span>
    </span>
  )
}

const ChartThumb = memo(ChartThumbInner)
export default ChartThumb
