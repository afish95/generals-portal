// Mechanics Check: Driveline Biomech V1.5 standards (Aug 2025, their most recent model), phone-video metrics, buckets, scores and drill picks.
// Sources: claude/driveline-biomech-score-reference.md and claude/driveline-drill-score-reference.md (project docs).

export type Bucket = 'Posture' | 'Arm Action' | 'CoG' | 'Block'
export type Importance = 'High' | 'Med' | 'Low'

/** Driveline's model ranks for velocity and velocity above expected (Rotation, #3, isn't measurable on a phone). */
export const BUCKETS: { name: Bucket; velo: number; ae: number; ptsPerMph: number; color: string }[] = [
  { name: 'Posture', velo: 1, ae: 2, ptsPerMph: 3.0, color: '#fbbf24' },
  { name: 'Arm Action', velo: 2, ae: 1, ptsPerMph: 2.4, color: '#38bdf8' },
  { name: 'CoG', velo: 4, ae: 5, ptsPerMph: 3.6, color: '#a78bfa' },
  { name: 'Block', velo: 5, ae: 4, ptsPerMph: 3.4, color: '#f97316' },
]

export type MetricKey = 'torso_tilt_fp' | 'side_bend_fp' | 'torso_tilt_mer' | 'side_bend_mer' | 'torso_rot_fp' | 'counter_rot' | 'shoulder_abd_fp' | 'cog_velo' | 'cog_pkh' | 'stride' | 'knee_ext'

/** dir: 'more' = higher is better (only a shortfall costs mph), 'less' = lower is better, 'near' = any miss either way costs mph */
export type MetricDef = {
  key: MetricKey
  bucket: Bucket
  name: string
  def: string
  unit: '°' | '%' | ' m/s'
  elite: number
  per1: number
  dir: 'more' | 'less' | 'near'
  importance: Importance
  camera: 'side' | 'front'
}
/** Graded by Driveline (mph). Torso Rotation and Counter Rot are flags only: a phone can't measure turning reliably (Tread doc, Dec 21). */
export const METRICS: MetricDef[] = [
  { key: 'torso_tilt_fp', bucket: 'Posture', name: 'Torso Forward Tilt · FP', def: 'Torso lean toward home from vertical', unit: '°', elite: 1, per1: 8.7, dir: 'near', importance: 'Med', camera: 'side' },
  { key: 'side_bend_fp', bucket: 'Posture', name: 'Torso Side Bend · FP', def: 'Torso lean: + toward glove side, − toward arm side', unit: '°', elite: -2, per1: 12.66, dir: 'near', importance: 'Low', camera: 'front' },
  { key: 'torso_tilt_mer', bucket: 'Posture', name: 'Torso Forward Tilt · Layback', def: 'Torso lean toward home just before release', unit: '°', elite: 25, per1: 6.82, dir: 'more', importance: 'Med', camera: 'side' },
  { key: 'side_bend_mer', bucket: 'Posture', name: 'Torso Side Bend · Layback', def: 'Torso lean to the glove side just before release', unit: '°', elite: 23, per1: 5.62, dir: 'more', importance: 'Med', camera: 'front' },
  { key: 'shoulder_abd_fp', bucket: 'Arm Action', name: 'Shoulder Abduction · FP', def: 'Elbow height vs. shoulder line', unit: '°', elite: 84, per1: 25.29, dir: 'near', importance: 'Low', camera: 'front' },
  { key: 'cog_velo', bucket: 'CoG', name: 'Max CoG Velo', def: 'Hip speed into FP', unit: ' m/s', elite: 2.72, per1: 0.35, dir: 'more', importance: 'Med', camera: 'side' },
  { key: 'cog_pkh', bucket: 'CoG', name: 'CoG Velo · PKH', def: 'Hip speed toward home at peak knee height', unit: ' m/s', elite: 0.33, per1: 0.16, dir: 'more', importance: 'Med', camera: 'side' },
  { key: 'stride', bucket: 'Block', name: 'Stride Length', def: 'Rubber to lead ankle, % of height', unit: '%', elite: 78, per1: 7, dir: 'more', importance: 'High', camera: 'side' },
  { key: 'knee_ext', bucket: 'Block', name: 'Lead Knee Extension', def: 'Knee straightening, FP → BR', unit: '°', elite: 10, per1: 7.15, dir: 'more', importance: 'High', camera: 'side' },
]

/** mph lost vs. the elite median (0 when at or better than elite). */
export function mphLost(m: MetricDef, v: number | null | undefined) {
  if (v == null || !isFinite(v)) return null
  const gap = m.dir === 'more' ? m.elite - v : m.dir === 'less' ? v - m.elite : Math.abs(v - m.elite)
  return Math.max(0, gap) / m.per1
}

/**
 * mph above (+) or below (−) the 90 mph median, the way Driveline's model pages count "velocity added":
 * better than the median earns credit. "Near" measurements (tilt, side bend, elbow height) can't beat the target.
 */
export function mphAdded(m: MetricDef, v: number | null | undefined) {
  if (v == null || !isFinite(v)) return null
  const d = m.dir === 'more' ? v - m.elite : m.dir === 'less' ? m.elite - v : -Math.abs(v - m.elite)
  return d / m.per1
}

export type Metrics = Partial<Record<MetricKey, number>>
export type BucketResult = { name: Bucket; mph: number; score: number; velo: number; ae: number; measured: number }

export function bucketResults(vals: Metrics): BucketResult[] {
  return BUCKETS.map((b) => {
    const ms = METRICS.filter((m) => m.bucket === b.name)
    let mph = 0
    let added = 0
    let measured = 0
    ms.forEach((m) => {
      const l = mphLost(m, vals[m.key])
      const a = mphAdded(m, vals[m.key])
      if (l != null && a != null) {
        mph += l
        added += a
        measured++
      }
    })
    mph = Math.round(mph * 10) / 10
    // Driveline-style score: 100 + points per mph × mph added, so beating the median scores over 100 (e.g. 117)
    const score = Math.round(Math.max(50, Math.min(150, 100 + b.ptsPerMph * added)))
    return { name: b.name, mph, score, velo: b.velo, ae: b.ae, measured }
  })
}

/** The player's bucket: the most mph lost; a close call (within 0.2 mph) goes to Driveline's higher-ranked model. */
export function pickBucket(rs: BucketResult[]): BucketResult | null {
  // Focus order (Coach): 1) the area costing the most top-end velo, 2) then the lowest 100+ score,
  // 3) then Driveline's velo rank. mph within 0.25 counts as a tie (phone video is good to about ±0.5).
  const live = rs.filter((r) => r.measured > 0 && r.mph > 0)
  if (!live.length) return null
  return [...live].sort((a, b) => (Math.abs(b.mph - a.mph) > 0.25 ? b.mph - a.mph : a.score !== b.score ? a.score - b.score : a.velo - b.velo))[0]
}

