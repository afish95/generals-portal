/**
 * Movement Screen: what's limiting a player on the mound and in the box.
 * Goals: hip rotation (under 25° in, sides more than 5° apart), trunk 60°, and the throwing shoulder within 5° of the
 * other arm follow the Driveline course and assessment sheet. T-spine 50° / 40° and the stability tests come from published studies. Hip flexion, hip external and ankle come from published baseball
 * and ankle norms.
 * Sources and open questions: project doc claude/mobility-screen-plan.md. Say "limitation", never "tight".
 */
import type { Bats } from './movementWhy'

export type Side = 'L' | 'R'
export type Measure = 'ankle' | 'hip_flex' | 'hip_ir' | 'hip_er' | 'stride' | 'trunk' | 'sh_flex' | 'sh_er' | 'sh_ir' | 'slr' | 'hip_ext' | 'tspine' | 'back2' | 'back' | 'tx_hi' | 'tx_lo' | 'ckc' | 'bridge' | 'core' | 'toe' | 'squat'
export type Slot = `${Measure}_${Side}`
/** The coach's look from behind, each side: true = looks good */
export type Scap = Partial<Record<'goal_L' | 'goal_R' | 'raise_L' | 'raise_R', boolean>>
/** `part` is only written on a stability screen. `scap` never touches a grade or a drill, and only coaches see it. */
export type Results = { v: Partial<Record<Slot, number>>; hurt: Slot[]; part?: 'stability'; scap?: Scap; /** side he bats from */ bats?: Bats; /** what the overhead squat showed; empty = clean */ squat?: SquatKey[] }
export type PlanDrill = { id: number; name: string; dose: string; limit: LimitKey; side?: Side; /** from the harder list */ step?: 2 }
export type Screen = { id: number; athlete_id: string; created_at: string; created_by: string | null; throws: Side; results: Results; status: 'draft' | 'approved'; plan: PlanDrill[]; approved_at: string | null }
export const SCREEN_COLS = 'id, athlete_id, created_at, created_by, throws, results, status, plan, approved_at'
export const RETEST_DAYS = 21
export const isStability = (s: { results: Results }) => s.results.part === 'stability'

/** `spot`: exactly where the phone goes, or what the tape measures. `hold`: how it stays there. */
export type Shot = { m: Measure; side: Side; label: string; spot: string; /** which way the screen points, and how the phone lies */ face?: string; hold?: string; /** where everything starts: [part, position] */ set: [string, string][]; /** the movement */ how: string[] }
export type Test = { key: string; name: string; sub: string; tool: 'swing' | 'turn' | 'roll' | 'level' | 'tape' | 'pain' | 'touches' | 'timer' | 'tip' | 'look'; /** he can skip it without anything hurting */ optional?: boolean; /** only the leg he strides with */ front?: boolean; shots: Shot[] }
type Text = Pick<Shot, 'spot' | 'face' | 'hold' | 'set' | 'how'>
/** `s` is the side being tested, `o` the other one */
const both = (m: Measure, label: (s: string) => string, t: (s: string, o: string) => Text): Shot[] =>
  (['L', 'R'] as Side[]).map((side) => ({ m, side, label: label(side === 'L' ? 'Left' : 'Right'), ...t(side === 'L' ? 'left' : 'right', side === 'L' ? 'right' : 'left') }))
const one = (m: Measure, label: string, t: Text): Shot[] => [{ m, side: 'R', label, ...t }]
/** Left in and out, then right in and out */
const pair = (a: Shot[], b: Shot[]) => a.flatMap((x, i) => [x, b[i]])
const up = (w: string) => w[0].toUpperCase() + w.slice(1)
const SHIN = {
  spot: 'Front of your shin, just below the knee',
  face: 'Screen out, back of the phone on your shin. Top end up',
  hold: 'Helper holds it there with one hand',
  set: [['Body', 'Tall on a bench, backs of your knees at the edge'], ['Legs', 'Shins hang straight down, feet off the floor'], ['Hands', 'Flat on the bench by your hips']] as [string, string][],
}
const FOREARM = { spot: 'Palm side of your forearm, just below the wrist', face: 'Screen toward your feet. Long way along your forearm', hold: 'Helper holds it. No pushing' }
const LEAN: Pick<Shot, 'set'> = { set: [['Body', 'Stand tall, knees straight'], ['Feet', 'Hip width apart'], ['Hands', 'On your hips']] }
const oneLeg = (s: string, o: string): [string, string][] => [['Body', 'Stand tall next to a wall'], [`${up(s)} leg`, 'Straight, foot flat. All your weight on it'], [`${up(o)} leg`, 'Knee bent, foot off the floor'], ['Helper', 'Stands behind you, ready to catch you']]
const ninety = (s: string, o: string): [string, string][] => [['Body', 'Back on the floor, knees bent, feet flat'], [`${up(s)} arm`, 'Straight out from your shoulder, elbow bent 90°, fingers to the sky. Rolled towel under the upper arm'], [`${up(o)} arm`, 'On the floor at your side, palm down']]

