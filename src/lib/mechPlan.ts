// What to fix first, and how: turns one Mechanics Check into a ranked list with a short drill progression for each fix.
// Sources are in the project docs (drill score reference, standards reference, youth manual). Never name them on screen.
import { METRICS, NEAR_TIE, bucketRank, mphLost, type Bucket, type MechResult, type MetricKey } from '@/lib/mechanics'

/** One drill as players see it. lib = names to look for in the drill library, best first. */
export type DrillCard = { name: string; lib: string[]; goal: string; how: string[]; cues: string[]; good: string; miss: string; dose: string; care?: string }
export const DRILL_CARDS = {
  step_back: {
    name: 'Step Back',
    lib: ['Step Back'],
    goal: 'Load the back hip, then move down the mound in one smooth shift.',
    how: ['Start in your set position.', 'Take a small step back with your back foot and plant it.', 'Let your weight catch in the back hip as the front knee comes up.', 'Ride forward and throw.'],
    cues: ['Step over a pencil', 'Hips go first, chest waits'],
    good: 'Your weight is in the back hip, not the front of your thigh, and nothing stops.',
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
    goal: 'Put it all together with tempo, on the way to your real delivery.',
    how: ['Start a few steps off to your glove side, like a field goal kicker.', 'Walk in at an angle with some pace.', 'Plant the back foot, lift or slide step, and throw without stopping.'],
    cues: ['Runner’s going', 'Never stop at the top'],
    good: 'One smooth move from the walk to landing on a firm front leg.',
    miss: 'Stopping at the top of your leg lift, or crossing your feet like a crow hop.',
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
  rockers: {
    name: 'Rockers',
    lib: ['Rocker (Tread)', 'Rockers'],
    goal: 'Turn power from the lower half: wind up the back hip, then let the hips pop open.',
    how: ['Set your feet about as wide as you land when you pitch.', 'Rock back and turn into your back hip. Let your front heel come up.', 'Let the hips pop open toward home while your chest waits.', 'Let the arm come along for the ride. Your back foot finishes through.'],
    cues: ['Wind up the hip', 'Hips pop, arm stays loose'],
    good: 'The hips turn first, the front leg holds firm, and the arm feels easy.',
    miss: 'Just swaying forward and back with no turn, or feet so narrow you drift past your front leg.',
    dose: '1 set · 8–10 reps · 50–70% effort',
  },
  foot_up_rocker: {
    name: 'Foot Up Rocker',
    lib: ['Foot Up Rocker'],
    goal: 'Land with your chest up and back instead of leaning toward home early.',
    how: ['Start in a rocker stance.', 'Rock back until the front foot is off the ground.', 'Hold your chest over your back hip.', 'Move forward, land and throw.'],
    cues: ['Head stays behind your belt', 'Land, then go'],
    good: 'Your chest is still up when the front foot lands.',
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
    goal: 'Feel the hips turn first while the chest stays closed.',
    how: ['Start with your back to the target.', 'Lift the front foot and set it down slightly behind you.', 'Let the back leg cross behind and carry your hips toward home.', 'Keep your chest closed until you land, then throw.'],
    cues: ['Chest is just along for the ride', 'Hips take you there'],
    good: 'Your hips open as you land and the chest is still closed.',
    miss: 'Jumping at the target, or the chest turning with the hips.',
    dose: '1 set · 6–8 reps · 50–70% effort',
    care: 'Skip this one if you tend to jump off the back leg. Step Backs come first.',
  },
  roll_in: {
    name: 'Roll-In',
    lib: ['Roll-in (Full Swing)', 'PlyoCare Roll-In Throws'],
    goal: 'Move straight at the target, land with your chest up, and throw against a firm front leg.',
    how: ['Face the target with the ball at your waist.', 'Walk at the target. Keep your back foot pointing forward as you step.', 'Take the elbow straight back as you stride.', 'Land on a firm front leg and throw to a head-high target.'],
    cues: ['Throw on a walk', 'Chest up, then go'],
    good: 'Your shoulders are level when you land, and the front leg holds.',
    miss: 'Planting the back foot sideways, or your chest dropping before you land.',
    dose: '1 set · 8–10 reps · 50–70% effort',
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
type Miss = { label: string; mph: number | null; drills: DrillKey[] }
type GroupDef = { id: string; phase: string; title: string; bucket: Bucket; why: string; next: string; note?: string; find: (r: MechResult) => Miss[] }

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
  return [{ label: `${m.name.replace(' · ', ' at ')}: ${val} (90 mph avg ${avg})`, mph, drills }]
}
/** A checkpoint with no mph in the velo model: listed under a fix, but never moves it up */
const check = (label: string, drills: DrillKey[]): Miss[] => [{ label, mph: null, drills }]

/**
 * Hips already hit 90 mph speed before landing. Then a slow start at leg lift is his style, not a leak:
 * the lab's own staff told one of our pitchers to leave it alone (Aug 2025).
 */
const fastEnough = (r: MechResult) => (r.metrics.cog_velo ?? 0) >= METRICS.find((m) => m.key === 'cog_velo')!.elite

// Drill order rules (Coach, Dec 22): Step Back always comes before any rocker, and rockers are a rotation drill.
const GROUPS: GroupDef[] = [
  {
    id: 'arm',
    phase: 'Foot Plant',
    title: 'Arm Up on Time',
    bucket: 'Arm Action',
    why: 'When the front foot lands, the elbow should be near shoulder height so the turn of your chest can carry the arm.',
    next: 'Elbow within 10° of the 90 mph average on two checks.',
    note: 'Check the video first: this reads low when Phone #2 is above chest height.',
    find: (r) => [...graded(r, 'shoulder_abd_fp', 'low', ['pivot_constrained', 'ten_toes', 'roll_in', 'walking']), ...graded(r, 'shoulder_abd_fp', 'high', ['pivot_constrained', 'pivot_full', 'roll_in', 'walking'])],
  },
  {
    id: 'load',
    phase: 'Load',
    title: 'Get Moving Sooner',
    bucket: 'CoG',
    why: 'Your hips start slow at leg lift and don’t catch up by landing.',
    next: 'Hip speed at the 90 mph average on two checks.',
    find: (r) => {
      if (fastEnough(r)) return []
      const d = r.extras.hip_drift
      const t = r.extras.pkh_br
      const way: DrillKey[] = ['step_back', 'step_back_delivery', 'walking']
      return [
        ...graded(r, 'cog_pkh', 'low', way),
        ...(d == null || d >= 5 ? [] : check(`Hips ${Math.max(0, d).toFixed(1)} in ahead of the rubber at leg lift (goal 6–8 in)`, way)),
        ...(t == null || Math.round(t * 30) <= 25 ? [] : check(`Leg lift to release: ${t.toFixed(2)} s (goal 0.67–0.83 s)`, way)),
      ]
    },
  },
  {
    id: 'stride',
    phase: 'Stride',
    title: 'Build Speed Down the Mound',
    bucket: 'CoG',
    why: 'Speed down the mound is what the front leg turns into ball speed. A longer stride comes from loading and moving better, not from reaching.',
    next: 'Hip speed and stride length at the 90 mph average on two checks.',
    find: (r) => [...graded(r, 'cog_velo', 'low', ['step_back', 'slide_step', 'walking']), ...graded(r, 'stride', 'low', ['step_back', 'slide_step', 'walking'])],
  },
  {
    id: 'plant',
    phase: 'Foot Plant',
    title: 'Land Stacked and Closed',
    bucket: 'Posture',
    why: 'If the chest leans or turns before the front foot lands, that movement is used up before it can help the arm.',
    next: 'Chest up and shoulders level when the front foot lands.',
    find: (r) => {
      const rot = r.metrics.torso_rot_fp
      return [
        ...graded(r, 'side_bend_fp', 'high', ['roll_in', 'step_back', 'drop_step', 'walking']),
        ...graded(r, 'torso_tilt_fp', 'high', ['step_back', 'foot_up_rocker', 'janitor', 'walking']),
        ...(rot == null || rot <= 14 ? [] : check('Chest already turning toward home at foot plant', ['pivot_constrained', 'step_back', 'janitor', 'walking'])),
      ]
    },
  },
  {
    id: 'turn',
    phase: 'Foot Plant to Layback',
    title: 'Let the Turn Carry Your Chest',
    bucket: 'Posture',
    why: 'After you land, the front leg braces, the chest turns and the arm lays back. How far the chest drives forward is the result, so train what sets it up: landing stacked, with the hips on time.',
    next: 'Forward tilt at layback closer to the 90 mph average, without trying to lean.',
    note: 'Don’t try to lean or bend forward. It happens on its own when the turn is right.',
    find: (r) => graded(r, 'torso_tilt_mer', 'low', ['roll_in', 'step_back', 'rockers', 'walking']),
  },
  {
    id: 'block',
    phase: 'Foot Plant to Release',
    title: 'Firm Up the Front Leg',
    bucket: 'Block',
    why: 'A firm front leg stops your lower half so the chest and arm can speed up. When it’s soft, the hips are usually late, so start there.',
    next: 'Front knee straightens 10° or more from foot plant to release.',
    find: (r) => graded(r, 'knee_ext', 'low', ['roll_in', 'step_back', 'rockers', 'walking']),
  },
]

export type Fix = { id: string; phase: string; title: string; bucket: Bucket; why: string; next: string; note?: string; misses: string[]; mph: number; steps: { step: string; key: DrillKey; card: DrillCard }[] }
const STEP = { 3: ['Feel It', 'Build It', 'Take It to the Mound'], 4: ['Feel It', 'Build It', 'Blend It', 'Take It to the Mound'] } as Record<number, string[]>
/** Below this, phone video can't tell a real leak from camera error (good to about ±0.5 mph) */
export const REAL_LEAK = 0.5

/**
 * What to work on, biggest velo leak first. Nothing is weighted. Within NEAR_TIE mph, the usual teaching order breaks
 * the tie: arm action, center of mass, trunk, lower half. Side bend at layback stays in the score but never leads a
 * plan: it's a result, and no lab report ties a drill to it.
 */
export function buildPlan(r: MechResult): Fix[] {
  const left = GROUPS.map((g) => {
    const m = g.find(r).sort((a, b) => (b.mph ?? 0) - (a.mph ?? 0))
    const mph = m.reduce((a, x) => a + (x.mph ?? 0), 0)
    const drills = m[0]?.drills ?? []
    const steps = drills.map((key, i) => ({ step: STEP[drills.length][i], key, card: DRILL_CARDS[key] as DrillCard }))
    return { id: g.id, phase: g.phase, title: g.title, bucket: g.bucket, why: g.why, next: g.next, note: g.note, misses: m.map((x) => x.label), mph, steps }
  }).filter((x) => x.mph >= REAL_LEAK)
  const out: Fix[] = []
  while (left.length) {
    const top = Math.max(...left.map((x) => x.mph))
    const next = left.filter((x) => top - x.mph <= NEAR_TIE).sort((a, b) => bucketRank(a.bucket) - bucketRank(b.bucket) || b.mph - a.mph)[0]
    out.push(next)
    left.splice(left.indexOf(next), 1)
  }
  return out
}

/** The short list for the coach's draft plan: the first fix's drills, then the next fix's, up to 4 (a normal drill day) */
export function planDrills(fixes: Fix[]): DrillKey[] {
  return [...new Set(fixes.slice(0, 2).flatMap((f) => f.steps.map((s) => s.key)))].slice(0, 4)
}

/** Added to the draft plan's "why": the order to work in */
export function planOrder(fixes: Fix[]): string {
  if (!fixes.length) return ''
  const list = fixes.slice(0, 3).map((f, i) => `${i + 1}) ${f.title} (${f.phase}): ${f.misses[0]}`)
  return ` Work in this order: ${list.join('. ')}.`
}
