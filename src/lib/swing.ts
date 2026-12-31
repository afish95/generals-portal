/**
 * Mechanics Check: Swing Design. The two phones measure his body (Load, Stride, Swing). A Blast sensor, when he has one,
 * adds the bat. Every number is scored against the average hitter (100) and the report picks two or three things to fix.
 *
 * Body averages and red-flag lines come from 627 swings by 97 hitters in the OpenBiomechanics open data (CC BY-NC-SA 4.0).
 * A line is used only when hitters past it swung slower than others their size, and the phones can see it.
 */
import { bodySizePx, comX, hipMid, ki, shMid, sides, type Clip, type Events, type Frame, type Side } from '@/lib/mechanics'
import type { Scene } from '@/lib/mechScene'
import type { XY } from '@/lib/rubber'

export type Level = 'hs' | 'college'
export type SwingEv = { load: number; knee: number; fp: number; ct: number }
/** The pitching tools' three moments, for the pieces both share */
export const asEvents = (e: SwingEv): Events => ({ pkh: e.load, fp: e.fp, br: e.ct })

export type SwingRead = {
  /** his body moves back, load to farthest back, in */ back?: number
  /** front thigh at its highest, degrees from hanging */ lift?: number
  /** load to foot plant, s */ tempo?: number
  /** body toward the pitcher, load to foot plant, in */ fwd?: number
  /** top body speed on the way, mph */ speed?: number
  /** ankle to ankle at foot plant, % of height */ stride?: number
  /** chest over the plate at contact, degrees (Phone #2) */ bend?: number
  /** how much of that bend he lost since foot plant, degrees (Phone #2) */ rise?: number
  /** how much the front knee straightens, foot plant to contact, degrees (both phones) */ knee?: number
  /** from the Blast app */ bat?: number; hand?: number; attack?: number; rot?: number; ttc?: number
}
export type SwingKey = keyof SwingRead

const med = (xs: number[]) => {
  const a = xs.filter((x) => isFinite(x)).sort((p, q) => p - q)
  return a.length ? a[a.length >> 1] : NaN
}
const smooth = (xs: number[], r: number) => xs.map((_, i) => {
  const w = xs.slice(Math.max(0, i - r), i + r + 1)
  return w.reduce((s, v) => s + v, 0) / w.length
})
/** Speed of a point in body heights per second, over a window of about 2h seconds */
function speeds(F: Frame[], at: (f: Frame) => XY, size: number, h: number) {
  return F.map((f, i) => {
    let a = i
    let b = i
    while (a > 0 && f.t - F[a].t < h) a--
    while (b < F.length - 1 && F[b].t - f.t < h) b++
    const dt = F[b].t - F[a].t
    const [p, q] = [at(F[a]), at(F[b])]
    return dt > 0 ? Math.hypot(q.x - p.x, q.y - p.y) / size / dt : 0
  })
}
export const wrists = (f: Frame): XY => ({ x: (f.p[ki(15)].x + f.p[ki(16)].x) / 2, y: (f.p[ki(15)].y + f.p[ki(16)].y) / 2 })
/** Which way he strides across the picture: +1 = to the right. A righty from his chest side goes right. */
export const wayOf = (bats: 'R' | 'L'): 1 | -1 => (bats === 'R' ? 1 : -1)

/** Quick look: about when he swings, in video seconds (the hands' fastest moment) */
export function swingAt(look: Frame[]): number | null {
  if (look.length < 6) return null
  let best = 0
  let at: number | null = null
  for (let i = 1; i < look.length; i++) {
    const [a, b] = [look[i - 1], look[i]]
    const dt = b.ct! - a.ct!
    if (dt <= 0) continue
    const size = Math.max(...b.p.map((p) => p.y)) - Math.min(...b.p.map((p) => p.y))
    // hands against his hips, so walking into the box doesn't count
    const rel = (f: Frame) => ({ x: wrists(f).x - hipMid(f).x, y: wrists(f).y - hipMid(f).y })
    const [p, q] = [rel(a), rel(b)]
    const v = Math.hypot(q.x - p.x, q.y - p.y) / (size || 1) / dt
    if (v > best) {
      best = v
      at = (a.ct! + b.ct!) / 2
    }
  }
  return at
}

