// Rapsodo bullpen data: types, CSV import parsing, and the math behind the Arsenal Report.
// Stuff+ comes straight from Rapsodo for now; xRV by location is an estimate (see XRV) to be tuned later.

import { parseCsv } from './gcImport'

export type RPitch = {
  id?: number
  unique_id: string
  athlete_id: string | null
  player_name: string
  pitched_at: string
  session_date: string
  pitch_type: string
  is_strike: boolean | null
  zone_side: number | null
  zone_height: number | null
  velo: number | null
  total_spin: number | null
  spin_eff: number | null
  spin_dir: string | null
  spin_axis: number | null
  extension: number | null
  ivb: number | null
  hb: number | null
  vb_spin?: number | null
  hb_spin?: number | null
  rel_height: number | null
  rel_side: number | null
  gyro: number | null
  bauer: number | null
  stuff_plus: number | null
  video_url: string | null
}

export const PITCH_COLS =
  'id, unique_id, athlete_id, player_name, pitched_at, session_date, pitch_type, is_strike, zone_side, zone_height, velo, total_spin, spin_eff, spin_dir, spin_axis, extension, ivb, hb, vb_spin, hb_spin, rel_height, rel_side, gyro, bauer, stuff_plus, video_url'

type Fam = 'fb' | 'brk' | 'off'
/** Baseball Savant pitch colors and short names */
export const PITCH: Record<string, { label: string; short: string; color: string; fam: Fam; order: number }> = {
  Fastball: { label: '4-Seam', short: 'FF', color: '#d22d49', fam: 'fb', order: 0 },
  TwoSeamFastball: { label: '2-Seam', short: 'SI', color: '#fe9d00', fam: 'fb', order: 1 },
  Sinker: { label: 'Sinker', short: 'SI', color: '#fe9d00', fam: 'fb', order: 1 },
  Cutter: { label: 'Cutter', short: 'FC', color: '#933f2c', fam: 'brk', order: 2 },
  Slider: { label: 'Slider', short: 'SL', color: '#eee716', fam: 'brk', order: 3 },
  Sweeper: { label: 'Sweeper', short: 'ST', color: '#ddb33a', fam: 'brk', order: 4 },
  CurveBall: { label: 'Curve', short: 'CU', color: '#00d1ed', fam: 'brk', order: 5 },
  ChangeUp: { label: 'Change', short: 'CH', color: '#1dbe3a', fam: 'off', order: 6 },
  Splitter: { label: 'Splitter', short: 'FS', color: '#3bacac', fam: 'off', order: 7 },
}
export const pitchInfo = (t: string) => PITCH[t] ?? { label: t, short: t.slice(0, 2).toUpperCase(), color: '#94a3b8', fam: 'fb' as Fam, order: 9 }

const nums = (a: (number | null | undefined)[]) => a.filter((v): v is number => v != null && Number.isFinite(Number(v))).map(Number)
export const mean = (a: (number | null | undefined)[]) => {
  const v = nums(a)
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null
}
export const sd = (a: (number | null | undefined)[]) => {
  const v = nums(a)
  const m = mean(v)
  if (m == null || v.length < 2) return null
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1))
}
export const maxOf = (a: (number | null | undefined)[]) => {
  const v = nums(a)
  return v.length ? Math.max(...v) : null
}
/** Average of clock hours (circular, so 11:30 and 12:30 average to 12:00) */
export function meanClock(hours: (number | null)[]) {
  const v = nums(hours)
  if (!v.length) return null
  let x = 0,
    y = 0
  for (const h of v) {
    const a = (h / 12) * 2 * Math.PI
    x += Math.sin(a)
    y += Math.cos(a)
  }
  let h = (Math.atan2(x, y) / (2 * Math.PI)) * 12
  if (h <= 0) h += 12
  return h
}
export const clockLabel = (h: number | null) => {
  if (h == null) return '–'
  let hr = Math.floor(h),
    mn = Math.round((h - hr) * 60)
  if (mn === 60) {
    hr += 1
    mn = 0
  }
  if (hr === 0) hr = 12
  if (hr > 12) hr -= 12
  return `${hr}:${String(mn).padStart(2, '0')}`
}
/** Direction the ball actually moved, as a clock (pitcher's view; 12 = straight up) */
export const movementClock = (ivb: number | null, hb: number | null) => {
  if (ivb == null || hb == null) return null
  let h = (Math.atan2(hb, ivb) / (2 * Math.PI)) * 12
  if (h <= 0) h += 12
  return h
}