// ---- Drill picks (Driveline Drill Scores: positions → drills; the two highest totals win) ----
export const DRILLS = ['Pivot Pick', 'Constrained Pivot Pick', 'Scap Retraction', 'Constrained Roll In', 'Roll In', 'Drop Step', 'Step Back', 'Janitor', 'Foot Up Rocker'] as const
export type DrillName = (typeof DRILLS)[number]
/** Library names to look for, in order, for each Driveline drill */
export const DRILL_LIBRARY: Record<DrillName, string[]> = {
  'Pivot Pick': ['Pivot Pickoffs (Full Arm Action)', 'Pivot Picks (Full Swing)', 'Pivot Pick'],
  'Constrained Pivot Pick': ['Pivot Pick (Constrained)', 'Constrained Pivot Pick'],
  'Scap Retraction': ['Scap Retraction'],
  'Constrained Roll In': ['Constrained Roll In', 'Roll In (Constrained)'],
  'Roll In': ['Roll In'],
  'Drop Step': ['Drop Steps', 'Drop Step'],
  'Step Back': ['Step Back'],
  Janitor: ['Janitor'],
  'Foot Up Rocker': ['Foot Up Rocker'],
}
type Rule = { test: (v: Metrics) => number; weights: Partial<Record<DrillName, number>> }
const sev = (x: number) => Math.max(0, Math.min(2, x))
const RULES: Rule[] = [
  // Leaning forward early at FP
  { test: (v) => (v.torso_tilt_fp == null ? 0 : sev((v.torso_tilt_fp - 4) / 5)), weights: { 'Step Back': 1.4, 'Foot Up Rocker': 1.4, Janitor: 0.7 } },
  // Leaning to the glove side at FP
  { test: (v) => (v.side_bend_fp == null ? 0 : sev((v.side_bend_fp - 6) / 6)), weights: { 'Roll In': 1.85, 'Drop Step': 1.85, 'Step Back': 0.9 } },
  // Torso open at FP
  { test: (v) => (v.torso_rot_fp == null ? 0 : sev((v.torso_rot_fp - 14) / 8)), weights: { 'Step Back': 1.45, Janitor: 0.95, 'Pivot Pick': 0.5, 'Foot Up Rocker': 0.5, 'Constrained Pivot Pick': 0.25 } },
  // Not enough coil
  { test: (v) => (v.counter_rot == null ? 0 : sev((v.counter_rot + 30) / 8)), weights: { 'Constrained Roll In': 1.65, 'Roll In': 1.65, 'Pivot Pick': 1.05, 'Constrained Pivot Pick': 1.05 } },
  // Elbow above the shoulder line at FP
  { test: (v) => (v.shoulder_abd_fp == null ? 0 : sev((v.shoulder_abd_fp - 92) / 8)), weights: { 'Pivot Pick': 1.5, 'Constrained Roll In': 0.7 } },
]
export function pickDrills(v: Metrics): { name: DrillName; score: number }[] {
  const tot = new Map<DrillName, number>()
  RULES.forEach((r) => {
    const s = r.test(v)
    if (s <= 0) return
    Object.entries(r.weights).forEach(([d, w]) => tot.set(d as DrillName, (tot.get(d as DrillName) || 0) + (w as number) * s))
  })
  return [...tot.entries()]
    .map(([name, score]) => ({ name, score: Math.round(score * 10) / 10 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
}

// ---- Pose geometry (MediaPipe landmark indexes) ----
export const LM = { nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32 }
/** Joints we keep per frame (saved skeleton is just these) */
export const KEEP = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]
export type Pt = { x: number; y: number; z?: number; v?: number }
/** One analyzed frame: t = real seconds from clip start; p = KEEP joints in image px; w = world meters (side clip only) */
export type Frame = { t: number; ct?: number; p: Pt[]; w?: Pt[] }
export type Clip = { frames: Frame[]; width: number; height: number; fps: number; way?: string }
export const ki = (lm: number) => KEEP.indexOf(lm)

export type Side = { lead: { hip: number; kn: number; an: number; heel: number; toe: number }; back: { hip: number; kn: number; an: number }; arm: { sh: number; el: number; wr: number }; glove: { sh: number } }
/** Right-handers lead with the left side */
export function sides(throws: 'R' | 'L'): Side {
  const L = throws === 'R'
  return {
    lead: L ? { hip: ki(23), kn: ki(25), an: ki(27), heel: ki(29), toe: ki(31) } : { hip: ki(24), kn: ki(26), an: ki(28), heel: ki(30), toe: ki(32) },
    back: L ? { hip: ki(24), kn: ki(26), an: ki(28) } : { hip: ki(23), kn: ki(25), an: ki(27) },
    arm: L ? { sh: ki(12), el: ki(14), wr: ki(16) } : { sh: ki(11), el: ki(13), wr: ki(15) },
    glove: { sh: L ? ki(11) : ki(12) },
  }
}
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const deg = (r: number) => (r * 180) / Math.PI
/** Interior angle at b (degrees) */
export function angle(a: Pt, b: Pt, c: Pt) {
  const v1 = { x: a.x - b.x, y: a.y - b.y }
  const v2 = { x: c.x - b.x, y: c.y - b.y }
  const d = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y)
  return d ? deg(Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / d)))) : NaN
}
export const hipMid = (f: Frame) => mid(f.p[ki(23)], f.p[ki(24)])
export const shMid = (f: Frame) => mid(f.p[ki(11)], f.p[ki(12)])
/** Torso lean from vertical in degrees; positive = toward +x when dirX = 1 */
export const torsoLean = (f: Frame, dirX: 1 | -1) => {
  const h = hipMid(f)
  const s = shMid(f)
  return deg(Math.atan2((s.x - h.x) * dirX, h.y - s.y))
}

/** Height of the pitcher in px, from a standing frame (nose to ankles ≈ 89% of height). */
export function heightPx(f: Frame) {
  const an = Math.max(f.p[ki(27)].y, f.p[ki(28)].y)
  return (an - f.p[ki(0)].y) / 0.89
}

export type Events = { pkh: number; fp: number; br: number }
const smooth = (xs: number[], w = 2) => xs.map((_, i) => {
  let s = 0
  let n = 0
  for (let j = i - w; j <= i + w; j++) if (xs[j] != null) { s += xs[j]; n++ }
  return s / n
})