/**
 * Load, highest knee, foot plant and contact.
 * Load is NOT leg lift: it's when his body has moved as far back as it goes, right before he starts toward the pitcher
 * (the lab's definition). In 97 lab hitters it came about 0.15 s before the knee was highest.
 */
export function findSwing(c: Clip, s: Side, bats: 'R' | 'L'): SwingEv {
  const F = c.frames
  const n = F.length
  const way = wayOf(bats)
  const size = bodySizePx(c, n >> 1)
  // Contact: the hands are fastest about 0.05 s before it. Only count hands moving toward the pitcher.
  const hv = speeds(F, wrists, size, 0.012).map((v, i) => {
    const a = wrists(F[Math.max(0, i - 2)])
    const b = wrists(F[Math.min(n - 1, i + 2)])
    return (b.x - a.x) * way > 0 ? v : v * 0.3
  })
  const hs = smooth(hv, 2)
  let pk = 0
  for (let i = 1; i < n; i++) if (hs[i] > hs[pk]) pk = i
  const idx = (t: number) => F.reduce((b, f, k) => (Math.abs(f.t - t) < Math.abs(F[b].t - t) ? k : b), 0)
  const ct = idx(F[pk].t + 0.045)
  // Foot plant: when the front foot gets to the spot it swings from, and stays there. (Foot speed alone jumps on a
  // tracker wobble when a hitter barely strides.)
  const foot = (f: Frame) => {
    const q = [s.lead.an, s.lead.heel, s.lead.toe].map((k) => f.p[k])
    return { x: (q[0].x + q[1].x + q[2].x) / 3, y: (q[0].y + q[1].y + q[2].y) / 3 }
  }
  const down = F.slice(idx(F[ct].t - 0.09), idx(F[ct].t - 0.02) + 1).map(foot)
  const spot = { x: med(down.map((p) => p.x)), y: med(down.map((p) => p.y)) }
  let fp = idx(F[ct].t - 0.09)
  const early = idx(F[ct].t - 0.3)
  while (fp > early) {
    const p = foot(F[fp - 1])
    if (Math.hypot(p.x - spot.x, p.y - spot.y) > size * 0.018) break
    fp--
  }
  // Load: his body's farthest-back spot in the second before foot plant
  const cx = smooth(F.map((f) => comX(f) * way), 2)
  const a = idx(F[fp].t - 1.1)
  let load = a
  for (let i = a; i <= fp; i++) if (cx[i] < cx[load]) load = i
  let knee = load
  const k0 = idx(F[load].t - 0.25)
  for (let i = k0; i <= fp; i++) if (F[i].p[s.lead.kn].y < F[knee].p[s.lead.kn].y) knee = i
  return { load, knee, fp, ct }
}

/** Contact from Phone #2, a first guess: the hands' fastest moment from behind */
export function contactBehind(c: Clip): number {
  const F = c.frames
  const v = smooth(speeds(F, (f) => ({ x: wrists(f).x - hipMid(f).x, y: wrists(f).y - hipMid(f).y }), bodySizePx(c, F.length >> 1), 0.012), 2)
  let pk = 0
  for (let i = 1; i < F.length; i++) if (v[i] > v[pk]) pk = i
  return F.reduce((b, f, k) => (Math.abs(f.t - F[pk].t - 0.045) < Math.abs(F[b].t - F[pk].t - 0.045) ? k : b), pk)
}

/** What's wrong with the view, if anything: his back is to the phone, or he strides the other way than the side he bats from */
export function wrongView(c: Clip, e: SwingEv, bats: 'R' | 'L'): 'away' | 'other' | null {
  const F = c.frames
  // facing the phone, his left shoulder is on the right of the picture
  const face = med(F.slice(0, Math.max(5, e.load)).map((f) => (f.p[ki(11)].x - f.p[ki(12)].x) / bodySizePx(c, e.load)))
  if (face < -0.03) return 'away'
  const t = F[e.ct].t
  const at = (d: number) => comX(F.reduce((b, f) => (Math.abs(f.t - t + d) < Math.abs(b.t - t + d) ? f : b)))
  return ((at(0) - at(0.45)) * wayOf(bats)) / bodySizePx(c, e.load) < -0.03 ? 'other' : null
}

