// Mechanics Check: Driveline Biomech V1.5 standards, phone-video metrics, buckets, scores and drill picks.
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

export type MetricKey = 'torso_tilt_fp' | 'side_bend_fp' | 'torso_rot_fp' | 'counter_rot' | 'shoulder_abd_fp' | 'cog_velo' | 'stride' | 'knee_ext'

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
export const METRICS: MetricDef[] = [
  { key: 'torso_tilt_fp', bucket: 'Posture', name: 'Torso Forward Tilt · FP', def: 'Torso lean toward home from vertical', unit: '°', elite: 1, per1: 8.7, dir: 'near', importance: 'Med', camera: 'side' },
  { key: 'side_bend_fp', bucket: 'Posture', name: 'Torso Side Bend · FP', def: 'Torso lean toward glove side', unit: '°', elite: 2, per1: 12.66, dir: 'near', importance: 'Low', camera: 'front' },
  { key: 'torso_rot_fp', bucket: 'Posture', name: 'Torso Rotation · FP', def: 'Chest turned toward home plate', unit: '°', elite: 9, per1: 10.98, dir: 'near', importance: 'Med', camera: 'front' },
  { key: 'counter_rot', bucket: 'Posture', name: 'Torso Counter Rot (Coil)', def: 'Peak torso turn away from home plate', unit: '°', elite: -36, per1: 13.67, dir: 'less', importance: 'Med', camera: 'front' },
  { key: 'shoulder_abd_fp', bucket: 'Arm Action', name: 'Shoulder Abduction · FP', def: 'Elbow height vs. shoulder line', unit: '°', elite: 84, per1: 25.29, dir: 'near', importance: 'Low', camera: 'front' },
  { key: 'cog_velo', bucket: 'CoG', name: 'Max CoG Velo', def: 'Hip speed into FP', unit: ' m/s', elite: 2.72, per1: 0.35, dir: 'more', importance: 'Med', camera: 'side' },
  { key: 'stride', bucket: 'Block', name: 'Stride Length', def: 'Rubber to lead ankle, % of height', unit: '%', elite: 78, per1: 7, dir: 'more', importance: 'High', camera: 'side' },
  { key: 'knee_ext', bucket: 'Block', name: 'Lead Knee Extension', def: 'Knee straightening, FP → BR', unit: '°', elite: 10, per1: 7.15, dir: 'more', importance: 'High', camera: 'side' },
]

/** mph lost vs. the elite median (0 when at or better than elite). */
export function mphLost(m: MetricDef, v: number | null | undefined) {
  if (v == null || !isFinite(v)) return null
  const gap = m.dir === 'more' ? m.elite - v : m.dir === 'less' ? v - m.elite : Math.abs(v - m.elite)
  return Math.max(0, gap) / m.per1
}

export type Metrics = Partial<Record<MetricKey, number>>
export type BucketResult = { name: Bucket; mph: number; score: number; velo: number; ae: number; measured: number }

export function bucketResults(vals: Metrics): BucketResult[] {
  return BUCKETS.map((b) => {
    const ms = METRICS.filter((m) => m.bucket === b.name)
    let mph = 0
    let measured = 0
    ms.forEach((m) => {
      const l = mphLost(m, vals[m.key])
      if (l != null) {
        mph += l
        measured++
      }
    })
    mph = Math.round(mph * 10) / 10
    return { name: b.name, mph, score: Math.round(100 - b.ptsPerMph * mph), velo: b.velo, ae: b.ae, measured }
  })
}