export const handOf = (ps: RPitch[]): 'R' | 'L' => {
  const fb = ps.filter((p) => pitchInfo(p.pitch_type).fam === 'fb')
  const m = mean((fb.length ? fb : ps).map((p) => p.rel_side))
  return m != null && m < 0 ? 'L' : 'R'
}
/** Approximate arm angle from release height and side (shoulder height ~4.7 ft): 0° sidearm, 90° straight over the top */
export const SHOULDER_FT = 4.7
/** Estimated throwing shoulder: Rapsodo doesn't measure it, so ~4.7 ft up and ~0.25 ft to the arm side of center */
export const SHOULDER_X_FT = 0.25
export const armAngle = (relH: number | null, relS: number | null) =>
  relH == null || relS == null ? null : (Math.atan2(relH - SHOULDER_FT, Math.abs(relS) - SHOULDER_X_FT) * 180) / Math.PI

export type TypeSummary = {
  type: string
  n: number
  usage: number
  velo: number | null
  maxVelo: number | null
  ivb: number | null
  hb: number | null
  ivbSd: number | null
  hbSd: number | null
  spin: number | null
  eff: number | null
  axis: number | null
  moveAxis: number | null
  gyro: number | null
  relH: number | null
  relS: number | null
  ext: number | null
  stuff: number | null
  strike: number | null
  arm: number | null
}
export function summarize(ps: RPitch[]): TypeSummary[] {
  const by = new Map<string, RPitch[]>()
  ps.forEach((p) => by.set(p.pitch_type, [...(by.get(p.pitch_type) || []), p]))
  return [...by.entries()]
    .map(([type, l]) => {
      const ivb = mean(l.map((p) => p.ivb)),
        hb = mean(l.map((p) => p.hb))
      const relH = mean(l.map((p) => p.rel_height)),
        relS = mean(l.map((p) => p.rel_side))
      const st = l.filter((p) => p.is_strike != null)
      return {
        type,
        n: l.length,
        usage: l.length / ps.length,
        velo: mean(l.map((p) => p.velo)),
        maxVelo: maxOf(l.map((p) => p.velo)),
        ivb,
        hb,
        ivbSd: sd(l.map((p) => p.ivb)),
        hbSd: sd(l.map((p) => p.hb)),
        spin: mean(l.map((p) => p.total_spin)),
        eff: mean(l.map((p) => p.spin_eff)),
        axis: meanClock(l.map((p) => p.spin_axis)),
        moveAxis: movementClock(ivb, hb),
        // Size of the gyro (signs can flip pitch to pitch), pointed the way it usually leans
        gyro: (() => {
          const g = l.map((p) => (p.gyro == null ? null : Number(p.gyro))).filter((x): x is number => x != null && Number.isFinite(x))
          if (!g.length) return null
          const size = g.reduce((a, b) => a + Math.abs(b), 0) / g.length
          return g.reduce((a, b) => a + b, 0) < 0 ? -size : size
        })(),
        relH,
        relS,
        ext: mean(l.map((p) => p.extension)),
        stuff: mean(l.map((p) => p.stuff_plus)),
        strike: st.length ? st.filter((p) => p.is_strike).length / st.length : null,
        arm: armSlot(l, 3),
      }
    })
    .sort((a, b) => pitchInfo(a.type).order - pitchInfo(b.type).order || b.n - a.n)
}
/** THE arm angle for a set of pitches: the angle of their average release point (every pitch counts once).
 *  Use this everywhere (overall, per pitch type, per bullpen) so the numbers agree. */
type RelP = { rel_height: number | null; rel_side: number | null; extension?: number | null }
/** Pitches from the newer Rapsodo unit (it records real extension, 4–8.5 ft). The older unit reads release points
 *  differently (arm angles ~10° high), so mixing them blurs slot differences between pitches. */