/** Guess PKH, FP and BR frames. Side view: x toward home is dirX. */
export function findEvents(c: Clip, s: Side, view: 'side' | 'front'): Events {
  const F = c.frames
  if (F.length < 5) return { pkh: 0, fp: Math.max(0, F.length - 2), br: F.length - 1 }
  const kneeY = smooth(F.map((f) => f.p[s.lead.kn].y))
  // PKH = lead knee highest (smallest y) in the first 80% of the clip
  let pkh = 0
  for (let i = 0; i < Math.floor(F.length * 0.8); i++) if (kneeY[i] < kneeY[pkh]) pkh = i
  // FP = after PKH, lead ankle reaches its lowest point and stops moving down
  const anY = smooth(F.map((f) => f.p[s.lead.an].y))
  let low = pkh
  for (let i = pkh; i < F.length; i++) if (anY[i] > anY[low]) low = i
  const thresh = anY[low] - Math.abs(anY[low] - anY[pkh]) * 0.06
  let fp = low
  for (let i = pkh + 1; i <= low; i++) if (anY[i] >= thresh) { fp = i; break }
  // BR = after FP, throwing wrist fastest (front view: biggest jump toward camera = in y; side: in x)
  let br = Math.min(F.length - 1, fp + 1)
  let best = -1
  for (let i = fp + 1; i < F.length; i++) {
    const a = F[i - 1].p[s.arm.wr]
    const b = F[i].p[s.arm.wr]
    const dt = F[i].t - F[i - 1].t || 1e-3
    const sp = (view === 'side' ? Math.abs(b.x - a.x) : Math.hypot(b.x - a.x, b.y - a.y)) / dt
    if (sp > best) { best = sp; br = i }
  }
  return { pkh, fp, br }
}

export type SideOut = { torso_tilt_mer?: number; cog_pkh?: number; stride?: number; knee_ext?: number; torso_tilt_fp?: number; cog_velo?: number; tilt_pkh?: number; tilt_br?: number; knee_fp?: number; pkh_br?: number; pkh_fp?: number; fp_br?: number; hip_drift?: number; hip_drop?: number; dirX: 1 | -1 }
export function sideMetrics(c: Clip, ev: Events, s: Side, heightIn: number): SideOut {
  const F = c.frames
  const fp = F[ev.fp]
  const br = F[ev.br]
  const pkh = F[ev.pkh]
  const dirX: 1 | -1 = fp.p[s.lead.an].x >= fp.p[s.back.an].x ? 1 : -1
  const Hpx = heightPx(F[0]) || 1
  const pxPerIn = Hpx / heightIn
  const kneeFp = angle(fp.p[s.lead.hip], fp.p[s.lead.kn], fp.p[s.lead.an])
  const kneeBr = angle(br.p[s.lead.hip], br.p[s.lead.kn], br.p[s.lead.an])
  // Max CoG velo ≈ fastest hip-center speed toward home between PKH and FP.
  // The hip dots jitter a few pixels frame to frame, so smooth the track (5-frame average)
  // and measure over ~0.1 s windows instead of single frames.
  const mPerPx = (heightIn * 0.0254) / Hpx
  const hx = F.map((_, i) => {
    let sum = 0
    let n = 0
    for (let k = Math.max(0, i - 2); k <= Math.min(F.length - 1, i + 2); k++) {
      sum += hipMid(F[k]).x
      n++
    }
    return sum / n
  })
  // A sudden hip jump (tracker slipping to someone else for a frame) isn't real speed: skip windows that contain one,
  // and take the 90th percentile of the windows instead of the single fastest.
  const jumpPx = Hpx * 0.06
  const jump = F.map((_, i) => (i > 0 ? Math.abs(hipMid(F[i]).x - hipMid(F[i - 1]).x) > jumpPx : false))
  const speeds: number[] = []
  for (let i = ev.pkh; i <= ev.fp; i++) {
    let j = i
    let bad = false
    while (j < ev.fp && F[j].t - F[i].t < 0.1) {
      j++
      if (jump[j]) bad = true
    }
    const dt = F[j].t - F[i].t
    if (dt >= 0.06 && !bad) speeds.push((Math.abs(hx[j] - hx[i]) * mPerPx) / dt)
  }
  speeds.sort((a, b) => a - b)
  const vmax = speeds.length ? speeds[Math.min(speeds.length - 1, Math.floor(speeds.length * 0.9))] : 0
  // Layback (max external rotation) comes about 0.03 s before release: use that frame
  const mer = (() => {
    let k = ev.br
    while (k > ev.fp && F[ev.br].t - F[k].t < 0.03) k--
    return F[k]
  })()
  // Hip speed toward home right at peak knee height (±0.05 s, smoothed track)
  let pa = ev.pkh
  let pb = ev.pkh
  while (pa > 0 && F[ev.pkh].t - F[pa].t < 0.05) pa--
  while (pb < F.length - 1 && F[pb].t - F[ev.pkh].t < 0.05) pb++
  const pdt = F[pb].t - F[pa].t
  const cogPkh = pdt > 0.03 ? ((hx[pb] - hx[pa]) * dirX * mPerPx) / pdt : undefined
  const h0 = hipMid(F[0])
  return {
    dirX,
    torso_tilt_mer: torsoLean(mer, dirX),
    cog_pkh: cogPkh,
    stride: (Math.abs(fp.p[s.lead.an].x - fp.p[s.back.an].x) / Hpx) * 100,
    knee_fp: kneeFp,
    knee_ext: kneeBr - kneeFp,
    torso_tilt_fp: torsoLean(fp, dirX),
    tilt_pkh: torsoLean(pkh, dirX),
    tilt_br: torsoLean(br, dirX),
    cog_velo: vmax || undefined,
    pkh_br: br.t - pkh.t,
    pkh_fp: fp.t - pkh.t,
    fp_br: br.t - fp.t,
    hip_drift: ((hipMid(pkh).x - h0.x) * dirX) / pxPerIn,
    hip_drop: (hipMid(pkh).y - hipMid(fp).y) / pxPerIn,
  }
}

export type FrontOut = { side_bend_fp?: number; side_bend_mer?: number; torso_rot_fp?: number; counter_rot?: number; shoulder_abd_fp?: number; stride_dir?: number; pelvis_tilt?: number; forearm?: number; hand_above?: boolean; foot_flat?: boolean }
/**
 * Camera 2: behind the pitcher (default; ~5 ft behind the rubber) or in front of him.
 * Distances use the body's size in the same frame, because a close camera sees the pitcher shrink as he strides away.
 */