/** The player's bucket: the most mph lost; a close call (within 0.2 mph) goes to Driveline's higher-ranked model. */
export function pickBucket(rs: BucketResult[]): BucketResult | null {
  const live = rs.filter((r) => r.measured > 0 && r.mph > 0)
  if (!live.length) return null
  return [...live].sort((a, b) => (Math.abs(b.mph - a.mph) <= 0.2 ? a.velo - b.velo : b.mph - a.mph))[0]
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
export type Clip = { frames: Frame[]; width: number; height: number; fps: number }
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

export type SideOut = { stride?: number; knee_ext?: number; torso_tilt_fp?: number; cog_velo?: number; tilt_pkh?: number; tilt_br?: number; knee_fp?: number; pkh_br?: number; pkh_fp?: number; fp_br?: number; hip_drift?: number; hip_drop?: number; dirX: 1 | -1 }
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
  // Max CoG velo ≈ fastest hip-center speed (over ~1/24 s windows) between PKH and FP
  const mPerPx = (heightIn * 0.0254) / Hpx
  let vmax = 0
  for (let i = ev.pkh; i <= ev.fp; i++) {
    let j = i
    while (j < ev.fp && F[j].t - F[i].t < 1 / 24) j++
    const dt = F[j].t - F[i].t
    if (dt > 0.02) vmax = Math.max(vmax, (Math.abs(hipMid(F[j]).x - hipMid(F[i]).x) * mPerPx) / dt)
  }
  const h0 = hipMid(F[0])
  return {
    dirX,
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

export type FrontOut = { side_bend_fp?: number; torso_rot_fp?: number; counter_rot?: number; shoulder_abd_fp?: number; stride_dir?: number; pelvis_tilt?: number; forearm?: number; hand_above?: boolean; foot_flat?: boolean }
/** Front camera (facing the pitcher). Image-left is the pitcher's right side. */
export function frontMetrics(c: Clip, ev: Events, s: Side, heightIn: number, throws: 'R' | 'L'): FrontOut {
  const F = c.frames
  const fp = F[ev.fp]
  const Hpx = heightPx(F[0]) || 1
  const pxPerIn = Hpx / heightIn
  // Glove side is image-right for a RHP facing the camera
  const gloveX: 1 | -1 = throws === 'R' ? 1 : -1
  const lean = (f: Frame) => torsoLean(f, gloveX)
  // Torso rotation from how wide the shoulders look: side-on ≈ 0°, square to camera ≈ 90°
  const trunk = (f: Frame) => Math.hypot(shMid(f).x - hipMid(f).x, shMid(f).y - hipMid(f).y)
  const rot = (f: Frame) => {
    const w = (f.p[ki(11)].x - f.p[ki(12)].x) * gloveX // >0 when the chest is toward camera
    const full = trunk(f) * 0.9
    const r = deg(Math.asin(Math.max(-1, Math.min(1, w / (full || 1)))))
    return r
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
  return {
    side_bend_fp: lean(fp),
    torso_rot_fp: rot(fp),
    counter_rot: peak < 0 ? peak : undefined,
    shoulder_abd_fp: abd,
    stride_dir: ((fp.p[s.lead.an].x - fp.p[s.back.an].x) * -gloveX) / pxPerIn, // + = closed (lands across body)
    pelvis_tilt: deg(Math.atan2(fp.p[ki(23)].y - fp.p[ki(24)].y, Math.abs(fp.p[ki(23)].x - fp.p[ki(24)].x) || 1)),
    forearm: deg(Math.atan2(Math.abs(wr.x - el.x), el.y - wr.y)),
    hand_above: wr.y < el.y,
    foot_flat: Math.abs(lh.y - lt.y) < Hpx * 0.02,
  }
}

export const fmt = (m: MetricDef, v: number | null | undefined) => (v == null || !isFinite(v) ? '–' : m.unit === ' m/s' ? `${v.toFixed(2)} m/s` : `${Math.round(v)}${m.unit}`)
export const fmtElite = (m: MetricDef) => (m.unit === ' m/s' ? `${m.elite.toFixed(2)}` : `${m.elite}${m.unit}`)

export const KEY_LEGEND = 'FP = foot plant · BR = ball release · PKH = peak knee height · AE = above expected'

// ---- A finished check (what's shown on the report and saved) ----
/** Saved skeleton: per frame [t, x0, y0, x1, y1, …] with x/y as 0–1 of the frame; world [x,y,z,…] in meters (side only) */
export type SavedClip = { w: number; h: number; ev: Events; f: number[][]; world?: number[][] }
export type MechResult = {
  id?: number
  created_at?: string
  height_in: number
  throws: 'R' | 'L'
  metrics: Metrics
  extras: { pkh_br?: number; pkh_fp?: number; fp_br?: number; hip_drift?: number; hip_drop?: number; stride_dir?: number; pelvis_tilt?: number; forearm?: number; hand_above?: boolean; foot_flat?: boolean; tilt_pkh?: number; tilt_br?: number; knee_fp?: number }
  drills: { name: DrillName; score: number }[]
  skeleton?: { side?: SavedClip; front?: SavedClip }
}
const r3 = (n: number) => Math.round(n * 1000) / 1000
export function packClip(c: Clip, ev: Events, world: boolean): SavedClip {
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
    .map((x) => `${x.m.name}: ${fmt(x.m, x.v)} vs. elite ${fmtElite(x.m)} (est. −${(x.l || 0).toFixed(1)} mph)`)
  return `From the ${date} Mechanics Check. ${bucket.name} costs about ${bucket.mph.toFixed(1)} mph. ${lines.join('; ')}.`
}
