'use client'

// Spin Lab: a 3D baseball with real seams, spinning on a pitch's actual spin direction, efficiency and gyro.
// Rapsodo's spin direction is a clock from the pitcher's view (12:00 = pure backspin = ball moves straight up).

import { useEffect, useRef } from 'react'

type V = [number, number, number]
const norm = (v: V): V => {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** Rotate v about unit axis k by angle a (Rodrigues) */
const rot = (v: V, k: V, a: number): V => {
  const c = Math.cos(a),
    s = Math.sin(a),
    kv = cross(k, v),
    d = dot(k, v) * (1 - c)
  return [v[0] * c + kv[0] * s + k[0] * d, v[1] * c + kv[1] * s + k[1] * d, v[2] * c + kv[2] * s + k[2] * d]
}
/** Rotation that takes unit vector a onto unit vector b */
function align(a: V, b: V): (v: V) => V {
  const axis = cross(a, b)
  const s = Math.hypot(...axis),
    c = dot(a, b)
  if (s < 1e-6) return c > 0 ? (v) => v : (v) => rot(v, Math.abs(a[0]) < 0.9 ? norm(cross(a, [1, 0, 0])) : norm(cross(a, [0, 1, 0])), Math.PI)
  const k = norm(axis),
    ang = Math.atan2(s, c)
  return (v) => rot(v, k, ang)
}

// Baseball seam: a curve on the unit sphere (b ≈ 0.2 gives the classic shape)
const B = 0.21
const SEAM: V[] = Array.from({ length: 360 }, (_, i) => {
  const t = (i / 360) * Math.PI * 2
  return [(1 - B) * Math.cos(t) + B * Math.cos(3 * t), (1 - B) * Math.sin(t) - B * Math.sin(3 * t), 2 * Math.sqrt(B * (1 - B)) * Math.sin(2 * t)]
})

/** gyro: Rapsodo's Gyro Degree (signed). When given it sets the gyro tilt and its direction; otherwise it's worked out from efficiency. */
export type SpinInput = { clock: number; eff: number; rpm: number; color: string; gyro?: number | null }

export default function SpinBall({ spin, view, seams, speed, size = 260 }: { spin: SpinInput; view: 'pitcher' | 'catcher'; seams: '4' | '2'; speed: number; size?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const angle = useRef(0)
  const live = useRef({ spin, view, seams, speed })
  live.current = { spin, view, seams, speed }

  useEffect(() => {
    let raf = 0,
      last = performance.now()
    const draw = (now: number) => {
      const c = canvas.current
      const ctx = c?.getContext('2d')
      if (!c || !ctx) return
      const { spin: sp, view: vw, seams: sm, speed: spd } = live.current
      const dpr = window.devicePixelRatio || 1
      if (c.width !== size * dpr) {
        c.width = size * dpr
        c.height = size * dpr
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, size, size)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // Real spin (rev/s) slowed down by `speed` (e.g. 1/40)
      angle.current += (sp.rpm / 60) * spd * dt * Math.PI * 2

      // World: x right, y up, z toward the viewer. Pitcher's view: the ball flies away from us (−z).
      const a = (sp.clock / 12) * Math.PI * 2
      const move: V = [Math.sin(a), Math.cos(a), 0]
      const flight: V = [0, 0, -1]
      // ω × v points where spin pushes the ball: transverse axis = (my, −mx, 0)
      const transverse: V = norm([move[1], -move[0], 0])
      const gyro = sp.gyro != null && Number.isFinite(sp.gyro) ? (Math.min(90, Math.abs(sp.gyro)) * Math.PI) / 180 : Math.acos(Math.max(0, Math.min(1, sp.eff / 100)))
      const gs = sp.gyro != null && sp.gyro < 0 ? -1 : 1
      const axis = norm([transverse[0] * Math.cos(gyro) + gs * flight[0] * Math.sin(gyro), transverse[1] * Math.cos(gyro) + gs * flight[1] * Math.sin(gyro), transverse[2] * Math.cos(gyro) + gs * flight[2] * Math.sin(gyro)])
      // 4-seam: the local z axis meets the seam 4 times per turn; 2-seam: the local x axis meets it twice
      const toWorld = align(sm === '4' ? [0, 0, 1] : [1, 0, 0], axis)
      const flip = vw === 'catcher' ? (p: V): V => [-p[0], p[1], -p[2]] : (p: V) => p

      const R = size * 0.38,
        cx = size / 2,
        cy = size / 2
      // ball
      const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.75, '#ece7dd')
      g.addColorStop(1, '#c9c1b2')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.fill()

      // seams (front half only)
      const pts = SEAM.map((p) => flip(rot(toWorld(p), axis, angle.current)))
      ctx.lineCap = 'round'
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i],
          q = pts[(i + 1) % pts.length]
        if (p[2] <= 0 || q[2] <= 0) continue
        const shade = 0.45 + 0.55 * p[2]
        ctx.strokeStyle = `rgba(200,30,40,${shade})`
        ctx.lineWidth = 2.2 + p[2]
        ctx.beginPath()
        ctx.moveTo(cx + p[0] * R, cy - p[1] * R)
        ctx.lineTo(cx + q[0] * R, cy - q[1] * R)
        ctx.stroke()
        // stitches
        if (i % 6 === 0) {
          const tx = q[0] - p[0],
            ty = q[1] - p[1]
          const l = Math.hypot(tx, ty) || 1
          const nx = (-ty / l) * 0.07,
            ny = (tx / l) * 0.07
          ctx.lineWidth = 1.2
          ctx.beginPath()
          ctx.moveTo(cx + (p[0] - nx) * R, cy - (p[1] - ny) * R)
          ctx.lineTo(cx + (p[0] + nx) * R, cy - (p[1] + ny) * R)
          ctx.stroke()
        }
      }

      // spin axis through the ball
      const ax = flip(axis)
      const drawAxis = (s: number, front: boolean) => {
        ctx.strokeStyle = sp.color
        ctx.globalAlpha = front ? 1 : 0.35
        ctx.lineWidth = 3
        ctx.setLineDash(front ? [] : [5, 5])
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + ax[0] * R * 1.28 * s, cy - ax[1] * R * 1.28 * s)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.globalAlpha = 1
      }
      drawAxis(-1, ax[2] < 0)
      drawAxis(1, ax[2] >= 0)

      // movement arrow (where spin pushes the ball)
      const mv = flip(move)
      const ex = cx + mv[0] * R * 1.15,
        ey = cy - mv[1] * R * 1.15
      ctx.strokeStyle = '#0f172a'
      ctx.fillStyle = '#0f172a'
      ctx.lineWidth = 2
      const ang = Math.atan2(ey - cy, ex - cx)
      ctx.beginPath()
      ctx.moveTo(cx + mv[0] * R * 1.02, cy - mv[1] * R * 1.02)
      ctx.lineTo(ex, ey)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(ex + Math.cos(ang) * 8, ey + Math.sin(ang) * 8)
      ctx.lineTo(ex + Math.cos(ang + 2.5) * 8, ey + Math.sin(ang + 2.5) * 8)
      ctx.lineTo(ex + Math.cos(ang - 2.5) * 8, ey + Math.sin(ang - 2.5) * 8)
      ctx.closePath()
      ctx.fill()

      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [size])

  return <canvas ref={canvas} style={{ width: size, height: size }} className="block mx-auto" aria-label="Spinning baseball" />
}
