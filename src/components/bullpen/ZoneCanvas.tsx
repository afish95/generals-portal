'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import type { TBoard } from '@/lib/ticTacToe'
import { Marks } from './XO'
import { BALL_R, ZONE_HALF_H, ZONE_HALF_W, pitchColor, seenX, type ZPitch } from '@/lib/bullpen'

type Pt = { x: number; y: number }

/** Tap area reaches 2 ft past the zone on every side (in the dirt below, over the head above). */
const REACH = 25
const MAX_X = ZONE_HALF_W + REACH // 33.5
const MAX_Y = ZONE_HALF_H + REACH // 37
const GROUND = -(ZONE_HALF_H + 18) // front of the plate, about knee height below the zone
/** Tic-Tac-Toe: how much of the picture shows while he calls a square */
const NEAR = 0.42
const VB = { x: -MAX_X - 0.5, y: -MAX_Y - 0.5, w: 2 * MAX_X + 1, h: 2 * MAX_Y + 1 }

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

const MIN_FIT = 190
/**
 * How tall the zone can be so the whole playing screen fits, on any phone or tablet, either way up. It measures what's really
 * around it: everything above it, and everything down to the element marked data-play-end (the Save button).
 */
function useFit(ref: React.RefObject<SVGSVGElement | null>, on: boolean) {
  const [fit, setFit] = useState(320)
  useLayoutEffect(() => {
    const svg = ref.current
    const root = svg?.closest('.gen-play')
    if (!on || !svg || !root) return
    // setup was longer than the playing screen: start at the top
    let page: HTMLElement | null = svg.parentElement
    while (page && !/auto|scroll/.test(getComputedStyle(page).overflowY)) page = page.parentElement
    if (page) page.scrollTop = 0
    const calc = () => {
      // the keyboard is up: hold still
      if (document.activeElement?.matches('input, textarea')) return
      const end = root.querySelector('[data-play-end]')
      const box = svg.parentElement!
      const r = svg.getBoundingClientRect()
      const top = r.top + (page ? page.scrollTop : window.scrollY)
      const e = end?.getBoundingClientRect()
      const beside = !e || e.left >= box.getBoundingClientRect().right
      const under = (beside ? box.getBoundingClientRect().bottom : e.bottom) - r.bottom
      const safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-b')) || 0
      const h = window.innerHeight
      const room = h - top - under - safe - 8
      setFit(Math.max(MIN_FIT, Math.floor(top > h * 0.7 ? h * 0.5 : room)))
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(root)
    window.addEventListener('resize', calc)
    document.addEventListener('focusout', calc)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', calc)
      document.removeEventListener('focusout', calc)
    }
  }, [ref, on])
  return fit
}

/**
 * Strike zone from the pitcher's view, in inches. Tap to place the target or mark where the pitch landed.
 * Everything in and out of here is in saved (catcher's view) inches. Only the picture is mirrored.
 */
