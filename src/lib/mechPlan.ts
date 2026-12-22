// What to fix first, and how: turns one Mechanics Check into a ranked list with a 3-step drill progression for each fix.
// Sources are in the project docs (drill score reference, standards reference, youth manual). Never name them on screen.
import { METRICS, earlyWeight, mphLost, type Bucket, type MechResult, type MetricKey } from '@/lib/mechanics'

/** Where in the delivery something happens: 0 = leg lift (load), 1 = release (unload). Early faults count more (earlyWeight). */
const WHEN = { load: 0, stride: 0.45, plant: 0.65, layback: 0.85, release: 1 }

/** One drill as players see it. lib = names to look for in the drill library, best first. */
export type DrillCard = { name: string; lib: string[]; goal: string; how: string[]; cues: string[]; good: string; miss: string; dose: string; care?: string }
export const DRILL_CARDS = {
  step_back: {
    name: 'Step Back',
    lib: ['Step Back'],
    goal: 'Load the back hip and get the hips moving toward home before the knee peaks.',
    how: ['Start in your set position.', 'Take a small step back with your back foot and plant it.', 'Let your weight catch in the back hip as the front knee comes up.', 'Ride forward and throw.'],
    cues: ['Step over a pencil', 'Hips go first, chest waits'],
    good: 'You feel your weight inside the back foot, already moving, at the top of the leg lift.',
    miss: 'A big hop back, or turning way too far away from home.',
    dose: '1 set · 6 reps',
  },
  slide_step: {
    name: 'Step-Back Slide Step',
    lib: ['Step-Back Slide Step'],
    goal: 'Feel the back leg push you down the mound, with no leg lift to time up.',
    how: ['Take a medium step back.', 'Reverse direction off the back leg.', 'Slide step toward home and throw.'],
    cues: ['Let the throw unfold from the back leg', 'Keep it simple'],
    good: 'Your hips lead and the arm goes along for the ride.',
    miss: 'Stomping the back leg and jerking forward.',
    dose: '1 set · 3–5 reps each ball · 50–70% effort',
  },
  walking: {
    name: 'Walking Wind-Ups',
    lib: ['Walking Wind-Ups'],
    goal: 'Carry speed through the leg lift so there’s no stop at the top.',
    how: ['Start a couple of steps behind the rubber.', 'Walk into your wind-up.', 'Lift, stride and throw without pausing.'],
    cues: ['Never stop moving', 'Athletic and smooth'],
    good: 'One smooth move from the walk to landing on a firm front leg.',
    miss: 'Rushing the arm to keep up, or landing soft on the front leg.',
    dose: '1 set · 3–5 reps each ball · 65–80% effort',
  },
  step_back_delivery: {
    name: 'Step-Back Delivery',
    lib: ['Step-Back Delivery'],
    goal: 'Bring the same early move into your real delivery.',
    how: ['Come set.', 'Step back half a step and plant the back foot.', 'Lift and throw your normal delivery.', 'Make the step back smaller each week until it’s gone.'],
    cues: ['Lean into your leg lift', 'Balance point 6 inches in front of the rubber'],
    good: 'The leg lift feels a little out in front, but still under control.',
    miss: 'Falling forward when you lift. That means you’re rushing.',
    dose: '1 set · 3–5 reps each ball · 65–80% effort',
  },
  rhythm_rocker: {
    name: 'Rhythm Rocker',
    lib: ['Rhythm Rocker'],
    goal: 'Load and unload the hips so they turn the chest, not the arm.',
    how: ['Start in a stride-width stance.', 'Rock back into the back hip, then forward.', 'Let the hips start the throw.'],
    cues: ['Rock, then rotate', 'Front shoulder stays closed'],
    good: 'The hips turn first and the chest follows.',
    miss: 'Throwing with just the arm while the hips sit still.',
    dose: '1 set · 3–5 reps each ball · 50–70% effort',
  },
  rockers: {
    name: 'Rockers',
    lib: ['Rockers', 'Rocker (Tread)'],
    goal: 'Turn hard around a firm front leg.',
    how: ['Set your feet as wide as you land when you pitch.', 'Rock your weight into the back leg. The front foot can lift.', 'Rock forward, land, and throw over the front leg.'],
    cues: ['Land on a post', 'Chest finishes over the front knee'],
    good: 'The front knee firms up as you throw, and your chest ends up out front.',
    miss: 'Feet too narrow, so your weight leaks past the front foot early.',
    dose: '1 set · 8–10 reps · 50–70% effort',
  },
  dynamic_rocker: {
    name: 'Dynamic Rocker',
    lib: ['Dynamic Rocker Drill'],
    goal: 'Same turn over the front leg, now with a leg lift and more speed.',
    how: ['Start with your feet about a full stride apart.', 'Shift back with your normal leg lift.', 'Drive forward, land and throw.'],
    cues: ['Stay closed as the back knee turns down', 'Shoulders level at landing'],
    good: 'You land stacked, then turn fast and finish out front.',
    miss: 'Tipping to the glove side before the front foot lands.',
    dose: '1 set · 3–5 reps each ball · 60–75% effort',
  },
  foot_up_rocker: {
    name: 'Foot Up Rocker',
    lib: ['Foot Up Rocker'],
    goal: 'Land with your chest up and back instead of leaning toward home early.',
    how: ['Start in a rocker stance.', 'Rock back until the front foot is off the ground.', 'Hold your chest over your back hip.', 'Move forward, land and throw.'],
    cues: ['Head stays behind your belt', 'Land, then go'],
    good: 'Your chest is still upright when the front foot lands.',
    miss: 'Bending at the waist before you land.',
    dose: '1 set · 8–10 reps · 50–70% effort',
  },
  janitor: {
    name: 'Janitor',
    lib: ['Janitor'],
    goal: 'Let the hips unwind while the chest stays quiet.',
    how: ['Start turned away: back foot pointed away from home, front foot sideways.', 'Sit into your hips.', 'Let the front leg unwind toward home.', 'Throw once you land.'],
    cues: ['Lower half unwinds, chest waits', 'Stay hinged'],
    good: 'Hips open at landing with the chest still closed.',
    miss: 'Standing up out of the hinge as you move.',
    dose: '1 set · 6–8 reps · 50–70% effort',
  },
  drop_step: {
    name: 'Drop Steps',
    lib: ['Drop Steps', 'PlyoCare Drop Steps'],
    goal: 'Use the hips to delay the chest and land stacked.',
    how: ['Start in a hip hinge.', 'Drop step into the back leg.', 'Hold the hinge as you move toward home.', 'Land and throw to a head-high target.'],
    cues: ['Hold the hinge', 'Ribs over your belt'],
    good: 'The front leg braces right as you land.',
    miss: 'Pushing the hips toward home and losing the hinge.',
    dose: '1 set · 6–8 reps · 50–70% effort',
  },
  roll_in: {
    name: 'Roll-In',
    lib: ['Roll-in (Full Swing)', 'PlyoCare Roll-In Throws'],
    goal: 'Get the hips and shoulders to separate, then turn over the front leg.',
    how: ['Face the target.', 'Step with your throwing-side foot.', 'Stride with the front leg while your shoulders turn away from the target.', 'As the front foot lands, turn and throw.'],
    cues: ['Front hip away from the elbow', 'Elbow stays back until you land'],
    good: 'The front leg lands firm while the ball is still behind you.',
    miss: 'Turning it into a walking wind-up, or throwing before you land.',
    dose: '1 set · 8–10 reps · 50–70% effort',
    care: 'This drill doesn’t fit every hip. If the front of your hip pinches, stop and tell your coach.',
  },
  pivot_constrained: {
    name: 'Constrained Pivot Pick',
    lib: ['Pivot Pick (Constrained)', 'PlyoCare Pivot Pickoffs'],
    goal: 'Keep the front shoulder closed while the arm gets into place.',
    how: ['Stand sideways with your throwing side toward the target.', 'Keep your feet still.', 'Turn away until the front shoulder is closed.', 'Turn and throw at head height.'],
    cues: ['Close the front shoulder', 'Elbow at shoulder height'],
    good: 'The arm is up before the chest turns.',
    miss: 'Pushing the ball with your wrist, or spiking it.',
    dose: '1 set · 10 reps · 40–60% effort',
  },
  pivot_full: {
    name: 'Pivot Pick',
    lib: ['Pivot Picks (Full Swing)', 'Pivot Pickoffs (Full Arm Action)'],
    goal: 'Match a clean arm path to a full turn of the chest.',
    how: ['Stand sideways with your throwing side toward the target, hands together.', 'Break your hands and turn away.', 'Let the arm come up, then turn and throw.'],
    cues: ['Arm up, then turn', 'Elbow at shoulder height, not above'],
    good: 'The ball comes out at eye level with no push.',
    miss: 'Elbow climbing above the shoulders.',
    dose: '1 set · 8–10 reps · 40–60% effort',
  },
  ten_toes: {
    name: 'Ten Toes',
    lib: ['Ten Toes (Full Arm Action)'],
    goal: 'Get the arm up and back on time, before the chest turns.',
    how: ['Stand wide with all ten toes at the target, hands together.', 'Break your hands and close the front shoulder.', 'Let the arm spiral up.', 'Turn and throw without moving your feet. Go in slow motion first.'],
    cues: ['Arm up before the chest fires', 'Slow, then fast'],
    good: 'The elbow reaches shoulder height before you turn.',
    miss: 'The chest turning while the arm is still down.',
    dose: '1 set · 8–10 reps · 40–60% effort',
  },
} satisfies Record<string, DrillCard>
export type DrillKey = keyof typeof DRILL_CARDS