export const newUnit = (p: RelP) => p.extension != null && p.extension >= 4 && p.extension <= 8.5
export const armSlot = (ps: RelP[], minNew = 10) => {
  const nu = ps.filter(newUnit)
  const use = nu.length >= minNew ? nu : ps
  return armAngle(mean(use.map((p) => p.rel_height)), mean(use.map((p) => p.rel_side)))
}
/** The pitcher's slot = his fastball's arm angle (falls back to all pitches) */
export const fastballSlot = (s: TypeSummary[], ps: RelP[]) => {
  const fb = s.filter((x) => pitchInfo(x.type).fam === 'fb' && x.arm != null).sort((a, b) => b.n - a.n)[0]
  return fb?.arm ?? armSlot(ps)
}
/** Usage-weighted Stuff+ across the arsenal */
export const arsenalStuff = (s: TypeSummary[]) => {
  const w = s.filter((x) => x.stuff != null)
  const n = w.reduce((a, x) => a + x.n, 0)
  return n ? w.reduce((a, x) => a + (x.stuff as number) * x.n, 0) / n : null
}
/** Rapsodo's raw Stuff+ puts the average high school pitcher at 104. We rescale so HS average = 100 (above 100 beats the average HS arm). */
/**
 * Coach Fisher's Stuff+ (100 = average high school pitch, 0–200).
 * velo mph, ivb/hb in inches (spin-based), ext ft, relH ft, eff %.
 * Extension only counts on a real reading (4–8.5 ft): the older Rapsodo unit reported ~1.8 ft.
 * Curveball depth counts downward break only.
 */
export function stuffPlus(type: string, velo: number | null | undefined, ivb: number | null | undefined, hb: number | null | undefined, ext?: number | null, relH?: number | null, eff?: number | null): number | null {
  if (velo == null || ivb == null || hb == null) return null
  const k = velo, t = ivb, u = Math.abs(hb)
  const e = ext != null && ext >= 4 && ext <= 8.5 ? (ext - 5.8) / 0.5 : 0
  let v: number
  switch (type) {
    case 'Fastball': case 'FourSeamFastball':
      v = 100 + ((k - 82) / 3.5) * 25 + ((t - 16) / 3) * 15 + ((u - 4) / 3) * 5 + e * 10 + (relH == null ? 0 : ((5.8 - relH) / 0.5) * 5); break
    case 'TwoSeamFastball': case 'Sinker':
      v = 100 + ((k - 80) / 3.5) * 25 + ((10 - t) / 3) * 15 + ((u - 12) / 3) * 15 + e * 10; break
    case 'Cutter':
      v = 100 + ((k - 78) / 3.5) * 25 + ((12 - t) / 3) * 15 + ((u - 3) / 3) * 15 + e * 10; break
    case 'Slider':
      v = 100 + ((k - 72) / 3) * 20 + ((u - 5) / 3) * 20 + ((2 - t) / 3) * 15 + e * 5; break
    case 'CurveBall':
      v = 100 + ((k - 70) / 3) * 20 + ((Math.max(0, -t) - 9) / 3) * 20 + ((u - 5) / 3) * 10 + e * 5; break
    case 'ChangeUp':
      v = 100 + ((74 - k) / 3) * 10 + ((u - 13) / 3) * 20 + ((9 - t) / 3) * 15 + e * 5 + (eff == null ? 0 : ((eff - 90) / 5) * 5); break
    case 'Splitter':
      v = 100 + ((78 - k) / 3) * 10 + ((6 - t) / 3) * 25 + e * 5 + (eff == null ? 0 : ((40 - eff) / 10) * 10); break
    default:
      return null
  }
  return Math.max(0, Math.min(200, v))
}
const nz = (v: unknown) => (v == null || v === '' ? null : Number(v))
/** Stuff+ for a stored pitch (spin-based break when we have it) */
export const stuffOf = (p: Partial<RPitch> & { pitch_type: string }) =>
  stuffPlus(p.pitch_type, nz(p.velo), nz(p.vb_spin ?? p.ivb), nz(p.hb_spin ?? p.hb), nz(p.extension), nz(p.rel_height), nz(p.spin_eff))