export function frontMetrics(c: Clip, ev: Events, s: Side, heightIn: number, throws: 'R' | 'L', view: 'back' | 'front' = 'back'): FrontOut {
  const F = c.frames
  const fp = F[ev.fp]
  // Glove side on screen: from the front a RHP's glove side is image-right; from behind it's image-left
  const gloveX: 1 | -1 = (throws === 'R') === (view === 'front') ? 1 : -1
  // A closed stride lands toward 3B for a RHP (1B for a LHP). 3B is image-left from the front, image-right from behind.
  const closedX = ((throws === 'R' ? -1 : 1) * (view === 'front' ? 1 : -1)) as 1 | -1
  const lean = (f: Frame) => torsoLean(f, gloveX)
  const trunk = (f: Frame) => Math.hypot(shMid(f).x - hipMid(f).x, shMid(f).y - hipMid(f).y)
  // Body height in px in this frame (hip-to-shoulder ≈ 28.8% of height)
  const pxPerInAt = (f: Frame) => (trunk(f) / 0.288 || 1) / heightIn
  // Torso rotation from how wide the shoulders look: side-on ≈ 0°, square to the camera ≈ 90°; + = turned toward home
  const rot = (f: Frame) => {
    // Facing the front camera, the left shoulder is image-right; from behind it's image-left
    const w = (f.p[ki(11)].x - f.p[ki(12)].x) * (view === 'front' ? 1 : -1)
    const full = trunk(f) * 0.9
    return deg(Math.asin(Math.max(-1, Math.min(1, w / (full || 1)))))
  }
  let peak = 0
  for (let i = 0; i <= ev.fp; i++) peak = Math.min(peak, rot(F[i]))
  const sh = fp.p[s.arm.sh]
  const el = fp.p[s.arm.el]
  const wr = fp.p[s.arm.wr]
  const hip = hipMid(fp)
  const shm = shMid(fp)
  const abd = angle({ x: sh.x + (hip.x - shm.x), y: sh.y + (hip.y - shm.y) }, sh, el)
  const lh = fp.p[s.lead.heel]
  const lt = fp.p[s.lead.toe]
  const ppi = pxPerInAt(fp)
  let mk = ev.br
  while (mk > ev.fp && F[ev.br].t - F[mk].t < 0.03) mk--
  return {
    side_bend_fp: lean(fp),
    side_bend_mer: lean(F[mk]),
    torso_rot_fp: rot(fp),
    counter_rot: peak < 0 ? peak : undefined,
    shoulder_abd_fp: abd,
    stride_dir: ((fp.p[s.lead.an].x - fp.p[s.back.an].x) * closedX) / ppi, // + = closed
    pelvis_tilt: deg(Math.atan2(fp.p[ki(23)].y - fp.p[ki(24)].y, Math.abs(fp.p[ki(23)].x - fp.p[ki(24)].x) || 1)),
    forearm: deg(Math.atan2(Math.abs(wr.x - el.x), el.y - wr.y)),
    hand_above: wr.y < el.y,
    foot_flat: Math.abs(lh.y - lt.y) < ppi * 1.5,
  }
}

/** Joints that left the frame (or nearly) in this frame */
export function offFrame(c: Clip, i: number) {
  const f = c.frames[i]
  if (!f) return false
  const m = 0.01
  return f.p.some((p) => p.x < c.width * m || p.x > c.width * (1 - m) || p.y < c.height * m || p.y > c.height * (1 - m))
}

export const fmt = (m: MetricDef, v: number | null | undefined) => (v == null || !isFinite(v) ? '–' : m.unit === ' m/s' ? `${v.toFixed(2)} m/s` : `${Math.round(v)}${m.unit}`)
/** mph rounded to the nearest 0.5: phone video is good to about ±0.5 mph per measurement */
export const mph5 = (x: number) => Math.round(x * 2) / 2
/** Short: "1.5" (rounded); 0 when under 0.25 */
export const mphShort = (x: number) => mph5(x).toFixed(1)
/** Range for the open rows: "about 1–1.5 mph" */
export const mphRange = (x: number) => {
  if (x < 0.25) return 'under 0.5 mph'
  const lo = Math.max(0, mph5(x) - 0.5)
  const hi = mph5(x) + 0.5
  return `about ${lo === 0 ? '0' : lo.toFixed(1).replace('.0', '')}–${hi.toFixed(1).replace('.0', '')} mph`
}
export const fmtElite = (m: MetricDef) => (m.unit === ' m/s' ? `${m.elite.toFixed(2)}` : `${m.elite}${m.unit}`)

export const KEY_LEGEND = 'FP = foot plant · BR = ball release · PKH = peak knee height'