/** One measurement or checkpoint that's off */
type Miss = { key: string; label: string; pts: number; mph: number | null; drills: DrillKey[] }
type GroupDef = { id: string; phase: string; title: string; when: number; bucket: Bucket; why: string; next: string; note?: string; find: (r: MechResult) => Miss[] }

/** mph lost on a graded measurement, if it's big enough to trust (phone video is good to about ±0.5 mph) */
const graded = (r: MechResult, key: MetricKey, dir: 'low' | 'high' | 'any', drills: DrillKey[]): Miss[] => {
  const m = METRICS.find((x) => x.key === key)
  const v = r.metrics[key]
  if (!m || v == null) return []
  if ((dir === 'low' && v >= m.elite) || (dir === 'high' && v <= m.elite)) return []
  const mph = mphLost(m, v) ?? 0
  if (mph < 0.1) return []
  const val = m.unit === ' m/s' ? `${v.toFixed(2)} m/s` : `${Math.round(v)}${m.unit}`
  const avg = m.unit === ' m/s' ? m.elite.toFixed(2) : `${m.elite}${m.unit}`
  return [{ key, label: `${m.name.replace(' · ', ' at ')}: ${val} (90 mph avg ${avg})`, pts: mph, mph, drills }]
}
/** A checkpoint with no mph in the velo model: counts 0–1, by how far off it is */
const check = (key: string, off: number, label: string, drills: DrillKey[]): Miss[] => (off > 0.1 ? [{ key, label, pts: Math.min(1, off), mph: null, drills }] : [])

