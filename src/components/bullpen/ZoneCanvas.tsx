'use client'

import { useRef } from 'react'
import { BALL_R, ZONE_HALF_H, ZONE_HALF_W, pitchColor, type ZPitch } from '@/lib/bullpen'

type Pt = { x: number; y: number }

/** Faint catcher's mitt behind the target (generic drawing). */
export function Mitt({ x, y, scale = 1, opacity = 0.22 }: { x: number; y: number; scale?: number; opacity?: number }) {
  return (
    <g transform={`translate(${x} ${-y}) scale(${scale})`} opacity={opacity} pointerEvents="none">
      <path d="M -6.2 1.5 C -7.4 -4.5 -3.5 -7.6 0.5 -7.4 C 5 -7.2 7.3 -3.6 6.6 1 C 6.1 4.6 3.6 7.4 0 7.4 C -3.6 7.4 -5.6 5 -6.2 1.5 Z" fill="#b8742f" />
      <path d="M -6.2 1.5 C -8.6 0.5 -9.4 -2.8 -7.6 -4.2 C -6.6 -5 -5.4 -4.4 -5 -3.2" fill="#a8652a" />
      <ellipse cx="0.3" cy="0" rx="3.6" ry="3.8" fill="#7c4a1e" opacity="0.55" />
      <path d="M -4.6 -5.6 C -1.6 -6.6 2.4 -6.6 5 -5.2 M -5.4 4.2 C -2 6 2.4 6 5.2 4" stroke="#5a3412" strokeWidth="0.35" fill="none" strokeDasharray="0.6 0.5" />
    </g>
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
}: {
  target: Pt | null
  landed: Pt | null
  onTap?: (p: Pt) => void
  history?: ZPitch[]
  showHistory?: boolean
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
    return { x: Math.max(-21, Math.min(21, p.x)), y: Math.max(-23, Math.min(23, -p.y)) }
  }
  const third = { w: (2 * ZONE_HALF_W) / 3, h: (2 * ZONE_HALF_H) / 3 }
  return (
    <svg
      ref={ref}
      viewBox="-22 -24 44 54"
      className={`w-full max-w-[420px] mx-auto block select-none touch-manipulation ${onTap ? 'cursor-crosshair' : ''}`}
      role="img"
      aria-label="Strike zone, catcher's view"
      onPointerUp={(e) => {
        if (!onTap) return
        const p = toInches(e)
        if (p) onTap(p)
      }}
    >
      <rect x="-22" y="-24" width="44" height="54" rx="2" fill="#0f172a" />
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
          <circle cx={target.x} cy={-target.y} r={6} fill="none" stroke="#4ade80" strokeWidth="0.35" strokeDasharray="1 0.6" pointerEvents="none" />
          <circle cx={target.x} cy={-target.y} r={0.7} fill="#4ade80" pointerEvents="none" />
        </>
      )}
      {target && landed && <line x1={target.x} y1={-target.y} x2={landed.x} y2={-landed.y} stroke="#fbbf24" strokeWidth="0.3" strokeDasharray="0.8 0.5" pointerEvents="none" />}
      {landed && <Ball x={landed.x} y={landed.y} />}
    </svg>
  )
}
