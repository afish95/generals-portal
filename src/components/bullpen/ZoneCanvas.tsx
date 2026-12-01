'use client'

import { useRef } from 'react'
import { BALL_R, ZONE_HALF_H, ZONE_HALF_W, pitchColor, type ZPitch } from '@/lib/bullpen'

type Pt = { x: number; y: number }

/**
 * Catcher's mitt, face-on, drawn to scale in inches (about 12.5" across, 13" tall) and centered on the target.
 */
export function Mitt({ x, y, scale = 1, opacity = 0.42 }: { x: number; y: number; scale?: number; opacity?: number }) {
  const lace = [
    [-5.9, 1.8], [-6.1, -0.6], [-5.6, -3], [-4.4, -5], [-2.6, -6.2], [-0.4, -6.6], [1.8, -6.3], [3.8, -5.4], [5.3, -3.8], [6.1, -1.6],
    [6.2, 0.9], [5.6, 3.3], [4.3, 5.2], [2.5, 6.3], [0.3, 6.6], [-1.9, 6.3], [-3.8, 5.2],
  ]
  return (
    <g transform={`translate(${x} ${-y}) scale(${scale})`} opacity={opacity} pointerEvents="none">
      <defs>
        <radialGradient id="mitt-leather" cx="45%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#c98a4b" />
          <stop offset="70%" stopColor="#9a5b28" />
          <stop offset="100%" stopColor="#6e3d17" />
        </radialGradient>
        <radialGradient id="mitt-pocket" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#5a3214" />
          <stop offset="100%" stopColor="#8a4f22" />
        </radialGradient>
      </defs>
      {/* thumb lobe (left) and body */}
      <path d="M -5.2 3.8 C -7.6 3.2 -8.4 0.2 -7.6 -2.4 C -7 -4.2 -5.6 -4.6 -4.8 -3.6 Z" fill="url(#mitt-leather)" stroke="#4a2a10" strokeWidth="0.2" />
      <path d="M -6.3 1 C -6.5 -3.6 -3.6 -6.9 0.3 -6.9 C 4.4 -6.9 6.6 -3.7 6.6 0.4 C 6.6 4.4 3.8 7 0.2 7 C -3.4 7 -6.1 4.6 -6.3 1 Z" fill="url(#mitt-leather)" stroke="#4a2a10" strokeWidth="0.25" />
      {/* padded rim */}
      <path d="M -5.2 1 C -5.4 -2.9 -3 -5.7 0.3 -5.7 C 3.7 -5.7 5.5 -3.1 5.5 0.4 C 5.5 3.7 3.2 5.9 0.2 5.9 C -2.8 5.9 -5 3.9 -5.2 1 Z" fill="none" stroke="#5a3214" strokeWidth="0.3" opacity="0.6" />
      {/* pocket */}
      <ellipse cx="0.2" cy="0.6" rx="3.7" ry="3.9" fill="url(#mitt-pocket)" />
      {/* laced web between thumb and fingers */}
      <path d="M -4.6 -3.4 L -2.4 -5.1 M -4.1 -2.4 L -1.6 -4.4 M -3.5 -1.5 L -0.9 -3.6" stroke="#3b200b" strokeWidth="0.32" strokeLinecap="round" />
      {/* rim lacing */}
      {lace.map(([lx, ly], i) => (
        <circle key={i} cx={lx} cy={ly} r="0.22" fill="#2f1a08" />
      ))}
      {/* break line and stamp */}
      <path d="M -2.8 3.6 C -1 4.6 1.6 4.6 3.2 3.4" stroke="#3b200b" strokeWidth="0.15" fill="none" opacity="0.7" />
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
