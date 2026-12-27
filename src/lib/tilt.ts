/**
 * The phone as a level. Both readings are "how far from where you started", so it doesn't matter
 * how the phone sits on the shin, thigh or arm, only that it doesn't slip between start and finish.
 */
export type Pose = number[] // 3×3, earth from phone
const D = Math.PI / 180

/** W3C DeviceOrientation: turn about Z, then X, then Y */
export function pose(alpha: number, beta: number, gamma: number): Pose {
  const [ca, sa, cb, sb, cg, sg] = [Math.cos(alpha * D), Math.sin(alpha * D), Math.cos(beta * D), Math.sin(beta * D), Math.cos(gamma * D), Math.sin(gamma * D)]
  return [ca * cg - sa * sb * sg, -cb * sa, ca * sg + cg * sa * sb, cg * sa + ca * sb * sg, ca * cb, sa * sg - ca * cg * sb, -cb * sg, sb, cb * cg]
}
/** Change against gravity: swinging a leg or an arm up */
export function swing(a: Pose, b: Pose): number {
  const dot = a[6] * b[6] + a[7] * b[7] + a[8] * b[8]
  return Math.acos(Math.max(-1, Math.min(1, dot))) / D
}
/** Turn around straight up and down: a seated trunk turn, which gravity can't see */
export function turn(a: Pose, b: Pose): number {
  const r = (i: number, j: number) => b[i * 3] * a[j * 3] + b[i * 3 + 1] * a[j * 3 + 1] + b[i * 3 + 2] * a[j * 3 + 2]
  return Math.abs(Math.atan2(r(1, 0) - r(0, 1), r(0, 0) + r(1, 1)) / D)
}
/** Roll about the phone's own long side, laid along the spine. A sloped back would make `swing` read low. */
export function roll(a: Pose, b: Pose): number {
  const d = Math.abs(Math.atan2(b[6], b[8]) - Math.atan2(a[6], a[8])) / D
  return d > 180 ? 360 - d : d
}
/** How far a thigh hangs past level: + is knee lower than hip. He starts with the knee up, which tells us which end of the phone is which. */
export const kneeUp = (a: Pose) => Math.abs(a[7]) > 0.34
export const level = (a: Pose, b: Pose): number => (-Math.sign(a[7]) * Math.asin(Math.max(-1, Math.min(1, b[7])))) / D

/** Front-to-back lean of whatever the phone's back is flat against, against the horizon. Turning or dropping to the side doesn't count. */
export const lean = (a: Pose) => Math.asin(Math.max(-1, Math.min(1, a[8]))) / D
/** The most it leaned from where it started. Each reading is the middle of five, so one jolt can't set the number. */
export function peakTip(still: number[], moving: number[]): number {
  const mid = (l: number[]) => [...l].sort((x, y) => x - y)[Math.floor(l.length / 2)]
  if (!still.length || moving.length < 5) return 0
  const zero = mid(still)
  let top = 0
  for (let i = 4; i < moving.length; i++) top = Math.max(top, Math.abs(mid(moving.slice(i - 4, i + 1)) - zero))
  return top
}

type Asks = { requestPermission?: () => Promise<'granted' | 'denied'> }
/** iPhones ask first, and only from a tap */
export async function askMotion(): Promise<boolean> {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return false
  const ask = (window.DeviceOrientationEvent as unknown as Asks).requestPermission
  if (!ask) return true
  try {
    return (await ask.call(window.DeviceOrientationEvent)) === 'granted'
  } catch {
    return false
  }
}

/** Held still: everything in the last 1.2 s is within 3° */
export const HOLD_MS = 1200
export function held(recent: { t: number; v: number }[]): number | null {
  if (recent.length < 6 || recent[recent.length - 1].t - recent[0].t < HOLD_MS * 0.9) return null
  const v = recent.map((r) => r.v)
  if (Math.max(...v) - Math.min(...v) > 3) return null
  return v.reduce((a, b) => a + b, 0) / v.length
}