export const TESTS: Test[] = [
  {
    key: 'ankle',
    name: 'Ankle Mobility',
    sub: 'Knee to wall · tape, inches',
    tool: 'tape',
    shots: both('ankle', (s) => `${s} Ankle`, (s, o) => ({
      spot: 'Big toe to the wall',
      set: [['Body', `${up(o)} knee on the floor, facing a wall`], [`${up(s)} foot`, 'Flat in front, toes straight at the wall'], ['Hands', 'On the wall for balance']],
      how: [`Touch your ${s} knee to the wall. Heel stays down.`, 'Slide back and repeat. Stop when your heel has to lift.'],
    })),
  },
  {
    key: 'hip_flex',
    name: 'Hip Flexion',
    sub: 'Knee to chest · phone level',
    tool: 'swing',
    shots: both('hip_flex', (s) => `${s} Hip · Flexion`, (s, o) => ({
      spot: 'Top of your thigh, just above the knee',
      face: 'Screen up. Long way along your thigh',
      hold: 'Helper holds it. No pushing',
      set: [['Body', 'Back and head flat on the floor'], ['Legs', 'Both straight, flat on the floor'], ['Hands', 'At your sides']],
      how: [`Grab behind your ${s} thigh with both hands and pull it to your chest. Your hands do the work.`, `${up(o)} leg stays straight, flat on the floor.`],
    })),
  },
  {
    key: 'slr',
    name: 'Straight Leg Raise',
    sub: 'Hamstrings · phone level',
    tool: 'swing',
    shots: both('slr', (s) => `${s} Leg · Straight Leg Raise`, (s, o) => ({
      spot: 'Front of your shin, just below the knee',
      face: 'Screen up. Long way along your shin',
      hold: 'Helper holds it there with one hand',
      set: [['Body', 'Back and head flat on the floor'], ['Legs', 'Both straight, flat on the floor'], ['Helper', `Other hand under your ${s} heel`]],
      how: [`Relax. Helper slowly lifts your ${s} leg. Knee stays straight, ${o} leg stays down.`, 'Stop when your knee starts to bend. Tell your helper if it hurts or tingles.'],
    })),
  },
  {
    key: 'hip',
    name: 'Hip Rotation',
    sub: 'Internal and external · phone level',
    tool: 'swing',
    shots: pair(
      both('hip_ir', (s) => `${s} Hip · Internal Rotation`, (s, o) => ({ ...SHIN, how: [`Relax. Helper slowly guides your ${s} foot out, away from your ${o} leg.`, 'Stop when it won’t go farther or your hip starts to lift. Don’t force it.'] })),
      both('hip_er', (s) => `${s} Hip · External Rotation`, (s, o) => ({ ...SHIN, how: [`Relax. Helper slowly guides your ${s} foot in, past your ${o} leg.`, 'Stop when it won’t go farther or your hip starts to lift. Don’t force it.'] })),
    ),
  },
  {
    key: 'hip_ext',
    name: 'Hip Extension',
    sub: 'Hip flexors · phone level',
    tool: 'level',
    shots: both('hip_ext', (s) => `${s} Hip · Extension`, (s, o) => ({
      spot: 'Top of your thigh, just above the knee',
      face: 'Screen up. Long way along your thigh',
      hold: 'Helper holds it there',
      set: [['Body', 'On your back, tailbone at the very end of a bench'], ['Legs', 'Hug both knees to your chest'], ['Low back', 'Flat on the bench. Keep it there the whole time']],
      how: [`Keep hugging your ${o} knee. Slowly let your ${s} leg hang down off the bench.`, 'Relax it. Low back stays flat on the bench.'],
    })),
  },
  {
    key: 'stride',
    name: 'Lateral Stride',
    sub: 'How far you can stride · tape, inches',
    tool: 'tape',
    shots: both('stride', (s) => `Striding ${s}`, (s, o) => ({
      spot: `Ball ${s === 'left' ? 2 : 1} to the middle of your ${s} foot`,
      set: [['Body', 'Flat on your back on the floor, legs straight'], ['Ball 1', 'On the floor at your heels'], ['Ball 2', 'On the floor at the top of your shoulder']],
      how: [`Stand up, hands on hips, middle of your ${o} foot at Ball ${s === 'left' ? 1 : 2}.`, `Stride ${s} as far as you can and hold it. Both feet stay flat.`],
    })),
  },
  {
    key: 'trunk',
    name: 'Trunk Rotation',
    sub: 'Seated · phone',
    tool: 'turn',
    shots: both('trunk', (s) => `Turning ${s}`, (s) => ({
      spot: 'Flat on the middle of your chest',
      face: 'Screen out, phone upright',
      hold: 'Hug it with both arms',
      set: [['Body', 'Tall on a bench, not leaning back'], ['Legs', 'Hips and knees at 90°, feet flat. Squeeze a soccer ball between your knees'], ['Arms', 'Crossed over the phone, elbows in']],
      how: [`Turn your chest ${s} as far as you can. Head goes with it.`, 'Knees, feet and ball stay still.'],
    })),
  },
  {
    key: 'tspine',
    name: 'T-Spine Rotation',
    sub: 'Lumbar-locked · phone level',
    tool: 'roll',
    shots: both('tspine', (s) => `T-Spine · Turning ${s}`, (s, o) => ({
      spot: 'Upper back, just below the base of your neck',
      face: 'Screen up. Long way along your spine',
      hold: 'Helper holds it flat on your back',
      set: [['Body', 'Kneel and sit your hips back on your heels'], [`${up(o)} arm`, 'Forearm flat on the floor, elbow under your shoulder'], [`${up(s)} arm`, 'Hand behind your head']],
      how: [`Turn your ${s} elbow up to the sky as far as you can.`, 'Hips stay on your heels. Don’t lean to the side.'],
    })),
  },
  {
    key: 'back',
    name: 'Low Back Extension',
    sub: 'Pain check · no score',
    tool: 'pain',
    shots: [
      ...one('back2', 'Lean Back · Both Feet', { spot: '', ...LEAN, how: ['Lean back slowly as far as is comfortable.', 'Stand back up. Did your low back hurt?'] }),
      ...both('back', (s) => `Lean Back · ${s} Leg`, (s, o) => ({ spot: '', set: oneLeg(s, o), how: [`Stay on your ${s} leg and lean back slowly.`, 'Stand back up. Did your low back hurt?'] })),
    ],
  },
  {
    key: 'tx',
    name: 'T-Spine Extension',
    sub: 'Two spots · phone level',
    tool: 'swing',
    shots: [
      ...one('tx_hi', 'Top Spot', { spot: 'On your spine, at the base of your neck', face: 'Screen out. Long way along your spine', hold: 'Helper holds it flat', ...LEAN, how: ['Lean back as far as you can. Same way both times.', 'Knees stay straight.'] }),
      ...one('tx_lo', 'Bottom Spot', { spot: 'On your spine, level with your lowest ribs', face: 'Screen out. Long way along your spine', hold: 'Helper holds it flat', ...LEAN, how: ['Lean back as far as you can. Same way both times.', 'Knees stay straight.'] }),
    ],
  },
  {
    key: 'sh_flex',
    name: 'Shoulder Flexion',
    sub: 'Arms overhead · phone level',
    tool: 'swing',
    shots: both('sh_flex', (s) => `${s} Shoulder · Flexion`, (s, o) => ({
      spot: 'Front of your upper arm, just above the elbow',
      face: 'Screen up. Long way along your arm',
      hold: 'Helper holds it. No pushing',
      set: [['Body', 'Back on the floor, knees bent, feet flat'], [`${up(s)} arm`, 'Straight at your side, thumb up, palm facing you'], [`${up(o)} arm`, 'On the floor at your side, palm down']],
      how: ['Reach up and overhead toward the floor. Elbow stays straight.', 'Low back stays on the floor.'],
    })),
  },
  {
    key: 'sh',
    name: 'Shoulder Rotation',
    sub: '90/90 · phone level, both arms',
    tool: 'swing',
    shots: pair(
      both('sh_er', (s) => `${s} Shoulder · External Rotation`, (s, o) => ({ ...FOREARM, set: ninety(s, o), how: ['Start with your fingers to the sky. Let your hand fall back past your head.', 'Gravity does the work. Shoulder stays down, no pushing.'] })),
      both('sh_ir', (s) => `${s} Shoulder · Internal Rotation`, (s, o) => ({ ...FOREARM, set: ninety(s, o), how: ['Start with your fingers to the sky. Lower your hand toward your feet.', 'Stop when the front of your shoulder starts to lift off the floor.'] })),
    ),
  },
]
/** On their own, any day. Tracked, not graded: there are no high school norms for either one. */
export const STABILITY: Test[] = [
  {
    key: 'ckc',
    name: 'Closed Chain Stability',
    sub: 'Touches in 15 seconds · 3 rounds',
    tool: 'touches',
    shots: one('ckc', 'Closed Chain', {
      spot: 'Two strips of tape on the floor, 36 inches apart',
      set: [['Body', 'Push-up position, straight from head to heels'], ['Hands', 'One on each strip of tape'], ['Feet', 'Shoulder width apart'], ['Helper', 'Counts every touch out loud']],
      how: ['Reach one hand across and touch the other hand’s tape. Put it back.', 'Switch hands. As many touches as you can in 15 seconds.'],
    }),
  },
  {
    key: 'bridge',
    name: 'Side Bridge',
    sub: 'Optional · timer',
    tool: 'timer',
    optional: true,
    shots: both('bridge', (s) => `Side Bridge · ${s} Side Down`, (s, o) => ({
      spot: '',
      set: [['Body', `On your ${s} side, legs straight`], [`${up(s)} arm`, 'Elbow under your shoulder, forearm flat'], [`${up(o)} arm`, `Across your chest, hand on your ${s} shoulder`], ['Feet', 'Top foot on the floor in front of the bottom one']],
      how: ['Lift your hips so your body is one straight line. Start the timer.', 'Stop it when your hips drop. Rest before you switch sides.'],
    })),
  },
]
/** Most the hips may tip forward or back on a leg lift. From 347 pro pitchers; 8° or more went with more time lost to injury. */
export const CORE = { good: 4, low: 8 }
export const coreZone = (v: number): 0 | 1 | 2 => (v < CORE.good ? 0 : v < CORE.low ? 1 : 2)
const LOOKS: Test[] = [
  { key: 'toe', name: 'Toe Touch', sub: 'Quick look', tool: 'look', shots: one('toe', 'Toe Touch', { spot: '', set: [], how: ['Feet together, knees straight. Reach for your toes.'] }) },
  { key: 'squat', name: 'Overhead Squat', sub: 'Quick look · bat or dowel', tool: 'look', shots: one('squat', 'Overhead Squat', { spot: '', set: [], how: ['Feet shoulder width, bat overhead, elbows straight. Squat as deep as you can, heels down.'] }) },
]
export type SquatKey = 'heels' | 'depth' | 'arms'
export const SQUAT: [SquatKey, string][] = [['heels', 'Heels Lift'], ['depth', 'Can’t Get Deep'], ['arms', 'Arms Fall Forward']]
/** Leg-Lift: only the leg he strides with, like the study */
const CORE_TEST: Test = {
    key: 'core',
    name: 'Leg-Lift Control',
    sub: 'Core · phone level, 3 lifts',
    tool: 'tip',
    front: true,
    shots: both('core', (s) => `Lifting Your ${s} Foot`, (s, o) => ({
      spot: 'Back of your hips, just below your belt line',
      face: 'Screen out. Flat on the bone, centered',
      hold: 'Under a snug belt, so nobody has to hold it',
      set: [['Body', 'Stand tall, hands at your sides'], ['Feet', 'Hip width apart, weight even'], ['Phone', 'Ringer on, volume up'], ['Helper', 'Taps Start, then stands close to catch you']],
      how: [`On the first beep, lift your ${s} foot 4 inches. Hold it, hips level.`, `On the next beep, set it down slowly. Your ${o} knee stays straight.`],
    })),
  }