/** Foot plant → contact takes about 0.11 to 0.2 s the way it is found here, so a clip that plays 2, 4 or 8 times too slow or fast shows. */
export function clockOff(c: Clip, e: SwingEv): number {
  const gap = c.frames[e.ct].t - c.frames[e.fp].t
  if (!(gap > 0)) return 1
  const k = Math.round(Math.log2(0.15 / gap))
  return 2 ** Math.max(-4, Math.min(4, k))
}

/* ---- One swing's numbers ---- */
const ok = (v: number | undefined, lo: number, hi: number) => (v != null && isFinite(v) && v >= lo && v <= hi ? v : undefined)

/** Load and Stride, from Phone #1. His height is the ruler. */
export function sideNumbers(c: Clip, e: SwingEv, bats: 'R' | 'L', heightIn: number): SwingRead {
  const s = sides(bats)
  const F = c.frames
  const inch = heightIn / bodySizePx(c, e.load)
  const way = wayOf(bats)
  const near = (i: number, k: number) => med(F.slice(Math.max(0, i - 2), i + 3).map((f) => f.p[k].x)) * way
  const cx = smooth(F.map((f) => comX(f) * way), 1)
  const a = F.findIndex((f) => f.t >= F[e.fp].t - 1)
  const back = Math.max(...cx.slice(Math.max(0, Math.min(a, e.load)), e.load + 1)) - cx[e.load]
  let speed = 0
  for (let i = e.load; i <= e.fp; i++) {
    // over about 0.05 s: shorter, and a wobble in the dots reads as speed
    let [p, q] = [i, i]
    while (p > 0 && F[i].t - F[p].t < 0.025) p--
    while (q < F.length - 1 && F[q].t - F[i].t < 0.025) q++
    speed = Math.max(speed, (cx[q] - cx[p]) / (F[q].t - F[p].t))
  }
  const thigh = (0.245 * heightIn) / inch
  let lift = 0
  for (let i = Math.min(e.load, e.knee); i <= e.fp; i++) lift = Math.max(lift, (Math.acos(Math.max(-1, Math.min(1, (F[i].p[s.lead.kn].y - F[i].p[s.lead.hip].y) / thigh))) * 180) / Math.PI)
  return {
    back: ok(back * inch, 0, 15),
    lift: ok(lift, 5, 130),
    tempo: ok(F[e.fp].t - F[e.load].t, 0.12, 1.6),
    fwd: ok((cx[e.fp] - cx[e.load]) * inch, -2, 30),
    // 17.6 in per second = 1 mph
    speed: ok((speed * inch) / 17.6, 0, 6),
    stride: ok(((near(e.fp, s.lead.an) - near(e.fp, s.back.an)) * inch * 100) / heightIn, 10, 100),
  }
}

/** How far his chest is over the plate, from Phone #2 */
export function bendAt(c: Clip, i: number, bats: 'R' | 'L'): number {
  return med(c.frames.slice(Math.max(0, i - 2), i + 3).map((f) => {
    const [h, q] = [hipMid(f), shMid(f)]
    return (Math.atan2((q.x - h.x) * wayOf(bats), h.y - q.y) * 180) / Math.PI
  }))
}
/** Phone #2's frame for a moment on Phone #1. The two are lined up on contact. */
export const alsoAt = (side: Clip, ev: SwingEv, behind: { clip: Clip; ct: number }, i: number) => {
  const G = behind.clip.frames
  const t = G[behind.ct].t + side.frames[i].t - side.frames[ev.ct].t
  return G.reduce((b, f, k) => (Math.abs(f.t - t) < Math.abs(G[b].t - t) ? k : b), 0)
}
/** Swing, the body's part: posture from Phone #2, the front knee from both phones' 3D figure */
export function swingNumbers(side: Clip, ev: SwingEv, behind: { clip: Clip; ct: number }, scene: Scene, bats: 'R' | 'L'): SwingRead {
  const at = bendAt(behind.clip, behind.ct, bats)
  const was = bendAt(behind.clip, alsoAt(side, ev, behind, ev.fp), bats)
  const { hip, kn, an } = sides(bats).lead
  const knee = (i: number) => med(scene.frames.slice(Math.max(0, i - 2), i + 3).map((P) => {
    const [u, v] = [sub(P[hip], P[kn]), sub(P[an], P[kn])]
    return (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / Math.sqrt(dot(u, u) * dot(v, v))))) * 180) / Math.PI
  }))
  return { bend: ok(at, -20, 70), rise: ok(was - at, -35, 45), knee: ok(knee(ev.ct) - knee(ev.fp), -40, 80) }
}
type P3 = { x: number; y: number; z: number }
const sub = (a: P3, b: P3): P3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const dot = (a: P3, b: P3) => a.x * b.x + a.y * b.y + a.z * b.z

