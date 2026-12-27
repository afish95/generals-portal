import type { Limit, LimitKey, Side } from './movement'

/**
 * What a limitation may do to him, and what we want back once it's cleaned up.
 * Read by which side it's on: a right-handed pitcher's left hip is his front hip.
 * Where each line comes from: project doc claude/movement-why-it-matters.md. "May": a screen points, it doesn't prove.
 */
export type Bats = 'R' | 'L' | 'S'
export type Why = { role: string; see: string; want: string }
type Line = [see: string, want: string]
type Row = { front: Line; back: Line }
const same = (l: Line): Row => ({ front: l, back: l })

/** Legs: the front or back leg. Trunk turns: toward the throwing or back side, or away from it (`front`). */
const MOUND: Partial<Record<LimitKey, Row>> = {
  hip_ir: {
    front: ['Your front knee may soften and your hips may stop turning early. Pitches can miss up, and your arm may work harder.', 'Turn all the way over a firm front leg.'],
    back: ['You may slide sideways at leg lift instead of loading, then land across your body.', 'Load your back hip and stride straight to the target.'],
  },
  hip_er: {
    front: ['Your front hip may not open in time, so you land closed or cut your stride short.', 'Land in line with the target, hips opening on time.'],
    back: ['Your hips may turn late, which leaves your front leg soft at landing.', 'Hold your back hip longer, then turn it on time.'],
  },
  hip_sides: same(['One hip turns less than the other, so your stride direction and hip turn may drift.', 'Same stride line, same hip turn, every pitch.']),
  hip_flex: {
    front: ['You may have trouble bracing and finishing over your front leg.', 'Land firm and finish out over your front leg.'],
    back: ['You may bend your back knee instead of sitting into your back hip.', 'Sit into your back hip as you stride.'],
  },
  slr: {
    front: ['Your stride may come up short, and you may stand up instead of finishing over your front leg.', 'Longer stride, chest finishing out over your front leg.'],
    back: ['You may bend your back knee instead of sitting into your back hip.', 'Sit into your back hip as you stride.'],
  },
  hip_ext: {
    front: ['You may have trouble finishing tall on your front leg.', 'Finish on a firm, tall front leg.'],
    back: ['Your back leg may leave the rubber early, with a shorter stride and less hip turn.', 'Drive longer off your back leg, then let your hips turn through.'],
  },
  stride: {
    front: ['Your stride may be short, which leaves less time to build speed down the mound.', 'A longer stride you can still land on balance.'],
    back: ['This isn’t the way you stride on the mound, so it matters less here.', 'Keep both sides close to even.'],
  },
  ankle: {
    front: ['Your front knee may keep drifting after you land.', 'Land, stick it and firm up.'],
    back: ['You may lose some push off your back leg.', 'Stay on your back foot longer and push through it.'],
  },
  trunk: {
    back: ['Your shoulders may open with your hips, and your arm may drag behind.', 'Hips turn first while your chest stays closed.'],
    front: ['Your chest may stop short, so your arm has to finish the throw.', 'Chest turns all the way through to the target.'],
  },
  sh_flex: same(['Getting your arm up may arch your low back or change your arm path.', 'Your arm gets up on time without your back helping.']),
  sh_rot: same(['Layback may be short, or your arm may have a harder time slowing down.', 'Easy layback, and an arm that slows down safely.']),
  core: same(['Your hips may tip when your front foot comes up, so each pitch starts from a different spot.', 'Steady hips at leg lift and the same delivery every pitch.']),
}
const BOX: typeof MOUND = {
  hip_ir: {
    front: ['Your weight may hang back, and your hips may not finish turning.', 'Get to your front side and turn all the way through.'],
    back: ['You may slide back instead of coiling into your back hip.', 'Coil into your back hip and stay centered.'],
  },
  hip_er: {
    front: ['Your front hip may open late as you stride.', 'Land with your hips ready to turn.'],
    back: ['Your back hip may lose its load before you swing.', 'Hold your load until it’s time to turn.'],
  },
  hip_sides: same(['Your hip turn may change from swing to swing.', 'The same hip turn every swing.']),
  hip_flex: same(['You may stand up out of your posture as you swing.', 'Keep your hinge through contact.']),
  slr: same(['You may stand up out of your posture as you swing.', 'Keep your hinge through contact.']),
  hip_ext: {
    front: ['You may have trouble finishing against a firm front side.', 'Swing against a firm front side.'],
    back: ['Your back hip may not drive through, so your low back takes over.', 'Back hip drives through the ball.'],
  },
  stride: {
    front: ['Your stride and direction may be cut short.', 'Stride on line and land on balance.'],
    back: ['This isn’t the way you stride in the box, so it matters less here.', 'Keep both sides close to even.'],
  },
  ankle: {
    front: ['Your weight may hang back or drift forward.', 'Land balanced and turn against your front leg.'],
    back: ['You may lose your base as you turn.', 'Keep your back foot working as you turn.'],
  },
  trunk: {
    back: ['Your hands may start with your hips, so the bat gets less stretch and speed.', 'Hips go while your hands stay back.'],
    front: ['Your chest may stop short, so your hands have to finish the swing.', 'Turn all the way through the ball.'],
  },
  sh_flex: same(['Less likely to limit your swing.', '']),
  sh_rot: same(['Less likely to limit your swing.', '']),
  core: same(['You may lose your posture or your base as you swing.', 'Stay balanced from load to finish.']),
}
const LEGS: LimitKey[] = ['ankle', 'hip_flex', 'hip_ir', 'hip_er', 'hip_ext', 'slr']
const TURNS: LimitKey[] = ['trunk', 'tspine']
const w = (s: Side) => (s === 'L' ? 'left' : 'right')
const flip = (s: Side): Side => (s === 'L' ? 'R' : 'L')

/** `hand`: the arm he throws with, or the side he bats from. Either way the other leg is the front one. */
function read(table: typeof MOUND, l: Limit, hand: Side, place: 'mound' | 'box'): Why | null {
  const key = l.key === 'tspine' ? 'trunk' : l.key
  const row = table[key]
  if (!row) return null
  // turning toward his throwing or back side is the one that makes separation; everything else goes by the front leg
  const front = l.side !== hand
  const [see, want] = front ? row.front : row.back
  const bit = LEGS.includes(l.key) ? (l.key === 'ankle' || l.key === 'slr' ? 'leg' : 'hip') : ''
  const role = !l.side
    ? ''
    : bit
      ? `Your ${w(l.side)} ${bit} is your ${front ? 'front' : 'back'} ${bit}`
      : l.key === 'stride' && front
        ? `You stride ${w(l.side)} ${place === 'mound' ? 'on the mound' : 'in the box'}`
        : TURNS.includes(l.key)
          ? front
            ? 'Turning through to finish'
            : place === 'mound'
              ? 'Turning toward your throwing side'
              : 'Turning toward your back side'
          : ''
  return { role, see, want }
}
export const onMound = (l: Limit, throws: Side) => read(MOUND, l, throws, 'mound')
/** A switch hitter gets both, unless they say the same thing */
export function inBox(l: Limit, bats: Bats): (Why & { from?: string })[] {
  if (bats !== 'S') return [read(BOX, l, bats, 'box')].filter((x): x is Why => !!x)
  const both = (['R', 'L'] as Side[]).map((s) => ({ from: `Batting ${w(s)}`, y: read(BOX, l, s, 'box') })).filter((x) => x.y)
  return both.length === 2 && both[0].y!.see === both[1].y!.see ? [{ ...both[0].y!, role: '' }] : both.map((x) => ({ ...x.y!, from: x.from }))
}