const T = (k: string): Test => [...LOOKS, ...TESTS, CORE_TEST].find((t) => t.key === k)!
const only = (t: Test, keep: (s: Shot) => boolean): Test => ({ ...t, shots: t.shots.filter(keep) })
/** Quick is the default. Full is every range test. Extras stand on their own. */
export type Mode = 'quick' | 'full' | 'extras'
/** Ordered by position, so he gets up and down once: standing, bench, floor */
const FULL = ['ankle', 'stride', 'back', 'tx', 'core', 'hip', 'trunk', 'hip_ext', 'hip_flex', 'slr', 'tspine', 'sh_flex', 'sh']
const QUICK = ['toe', 'squat', 'back', 'core', 'stride', 'hip', 'tspine', 'sh_flex', 'sh']
/** A look that came up short, or a short stride, adds the test that finds out why. Clean ones add nothing. */
export function followUps(r: Results, throws: Side): string[] {
  const out: string[] = []
  const s = r.v[`stride_${other(throws)}`]
  if (r.v.toe_R === 0) out.push('slr')
  if (r.squat?.includes('heels')) out.push('ankle')
  if (s != null && s < 0) out.push('hip_ext')
  if (r.squat?.includes('depth')) out.push('hip_flex')
  if (r.squat?.includes('arms') && !leanHurt(r)) out.push('tx')
  return out
}
export const testsFor = (mode: Mode, r: Results, throws: Side): Test[] => {
  const front = other(throws)
  if (mode === 'extras') return STABILITY
  const mine = (t: Test) => (t.front ? only(t, (x) => x.side === front) : t)
  if (mode === 'full') return FULL.map((k) => mine(T(k)))
  const base = QUICK.map(T).map((t) => (t.key === 'back' ? only(t, (x) => x.m === 'back2') : t.key === 'stride' ? only(t, (x) => x.side === front) : mine(t)))
  return [...base, ...followUps(r, throws).map(T)]
}
/** Leaning back hurt once: don't ask him to lean back again */
export const LEANS: Measure[] = ['back2', 'back', 'tx_hi', 'tx_lo']
export const leanHurt = (r: Results) => r.hurt.some((h) => LEANS.includes(h.slice(0, -2) as Measure))
/** Goal and the line where it's a clear limitation */
export const GOAL: Partial<Record<Measure, { goal: number; low: number; avg?: number; word: string }>> = {
  ankle: { goal: 4, low: 3, word: 'Goal' },
  hip_flex: { goal: 120, low: 110, word: 'Goal' },
  hip_ir: { goal: 30, low: 25, word: 'High school average' },
  hip_er: { goal: 35, low: 30, word: 'Goal' },
  stride: { goal: 0, low: -3, word: 'Goal' },
  trunk: { goal: 60, low: 45, word: 'Goal' },
  tspine: { goal: 50, low: 40, word: 'Goal' },
  slr: { goal: 80, low: 70, word: 'Goal' },
  hip_ext: { goal: 0, low: -10, word: 'Goal' },
}
export const unit = (m: Measure) => (m === 'ckc' ? ' touches' : m === 'bridge' ? ' sec' : m === 'ankle' || m === 'stride' ? ' in' : '°')
const half = (v: number) => Math.round(Math.abs(v) * 2) / 2
/** Where a stride landed against the ball, in words */
export const pastBall = (v: number) => (half(v) === 0 ? 'At the ball' : v > 0 ? 'Past the ball' : 'Short of the ball')
export const show = (m: Measure, v: number) => (m === 'core' ? `${Math.round(v * 10) / 10}°` : m === 'hip_ext' ? (Math.round(v) === 0 ? 'Level' : `${Math.abs(Math.round(v))}° ${v > 0 ? 'below' : 'above'} level`) : m === 'ckc' ? `${Math.round(v * 10) / 10} touches` : m === 'bridge' ? `${Math.round(v)} sec` : m === 'stride' ? (half(v) === 0 ? 'At the ball' : `${half(v)} in ${v > 0 ? 'past' : 'short'}`) : m === 'ankle' ? `${half(v)} in` : `${Math.round(v)}°`)
export const goalLine = (m: Measure) => {
  const g = GOAL[m]
  return !g ? 'Compared to your other arm' : m === 'hip_ext' ? 'Goal: thigh level or lower' : m === 'stride' ? 'Goal: reach the far ball or go past it' : `${g.word}: ${show(m, g.goal)}`
}