/** Middle of the swings that have the number */
export function averageOf(reads: SwingRead[]): SwingRead {
  const out: SwingRead = {}
  for (const k of new Set(reads.flatMap((r) => Object.keys(r) as SwingKey[]))) {
    const v = reads.map((r) => r[k]).filter((x): x is number => x != null)
    if (v.length) out[k] = v.reduce((a, b) => a + b, 0) / v.length
  }
  return out
}
/** How many swings have the number */
export const countOf = (reads: SwingRead[], k: SwingKey) => reads.filter((r) => r[k] != null).length

/* ---- Averages and scores ---- */
export const LEVELS: Record<Level, { name: string; short: string; bat: number; hand: number; rot: number }> = {
  hs: { name: 'High School', short: 'HS', bat: 60.7, hand: 18.5, rot: 9.9 },
  college: { name: 'College', short: 'College', bat: 67.6, hand: 20.1, rot: 12.6 },
}
const SPREAD = { bat: 5.75, hand: 1.78, rot: 4.5 }
/** High school and college hitters load, stride and hold posture about the same, so one body average covers both */
export const BODY = {
  back: { avg: 3.2, sd: 1.45 },
  lift: { avg: 59, sd: 11.3 },
  tempo: { avg: 0.65, sd: 0.147 },
  fwd: { avg: 10.9, sd: 2.4 },
  speed: { avg: 2.07, sd: 0.38 },
  stride: { avg: 49.5, sd: 4.3 },
  bend: { avg: 24, sd: 4.7 },
  rise: { avg: 1.5, sd: 4.55 },
  knee: { avg: 30, sd: 10.8 },
}
export type BodyKey = keyof typeof BODY
export const TURN_GOAL = 3.1
export const ATTACK_ZONE = [-4, 16] as const
export const turnOf = (r: SwingRead) => (r.bat != null && r.hand != null ? r.bat / r.hand : undefined)