// ---------------------------------------------------------------------------
// Spin → movement estimate (for the Spin Lab "what if" sliders)
// Induced break ≈ C · effective spin / velo, pointed along the spin direction (clock, pitcher's view).
// C is calibrated to the pitch's real numbers so the sliders start exactly at the player's actual break.
// ---------------------------------------------------------------------------
export const DEFAULT_C = 0.8
export function calibrate(s: { ivb: number | null; hb: number | null; spin: number | null; eff: number | null; velo: number | null }) {
  if (s.ivb == null || s.hb == null || !s.spin || !s.eff || !s.velo) return DEFAULT_C
  const c = (Math.hypot(s.ivb, s.hb) * s.velo) / (s.spin * (s.eff / 100))
  return Number.isFinite(c) ? Math.max(0.4, Math.min(1.4, c)) : DEFAULT_C
}
export function estimateBreak(clock: number, eff: number, spin: number, velo: number, c: number) {
  const mag = (c * spin * (eff / 100)) / Math.max(40, velo)
  const a = (clock / 12) * Math.PI * 2
  return { ivb: mag * Math.cos(a), hb: mag * Math.sin(a), total: mag }
}

/** Savant-style color for Stuff+ (70 blue → 100 gray → 130 red) */
export function stuffColor(s: number | null) {
  if (s == null) return '#94a3b8'
  const t = Math.max(0, Math.min(1, (s - 70) / 60))
  const lerp = (a: number[], b: number[], k: number) => a.map((x, i) => Math.round(x + (b[i] - x) * k))
  const c = t < 0.5 ? lerp([54, 97, 173], [170, 170, 178], t / 0.5) : lerp([170, 170, 178], [210, 45, 73], (t - 0.5) / 0.5)
  return `rgb(${c.join(',')})`
}

// ---------------------------------------------------------------------------
// xRV by location (ESTIMATE, to be tuned): runs saved per 100 pitches by where a pitch lands,
// by pitch family. Strike zone: ±8.5 in side, 18–42 in high (Rapsodo zone side/height in inches).
// ---------------------------------------------------------------------------
export const ZONE = { half: 8.5, bottom: 18, top: 42 }
export function xrv(fam: Fam, x: number, y: number, hand: 'R' | 'L'): number {
  const inX = Math.abs(x) <= ZONE.half,
    inY = y >= ZONE.bottom && y <= ZONE.top
  const heart = Math.abs(x) <= 4.25 && y >= 24 && y <= 36
  const glove = hand === 'R' ? x < 0 : x > 0
  const high = y > 36,
    low = y < 24
  if (inX && inY) {
    if (heart) return fam === 'brk' ? -1.8 : fam === 'off' ? -1.6 : -1.4
    if (fam === 'fb') return high ? 1.0 : low ? -0.5 : 0.4
    if (fam === 'brk') return low ? 0.8 : high ? -1.0 : glove ? 0.5 : 0
    return low ? 0.8 : high ? -1.1 : 0.2
  }
  const near = Math.abs(x) <= ZONE.half + 5 && y >= ZONE.bottom - 7 && y <= ZONE.top + 7
  if (near) {
    if (fam === 'fb') return y > ZONE.top ? 1.1 : y < ZONE.bottom ? -0.2 : 0.3
    if (fam === 'brk') return y < ZONE.bottom ? 1.4 : glove ? 0.8 : y > ZONE.top ? -0.6 : 0.1
    return y < ZONE.bottom ? 1.2 : y > ZONE.top ? -0.6 : 0.2
  }
  return -0.8
}
export const xrvOf = (p: RPitch, hand: 'R' | 'L'): number | null => (p.zone_side == null || p.zone_height == null ? null : xrv(pitchInfo(p.pitch_type).fam, p.zone_side, p.zone_height, hand))