/** The three ranges under every picture. The last one is where it counts as a limitation. */
export const zones = (m: Measure): [string, string, string] => {
  const g = GOAL[m]
  if (!g) return ['Within 5°', '6–10° less', 'Over 10° less']
  if (m === 'hip_ext') return ['Level or lower', `1–${-g.low}° above`, `Over ${-g.low}° above`]
  if (m === 'stride') return ['At or past ball', `Up to ${-g.low} in short`, `Over ${-g.low} in short`]
  return m === 'ankle' ? [`${g.goal} in or more`, `${g.low}–${g.goal - 0.5} in`, `Under ${g.low} in`] : [`${g.goal}° or more`, `${g.low}–${g.goal - 1}°`, `Under ${g.low}°`]
}
export const zoneOf = (m: Measure, v: number): 0 | 1 | 2 | null => {
  const g = GOAL[m]
  return !g ? null : v >= g.goal ? 0 : v >= g.low ? 1 : 2
}

export type LimitKey = 'ankle' | 'hip_flex' | 'hip_ir' | 'hip_er' | 'hip_sides' | 'stride' | 'trunk' | 'sh_flex' | 'sh_rot' | 'tspine' | 'back' | 'tx' | 'slr' | 'hip_ext' | 'core'
export type Level = 'good' | 'watch' | 'limit' | 'hurt'
export type Limit = { key: LimitKey; side?: Side; name: string; value: string; note: string; level: Level; /** 0 = at the goal, 1 = at the line */ gap: number; /** 0–100 on its bar, and where the colors change */ at?: number; cuts?: [number, number]; /** shown in yellow, but never his focus and never a drill */ only?: 'watch' }