// ---- A finished check (what's shown on the report and saved) ----
/** Saved skeleton: per frame [t, x0, y0, x1, y1, …] with x/y as 0–1 of the frame; world [x,y,z,…] in meters (side only) */
export type SavedClip = { w: number; h: number; ev: Events; f: number[][]; world?: number[][] }
export type MechResult = {
  id?: number
  created_at?: string
  height_in: number
  throws: 'R' | 'L'
  metrics: Metrics
  extras: { pkh_br?: number; pkh_fp?: number; fp_br?: number; hip_drift?: number; hip_drop?: number; stride_dir?: number; pelvis_tilt?: number; forearm?: number; hand_above?: boolean; foot_flat?: boolean; tilt_pkh?: number; tilt_br?: number; knee_fp?: number; missing?: Partial<Record<Bucket, string>>; velo?: number; quality?: Quality; cal?: Partial<Record<MetricKey, number>>; raw?: Record<string, number | null> }
  drills: { name: DrillName; score: number }[]
  skeleton?: { side?: SavedClip; front?: SavedClip }
}
const r3 = (n: number) => Math.round(n * 1000) / 1000
/** Saved skeletons keep at most this many frames (key moments always kept): about half the storage, replay still smooth */
const SAVE_FRAMES = 160
export function packClip(c0: Clip, ev0: Events, world: boolean): SavedClip {
  let c = c0
  let ev = ev0
  if (c0.frames.length > SAVE_FRAMES) {
    const n = c0.frames.length
    const keep = new Set<number>([ev0.pkh, ev0.fp, ev0.br, 0, n - 1])
    for (let k = 0; k < SAVE_FRAMES; k++) keep.add(Math.round((k * (n - 1)) / (SAVE_FRAMES - 1)))
    const idx = [...keep].sort((a, b) => a - b)
    const at = (i: number) => idx.indexOf(i)
    c = { ...c0, frames: idx.map((i) => c0.frames[i]) }
    ev = { pkh: at(ev0.pkh), fp: at(ev0.fp), br: at(ev0.br) }
  }
  return {
    w: c.width,
    h: c.height,
    ev,
    f: c.frames.map((fr) => [r3(fr.t), ...fr.p.flatMap((p) => [r3(p.x / c.width), r3(p.y / c.height)])]),
    world: world ? c.frames.map((fr) => (fr.w || []).flatMap((p) => [r3(p.x), r3(p.y), r3(p.z || 0)])) : undefined,
  }
}
export function unpackClip(s: SavedClip): Clip {
  return {
    width: s.w,
    height: s.h,
    fps: 0,
    frames: s.f.map((row, i) => {
      const p: Pt[] = []
      for (let j = 1; j < row.length; j += 2) p.push({ x: row[j] * s.w, y: row[j + 1] * s.h })
      const wr = s.world?.[i]
      const w: Pt[] | undefined = wr && wr.length ? Array.from({ length: wr.length / 3 }, (_, k) => ({ x: wr[k * 3], y: wr[k * 3 + 1], z: wr[k * 3 + 2] })) : undefined
      return { t: row[0], p, w }
    }),
  }
}
export function summarize(r: MechResult) {
  const buckets = bucketResults(r.metrics)
  const bucket = pickBucket(buckets)
  return { buckets, bucket, ceiling: bucket ? bucket.mph : 0 }
}
/** The "why" text for the coach's draft plan goal */
export function planWhy(r: MechResult, date: string) {
  const { bucket } = summarize(r)
  if (!bucket) return ''
  const lines = METRICS.filter((m) => m.bucket === bucket.name)
    .map((m) => ({ m, v: r.metrics[m.key], l: mphLost(m, r.metrics[m.key]) }))
    .filter((x) => x.l != null && x.l > 0)
    .sort((a, b) => (b.l || 0) - (a.l || 0))
    .map((x) => `${x.m.name}: ${fmt(x.m, x.v)} vs. 90 mph avg ${fmtElite(x.m)} (est. ${mphRange(x.l || 0)})`)
  const flags = FLAGS.filter((f) => f.on(r)).map((f) => f.name)
  const rollIn = r.drills.some((d) => d.name.includes('Roll In')) ? ' Screen hip rotation before roll-ins (they don’t fit every hip).' : ''
  return `From the ${date} Mechanics Check. ${bucket.name} costs ${mphRange(bucket.mph)}. ${lines.join('; ')}.${flags.length ? ` Flags: ${flags.join(', ')}.` : ''}${rollIn}`
}

// ---- Tread / ASMI / Generals checkpoints, shown inside each bucket next to Driveline's graded numbers (no mph) ----
export type Source = 'Driveline' | 'Tread' | 'ASMI' | 'Generals'
export type Check = { key: string; bucket: Bucket; name: string; def: string; src: Source; target: string; value: (r: MechResult) => string; status: (r: MechResult) => boolean | null; frames?: (r: MechResult) => string | null }
/** Real seconds → the frame count a coach would count on a clip at that rate (Tread counts tempo at 30 fps). */
const frameCount = (t: number | undefined, fps: number, goal?: string) => (has(t) ? `${Math.round(t! * fps)} frames at ${fps} fps${goal ? ` · goal ${goal}` : ''}` : null)
const num = (v: number | undefined, d: number, u: string) => (v == null || !isFinite(v) ? '–' : `${v.toFixed(d)}${u}`)
const has = (v: number | undefined) => v != null && isFinite(v)
const yn = (b: boolean | undefined) => (b == null ? '–' : b ? 'Yes' : 'No')
export const CHECKS: Check[] = [
  { key: 'chest_open', bucket: 'Posture', name: 'Chest Open · FP', def: 'Torso already turned toward home (2D estimate)', src: 'Driveline', target: 'Closed', value: (r) => (has(r.metrics.torso_rot_fp) ? (r.metrics.torso_rot_fp! > 14 ? 'Open' : 'Closed') : '–'), status: (r) => (has(r.metrics.torso_rot_fp) ? r.metrics.torso_rot_fp! <= 14 : null) },
  { key: 'coil', bucket: 'Posture', name: 'Torso Counter Rot (Coil)', def: 'Back turned toward the hitter before FP (2D estimate)', src: 'Driveline', target: 'Shown', value: (r) => (has(r.metrics.counter_rot) ? (r.metrics.counter_rot! <= -30 ? 'Shown' : 'Little') : 'None'), status: (r) => (r.metrics.counter_rot == null ? false : r.metrics.counter_rot <= -30) },
  { key: 'pelvis_tilt', bucket: 'Posture', name: 'Pelvis Side Tilt · FP', def: 'Belt line vs. level', src: 'Generals', target: 'Level', value: (r) => num(r.extras.pelvis_tilt == null ? undefined : Math.abs(r.extras.pelvis_tilt), 0, '°'), status: (r) => (has(r.extras.pelvis_tilt) ? Math.abs(r.extras.pelvis_tilt!) <= 8 : null) },
  { key: 'hand_above', bucket: 'Arm Action', name: 'Hand Above Elbow · FP', def: 'Forearm up at FP', src: 'Tread', target: 'Yes', value: (r) => yn(r.extras.hand_above), status: (r) => (r.extras.hand_above == null ? null : r.extras.hand_above) },
  { key: 'forearm', bucket: 'Arm Action', name: 'Forearm Angle · FP', def: 'Forearm from vertical (shoulder ER ~45°)', src: 'ASMI', target: '25–65°', value: (r) => num(r.extras.forearm, 0, '°'), status: (r) => (has(r.extras.forearm) ? r.extras.forearm! >= 25 && r.extras.forearm! <= 65 : null) },
  { key: 'tempo', bucket: 'CoG', name: 'Tempo · PKH → BR', def: 'Peak knee height to ball release', src: 'Tread', target: '0.67–0.83 s', value: (r) => num(r.extras.pkh_br, 2, ' s'), status: (r) => (has(r.extras.pkh_br) ? r.extras.pkh_br! <= 0.83 : null), frames: (r) => frameCount(r.extras.pkh_br, 30, '20–25') },
  { key: 'drift', bucket: 'CoG', name: 'Drift · PKH', def: 'Hips out in front of the rubber at peak knee', src: 'Tread', target: '6–8 in', value: (r) => num(r.extras.hip_drift, 1, ' in'), status: (r) => (has(r.extras.hip_drift) ? r.extras.hip_drift! >= 5 : null) },
  { key: 'stride_time', bucket: 'CoG', name: 'Stride Time · PKH → FP', def: 'Peak knee height to foot plant', src: 'Generals', target: 'Info', value: (r) => num(r.extras.pkh_fp, 2, ' s'), status: () => null, frames: (r) => frameCount(r.extras.pkh_fp, 30) },
  { key: 'fp_br', bucket: 'CoG', name: 'FP → BR Time', def: 'Foot plant to ball release', src: 'ASMI', target: '~0.15 s', value: (r) => num(r.extras.fp_br, 2, ' s'), status: () => null, frames: (r) => frameCount(r.extras.fp_br, 240, '~35') },
  { key: 'hip_drop', bucket: 'CoG', name: 'Hip Drop · PKH → FP', def: 'Hip height change', src: 'Generals', target: 'Info', value: (r) => num(r.extras.hip_drop, 1, ' in'), status: () => null },
  { key: 'knee_fp', bucket: 'Block', name: 'Lead Knee Flexion · FP', def: 'Knee bend when the foot lands', src: 'ASMI', target: '35–54°', value: (r) => num(has(r.extras.knee_fp) ? 180 - r.extras.knee_fp! : undefined, 0, '°'), status: (r) => (has(r.extras.knee_fp) ? 180 - r.extras.knee_fp! >= 30 && 180 - r.extras.knee_fp! <= 60 : null) },
  { key: 'stride_dir', bucket: 'Block', name: 'Stride Direction · FP', def: 'Lead ankle vs. center line', src: 'ASMI', target: '4–14 in closed', value: (r) => (has(r.extras.stride_dir) ? `${Math.abs(r.extras.stride_dir!).toFixed(1)} in ${r.extras.stride_dir! >= 0 ? 'Closed' : 'Open'}` : '–'), status: (r) => (has(r.extras.stride_dir) ? r.extras.stride_dir! >= 2 && r.extras.stride_dir! <= 16 : null) },
  { key: 'foot_flat', bucket: 'Block', name: 'Lead Foot Flat · FP', def: 'Heel and toe down together', src: 'Generals', target: 'Yes', value: (r) => yn(r.extras.foot_flat), status: (r) => (r.extras.foot_flat == null ? null : r.extras.foot_flat) },
]