// ---------------------------------------------------------------------------
// Insights: short, plain-language takeaways (Driveline / Tread style)
// ---------------------------------------------------------------------------
export function insights(s: TypeSummary[], ps: RPitch[], hand: 'R' | 'L'): string[] {
  const out: string[] = []
  const by = (t: string) => s.find((x) => x.type === t)
  const fb = by('Fastball') ?? by('TwoSeamFastball')
  const graded = s.filter((x) => x.stuff != null && x.n >= 5)
  const best = [...graded].sort((a, b) => (b.stuff ?? 0) - (a.stuff ?? 0))[0]
  if (best && graded.length > 1) {
    out.push(`${pitchInfo(best.type).label} is your best pitch (${Math.round(best.stuff!)} Stuff+).${best.usage < 0.2 && best.type !== fb?.type ? ` You throw it only ${Math.round(best.usage * 100)}% of the time. Use it more.` : ''}`)
  }
  if (fb?.ivb != null) {
    const ride = fb.ivb
    if (fb.type === 'Fastball')
      out.push(
        ride >= 16
          ? `4-Seam has ${ride.toFixed(1)} in of ride: elite carry. Live at the top of the zone.`
          : ride >= 13
            ? `4-Seam has ${ride.toFixed(1)} in of ride: solid. Pitch up to make it play.`
            : `4-Seam has only ${ride.toFixed(1)} in of ride. It plays better low and to the arm side, or as a sinker.`
      )
    if (fb.eff != null && fb.eff < 85) out.push(`4-Seam spin efficiency is ${Math.round(fb.eff)}%. Cleaner backspin (90%+) would add ride.`)
  }
  const ch = by('ChangeUp') ?? by('Splitter')
  if (fb?.velo != null && ch?.velo != null) {
    const gap = fb.velo - ch.velo
    const sep = fb.ivb != null && ch.ivb != null && fb.hb != null && ch.hb != null ? Math.hypot(fb.ivb - ch.ivb, fb.hb - ch.hb) : null
    out.push(
      `${pitchInfo(ch.type).label} is ${gap.toFixed(1)} mph off the fastball${gap < 7 ? ' (aim for 8–12)' : gap > 13 ? ' (a big gap can tip it)' : ''}${sep != null ? ` with ${sep.toFixed(1)} in of movement separation${sep < 10 ? '. Target 12+ in' : ''}` : ''}.`
    )
  }
  // Slot consistency: every pitch should come out of the fastball's window
  const slot = fastballSlot(s, ps)
  if (slot != null) {
    const off = s.filter((x) => pitchInfo(x.type).fam !== 'fb' && x.arm != null && x.n >= 3 && Math.abs(x.arm - slot) >= 5)
    if (off.length)
      out.push(
        `Slot check: ${off.map((x) => `${pitchInfo(x.type).label} ${Math.round(x.arm!)}°`).join(', ')} vs fastball ${Math.round(slot)}°. ${off.length === 1 ? 'It comes' : 'They come'} out ${off.some((x) => x.arm! < slot) ? 'lower' : 'higher'} than the fastball, a tell hitters can see. MLB arms stay within about 2°.`
      )
    else if (s.filter((x) => x.arm != null && x.n >= 3).length > 1) out.push(`Slot check: every pitch comes out within 5° of the fastball (${Math.round(slot)}°). Good tunneling.`)
  }
  const cb = by('CurveBall')
  if (cb?.eff != null && cb.eff < 55) out.push(`Curveball efficiency is ${Math.round(cb.eff)}%. More true topspin would add depth.`)
  if (!s.some((x) => pitchInfo(x.type).fam === 'off') && ps.length >= 20) out.push('No changeup or splitter yet. An offspeed pitch is the biggest add for most high school arsenals.')
  if (!s.some((x) => pitchInfo(x.type).fam === 'brk') && ps.length >= 20) out.push('No breaking ball yet. A slider or curveball gives hitters a second look.')
  const rh = sd(ps.map((p) => p.rel_height)),
    rs = sd(ps.map((p) => p.rel_side))
  if (rh != null && rs != null) out.push(rh + rs > 0.5 ? `Release point drifts (±${(rh * 12).toFixed(1)} in high, ±${(rs * 12).toFixed(1)} in side). A tighter release tunnels pitches better.` : `Release is repeatable (±${(rh * 12).toFixed(1)} in high, ±${(rs * 12).toFixed(1)} in side).`)
  const loc = ps.map((p) => xrvOf(p, hand)).filter((v): v is number => v != null)
  if (loc.length >= 15) {
    const avg = loc.reduce((a, b) => a + b, 0) / loc.length
    out.push(`Locations are worth about ${avg >= 0 ? '+' : ''}${avg.toFixed(2)} runs per pitch (est.)${avg < 0 ? ', so too many end up middle-middle or wasted' : ''}.`)
  }
  return out
}