const NAME: Record<LimitKey, string> = { ankle: 'Ankle Mobility', hip_flex: 'Hip Flexion', hip_ir: 'Hip Internal Rotation', hip_er: 'Hip External Rotation', hip_sides: 'Hip Rotation, Side to Side', stride: 'Lateral Stride', trunk: 'Trunk Rotation', sh_flex: 'Throwing Shoulder Flexion', sh_rot: 'Throwing Shoulder Rotation', tspine: 'T-Spine Rotation', back: 'Low Back Extension', tx: 'T-Spine Extension', slr: 'Straight Leg Raise', hip_ext: 'Hip Extension', core: 'Leg-Lift Control' }
/** What the coach's board counts it under */
export const AREA: Record<LimitKey, string> = { ankle: 'Ankle Mobility', hip_flex: 'Hip Flexion', hip_ir: 'Hip Rotation', hip_er: 'Hip Rotation', hip_sides: 'Hip Rotation', stride: 'Lateral Stride', trunk: 'Trunk Rotation', sh_flex: 'Shoulder Flexion', sh_rot: 'Shoulder Rotation', tspine: 'Trunk Rotation', back: 'Low Back', tx: 'Low Back', slr: 'Hamstrings', hip_ext: 'Hip Extension', core: 'Core Control' }
const word = (s: Side) => (s === 'L' ? 'Left' : 'Right')
const other = (s: Side): Side => (s === 'L' ? 'R' : 'L')
const levelOf = (gap: number): Level => (gap <= 0 ? 'good' : gap > 1 ? 'limit' : 'watch')
/** Each test keeps its worst side. Worst limitation first; anything that hurt sits on top. */
export function readScreen(r: Results, throws: Side): Limit[] {
  const out: Limit[] = []
  const v = (m: Measure, s: Side) => r.v[`${m}_${s}`]
  const hurts = (m: Measure, s: Side) => r.hurt.includes(`${m}_${s}`)
  const hurtRow = (key: LimitKey, side: Side): Limit => ({ key, side, name: `${word(side)} ${key === 'trunk' || key === 'stride' || key === 'tspine' ? 'Side ' : ''}${NAME[key].replace('Throwing ', '')}`, value: 'Pain', note: 'Stopped. Needs a look.', level: 'hurt', gap: 9 })
  const sided = (key: LimitKey & Measure) => {
    const g = GOAL[key]!
    const rows: Limit[] = []
    for (const s of ['L', 'R'] as Side[]) {
      const x = v(key, s)
      if (hurts(key, s)) rows.push(hurtRow(key, s))
      if (x == null) continue
      const gap = (g.goal - x) / (g.goal - g.low)
      const span = (g.goal - g.low) * 6
      const from = g.low - span / 2
      const pct = (n: number) => Math.max(2, Math.min(98, (100 * (n - from)) / span))
      const o = v(key, other(s))
      const name = key === 'stride' ? `Stride, ${word(s)}` : key === 'trunk' || key === 'tspine' ? `${NAME[key]}, ${word(s)}` : `${word(s)} ${NAME[key]}`
      rows.push({ key, side: s, name, value: show(key, x), note: `${goalLine(key).replace('High school average:', 'Average')}${o != null ? ` · ${word(other(s)).toLowerCase()} ${show(key, o)}` : ''}`, level: levelOf(gap), gap, at: pct(x), cuts: [pct(g.low), pct(g.goal)] })
    }
    const pain = rows.filter((x) => x.level === 'hurt')
    const worst = rows.filter((x) => x.level !== 'hurt').sort((a, b) => b.gap - a.gap)[0]
    out.push(...pain, ...(worst && !pain.length ? [worst] : []))
  }
  ;(['ankle', 'hip_flex', 'slr', 'hip_ext', 'hip_ir', 'hip_er', 'stride', 'trunk', 'tspine'] as const).forEach(sided)
  /** swaps a passing row for a yellow one */
  const watch = (key: LimitKey, row: Omit<Limit, 'key' | 'level' | 'gap'>) => {
    const i = out.findIndex((l) => l.key === key && l.level === 'good')
    if (i >= 0) out[i] = { key, level: 'watch', gap: 0.05, ...row }
  }
  const [al, ar] = [v('ankle', 'L'), v('ankle', 'R')]
  if (al != null && ar != null && Math.abs(al - ar) >= ANKLE_GAP) {
    const low: Side = al < ar ? 'L' : 'R'
    watch('ankle', { side: low, name: `${word(low)} Ankle, Side to Side`, value: `${half(al - ar)} in less`, note: `Left ${show('ankle', al)} · right ${show('ankle', ar)}` })
  }
  const plain = (key: 'back' | 'tx', ms: Measure[], ok: string | null) => {
    if (r.hurt.some((h) => ms.includes(h.slice(0, -2) as Measure))) out.push({ key, name: NAME[key], value: 'Pain', note: 'Stopped. Needs a look.', level: 'hurt', gap: 9 })
    else if (ok) out.push({ key, name: NAME[key], value: ok, note: '', level: 'good', gap: 0 })
  }
  if (r.hurt.includes('toe_R')) out.push({ ...hurtRow('slr', 'R'), side: undefined, name: 'Toe Touch' })
  if (r.hurt.includes('squat_R')) out.push({ ...hurtRow('hip_flex', 'R'), side: undefined, name: 'Overhead Squat' })
  plain('back', ['back2', 'back'], v('back2', 'R') != null ? 'No pain' : null)
  plain('tx', ['tx_hi', 'tx_lo'], null)

  const total = (a: Measure, b: Measure, s: Side) => (v(a, s) != null && v(b, s) != null ? v(a, s)! + v(b, s)! : null)
  const [hl, hr] = [total('hip_ir', 'hip_er', 'L'), total('hip_ir', 'hip_er', 'R')]
  if (hl != null && hr != null && Math.abs(hl - hr) > 5) {
    const low: Side = hl < hr ? 'L' : 'R'
    out.push({ key: 'hip_sides', side: low, name: `${word(low)} Hip Total Rotation`, value: `${Math.round(Math.abs(hl - hr))}° less`, note: `Total: left ${Math.round(hl)}° · right ${Math.round(hr)}°`, level: 'watch', gap: 0.05 })
  }
  for (const s of ['L', 'R'] as Side[]) {
    const x = v('core', s)
    if (hurts('core', s)) out.push({ ...hurtRow('core', s), name: NAME.core })
    if (x == null) continue
    const gap = x < CORE.good ? 0 : (x - CORE.good) / (CORE.low - CORE.good) + 0.01
    out.push({ key: 'core', side: s, name: NAME.core, value: `${show('core', x)} tip`, note: `Steady: under ${CORE.good}°`, level: levelOf(gap), gap, at: Math.max(2, Math.min(98, (100 * (12 - x)) / 12)), cuts: [100 / 3, 200 / 3] })
  }
  // The shoulder: his throwing arm against his other arm
  const t = throws
  const arm = (key: 'sh_flex' | 'sh_rot', ms: Measure[], short: number | null, note: string) => {
    const pain = (['L', 'R'] as Side[]).filter((s) => ms.some((m) => hurts(m, s)))
    if (pain.length) return void out.push(...pain.map((s) => hurtRow(key, s)))
    if (short == null) return
    const gap = (short - 5) / 5
    out.push({ key, side: t, name: NAME[key], value: short > 0 ? `${Math.round(short)}° less` : 'Even', note, level: levelOf(gap), gap, at: Math.max(2, Math.min(98, 100 - (short + 5) * 5)), cuts: [25, 50] })
  }
  const [ft, fo] = [v('sh_flex', t), v('sh_flex', other(t))]
  arm('sh_flex', ['sh_flex'], ft != null && fo != null ? fo - ft : null, `Throwing ${Math.round(ft ?? 0)}° · other arm ${Math.round(fo ?? 0)}°`)
  const [tt, to] = [total('sh_er', 'sh_ir', t), total('sh_er', 'sh_ir', other(t))]
  const [et, eo] = [v('sh_er', t), v('sh_er', other(t))]
  arm('sh_rot', ['sh_er', 'sh_ir'], tt != null && to != null && et != null && eo != null ? Math.max(to - tt, eo - et) : null, `Total: throwing ${Math.round(tt ?? 0)}° · other arm ${Math.round(to ?? 0)}°`)
  if (et != null && eo != null && et - eo < LAYBACK_GAIN) {
    const more = Math.round(et - eo)
    watch('sh_rot', { only: 'watch', side: t, name: 'Throwing Shoulder Layback', value: more > 0 ? `Only ${more}° more` : more < 0 ? `${-more}° less` : 'Even', note: `Throwing ${Math.round(et)}° · other arm ${Math.round(eo)}° · look for ${LAYBACK_GAIN}° more` })
  }
  const top = (l: Limit) => (l.level === 'hurt' ? 100 : l.gap)
  return out.sort((a, b) => top(b) - top(a))
}
/** How much the upper back itself bends back: the top spot minus the bottom one. A number to follow, with no goal. */
export const tExt = (r: Results): number | null => (r.v.tx_hi_R != null && r.v.tx_lo_R != null ? Math.max(0, r.v.tx_hi_R - r.v.tx_lo_R) : null)
/** Ankles this many inches apart get a look even when both pass. 2 cm; the tape reads in half inches, so in practice 1 in. */
export const ANKLE_GAP = 0.75
/** A throwing arm usually lays back at least this much farther than the other. Less was a shoulder risk in pros, unproven in teens: a watch, never a limit. */
export const LAYBACK_GAIN = 5
/** Side bridge: past this many seconds apart is worth a look. Ours: repeat tries differ by 10 to 19 s. */
export const BRIDGE_GAP = 20
/** The two that matter most, never two rows about the same area */
export function topTwo(list: Limit[]): Limit[] {
  const off = list.filter((l) => !l.only && (l.level === 'limit' || l.level === 'watch'))
  const first = off[0]
  const second = off.find((l) => first && AREA[l.key] !== AREA[first.key])
  return [first, second].filter(Boolean) as Limit[]
}