/** Tread's fault names, each lit only when its measured number crosses the line */
export type Flag = { name: string; bucket: Bucket; on: (r: MechResult) => boolean; tread: string[] }
export const FLAGS: Flag[] = [
  { name: 'Flying Open', bucket: 'Posture', on: (r) => (r.metrics.torso_rot_fp ?? 0) > 14, tread: [] },
  { name: 'Throwing Uphill', bucket: 'Posture', on: (r) => (r.metrics.torso_tilt_fp ?? 0) < -5 && (r.metrics.shoulder_abd_fp ?? 0) > 95, tread: [] },
  { name: 'Arm Drag', bucket: 'Arm Action', on: (r) => (r.metrics.shoulder_abd_fp ?? 90) < 78, tread: ['Long Toss'] },
  { name: 'Bad Tempo', bucket: 'CoG', on: (r) => (r.extras.pkh_br ?? 0) > 0.83, tread: ['Walking Wind-Ups', 'Rocker (Tread)'] },
  { name: 'No Drift', bucket: 'CoG', on: (r) => r.extras.hip_drift != null && r.extras.hip_drift < 5, tread: ['Walking Wind-Ups', 'Rocker (Tread)'] },
  { name: 'Front-Leg Leak', bucket: 'Block', on: (r) => r.metrics.knee_ext != null && r.metrics.knee_ext < 0, tread: ['J-Bands'] },
]
export const flagsOn = (r: MechResult) => FLAGS.filter((f) => f.on(r))
/** How much a flag matters for velo: big (1+ mph, red), small (under 1 mph), or a timing/position checkpoint with no mph */
export function flagImpact(f: Flag, r: MechResult): { level: 'big' | 'small' | 'check'; mph: number | null } {
  const mph = FLAG_INFO[f.name]?.mph(r) ?? null
  if (mph == null) return { level: 'check', mph: null }
  return { level: mph >= 1 ? 'big' : 'small', mph }
}

/** Tread's published fixes for the flags in the player's bucket (used where Driveline links no drill) */
export function treadDrills(r: MechResult, bucket: Bucket | undefined) {
  const out: string[] = []
  flagsOn(r)
    .filter((f) => !bucket || f.bucket === bucket)
    .forEach((f) => f.tread.forEach((d) => !out.includes(d) && out.push(d)))
  return out.slice(0, 2)
}

export const LOOK_FOR: [string, string[]][] = [
  ['LEG LIFT', ['Back Hip Load', 'Back Hip Hinge', 'Pelvic Tilt']],
  ['SEPARATION', ['Glove Break', 'Thumb Down', 'Scap Retraction', 'Forearm Pronation', 'Glove Disconnect']],
  ['FP → BR', ['Layback (~180°)', 'Lead Hip Pullback', 'Hip-Shoulder Separation (29–36°)']],
  ['POST-THROW', ['Arm Decel', 'Weight Inside Lead Foot', 'Glove Arm Clears']],
]

/** "i" box text for each area in Details: what it is, why it matters, and how much it matters for velo (from the 90+ mph biomech model) */
export const BUCKET_INFO: Record<Bucket, { what: string; why: string; weight: string }> = {
  Posture: {
    what: 'How the torso is set and moves: forward tilt, lean to the glove side, and turn, at foot plant and at release.',
    why: 'The torso links the legs to the arm. Staying closed and fairly upright at foot plant, then tilting forward and to the glove side late, lets the energy from the legs reach the arm instead of leaking out early.',
    weight: '#1 of the 5 areas for velo. Hip-shoulder separation is its biggest lever (high importance). The app measures tilt and side bend at foot plant (medium and low) and at layback, just before release (both medium).',
  },
  'Arm Action': {
    what: 'Where the throwing arm is at foot plant (elbow height vs. the shoulder line) and how fast it whips through release.',
    why: 'Arm speed has the strongest link to velo of anything measured in a pitching lab. An elbow near shoulder height at foot plant keeps the arm on time with the body, so it isn’t late and dragging.',
    weight: '#2 of the 5 areas for velo. Arm rotation speed is the most important single measurement overall, but it needs lab sensors. Elbow height at foot plant, what video can measure, is low importance.',
  },
  CoG: {
    what: 'How fast the body moves down the mound from leg lift to foot plant (center of gravity speed), and how quickly it gets there.',
    why: 'Momentum built down the mound is energy the front leg turns into arm speed. 90 mph pitchers are already moving at the top of the leg lift instead of pausing, and get from leg lift to release in about 0.67–0.83 seconds.',
    weight: '#4 of the 5 areas for velo. How hard the body stops at foot plant is high importance but needs a lab. The app measures top hip speed and hip speed at peak knee height (both medium).',
  },
  Block: {
    what: 'How the front leg lands and firms up: stride length (rubber to front ankle, as a % of height) and how much the front knee straightens from foot plant to release.',
    why: 'A firm front leg stops the lower body so the torso and arm whip forward over it. A short stride or a knee that keeps bending leaks energy before it reaches the ball.',
    weight: '#5 of the 5 areas for velo, but both of its measurements are high importance and the most accurate on phone video. The 90 mph average stride is about 78% of height (7% more ≈ 1 mph); the 90 mph average knee straightening is about 10° (7° more ≈ 1 mph).',
  },
}