export default function ZoneCanvas({
  target: savedTarget,
  landed: savedLanded,
  onTap,
  history = [],
  showHistory = true,
  hintZone = null,
  small = false,
  ring = 4,
  spots: savedSpots,
  areas: savedAreas,
  disc,
  green = false,
  xo,
}: {
  target: Pt | null
  landed: Pt | null
  onTap?: (p: Pt) => void
  history?: ZPitch[]
  showHistory?: boolean
  /** Scripted sessions: highlight the zone the script calls for (pitcher's view, like the numbers on screen) */
  hintZone?: number | null
  /** Read-only thumbnail (report rows) */
  small?: boolean
  /** How close counts, inches (4 = the usual 8″ target) */
  ring?: number
  /** Bullpen Games: places he can pick from */
  spots?: (Pt & { done: boolean })[]
  /** Bullpen Games: what counts for this pitch, [left, right, bottom, top] inches */
  areas?: [number, number, number, number][]
  /** Same, as a circle in the middle of the zone: radius in inches */
  disc?: number
  /** Bullpen Golf: the target is a pin on a green */
  green?: boolean
  /** Tic-Tac-Toe: the board on the zone */
  xo?: TBoard
}) {
  const ref = useRef<SVGSVGElement>(null)
  const fit = useFit(ref, !small)
  const target = savedTarget && { x: seenX(savedTarget.x), y: savedTarget.y }
  const landed = savedLanded && { x: seenX(savedLanded.x), y: savedLanded.y }
  const spots = savedSpots?.map((s) => ({ ...s, x: seenX(s.x) }))
  const areas = savedAreas?.map(([l, r, b, t]): [number, number, number, number] => [-r, -l, b, t])
  const toInches = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = ref.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return null
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(ctm.inverse())
    return { x: seenX(Math.max(-MAX_X, Math.min(MAX_X, p.x))), y: Math.max(-MAX_Y, Math.min(MAX_Y, -p.y)) }
  }
  // calling a square: the board fills the screen, so every square is an easy tap
  const near = !!xo && !target
  const third = { w: (2 * ZONE_HALF_W) / 3, h: (2 * ZONE_HALF_H) / 3 }
  return (
    <svg
      ref={ref}
      viewBox={near ? `${VB.x * NEAR} ${VB.y * NEAR} ${VB.w * NEAR} ${VB.h * NEAR}` : `${VB.x} ${VB.y} ${VB.w} ${VB.h}`}
      style={small ? { maxHeight: 260 } : { width: `min(100%, ${Math.round((fit * VB.w) / VB.h)}px)`, aspectRatio: `${VB.w} / ${VB.h}` }}
      className={`${small ? 'w-full max-w-[240px]' : ''} mx-auto block select-none touch-manipulation ${onTap ? 'cursor-crosshair' : ''}`}
      role="img"
      aria-label="Strike zone, pitcher's view"
      onPointerUp={(e) => {
        if (!onTap) return
        const p = toInches(e)
        if (p) onTap(p)
      }}
    >
      <rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} rx="2" fill="#0f172a" />
      {/* dirt below the front of the plate, so bounced pitches can be marked */}
      <rect x={VB.x} y={-GROUND} width={VB.w} height={VB.y + VB.h + GROUND} fill="#3b2a1e" opacity="0.55" pointerEvents="none" />
      {/* 1 ft and 2 ft guides */}
      {[12, 24].map((d) => (
        <g key={d} pointerEvents="none">
          <rect x={-ZONE_HALF_W - d} y={-ZONE_HALF_H - d} width={2 * (ZONE_HALF_W + d)} height={2 * (ZONE_HALF_H + d)} rx="1" fill="none" stroke="#334155" strokeWidth="0.2" strokeDasharray="1 1" />
          <text x={ZONE_HALF_W + d - 0.6} y={-ZONE_HALF_H - d + 2.4} textAnchor="end" fontSize="1.9" fontWeight="800" fill="#475569">{d / 12} ft</text>
        </g>
      ))}
      {hintZone != null && (() => {
        const c = { x: [1, 4, 7].includes(hintZone) ? -5.7 : [3, 6, 9].includes(hintZone) ? 5.7 : hintZone === 12 ? -11.3 : hintZone === 13 ? 11.3 : 0, y: [1, 2, 3].includes(hintZone) ? 8 : [7, 8, 9].includes(hintZone) ? -8 : hintZone === 10 ? 16 : hintZone === 11 ? -16 : 0 }
        return <rect x={c.x - 2.85} y={-c.y - 4} width={5.7} height={8} rx="0.8" fill="#3b82f6" opacity="0.35" pointerEvents="none" />
      })()}
      {/* chase box: 4 in outside the zone, thick royal blue like the tool header (Coach) */}
      <rect x={-ZONE_HALF_W - 4} y={-ZONE_HALF_H - 4} width={2 * ZONE_HALF_W + 8} height={2 * ZONE_HALF_H + 8} fill="none" stroke="#1746b8" strokeWidth="1.2" />
      {/* zone */}
      <rect x={-ZONE_HALF_W} y={-ZONE_HALF_H} width={2 * ZONE_HALF_W} height={2 * ZONE_HALF_H} fill="#1e293b" stroke="#e2e8f0" strokeWidth="0.45" />
      {[1, 2].map((i) => (
        <g key={i} stroke={xo ? '#e2e8f0' : '#475569'} strokeWidth={xo ? 0.45 : 0.15}>
          <line x1={-ZONE_HALF_W + i * third.w} x2={-ZONE_HALF_W + i * third.w} y1={-ZONE_HALF_H} y2={ZONE_HALF_H} />
          <line y1={-ZONE_HALF_H + i * third.h} y2={-ZONE_HALF_H + i * third.h} x1={-ZONE_HALF_W} x2={ZONE_HALF_W} />
        </g>
      ))}
      {!xo && [1, 2, 3, 4, 5, 6, 7, 8, 9].map((z) => (
        <text key={z} x={-ZONE_HALF_W + ((z - 1) % 3 + 0.5) * third.w} y={-ZONE_HALF_H + (Math.floor((z - 1) / 3) + 0.5) * third.h + 1} textAnchor="middle" fontSize="2.6" fontWeight="800" fill="#334155" pointerEvents="none">
          {z}
        </text>
      ))}
      {xo && <Marks {...xo} />}
      {areas?.map(([l, r, b, t]) => (
        <rect key={`${l},${b}`} x={l} y={-t} width={r - l} height={t - b} rx="0.6" fill="#ffd447" fillOpacity="0.2" stroke="#ffd447" strokeWidth="0.6" pointerEvents="none" />
      ))}
      {disc && <circle r={disc} fill="#ffd447" fillOpacity="0.2" stroke="#ffd447" strokeWidth="0.6" pointerEvents="none" />}
      {/* home plate, front edge toward the pitcher */}
      <path d={`M -8.5 ${-GROUND + 3.5} L 8.5 ${-GROUND + 3.5} L 8.5 ${-GROUND + 1.8} L 0 ${-GROUND} L -8.5 ${-GROUND + 1.8} Z`} fill="#e2e8f0" fillOpacity="0.15" stroke="#cbd5e1" strokeWidth="0.4" pointerEvents="none" />
      {showHistory &&
        history.map((p) => <circle key={p.pitch_number} cx={seenX(p.actual_x)} cy={-p.actual_y} r={0.9} fill={pitchColor(p.pitch_type)} opacity={0.45} pointerEvents="none" />)}
      {!target &&
        spots?.map((s) => (
          <g key={`${s.x},${s.y}`} pointerEvents="none">
            <circle cx={s.x} cy={-s.y} r={4} fill={s.done ? '#16a34a' : '#ffd447'} fillOpacity={s.done ? 0.9 : 0.18} stroke={s.done ? '#4ade80' : '#ffd447'} strokeWidth="0.5" />
            {s.done && <path d={`M ${s.x - 1.8} ${-s.y + 0.1} l 1.3 1.4 l 2.4 -2.9`} fill="none" stroke="#fff" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />}
          </g>
        ))}
      {target && green && (
        <g transform={`translate(${target.x} ${-target.y})`} pointerEvents="none">
          <circle r={12} fill="#4cc764" fillOpacity="0.4" stroke="#4ade80" strokeWidth="0.5" strokeDasharray="1 0.6" />
          <circle r={8} fill="#8ddc6c" fillOpacity="0.35" stroke="#fff" strokeOpacity="0.55" strokeWidth="0.25" />
          <circle r={4} fill="#c5f5a8" fillOpacity="0.45" stroke="#fff" strokeOpacity="0.85" strokeWidth="0.3" />
          <ellipse rx="1.3" ry="0.6" fill="#06331a" />
          <path d="M0 0V-10" stroke="#fff" strokeWidth="0.6" strokeLinecap="round" />
          <path d="M0.2 -10 6 -8 0.2 -5.8z" fill="#ffd447" />
        </g>
      )}
      {target && !green && (
        <>
          <Mitt x={target.x} y={target.y} />
          <circle cx={target.x} cy={-target.y} r={ring} fill={ring === 4 ? 'none' : 'rgba(74,222,128,.10)'} stroke="#4ade80" strokeWidth={ring === 4 ? 0.3 : 0.5} strokeDasharray="1 0.6" pointerEvents="none" />
          <circle cx={target.x} cy={-target.y} r={0.7} fill="#4ade80" pointerEvents="none" />
        </>
      )}
      {target && landed && <line x1={target.x} y1={-target.y} x2={landed.x} y2={-landed.y} stroke="#fbbf24" strokeWidth="0.3" strokeDasharray="0.8 0.5" pointerEvents="none" />}
      {landed && <Ball x={landed.x} y={landed.y} />}
    </svg>
  )
}