/** The part of a Mechanics Check it can show up in */
export const MECH_LINK: Record<LimitKey, string[]> = { ankle: ['Block'], hip_flex: ['Block'], hip_ir: ['Block'], hip_er: ['Block', 'CoG'], hip_sides: ['Block'], stride: ['CoG', 'Block'], trunk: ['Posture'], sh_flex: ['Arm Action'], sh_rot: ['Arm Action'], tspine: ['Posture'], back: [], tx: [], slr: ['Block'], hip_ext: ['CoG'], core: ['CoG', 'Posture'] }

/** Library drills for each limitation, best first. `one`: worked on the limited side only. */
const D = (id: number, name: string, dose: string, one = false) => ({ id, name, dose, one })
const HIP_IR = [D(245, 'Hip IR Pails and Rails', '2 × 30 s', true), D(288, 'Banded Hip IR Distraction', '2 × 8', true), D(296, 'Hip 90/90 Holds', '2 × 30 s each')]
const T_ROT = [D(498, '2026 Lumbar Lock T Spine Rotation', '2 × 8 each'), D(361, 'Kneeling T-Spine Rotation', '2 × 8 each'), D(511, '2026 Sidelying T Spine Open Books', '2 × 8 each')]
export const DRILLS: Record<LimitKey, { id: number; name: string; dose: string; one: boolean }[]> = {
  ankle: [D(456, 'Rocking Ankle Mobs', '2 × 10', true), D(461, 'Seated Ankle CARs', '2 × 5', true)],
  hip_flex: [D(414, 'Hip Adductor Rock Back Stretch', '2 × 8 each'), D(286, 'Hip Adductor Rock Back with Rotation', '2 × 6 each'), D(323, 'Walking Spider-Man with Rotation', '2 × 5 each')],
  hip_ir: HIP_IR,
  hip_er: [D(246, 'Hip ER Pails and Rails', '2 × 30 s', true), D(321, 'Hip 90/90 to Single Leg Flow', '2 × 5 each'), D(296, 'Hip 90/90 Holds', '2 × 30 s each')],
  hip_sides: HIP_IR,
  stride: [D(414, 'Hip Adductor Rock Back Stretch', '2 × 8 each'), D(286, 'Hip Adductor Rock Back with Rotation', '2 × 6 each'), D(300, 'Lateral Lunge with OH Reach', '2 × 6 each')],
  trunk: T_ROT,
  tspine: T_ROT,
  back: [],
  core: [D(237, 'Supine Marching with PPT Hold', '2 × 8 each'), D(275, 'Banded Dead Bugs', '2 × 8 each'), D(356, 'Half Kneeling Pallof Press with OH Reach', '2 × 8 each')],
  tx: [],
  slr: [D(322, 'Walking RDL', '2 × 6 each'), D(360, 'Hinge with Roller', '2 × 8'), D(332, 'Walk Back Hinge', '2 × 8')],
  hip_ext: [D(176, 'Multi-Planar Hip Flexor Stretch w/ Overhead Reach', '2 × 30 s', true), D(319, 'Couch Stretch', '2 × 30 s', true), D(400, '1-Leg Glute Bridge', '2 × 8 each')],
  sh_flex: [D(490, '2026 Kneeling Lat Stretch', '2 × 30 s'), D(376, 'Serratus Wall Slides', '2 × 10'), D(297, 'Banded Lat Stretch', '2 × 30 s', true)],
  sh_rot: [D(487, '2026 Infraspinatus/Teres Minor Self Mobilization', '1 × 60 s', true), D(66, '2026 90/90 ER End Range Control', '2 × 8', true), D(65, '2026 T Spine Levered Extension over Foam Roll', '2 × 8')],
}
/** Step two: harder drills, once he's done the first set and the same area is still limited at the retest */
const HIP_2 = [D(340, 'Hip Airplanes', '2 × 5 each'), D(321, 'Hip 90/90 to Single Leg Flow', '2 × 5 each'), D(287, 'Banded Hip Airplane', '2 × 5 each')]
const T_ROT_2 = [D(320, 'Quadruped T-Spine Rotation with Roller', '2 × 8 each'), D(530, '2026 Tripod T spine rotations on hand', '2 × 6 each'), D(523, '2026 T Spine disassociation stretch', '2 × 6 each')]
export const HARDER: typeof DRILLS = {
  ankle: [D(326, 'TRX Deep Squat', '2 × 8')],
  hip_flex: [D(323, 'Walking Spider-Man with Rotation', '2 × 5 each'), D(326, 'TRX Deep Squat', '2 × 8'), D(300, 'Lateral Lunge with OH Reach', '2 × 6 each')],
  hip_ir: HIP_2,
  hip_er: HIP_2,
  hip_sides: HIP_2,
  stride: [D(300, 'Lateral Lunge with OH Reach', '2 × 6 each'), D(303, 'DB Lateral Lunge with Slider', '2 × 6 each'), D(302, '3D Strap Lateral Lunge', '2 × 6 each')],
  trunk: T_ROT_2,
  tspine: T_ROT_2,
  back: [],
  core: [D(331, 'Split Stance Anti Rotation Fake Throw', '2 × 6 each'), D(395, 'Wide Stance Anti-Rotation with Rope', '2 × 8 each'), D(267, 'Farmers Carry', '2 × 30 yd')],
  tx: [],
  slr: [D(317, 'DB Hamstring Hang', '2 × 20 s'), D(301, '1-Leg Landmine RDL', '2 × 6 each'), D(397, 'Hamstring Curls with Roller', '2 × 8')],
  hip_ext: [D(327, 'Quad Stretch to OH Lunge', '2 × 5 each'), D(285, 'Bretzel Stretch', '2 × 30 s each'), D(311, '1-Leg Glute Bridge with Abduction', '2 × 8 each')],
  sh_flex: [D(36, '2026 90/90 to Y Scap Wall Slides', '2 × 8'), D(480, "2026 Foam Roll levered 90/90 to Y's", '2 × 8'), D(57, '2026 Stability Ball Low Trap Raise', '2 × 8')],
  sh_rot: [D(66, '2026 90/90 ER End Range Control', '2 × 8', true), D(480, "2026 Foam Roll levered 90/90 to Y's", '2 × 8'), D(73, '2026 T spine extension over bench w/ stability ball', '2 × 8')],
}
/** Days of correctives before "still limited" means the drill is too easy, not skipped */
export const STEP_DAYS = 6
/** Areas ready for step two: in his last plan, still off today, and he did the work. Once an area is on step two it stays there. */
export function stepUp(prev: Pick<Screen, 'plan'> | undefined, days: number): Set<string> {
  const out = new Set<string>()
  prev?.plan.forEach((p) => (p.step === 2 || days >= STEP_DAYS) && out.add(AREA[p.limit]))
  return out
}
export const drillName = (n: string) => n.replace(/^2026 /, '')
const asPlan = (l: Limit, d: (typeof HIP_IR)[number], hard = false): PlanDrill => ({ id: d.id, name: drillName(d.name), dose: `${d.dose}${d.one && l.side ? ` · ${word(l.side).toLowerCase()}` : ''}`, limit: l.key, side: l.side, ...(hard && HARDER[l.key].includes(d) ? { step: 2 as const } : {}) })
/** Three drills: two for the primary, one for the secondary. Nothing for an area that hurt, and nothing at all while his back hurts. */
export function draftPlan(list: Limit[], up: Set<string> = new Set()): PlanDrill[] {
  if (list.some((l) => l.level === 'hurt' && (l.key === 'back' || l.key === 'tx'))) return []
  const sore = new Set(list.filter((l) => l.level === 'hurt').map((l) => AREA[l.key].split(' ')[0]))
  const [a, b] = topTwo(list.filter((l) => !sore.has(AREA[l.key].split(' ')[0])))
  if (!a) return []
  const picks: PlanDrill[] = []
  const add = (l: Limit, n: number) => {
    const hard = up.has(AREA[l.key])
    // a short harder list falls back on the first one
    for (const d of hard ? [...HARDER[l.key], ...DRILLS[l.key]] : DRILLS[l.key]) if (n > 0 && picks.length < 3 && !picks.some((p) => p.id === d.id)) (picks.push(asPlan(l, d, hard)), n--)
  }
  add(a, b ? 2 : 3)
  if (b) add(b, 3 - picks.length)
  return picks
}
/** Other drills for the same limitation that aren't in the plan yet */
export const swapsFor = (p: PlanDrill, plan: PlanDrill[]): PlanDrill[] => {
  const seen = new Set(plan.map((x) => x.id))
  const l = { key: p.limit, side: p.side } as Limit
  const from = (list: typeof HIP_IR, hard: boolean) => list.filter((d) => !seen.has(d.id) && seen.add(d.id)).map((d) => asPlan(l, d, hard))
  const [easy, hard] = [() => from(DRILLS[p.limit], false), () => from(HARDER[p.limit], true)]
  return p.step === 2 ? [...hard(), ...easy()] : [...easy(), ...hard()]
}

export const daysSince = (at: string) => Math.floor((Date.now() - Date.parse(at)) / 86400000)
export const retestIn = (at: string) => RETEST_DAYS - daysSince(at)
export const retestLine = (at: string) => {
  const n = retestIn(at)
  return n > 0 ? `Retest in ${n} day${n === 1 ? '' : 's'}` : 'Retest due now'
}