/** Tap-to-open detail for each graded measurement. rank = where it falls among the 20 lab measurements in the 90 mph velo model (1 = most important). */
export const METRIC_INFO: Record<MetricKey, { how: string; why: string; rank?: number }> = {
  torso_tilt_fp: { rank: 15, how: 'Angle of the line from mid-hips to mid-shoulders vs. straight up, at foot plant, from Phone Location #1. Positive = leaning toward home.', why: 'Leaning toward home too early uses up forward tilt before the arm gets there. 90 mph pitchers land nearly upright and tilt forward late, near release.' },
  side_bend_fp: { rank: 19, how: 'Torso lean vs. straight up at foot plant, from Phone Location #2. Plus = toward the glove side, minus = toward the arm side. 90 mph pitchers are nearly straight, a hair toward the arm side.', why: 'A big lean to the glove side at foot plant usually means the torso is already tipping over instead of staying stacked for the turn.' },
  torso_rot_fp: { how: 'How open the shoulders look at foot plant (2D estimate).', why: 'Turning the chest toward home before the foot lands spends rotation early.' },
  counter_rot: { how: 'How far the back turns toward the hitter before foot plant (2D estimate).', why: 'Coiling stores turn that the torso can use later.' },
  torso_tilt_mer: { rank: 6, how: 'Angle of the hips-to-shoulders line vs. straight up, about 0.03 s before release (when the arm is laid back), from Phone Location #1. Positive = leaning toward home.', why: 'Fast throwers get their chest out over the front leg late in the delivery. Tilting forward at layback lets the torso add speed to the arm instead of staying upright.' },
  side_bend_mer: { rank: 8, how: 'Torso lean to the glove side about 0.03 s before release, from Phone Location #2.', why: 'Leaning to the glove side late lifts the throwing shoulder so the arm works on top of the ball. 90 mph pitchers lean a lot here, about 23°.' },
  shoulder_abd_fp: { rank: 17, how: 'Angle between the torso line and the throwing upper arm at foot plant, from Phone Location #2. About 90° = elbow level with the shoulders.', why: 'An elbow near shoulder height at foot plant keeps the arm on time. Too low (arm drag) makes the arm late; too high strains the shoulder.' },
  cog_pkh: { rank: 12, how: 'Speed of the mid-hip point toward home right at peak knee height, from Phone Location #1, sized by his height.', why: '90 mph pitchers are already moving toward home at the top of the leg lift instead of pausing. Stopping at the top throws away momentum.' },
  cog_velo: { rank: 13, how: 'Fastest the mid-hip point moves toward home between leg lift and foot plant, from Phone Location #1, sized by his height.', why: 'More speed down the mound is more energy for the front leg to turn into arm speed.' },
  stride: { rank: 5, how: 'Distance from the back ankle at the rubber to the front ankle at foot plant, as a % of his height, from Phone Location #1.', why: 'A longer stride gives the body more distance to build speed and puts the release closer to home. It’s the most accurate measurement on phone video.' },
  knee_ext: { rank: 9, how: 'Front-knee angle at release minus the angle at foot plant, from Phone Location #1. Positive = the knee straightened; negative = it kept bending.', why: 'A front knee that firms up and straightens stops the lower body so the torso and arm whip over it. A knee that keeps bending leaks that energy.' },
}

/** Tap-to-open detail for each checkpoint (no mph in the velo model) */
export const CHECK_INFO: Record<string, string> = {
  chest_open: 'Shows whether the chest has already turned toward home when the front foot lands. Staying closed saves rotation for later.',
  coil: 'Shows whether the back turns toward the hitter before foot plant. A little coil stores turn the torso can use.',
  pelvis_tilt: 'A belt line that tips a lot at foot plant often means the front hip collapsed or he landed on a heel.',
  hand_above: 'The throwing hand above the elbow at foot plant means the arm is up and on time.',
  forearm: 'Forearm angle at foot plant shows how far the arm has turned back. Most good arms sit between 25° and 65°.',
  tempo: 'Time from peak knee height to release. Faster throwers usually get there in 0.67–0.83 seconds; slower can mean a pause or a slow stride.',
  drift: 'How far the hips move toward home before the knee peaks. Moving early (6–8 in) starts momentum instead of standing still at the top.',
  stride_time: 'Time from peak knee height to foot plant. For reference.',
  fp_br: 'Time from foot plant to release. Most pitchers are around 0.15 seconds.',
  hip_drop: 'How much the hips lower from leg lift to foot plant. For reference.',
  knee_fp: 'How bent the front knee is when the foot lands. Too straight jars the body; too bent makes it hard to firm up.',
  stride_dir: 'Where the front foot lands vs. the line to home. A little closed (4–14 in) helps the hips and torso turn in order.',
  foot_flat: 'Heel and toe landing together gives the front leg a solid base to block against.',
}

