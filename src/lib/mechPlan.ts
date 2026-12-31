// What to fix first, and how: turns one Mechanics Check into a ranked list with a short drill progression for each fix.
// Sources are in the project docs (drill score reference, standards reference, youth manual). Never name them on screen.
import { CHECKS, METRICS, NEAR_TIE, believable, bucketRank, fastEnough, flagsOn, fmt, fmtElite, mph1, mphLost, mphRange, type Bucket, type MechResult, type MetricKey } from '@/lib/mechanics'

/** One drill as players see it. lib = names to look for in the drill library, best first. */
export type DrillCard = { name: string; lib: string[]; goal: string; how: string[]; cues: string[]; good: string; miss: string; dose: string; care?: string; /** needs the hip check first */ hip?: boolean; /** strength work, not a throw */ lift?: boolean }
export const DRILL_CARDS = {
  step_back: {
    name: 'Step Back',
    lib: ['Step Back'],
    goal: 'Load the back hip, then move down the mound in one smooth shift.',
    how: ['Start in your set position.', 'Take a small step back with your back foot and plant it.', 'Let your weight catch in the back hip as the front knee comes up.', 'Ride forward and throw.'],
    cues: ['Step back over a pencil, then throw'],
    good: 'Your weight is in the back hip, not the front of your thigh, and nothing stops.',
    miss: 'A big hop back, or turning way too far away from home.',
    dose: '1 set · 6 reps',
  },
  slide_step: {
    name: 'Step-Back Slide Step',
    lib: ['Step-Back Slide Step'],
    goal: 'Ride the back hip down the mound, with no leg lift to time up.',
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
    dose: '1 set · 3–5 reps each ball · 65–80% effort (under 70% in season)',
  },
  step_back_delivery: {
    name: 'Step-Back Delivery',
    lib: ['Step-Back Delivery'],
    goal: 'Bring the same early move into your real delivery.',
    how: ['Come set.', 'Step back half a step and plant the back foot.', 'Lift and throw your normal delivery.', 'Make the step back smaller each week until it’s gone.'],
    cues: ['Lean into your leg lift', 'Balance point 6 inches in front of the rubber'],
    good: 'The leg lift feels a little out in front, but still under control.',
    miss: 'Falling forward when you lift. That means you’re rushing.',
    dose: '1 set · 3–5 reps each ball · 65–80% effort (under 70% in season)',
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
    care: 'Skip this one if you jump off your back leg.',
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
    hip: true,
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
  lasso: {
    name: 'Lasso',
    lib: ['Lasso', 'Lasso Drill'],
    goal: 'Get the arm up on time without forcing it.',
    how: ['Hold the ball with a loose arm.', 'Swing the arm up in a circle, like a lasso.', 'Let the arm arrive as your front foot lands, then throw.'],
    cues: ['Loose arm, up on time'],
    good: 'The hand is above the elbow when the front foot lands.',
    miss: 'Muscling the arm up.',
    dose: '1 set · 6–8 reps · 40–60% effort',
  },
  reverse_lunge: {
    name: 'Barbell Reverse Lunge',
    lib: ['Barbell Reverse Lunge', 'DB Reverse Lunge'],
    goal: 'Build a front leg strong enough to stop you.',
    how: ['Bar on your back.', 'Step straight back.', 'Float the back knee, then stand up.'],
    cues: ['Hips and feet forward'],
    good: 'The front knee stays still and strong.',
    miss: 'The front knee caving in.',
    dose: 'On lift days, as your coach programs it',
    lift: true,
  },
  depth_stick: {
    name: 'Depth Drop to Lateral Jump with Stick',
    lib: ['Depth Drop to Lateral Jump with Stick'],
    goal: 'Teach the front leg to stop you fast.',
    how: ['Drop off a low box.', 'Jump sideways right away.', 'Land and freeze.'],
    cues: ['Slam on the brakes'],
    good: 'A quiet landing with no extra steps.',
    miss: 'A loud landing, or the knee caving in.',
    dose: 'On lift days, before heavy lifts · 3 each side',
    lift: true,
  },
} satisfies Record<string, DrillCard>
export type DrillKey = keyof typeof DRILL_CARDS

/** How to move from leg lift to landing. Things to watch for: none of these is measured from video */
export const MOVE_TIPS = {
  do: ['Hold tension into the back hip', 'Keep a stacked torso + pelvis', 'Maintain back foot connection', 'Hold pelvis closed during linear move'],
  dont: ['Push off the rubber', 'Triple extend the back leg and hip', 'Reach with the front hip/leg'],
}
/** The fixes that are about that move */
export const MOVE_FIXES = ['load', 'stride']

/** One measurement or checkpoint that's off */
type Miss = { label: string; mph: number | null }
/** Why a fix is needed can change the drills. The coach checks these in order (Coach, Dec 23 2026). */
export type Cause = { id: string; name: string; look: string; drills: DrillKey[]; on?: boolean }
type GroupDef = { id: string; tab: string; phase: string; title: string; bucket: Bucket; why: string; next: string; note?: string; drills: DrillKey[]; causes?: (r: MechResult) => Cause[]; /** other wording for this player */ as?: (r: MechResult) => Partial<Pick<GroupDef, 'title' | 'bucket' | 'why' | 'next'>>; find: (r: MechResult) => Miss[] }

const M = (k: MetricKey) => METRICS.find((x) => x.key === k)!
/** mph lost on a graded measurement, if it's big enough to list */
const graded = (r: MechResult, key: MetricKey, dir: 'low' | 'high'): Miss[] => {
  const m = M(key)
  const v = r.metrics[key]
  if (v == null || !believable(m, v)) return []
  if ((dir === 'low' && v >= m.elite) || (dir === 'high' && v <= m.elite)) return []
  const mph = mphLost(m, v) ?? 0
  if (mph < 0.1) return []
  return [{ label: `${m.name.replace(' · ', ' at ')}: ${fmt(m, v)} (90 mph avg ${fmtElite(m)}${m.unit === ' m/s' ? ' m/s' : ''})`, mph }]
}
/** A checkpoint with no mph in the velo model: listed under a fix, but never moves it up */
const check = (label: string): Miss[] => [{ label, mph: null }]
const noDrift = (r: MechResult) => r.extras.hip_drift != null && r.extras.hip_drift < 5
const slowTempo = (r: MechResult) => r.extras.pkh_br != null && Math.round(r.extras.pkh_br * 30) > 25

/**
 * Drill order rules: the first drill is the main one, the rest are next steps. Step Back comes before any rocker (Coach,
 * Dec 22). Late hips = Roll-In, then Drop Step (Coach, Dec 23).
 * Elbow height is not here on purpose (Coach, Dec 23): the phone has read it 20° off the lab, so it's on the Watch list.
 * When better filming matches the lab, add an 'arm' group back.
 */
const GROUPS: GroupDef[] = [
  {
    id: 'load',
    tab: 'Load',
    phase: 'Load',
    title: 'Get Moving Sooner',
    bucket: 'CoG',
    why: 'Your hips start slow at leg lift and don’t catch up by landing.',
    next: 'Body speed at the 90 mph average on two checks.',
    drills: ['step_back', 'step_back_delivery', 'walking'],
    find: (r) =>
      fastEnough(r.metrics)
        ? []
        : [
            ...graded(r, 'cog_pkh', 'low'),
            ...(noDrift(r) ? check(`Hips ${Math.max(0, r.extras.hip_drift!).toFixed(1)} in ahead of the rubber at leg lift (goal 6–8 in)`) : []),
            ...(slowTempo(r) ? check(`Leg lift to release: ${r.extras.pkh_br!.toFixed(2)} s (goal 0.67–0.83 s)`) : []),
          ],
  },
  {
    id: 'stride',
    tab: 'Stride',
    phase: 'Stride',
    title: 'Build Speed Down the Mound',
    bucket: 'CoG',
    why: 'Speed down the mound is what the front leg turns into ball speed. A longer stride comes from moving better, not from reaching.',
    next: 'Body speed and stride length at the 90 mph average on two checks.',
    drills: ['step_back', 'slide_step', 'walking'],
    // only the stride is short: that's Block, and he doesn't need more speed (Coach, Dec 23)
    as: (r) =>
      graded(r, 'cog_velo', 'low').length
        ? {}
        : {
            title: 'Lengthen Your Stride',
            bucket: 'Block',
            why: `${r.metrics.cog_velo != null ? 'You move down the mound fast enough, but your front foot lands short.' : 'Your front foot lands short.'} Length comes from how you move, not from reaching.`,
            next: 'Stride length at the 90 mph average on two checks.',
          },
    find: (r) => [...graded(r, 'cog_velo', 'low'), ...graded(r, 'stride', 'low')],
  },
  {
    id: 'plant',
    tab: 'Landing',
    phase: 'Foot Plant',
    title: 'Land Stacked and Closed',
    bucket: 'Posture',
    why: 'If the chest leans home before the front foot lands, that movement is used up before it can help the arm.',
    next: 'Chest up when the front foot lands.',
    drills: ['step_back', 'foot_up_rocker', 'janitor'],
    find: (r) => graded(r, 'torso_tilt_fp', 'high'),
  },
  {
    id: 'back',
    tab: 'Landing',
    phase: 'Foot Plant',
    title: 'Don’t Lean Back',
    bucket: 'Posture',
    why: 'Your chest is still behind your hips when the front foot lands, so the throw goes uphill.',
    next: 'Chest within 5° of straight up at foot plant.',
    drills: ['walking', 'step_back_delivery'],
    // a small lean back is normal and inside camera error, so this starts where the Throwing Uphill flag does
    find: (r) => ((r.metrics.torso_tilt_fp ?? 0) < -5 ? graded(r, 'torso_tilt_fp', 'low') : []),
  },
  {
    id: 'turn',
    tab: 'Turn',
    phase: 'Foot Plant to Layback',
    title: 'Land Stacked & Turn Hard',
    bucket: 'Posture',
    why: 'How far the chest drives forward is a result. Train what sets it up: landing stacked, with the hips on time.',
    next: 'Forward tilt at layback closer to the 90 mph average, without trying to lean.',
    note: 'Don’t try to lean. It happens on its own when the turn is right.',
    drills: ['roll_in', 'step_back', 'rockers'],
    find: (r) => graded(r, 'torso_tilt_mer', 'low'),
  },
  {
    id: 'block',
    tab: 'Front Leg',
    phase: 'Foot Plant to Release',
    title: 'Firm Up the Front Leg',
    bucket: 'Block',
    why: 'A firm front leg stops your lower half so the chest and arm can speed up.',
    next: 'Front knee straightens 10° or more from foot plant to release.',
    drills: ['roll_in', 'drop_step', 'walking'],
    causes: (r) => {
      const s = r.metrics.stride
      return [
        { id: 'hips', name: 'Late Hips', look: 'Watch the back view at foot plant. If his belt buckle still faces the side, the hips are late.', drills: ['roll_in', 'drop_step', 'walking'] },
        { id: 'stride', name: 'Short Stride', look: s == null ? 'Stride wasn’t measured this time.' : `His stride is ${Math.round(s)}% of his height. The 90 mph average is 78%.`, drills: ['step_back', 'slide_step', 'walking'], on: s != null && s < 74.5 },
        { id: 'strength', name: 'Strength', look: 'Hips and stride look good, but the knee still folds.', drills: ['reverse_lunge', 'depth_stick'] },
      ]
    },
    find: (r) => graded(r, 'knee_ext', 'low'),
  },
]

export type Step = { step: string; key: DrillKey; card: DrillCard }
export type Fix = { id: string; tab: string; phase: string; title: string; bucket: Bucket; why: string; next: string; note?: string; misses: string[]; mph: number; steps: Step[]; causes?: (Cause & { steps: Step[] })[] }
/** Below this, phone video can't tell a real leak from camera error (good to about ±0.5 mph) */
export const REAL_LEAK = 0.5
/** Work on two things at most until the next check */
export const MAX_FIXES = 2
const stepsOf = (keys: DrillKey[]): Step[] => keys.map((key, i) => ({ step: i === 0 ? 'Main Drill' : 'Next Step', key, card: DRILL_CARDS[key] as DrillCard }))

/**
 * The one ranking. Every screen (Focus, Fix First, the coach's buckets, the saved plan, alerts) reads this list.
 * Biggest velo leak first, nothing weighted. Within NEAR_TIE mph, what happens first in the delivery goes first.
 */
export function rankFixes(r: MechResult): Fix[] {
  const left = GROUPS.map((g) => {
    const m = g.find(r).sort((a, b) => (b.mph ?? 0) - (a.mph ?? 0))
    const mph = m.reduce((a, x) => a + (x.mph ?? 0), 0)
    const causes = g.causes?.(r).map((c) => ({ ...c, steps: stepsOf(c.drills) }))
    return { id: g.id, tab: g.tab, phase: g.phase, title: g.title, bucket: g.bucket, why: g.why, next: g.next, note: g.note, misses: m.map((x) => x.label), mph, steps: stepsOf(g.drills), causes, ...g.as?.(r) }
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

/** A C-quality read isn't good enough to hand out drills: re-film first */
export const needsRefilm = (r: MechResult) => r.extras.quality?.grade === 'C'
/** The drill plan: the top fixes, held back when the video needs a re-film */
export const buildPlan = (r: MechResult): Fix[] => (needsRefilm(r) ? [] : rankFixes(r).slice(0, MAX_FIXES))

/** The headline area and mph, saved with the check */
export function focusOf(r: MechResult): { fix: Fix | null; bucket: Bucket | null; mph: number } {
  const fix = rankFixes(r)[0] ?? null
  return { fix, bucket: fix?.bucket ?? null, mph: mph1(fix?.mph ?? 0) }
}

/** Everything else that's off: one easy drill, or watch only. Nothing red goes unanswered. */
export type Watch = { id: string; name: string; note: string; mph: number; drill?: DrillKey; /** a real leak, waiting its turn */ later?: boolean }
export function watchList(r: MechResult): Watch[] {
  const ranked = rankFixes(r)
  const plan = new Set(ranked.slice(0, MAX_FIXES).map((f) => f.id))
  const out: Watch[] = []
  const hold = needsRefilm(r)
  const add = (w: Watch) => out.push(hold ? { ...w, drill: undefined } : w)
  const off = (k: string) => CHECKS.find((c) => c.key === k)!.status(r) === false
  ranked.slice(MAX_FIXES).forEach((f) => add({ id: f.id, name: f.title, note: `${f.misses[0]}. Comes after your first ${MAX_FIXES} fixes.`, mph: f.mph, later: true }))

  // small leaks: under the ±0.5 mph the phone is good to
  const small = (id: string, key: MetricKey, drill: DrillKey) => {
    const g = GROUPS.find((x) => x.id === id)!
    const l = mphLost(M(key), r.metrics[key]) ?? 0
    if (ranked.some((f) => f.id === id) || l < 0.25 || !g.find(r).length) return
    add({ id: key, name: M(key).name.replace(' · ', ' at '), note: `${fmt(M(key), r.metrics[key])} vs. 90 mph avg ${fmtElite(M(key))}. Too small to be sure on video.`, mph: l, drill })
  }
  small('stride', 'stride', 'step_back')
  small('stride', 'cog_velo', 'step_back')
  small('load', 'cog_pkh', 'step_back')
  small('plant', 'torso_tilt_fp', 'step_back')
  small('turn', 'torso_tilt_mer', 'step_back')
  small('block', 'knee_ext', 'step_back')

  // the arm: one row, whatever shows it
  const el = r.metrics.shoulder_abd_fp
  if (el != null && !believable(M('shoulder_abd_fp'), el)) add({ id: 'arm', name: 'Elbow Height', note: `Read ${Math.round(el)}°, which isn’t believable. Check the video, and film from chest height.`, mph: 0 })
  else if ((el != null && el < 78) || off('hand_above')) add({ id: 'arm', name: 'Arm May Be Late', note: `${el != null ? `Elbow ${Math.round(el)}° at foot plant (goal 78–95°). ` : ''}Check the video first: this one can read low.`, mph: 0, drill: 'lasso' })
  else if (el != null && el > 95) add({ id: 'arm', name: 'Elbow May Be High', note: `Elbow ${Math.round(el)}° at foot plant (goal 78–95°). Check the video first.`, mph: 0, drill: 'pivot_constrained' })

  // a slow start only matters if he never catches up
  if (!plan.has('load') && !ranked.some((f) => f.id === 'load')) {
    const fast = fastEnough(r.metrics)
    if (noDrift(r)) add({ id: 'drift', name: 'No Drift', note: `Hips ${Math.max(0, r.extras.hip_drift!).toFixed(1)} in out front at leg lift (goal 6–8). ${fast ? 'He still reaches 90 mph body speed, so leave it alone.' : 'Start home a little sooner.'}`, mph: 0, drill: fast ? undefined : 'step_back_delivery' })
    if (slowTempo(r)) add({ id: 'tempo', name: 'Slow Tempo', note: `${r.extras.pkh_br!.toFixed(2)} s from leg lift to release (goal 0.67–0.83). ${fast ? 'He still reaches 90 mph body speed, so leave it alone.' : 'Don’t stop at the top.'}`, mph: 0, drill: fast ? undefined : 'walking' })
  }
  if (off('coil')) add({ id: 'coil', name: 'Little Coil', note: 'The back barely turns before foot plant. Rough read from video.', mph: 0, drill: 'pivot_constrained' })
  const only: [string, string, string][] = [
    ['knee_fp', 'Front Knee Bend at Landing', 'Fix the front leg and stride first.'],
    ['stride_dir', 'Stride Direction', 'Often a mobility limit. Ask your coach before changing it.'],
    ['pelvis_tilt', 'Belt Line at Foot Plant', 'Check the video.'],
    ['foot_flat', 'Front Foot Not Flat', 'Check the video.'],
  ]
  only.forEach(([k, name, note]) => {
    const c = CHECKS.find((x) => x.key === k)!
    if (off(k)) add({ id: k, name, note: `${k === 'foot_flat' ? '' : `${c.value(r)} (goal ${c.target}). `}${note}`, mph: 0 })
  })
  return out.sort((a, b) => b.mph - a.mph || Number(!!b.drill) - Number(!!a.drill))
}
/** Is this flag answered by the plan, or on the Watch list? (used by tests) */
export const unanswered = (r: MechResult): string[] => {
  const ids = new Set([...rankFixes(r).map((f) => f.id), ...watchList(r).map((w) => w.id)])
  const by: Record<string, string[]> = { 'Throwing Uphill': ['back', 'arm'], 'Arm Drag': ['arm'], 'Bad Tempo': ['load', 'tempo'], 'No Drift': ['load', 'drift'], 'Front-Leg Leak': ['block'] }
  return flagsOn(r).map((f) => f.name).filter((n) => !(by[n] || []).some((i) => ids.has(i)))
}

/** The short list for the coach's draft plan: two drills from each fix, so the second fix always gets work */
export function planDrills(fixes: Fix[]): DrillKey[] {
  const each = fixes.length > 1 ? 2 : 4
  return [...new Set(fixes.flatMap((f) => (f.causes?.[0].steps ?? f.steps).slice(0, each).map((s) => s.key)))].slice(0, 4)
}

/** The "why" on the coach's draft plan: what's off, and the order to work in */
export function planWhy(r: MechResult, date: string): string {
  if (needsRefilm(r)) return `From the ${date} Mechanics Check. The video quality was too low to pick drills. Re-film first.`
  const fixes = buildPlan(r)
  if (!fixes.length) return ''
  const list = fixes.map((f, i) => `${i + 1}) ${f.title}, ${mphRange(f.mph)}: ${f.misses.join('; ')}`)
  const c = fixes.find((f) => f.causes)
  return `From the ${date} Mechanics Check. Work in this order: ${list.join('. ')}.${c ? ` Front leg: check late hips first, then stride, then strength.` : ''}${fixes.some((f) => f.steps.some((s) => s.card.hip)) ? ' Check hip rotation before Roll-Ins.' : ''}`
}
