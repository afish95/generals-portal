'use client'

import { useRef } from 'react'
import { BALL_R, ZONE_HALF_H, ZONE_HALF_W, pitchColor, type ZPitch } from '@/lib/bullpen'

type Pt = { x: number; y: number }

/** Catcher's mitt (Coach's artwork), 10" across, centered on the target. */
export const MITT_W = 10
const MITT_H = (10 * 234) / 279
export function Mitt({ x, y, scale = 1, opacity = 0.55 }: { x: number; y: number; scale?: number; opacity?: number }) {
  return (
    <image
      href="/icons/catcher-mitt.png"
      x={x - (MITT_W * scale) / 2}
      y={-y - (MITT_H * scale) / 2}
      width={MITT_W * scale}
      height={MITT_H * scale}
      opacity={opacity}
      preserveAspectRatio="xMidYMid meet"
      pointerEvents="none"
    />
  )
}

/** Baseball: white ball with red seams. */
export function Ball({ x, y, r = BALL_R }: { x: number; y: number; r?: number }) {
  const k = r / BALL_R
  return (
    <g transform={`translate(${x} ${-y}) scale(${k})`} pointerEvents="none">
      <circle r={BALL_R} fill="#fff" stroke="#0f172a" strokeWidth="0.18" />
      <path d="M -0.75 -1.25 C -0.25 -0.45 -0.25 0.45 -0.75 1.25 M 0.75 -1.25 C 0.25 -0.45 0.25 0.45 0.75 1.25" stroke="#dc2626" strokeWidth="0.2" fill="none" />
    </g>
  )
}

/**
 * Strike zone from the catcher's view, in inches. Tap to place the target or mark where the pitch landed.
 */
export default function ZoneCanvas({
  target,
  landed,
  onTap,
  history = [],
  showHistory = true,
  hintZone = null,
}: {
  target: Pt | null
  landed: Pt | null
  onTap?: (p: Pt) => void
  history?: ZPitch[]
  showHistory?: boolean
  /** Scripted sessions: highlight the zone the script calls for */
  hintZone?: number | null
}) {
  const ref = useRef<SVGSVGElement>(null)
  const toInches = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = ref.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return null
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(ctm.inverse())
    return { x: Math.max(-20.5, Math.min(20.5, p.x)), y: Math.max(-21.5, Math.min(21.5, -p.y)) }
  }
  const third = { w: (2 * ZONE_HALF_W) / 3, h: (2 * ZONE_HALF_H) / 3 }
  return (
    <svg
      ref={ref}
      viewBox="-21 -22 42 51"
      style={{ maxHeight: 'calc(100dvh - 440px)', minHeight: 230 }}
      className={`w-full max-w-[420px] mx-auto block select-none touch-manipulation ${onTap ? 'cursor-crosshair' : ''}`}
      role="img"
      aria-label="Strike zone, catcher's view"
      onPointerUp={(e) => {
        if (!onTap) return
        const p = toInches(e)
        if (p) onTap(p)
      }}
    >
      <rect x="-21" y="-22" width="42" height="51" rx="2" fill="#0f172a" />
      {hintZone != null && (() => {
        const c = { x: [1, 4, 7].includes(hintZone) ? -5.7 : [3, 6, 9].includes(hintZone) ? 5.7 : hintZone === 12 ? -11.3 : hintZone === 13 ? 11.3 : 0, y: [1, 2, 3].includes(hintZone) ? 8 : [7, 8, 9].includes(hintZone) ? -8 : hintZone === 10 ? 16 : hintZone === 11 ? -16 : 0 }
        return <rect x={c.x - 2.85} y={-c.y - 4} width={5.7} height={8} rx="0.8" fill="#3b82f6" opacity="0.35" pointerEvents="none" />
      })()}
      {/* chase area */}
      <rect x={-ZONE_HALF_W - 6} y={-ZONE_HALF_H - 6} width={2 * ZONE_HALF_W + 12} height={2 * ZONE_HALF_H + 12} fill="none" stroke="#334155" strokeWidth="0.25" />
      {/* zone */}
      <rect x={-ZONE_HALF_W} y={-ZONE_HALF_H} width={2 * ZONE_HALF_W} height={2 * ZONE_HALF_H} fill="#1e293b" stroke="#e2e8f0" strokeWidth="0.45" />
      {[1, 2].map((i) => (
        <g key={i} stroke="#475569" strokeWidth="0.15">
          <line x1={-ZONE_HALF_W + i * third.w} x2={-ZONE_HALF_W + i * third.w} y1={-ZONE_HALF_H} y2={ZONE_HALF_H} />
          <line y1={-ZONE_HALF_H + i * third.h} y2={-ZONE_HALF_H + i * third.h} x1={-ZONE_HALF_W} x2={ZONE_HALF_W} />
        </g>
      ))}
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((z) => (
        <text key={z} x={-ZONE_HALF_W + ((z - 1) % 3 + 0.5) * third.w} y={-ZONE_HALF_H + (Math.floor((z - 1) / 3) + 0.5) * third.h + 1} textAnchor="middle" fontSize="2.6" fontWeight="800" fill="#334155" pointerEvents="none">
          {z}
        </text>
      ))}
      {/* home plate */}
      <path d="M -8.5 24.5 L 8.5 24.5 L 8.5 26.2 L 0 28 L -8.5 26.2 Z" fill="none" stroke="#cbd5e1" strokeWidth="0.4" />
      {showHistory &&
        history.map((p) => <circle key={p.pitch_number} cx={p.actual_x} cy={-p.actual_y} r={0.9} fill={pitchColor(p.pitch_type)} opacity={0.45} pointerEvents="none" />)}
      {target && (
        <>
          <Mitt x={target.x} y={target.y} />
          <circle cx={target.x} cy={-target.y} r={4} fill="none" stroke="#4ade80" strokeWidth="0.3" strokeDasharray="1 0.6" pointerEvents="none" />
          <circle cx={target.x} cy={-target.y} r={0.7} fill="#4ade80" pointerEvents="none" />
        </>
      )}
      {target && landed && <line x1={target.x} y1={-target.y} x2={landed.x} y2={-landed.y} stroke="#fbbf24" strokeWidth="0.3" strokeDasharray="0.8 0.5" pointerEvents="none" />}
      {landed && <Ball x={landed.x} y={landed.y} />}
    </svg>
  )
}