export type Scores = { load?: number; stride?: number; swing?: number; bat?: number; overall?: number }
const mean = (xs: (number | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined
}
/**
 * 100 = average, 15 points = about one normal step between hitters. One odd number can't carry a score (each stops at two
 * steps). Overall is the body; with Blast numbers, half body and half bat.
 */
export function scoresOf(r: SwingRead, level: Level): Scores {
  const step = (v: number) => Math.max(-2, Math.min(2, v))
  const z = (k: BodyKey, way = 1) => (r[k] == null ? undefined : step(((r[k]! - BODY[k].avg) / BODY[k].sd) * way))
  const pts = (v: number | undefined, k = 1.3) => (v == null ? undefined : Math.round(Math.max(55, Math.min(145, 100 + 15 * k * v))))
  const L = LEVELS[level]
  const load = pts(mean([z('back'), z('lift'), z('tempo')]))
  const stride = pts(mean([z('fwd'), z('speed'), z('stride')]))
  const swing = pts(mean([z('knee'), z('bend'), z('rise', -1)]))
  const bat = r.bat == null ? undefined : pts(mean([(r.bat - L.bat) / SPREAD.bat, (r.bat - L.bat) / SPREAD.bat, r.hand == null ? undefined : (r.hand - L.hand) / SPREAD.hand]), 1)
  const body = mean([load, stride, swing])
  const overall = body == null || load == null || stride == null ? undefined : Math.round(bat == null ? body : (body + bat) / 2)
  return { load, stride, swing, bat, overall }
}

/* ---- Size and potential ---- */
export type Who = { heightIn: number; weight?: number; /** vertical jump, in */ vert?: number; /** hardest ball, mph */ ev?: number }
/** What the top 1 in 10 hitters his size swing */
export const peakBat = (w: Who) => (w.weight ? 22.2 + 0.157 * w.weight + 0.286 * w.heightIn : undefined)
/** What the top 1 in 10 hitters at a bat speed hit it */
export const peakEv = (bat: number) => 28 + 1.05 * bat
/** Peak Power (watts) from his vertical and body weight */
export const powerOf = (w: Who) => (w.weight && w.vert ? 60.7 * w.vert * 2.54 + 45.3 * w.weight * 0.45359 - 2055 : undefined)
const GROUPS = [
  { under: 65, next: '65-70', watts: 5270 },
  { under: 70, next: '70+', watts: 5820 },
]

/* ---- Drills ---- */
export type Drill = { name: string; /** name in the Drills page */ lib: string; dose: string; goal: string; setup: string; cue: string; /** training bat that helps, never required */ bat?: string }
export const DRILLS = {
  offsetOpen: { name: 'Offset Open', lib: 'Offset Open', dose: '1 × 12 off a tee', goal: 'Get the barrel turning early and hold your posture.', setup: 'Feet 25-35° open. No stride.', cue: 'Hard line drive up the middle' },
  offsetRotation: { name: 'Offset Rotation', lib: 'Offset Rotation', dose: '1 × 12 off a tee', goal: 'Same swing from every setup.', setup: 'One swing open, one normal, one closed. Repeat.', cue: 'Same line drive every time' },
  krisBryant: { name: 'Kris Bryant', lib: 'Kris Bryant', dose: '1 × 10 off a tee', goal: 'Use the front leg to turn the barrel.', setup: 'Start with your weight over the front leg.', cue: 'Drive the front foot down, then swing' },
  kershaw: { name: 'Kershaw', lib: 'Kershaw (Hitting)', dose: '1 × 10 off a tee', goal: 'Get into your back hip and stay under control.', setup: 'Sit into the back hip with the front leg up, then go.', cue: 'Slow to load, then go' },
  papi: { name: 'Papi', lib: 'Papi', dose: '1 × 10 off a tee', goal: 'Improve your posture through the stride.', setup: 'Watch the video for the setup.', cue: 'Hold your posture as you stride' },
  pivotPick: { name: 'Pivot Pick', lib: 'Pivot Pick (Hitting)', dose: '1 × 10 off a tee', goal: 'Improve your posture through the stride.', setup: 'Watch the video for the setup.', cue: 'Hold your posture as you turn' },
  noStride: { name: 'No Stride', lib: 'No Stride', dose: '1 × 10 off a tee', goal: 'Turn the barrel without help from the stride.', setup: 'Start in your landing spot.', cue: 'Turn it from right there' },
  hookEm: { name: 'Hook Em', lib: 'Hook Em', dose: '1 × 10 off a tee', goal: 'Get your body moving to the pitcher.', setup: 'Front foot starts hooked behind the back foot. Stride out low, then swing.', cue: 'Move, then swing', bat: 'Long Bat' },
  stepBack: { name: 'Step Back', lib: 'Step Back (Hitting)', dose: '1 × 10 off a tee', goal: 'Load into the back hip, then go.', setup: 'Start a foot up in the box. Step back, stride, swing.', cue: 'Back hip, then go', bat: 'Short Bat' },
  walkThrough: { name: 'Walk Through', lib: 'Walk Through (Hitting)', dose: '1 × 12', goal: 'Carry speed into the swing.', setup: 'Walk into your stride and swing.', cue: 'Don’t stop moving' },
  flow: { name: 'Flow Drill', lib: 'Flow Drill', dose: '1 × 12 front toss', goal: 'Smooth, quick hands into the swing.', setup: 'Normal stance, barrel pointed at the tosser. Draw it back slowly, right into the swing.', cue: 'Slow back, fast through' },
  hml: { name: 'High, Middle, Low', lib: 'High, Middle, Low', dose: '1 × 12 off a tee', goal: 'Find the barrel at every height.', setup: 'Move the tee: high, middle, low.', cue: 'Hit it flush', bat: 'Smash Bat' },
  depth: { name: 'Depth Ladder', lib: 'Depth Ladder', dose: '1 × 12 off a tee', goal: 'Find the barrel deep and out front.', setup: 'Three spots: deep, middle, out front. Then back.', cue: 'Same swing, new spot' },
  launch: { name: 'Launch Angle Ladder', lib: 'Launch Angle Ladder', dose: '1 × 12 off a tee', goal: 'Control how high the ball comes off.', setup: 'Pick a height before each swing.', cue: 'Match the pitch, hit it flush' },
} satisfies Record<string, Drill>
export type DrillId = keyof typeof DRILLS

export type FlawId = 'rush' | 'forward' | 'knee' | 'posture' | 'turn' | 'hands' | 'down' | 'contact' | 'strength'
export type Flaw = { id: FlawId; /** the part of the swing it belongs to */ phase: string; title: string; tab: string; you: string; goal: string; why: string; /** none = strength: his next lift */ drill?: DrillId; more: DrillId[] }

/**
 * The 2 or 3 things to fix. Something is only listed when it's clearly off, tied to bat speed or exit velo, and has a fix.
 * A number read from one swing needs to be further off: a single swing calls the wrong flaw too often.
 */
export function flawsOf(r: SwingRead, w: Who, level: Level, reads: SwingRead[]): Flaw[] {
  const sure = reads.length >= 3
  const out: (Flaw & { size: number })[] = []
  const L = LEVELS[level]
  /** the line for this number: firm after 3 swings, stricter before */
  const line = (k: SwingKey, firm: number, strict: number) => (countOf(reads, k) >= 3 ? firm : strict)
  // size = how many normal steps past average, so the biggest miss goes first
  if (r.tempo != null && r.tempo < line('tempo', 0.46, 0.4))
    out.push({ id: 'rush', phase: 'Load', title: 'Rushed Load', tab: 'Load', you: `${r.tempo.toFixed(2)} s`, goal: `Average ${BODY.tempo.avg} s`, why: 'You go from load to foot plant too fast, so you never get into your back hip.', drill: 'kershaw', more: ['stepBack', 'papi'], size: (BODY.tempo.avg - r.tempo) / BODY.tempo.sd })
  if (r.fwd != null && r.fwd < line('fwd', 7, 5.5))
    out.push({ id: 'forward', phase: 'Stride', title: 'Moving Forward', tab: 'Move Forward', you: `${Math.max(0, r.fwd).toFixed(0)} in`, goal: `Average ${Math.round(BODY.fwd.avg)} in`, why: 'You swing from close to a standstill, so your body adds little speed.', drill: 'hookEm', more: ['stepBack', 'walkThrough'], size: (BODY.fwd.avg - r.fwd) / BODY.fwd.sd })
  if (r.rise != null && r.rise > line('rise', 8, 11))
    out.push({ id: 'posture', phase: 'Swing', title: 'Standing Up', tab: 'Posture', you: `${Math.round(r.rise)}° lost`, goal: 'Goal under 5°', why: 'Your chest comes up as you swing. Hitters who hold their bend swing faster.', drill: 'offsetOpen', more: ['pivotPick', 'papi'], size: (r.rise - BODY.rise.avg) / BODY.rise.sd })
  if (r.knee != null && r.knee < line('knee', 12, 5))
    out.push({ id: 'knee', phase: 'Swing', title: 'Soft Front Leg', tab: 'Front Leg', you: kneeText(r.knee), goal: `Average +${BODY.knee.avg}°`, why: 'Your front knee should straighten into contact. Push the ground away so your hips can turn.', drill: 'krisBryant', more: ['offsetOpen', 'noStride'].filter((k) => k !== 'offsetOpen' || !out.some((f) => f.drill === k)) as DrillId[], size: (BODY.knee.avg - r.knee) / BODY.knee.sd })
  // the bat, from Blast
  const turn = turnOf(r)
  const busy = (k: DrillId) => out.some((f) => f.drill === k)
  if (turn != null && turn < line('hand', 2.9, 2.7))
    out.push({ id: 'turn', phase: 'Bat', title: 'Barrel Turn', tab: 'Barrel Turn', you: turn.toFixed(1), goal: `Goal ${TURN_GOAL}+`, why: 'Your hands are moving, but the barrel is late catching up.', drill: busy('offsetOpen') ? 'offsetRotation' : 'offsetOpen', more: busy('offsetOpen') ? ['noStride', 'krisBryant'] : ['offsetRotation', 'krisBryant', 'noStride'], size: (3.24 - turn) / 0.22 })
  else if (r.hand != null && r.hand < L.hand - SPREAD.hand * line('hand', 1, 1.5))
    out.push({ id: 'hands', phase: 'Bat', title: 'Slow Hands', tab: 'Hands', you: `${r.hand.toFixed(1)} mph`, goal: `${L.short} avg ${L.hand}`, why: 'Slow hands almost always mean a slow bat.', drill: 'flow', more: ['walkThrough', 'stepBack'], size: (L.hand - r.hand) / SPREAD.hand })
  if (r.attack != null && r.attack < line('attack', ATTACK_ZONE[0], -8))
    out.push({ id: 'down', phase: 'Bat', title: 'Swinging Down', tab: 'Swing Path', you: deg(r.attack), goal: `Goal ${deg(ATTACK_ZONE[0])} to ${ATTACK_ZONE[1]}°`, why: 'The pitch comes down at you. Chopping at it leaves a tiny window for hard contact.', drill: busy('offsetOpen') ? 'launch' : 'offsetOpen', more: busy('offsetOpen') ? ['hml', 'depth'] : ['launch', 'hml'], size: (4 - r.attack) / 4.4 })
  if (sure && w.ev && r.bat != null && w.ev < peakEv(r.bat) - 5)
    out.push({ id: 'contact', phase: 'Contact', title: 'Hard Contact', tab: 'Contact', you: `${Math.round(w.ev)} mph`, goal: `Potential ~${Math.round(peakEv(r.bat))}`, why: 'Your bat is fast enough to hit it harder. You’re missing the barrel.', drill: busy('flow') ? 'hml' : 'flow', more: busy('flow') ? ['depth'] : ['depth', 'hml'], size: 1 + (peakEv(r.bat) - w.ev) / 5 })
  out.sort((a, b) => b.size - a.size)
  const list: Flaw[] = out.slice(0, sure ? 3 : 1)
  const st = sure && list.length < 3 ? strengthOf(r, w, level) : null
  return st ? [...list, st] : list
}
/** Strength is his fix when his power is under the next bat speed group, or his size tops out under the level he picked */
function strengthOf(r: SwingRead, w: Who, level: Level): Flaw | null {
  if (r.bat == null) return null
  const base = { id: 'strength' as const, phase: 'Engine', title: 'Size + Strength', tab: 'Strength', more: [] as DrillId[] }
  const g = GROUPS.find((x) => r.bat! < x.under)
  const p = powerOf(w)
  if (p != null && g) return p < g.watts ? { ...base, you: `${(Math.round(p / 10) * 10).toLocaleString()} W`, goal: `Goal ${g.watts.toLocaleString()} W`, why: `Peak Power for the next group up, hitters at ${g.next} mph.` } : null
  const top = peakBat(w)
  if (top != null && top < LEVELS[level].bat) return { ...base, you: `~${Math.round(top)} mph`, goal: `${LEVELS[level].short} avg ${LEVELS[level].bat}`, why: 'That’s about the top bat speed for your size today. Strength raises it.' }
  return null
}
/** How much the front knee straightens: +30° = straighter, −10° = it bends more */
export const kneeText = (v: number) => `${v > 0.5 ? '+' : ''}${deg(v)}`
export const deg = (v: number) => `${v < -0.5 ? '−' : ''}${Math.abs(Math.round(v))}°`