const GROUPS: GroupDef[] = [
  {
    id: 'load',
    phase: 'Load',
    title: 'Get Moving Sooner',
    when: WHEN.load,
    bucket: 'CoG',
    why: 'Momentum starts at leg lift. When the hips are still back over the rubber at the top, the rest of the delivery has to make up for it.',
    next: 'Hips are 5+ inches in front of the rubber at the top of your leg lift.',
    find: (r) => {
      const d = r.extras.hip_drift
      const t = r.extras.pkh_br
      const d1: DrillKey[] = ['step_back', 'walking', 'step_back_delivery']
      return [
        ...(d == null || d >= 5 ? [] : check('drift', (6 - d) / 6, `Hips ${Math.max(0, d).toFixed(1)} in ahead of the rubber at leg lift (goal 6–8 in)`, d1)),
        ...(t == null || Math.round(t * 30) <= 25 ? [] : check('tempo', (t - 0.83) / 0.25, `Leg lift to release: ${t.toFixed(2)} s (goal 0.67–0.83 s)`, ['rhythm_rocker', 'walking', 'step_back_delivery'])),
        ...graded(r, 'cog_pkh', 'low', d1),
      ]
    },
  },
  {
    id: 'stride',
    phase: 'Stride',
    title: 'Build Speed Down the Mound',
    when: WHEN.stride,
    bucket: 'CoG',
    why: 'The faster the hips travel, and the farther they go, the more the front leg has to turn into ball speed.',
    next: 'Hip speed and stride length are at the 90 mph average on two checks.',
    find: (r) => [...graded(r, 'cog_velo', 'low', ['slide_step', 'step_back', 'walking']), ...graded(r, 'stride', 'low', ['slide_step', 'dynamic_rocker', 'walking'])],
  },
  {
    id: 'plant',
    phase: 'Foot Plant',
    title: 'Land Stacked and Closed',
    when: WHEN.plant,
    bucket: 'Posture',
    why: 'If the chest leans or turns before the front foot lands, that movement is used up before it can help the arm.',
    next: 'Chest upright and shoulders level when the front foot lands.',
    find: (r) => {
      const rot = r.metrics.torso_rot_fp
      return [
        ...graded(r, 'side_bend_fp', 'high', ['roll_in', 'drop_step', 'step_back']),
        ...graded(r, 'torso_tilt_fp', 'high', ['foot_up_rocker', 'step_back', 'janitor']),
        ...(rot == null || rot <= 14 ? [] : check('open', (rot - 9) / 22, 'Chest already turning toward home at foot plant', ['pivot_constrained', 'janitor', 'step_back'])),
      ]
    },
  },
  {
    id: 'arm',
    phase: 'Foot Plant',
    title: 'Arm Up on Time',
    when: WHEN.plant,
    bucket: 'Arm Action',
    why: 'An elbow near shoulder height at foot plant keeps the arm on time with the body.',
    next: 'Elbow within 10° of the 90 mph average on two checks.',
    note: 'Check the video first: this reads low when Phone #2 is above chest height.',
    find: (r) => [...graded(r, 'shoulder_abd_fp', 'low', ['ten_toes', 'pivot_full', 'rhythm_rocker']), ...graded(r, 'shoulder_abd_fp', 'high', ['pivot_full', 'roll_in', 'rhythm_rocker'])],
  },
  {
    id: 'layback',
    phase: 'Layback',
    title: 'Finish Over the Front Leg',
    when: WHEN.layback,
    bucket: 'Posture',
    why: 'Late forward tilt and side bend come from turning hard over a firm front leg.',
    next: 'Chest gets out over the front knee without leaning on purpose.',
    note: 'Don’t try to lean. Forcing side bend adds stress to the shoulder and elbow. Let the turn create it.',
    find: (r) => [...graded(r, 'side_bend_mer', 'low', ['rhythm_rocker', 'roll_in', 'dynamic_rocker']), ...graded(r, 'torso_tilt_mer', 'low', ['rockers', 'dynamic_rocker', 'walking'])],
  },
  {
    id: 'block',
    phase: 'Release',
    title: 'Firm Up the Front Leg',
    when: WHEN.release,
    bucket: 'Block',
    why: 'A front knee that straightens stops the lower body so the chest and arm whip over it.',
    next: 'Front knee straightens 10° or more from foot plant to release.',
    find: (r) => graded(r, 'knee_ext', 'low', ['rockers', 'roll_in', 'walking']),
  },
]