// ---------------------------------------------------------------------------
// CSV import (Rapsodo Cloud "Pitching" export)
// ---------------------------------------------------------------------------
export type ImportRow = Omit<RPitch, 'id' | 'athlete_id' | 'session_date'> & { rapsodo_player_id: string; true_spin: number | null; spin_conf: number | null; vb_spin: number | null; hb_spin: number | null; h_angle: number | null; rel_angle: number | null; device: string | null }
const num = (v: string | undefined) => {
  const t = (v ?? '').replace('%', '').trim()
  if (!t || t === '-') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
/** Rapsodo dates are UTC like "3/22/2024 1:22:59" */
function utc(d: string) {
  const m = d.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/)
  if (!m) return null
  return new Date(Date.UTC(+m[3], +m[1] - 1, +m[2], +m[4], +m[5], +(m[6] || 0)))
}
export function parseRapsodo(text: string): { rows: ImportRow[]; errors: string[] } {
  const grid = parseCsv(text)
  const head = grid[0]?.map((h) => h.trim()) || []
  const ix = (name: string) => head.indexOf(name)
  const need = ['Player Name', 'Date', 'Pitch Type', 'Velocity']
  const missing = need.filter((n) => ix(n) < 0)
  if (missing.length) return { rows: [], errors: [`This doesn’t look like a Rapsodo pitching export (missing ${missing.join(', ')}).`] }
  const g = (r: string[], name: string) => (ix(name) >= 0 ? r[ix(name)] : undefined)
  const rows: ImportRow[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  grid.slice(1).forEach((r, i) => {
    if (!r.some((c) => c.trim())) return
    const name = (g(r, 'Player Name') || '').trim()
    const dt = utc(g(r, 'Date') || '')
    const type = (g(r, 'Pitch Type') || '').trim()
    if (!name || !dt || !type) return errors.push(`Row ${i + 2}: missing name, date or pitch type`)
    let uid = (g(r, 'Unique ID') || '').trim() || `${(g(r, 'Player ID') || name).trim()}@${Math.round(dt.getTime() / 1000)}`
    if (seen.has(uid)) uid = `${uid}#${(g(r, 'No') || i).toString().trim()}`
    seen.add(uid)
    const stuff = num(g(r, 'Stuff+'))
    const strike = (g(r, 'Is Strike') || '').trim().toUpperCase()
    rows.push({
      unique_id: uid,
      rapsodo_player_id: (g(r, 'Player ID') || '').trim(),
      player_name: name,
      pitched_at: dt.toISOString(),
      pitch_type: type,
      is_strike: strike ? strike === 'Y' || strike === 'YES' : null,
      zone_side: num(g(r, 'Strike Zone Side')),
      zone_height: num(g(r, 'Strike Zone Height')),
      velo: num(g(r, 'Velocity')),
      total_spin: num(g(r, 'Total Spin')),
      true_spin: num(g(r, 'True Spin (release)')),
      spin_eff: num(g(r, 'Spin Efficiency (release)')),
      spin_dir: (g(r, 'Spin Direction') || '').trim() || null,
      spin_axis: num(g(r, 'Spin Axis (hours)')),
      spin_conf: num(g(r, 'Spin Confidence')),
      extension: num(g(r, 'Release Extension (ft)')),
      ivb: num(g(r, 'VB (trajectory)')),
      hb: num(g(r, 'HB (trajectory)')),
      vb_spin: num(g(r, 'VB (spin)')),
      hb_spin: num(g(r, 'HB (spin)')),
      h_angle: num(g(r, 'Horizontal Angle')),
      rel_angle: num(g(r, 'Release Angle')),
      rel_height: num(g(r, 'Release Height')),
      rel_side: num(g(r, 'Release Side')),
      gyro: num(g(r, 'Gyro Degree (deg)')),
      bauer: num(g(r, 'Bauer Units')),
      // Rapsodo writes 0 when it has no grade
      stuff_plus: stuff ? stuff : null,
      video_url: (g(r, 'Video Link') || '').trim() || null,
      device: (g(r, 'Device Serial Number') || '').trim() || null,
    })
  })
  return { rows, errors }
}
/** "Norick Lincoln" and "simon winer" both find "Lincoln Norick" / "Simon Winer" */
export const nameKey = (n: string) => n.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean)
export function matchName(name: string, people: { id: string; full_name: string }[]) {
  const k = nameKey(name)
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])
  return (
    people.find((p) => same(nameKey(p.full_name), k)) ??
    people.find((p) => same(nameKey(p.full_name), [...k].reverse())) ??
    people.find((p) => {
      const pk = nameKey(p.full_name)
      return pk.length >= 2 && k.length >= 2 && pk[pk.length - 1] === k[k.length - 1] && pk[0][0] === k[0][0]
    }) ??
    null
  )
}