const MK = (k: MetricKey) => METRICS.find((m) => m.key === k)!
/** Tap-to-open detail for each flag: what it is, his number, the goal, and the mph it costs (null = not in the velo model) */
export const FLAG_INFO: Record<string, { what: string; you: (r: MechResult) => string; goal: string; mph: (r: MechResult) => number | null }> = {
  'Flying Open': {
    what: 'The chest is already turned toward home when the front foot lands, so the torso has less turn left for the throw.',
    you: (r) => `${Math.round(r.metrics.torso_rot_fp ?? 0)}° turned at foot plant`,
    goal: 'Under 14° turned at foot plant (90 mph avg about 9°)',
    mph: (r) => (r.metrics.torso_rot_fp == null ? null : Math.max(0, (r.metrics.torso_rot_fp - 9) / 10.98)),
  },
  'Throwing Uphill': {
    what: 'Leaning back at foot plant with the elbow above the shoulders, so the ball is released going up instead of down and through.',
    you: (r) => `Torso tilt ${Math.round(r.metrics.torso_tilt_fp ?? 0)}°, elbow ${Math.round(r.metrics.shoulder_abd_fp ?? 0)}°`,
    goal: 'Tilt near upright (90 mph avg 1°) with the elbow near shoulder height (84°)',
    mph: (r) => (mphLost(MK('torso_tilt_fp'), r.metrics.torso_tilt_fp) ?? 0) + (mphLost(MK('shoulder_abd_fp'), r.metrics.shoulder_abd_fp) ?? 0),
  },
  'Arm Drag': {
    what: 'The throwing elbow is well below the shoulder line at foot plant, so the arm is late and has to catch up to the body.',
    you: (r) => `Elbow ${Math.round(r.metrics.shoulder_abd_fp ?? 0)}° at foot plant`,
    goal: '78–95° at foot plant (90 mph avg 84°)',
    mph: (r) => mphLost(MK('shoulder_abd_fp'), r.metrics.shoulder_abd_fp) ?? null,
  },
  'Bad Tempo': {
    what: 'Too much time from peak knee height to release: a pause at the top or a slow move down the mound, which bleeds momentum.',
    you: (r) => `${(r.extras.pkh_br ?? 0).toFixed(2)} s from leg lift to release`,
    goal: '0.67–0.83 s',
    mph: () => null,
  },
  'No Drift': {
    what: 'The hips stay over the rubber until the knee peaks instead of starting toward home, so momentum starts late.',
    you: (r) => `${(r.extras.hip_drift ?? 0).toFixed(1)} in of drift at peak knee`,
    goal: '6–8 in toward home by peak knee',
    mph: () => null,
  },
  'Front-Leg Leak': {
    what: 'The front knee keeps bending after foot plant instead of firming up, so the lower body never stops and energy leaks out.',
    you: (r) => `${Math.round(r.metrics.knee_ext ?? 0)}° from foot plant to release`,
    goal: 'Straightens 10° or more (90 mph avg 10°)',
    mph: (r) => mphLost(MK('knee_ext'), r.metrics.knee_ext) ?? null,
  },
}

// ---- Checks and balances: data quality, phone error, trends ----

/** Smallest change phone video can tell apart from noise (about ±5° on angles) */
export const MDC: Record<MetricKey, number> = {
  torso_tilt_fp: 5, side_bend_fp: 5, torso_tilt_mer: 5, side_bend_mer: 5, torso_rot_fp: 8, counter_rot: 8,
  shoulder_abd_fp: 5, cog_velo: 0.15, cog_pkh: 0.1, stride: 3, knee_ext: 5,
}
export type Quality = { grade: 'A' | 'B' | 'C'; notes: string[] }

/** Grade a check: A and B count toward trends, C doesn't */
export function gradeCheck(metrics: Metrics, c: { side: Clip; front: Clip }, e: { side: Events; front: Events }, slowFixed: boolean): Quality {
  const notes: string[] = []
  const measured = METRICS.filter((m) => metrics[m.key] != null).length
  const offShare = (k: Clip) => (k.frames.length ? k.frames.filter((_, i) => offFrame(k, i)).length / k.frames.length : 1)
  const off = Math.max(offShare(c.side), offShare(c.front))
  const frames = Math.min(c.side.frames.length, c.front.frames.length)
  const F = c.side.frames
  const order = e.side.pkh < e.side.fp && e.side.fp < e.side.br
  const pf = order ? F[e.side.fp].t - F[e.side.pkh].t : 0
  const sane = order && pf >= 0.2 && pf <= 1.3
  if (measured < METRICS.length) notes.push(`${measured} of ${METRICS.length} measured`)
  if (off >= 0.1) notes.push(`body out of frame in ${Math.round(off * 100)}% of frames`)
  if (frames < 60) notes.push(`only ${frames} frames read`)
  if (!sane) notes.push('leg lift → foot plant timing looks off: check the marks')
  if (slowFixed) notes.push('Slo-Mo answer was corrected')
  const grade: Quality['grade'] = measured >= 8 && off < 0.1 && frames >= 60 && sane && !slowFixed ? 'A' : measured >= 6 && off < 0.25 && frames >= 30 && sane ? 'B' : 'C'
  return { grade, notes }
}

const median = (xs: number[]) => {
  const a = xs.filter((x) => isFinite(x)).sort((p, q) => p - q)
  if (!a.length) return null
  const m = a.length >> 1
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}
export type DayPoint = { day: string; n: number; metrics: Metrics; velo: number | null; mph: number }
/** Saved checks → one point per day (median of that day's A/B pitches) */
export function dayPoints(rows: { created_at: string; metrics: Metrics; extras: MechResult['extras'] }[]): DayPoint[] {
  const by = new Map<string, typeof rows>()
  rows
    .filter((r) => (r.extras?.quality?.grade ?? 'B') !== 'C')
    .forEach((r) => {
      const d = new Date(r.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
      by.set(d, [...(by.get(d) || []), r])
    })
  return [...by.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, rs]) => {
      const metrics: Metrics = {}
      METRICS.forEach((m) => {
        const v = median(rs.map((r) => r.metrics?.[m.key]).filter((x): x is number => x != null))
        if (v != null) metrics[m.key] = v
      })
      const velo = median(rs.map((r) => r.extras?.velo).filter((x): x is number => x != null))
      const mph = bucketResults(metrics).reduce((a, b) => a + (b.measured ? b.mph : 0), 0)
      return { day, n: rs.length, metrics, velo, mph }
    })
}
/** Real change = beats phone error vs. the first day AND held on the last two days */
export function trendOf(m: MetricDef, pts: DayPoint[]) {
  const vals = pts.map((p) => ({ day: p.day, v: p.metrics[m.key] })).filter((x): x is { day: string; v: number } => x.v != null)
  if (vals.length < 2) return { vals, delta: null as number | null, mph: null as number | null, status: 'wait' as const }
  const first = vals[0].v
  const last = vals[vals.length - 1].v
  const gain = (v: number) => (mphAdded(m, v) ?? 0) - (mphAdded(m, first) ?? 0)
  const need = MDC[m.key] / m.per1
  const lastTwo = vals.slice(-2).map((x) => gain(x.v))
  const status =
    vals.length >= 3 && lastTwo.every((g) => g >= need) ? ('up' as const) : vals.length >= 3 && lastTwo.every((g) => g <= -need) ? ('down' as const) : Math.abs(gain(last)) >= need ? ('watch' as const) : ('flat' as const)
  return { vals, delta: last - first, mph: gain(last), status }
}