export type Fix = { id: string; phase: string; title: string; bucket: Bucket; why: string; next: string; note?: string; misses: string[]; mph: number; score: number; steps: { step: string; key: DrillKey; card: DrillCard }[] }
const STEP = ['Feel It', 'Build It', 'Take It to the Mound']

/**
 * What to work on, in order. Each group's points = mph lost (or 0–1 for a checkpoint with no mph; only the worst one
 * counts) × the early weight. The points only set the order; players see mph.
 */
export function buildPlan(r: MechResult): Fix[] {
  return GROUPS.map((g) => {
    const m = g.find(r).sort((a, b) => b.pts - a.pts)
    const mph = m.reduce((a, x) => a + (x.mph ?? 0), 0)
    const extra = Math.max(0, ...m.filter((x) => x.mph == null).map((x) => x.pts))
    const steps = (m[0]?.drills ?? []).map((key, i) => ({ step: STEP[i], key, card: DRILL_CARDS[key] as DrillCard }))
    return { id: g.id, phase: g.phase, title: g.title, bucket: g.bucket, why: g.why, next: g.next, note: g.note, misses: m.map((x) => x.label), mph, score: (mph + extra) * earlyWeight(g.when), raw: mph + extra, steps }
  })
    .filter((x) => x.raw >= 0.25 && x.steps.length)
    .sort((a, b) => b.score - a.score)
    .map(({ raw: _raw, ...x }) => x)
}

/** The short list for the coach's draft plan: all three steps of the first fix, then step 1 of the second */
export function planDrills(fixes: Fix[]): DrillKey[] {
  const out: DrillKey[] = []
  fixes[0]?.steps.forEach((s) => out.push(s.key))
  const more = fixes[1]?.steps.find((s) => !out.includes(s.key))
  if (more) out.push(more.key)
  return out
}

/** Added to the draft plan's "why": the order to work in, plus the hip check when roll-ins are in the plan */
export function planOrder(fixes: Fix[]): string {
  if (!fixes.length) return ''
  const list = fixes.slice(0, 3).map((f, i) => `${i + 1}) ${f.title} (${f.phase}): ${f.misses[0]}`)
  const hip = planDrills(fixes).includes('roll_in') ? ' Check front hip rotation before roll-ins.' : ''
  return ` Work in this order: ${list.join('. ')}.${hip}`
}
