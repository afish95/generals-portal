import type { Limit, Measure, Side } from '@/lib/movement'
import { BODY, FAR, FaceHead, Flesh, Foot, FootBones, Forearm, Hand, HandBones, Head, Joint, LIT, LongBone, PairBone, Phone, PhoneEdge, Shin, Swing, Thigh, UpperArm, YELLOW, type P } from './Anatomy'

const Floor = ({ y }: { y: number }) => <rect x="8" y={y} width="284" height="5" rx="2.5" fill="#33508f" />
/** Where the limb started */
const Ghost = ({ a, b, r = 8 }: { a: P; b: P; r?: number }) => <path d={`M${a.join(' ')}L${b.join(' ')}`} stroke={LIT} strokeOpacity=".3" strokeWidth={r * 2} strokeLinecap="round" />
const tip = (o: P, len: number, deg: number): P => [o[0] + len * Math.cos((deg * Math.PI) / 180), o[1] + len * Math.sin((deg * Math.PI) / 180)]

/** Seated, facing you. `deg` swings his left shin: out is internal rotation, in is external. */
function Seated({ deg }: { deg: number }) {
  const knee: P = [176, 116]
  const foot = tip(knee, 56, 90 - deg)
  const start = tip(knee, 56, 90)
  return (
    <>
      <rect x="82" y="104" width="136" height="13" rx="5" fill="#33508f" />
      <Flesh c={BODY} p={[[[150, 40], 7], [[150, 52], 9]]} />
      <FaceHead x={150} y={24} />
      <Flesh c={BODY} p={[[[126, 58], 10], [[174, 58], 10], [[164, 92], 14], [[136, 92], 14], [[126, 58], 10]]} />
      <Flesh c={BODY} p={[[[150, 62], 16], [[150, 94], 18]]} />
      <UpperArm a={[123, 60]} b={[112, 84]} c={BODY} />
      <Forearm a={[112, 84]} b={[106, 100]} c={BODY} />
      <UpperArm a={[177, 60]} b={[188, 84]} c={BODY} />
      <Forearm a={[188, 84]} b={[194, 100]} c={BODY} />
      <Shin a={[124, 116]} b={[124, 170]} c={FAR} />
      <Flesh c={FAR} p={[[[124, 171], 6], [[122, 180], 6.5]]} />
      <Flesh c={BODY} p={[[[136, 98], 15], [[124, 114], 14]]} />
      <Ghost a={knee} b={start} />
      <Flesh c={BODY} p={[[[164, 98], 15], [knee, 14]]} />
      <Shin a={knee} b={foot} c={LIT} m={deg > 0 ? -1 : 1} />
      <Flesh c={LIT} p={[[foot, 6], [tip(knee, 67, 90 - deg), 6.5]]} />
      <PairBone a={knee} b={foot} thick={-1} />
      <Swing o={knee} r={84} from={90} to={90 - deg} />
      <Phone a={knee} b={foot} k={0.68} />
      <Joint x={knee[0]} y={knee[1]} />
    </>
  )
}
/** On his back, head to the left. `deg` is where the forearm points: -90 is straight up. */
function Arm9090({ deg }: { deg: number }) {
  const el: P = [112, 146]
  const wr = tip(el, 50, deg)
  return (
    <>
      <Floor y={166} />
      <Head x={56} y={146} a={-90} />
      <Flesh c={BODY} p={[[[70, 150], 8], [[104, 148], 17], [[150, 151], 14], [[176, 152], 14]]} />
      <Thigh a={[178, 152]} b={[222, 112]} c={BODY} />
      <Shin a={[222, 112]} b={[250, 154]} c={BODY} m={-1} />
      <Foot at={[250, 155]} heel={[247, 161]} to={[270, 163]} c={BODY} />
      <Ghost a={el} b={tip(el, 56, -90)} r={7} />
      <circle cx={el[0]} cy={el[1]} r="13" fill={LIT} />
      <Forearm a={el} b={wr} c={LIT} s={1.15} />
      <Hand a={el} b={wr} c={LIT} s={1.15} />
      <PairBone a={el} b={wr} />
      <HandBones a={el} b={wr} s={1.1} />
      <Swing o={el} r={78} from={-90} to={deg} />
      <PhoneEdge a={el} b={wr} k={0.66} off={10} />
      <Joint x={el[0]} y={el[1]} />
    </>
  )
}
function AnkleArt() {
  const [hip, knee, ank]: P[] = [[150, 92], [214, 108], [182, 156]]
  return (
    <>
      <Floor y={171} />
      <rect x="226" y="6" width="8" height="165" rx="3" fill="#33508f" />
      <Thigh a={[146, 94]} b={[122, 142]} c={FAR} />
      <Shin a={[122, 142]} b={[74, 152]} c={FAR} m={1} />
      <Foot at={[73, 152]} heel={[66, 150]} to={[78, 168]} c={FAR} />
      <UpperArm a={[166, 50]} b={[188, 74]} c={FAR} />
      <Forearm a={[188, 74]} b={[214, 60]} c={FAR} />
      <Hand a={[214, 74]} b={[218, 56]} c={FAR} s={0.8} />
      <Flesh c={BODY} p={[[[167, 34], 7], [[162, 52], 15], [[153, 76], 14], [hip, 15]]} />
      <Head x={173} y={20} a={6} />
      <Thigh a={hip} b={knee} c={BODY} />
      <Shin a={knee} b={ank} c={LIT} m={1} />
      <Foot at={ank} heel={[176, 165]} to={[206, 167]} c={LIT} />
      <PairBone a={knee} b={ank} thick={1} />
      <FootBones at={ank} heel={[176, 164]} to={[203, 167]} />
      <Joint x={ank[0]} y={ank[1]} />
      <path d="M210 184H226M210 179V189M226 179V189" stroke={YELLOW} strokeWidth="3.6" strokeLinecap="round" />
    </>
  )
}
function HipFlexArt() {
  const hip: P = [150, 148]
  const knee = tip(hip, 62, -118)
  const ank = tip(knee, 56, 24)
  return (
    <>
      <Floor y={166} />
      <Head x={38} y={146} a={-90} />
      <Thigh a={[152, 151]} b={[214, 154]} c={FAR} />
      <Shin a={[214, 154]} b={[268, 158]} c={FAR} m={1} />
      <Foot at={[270, 157]} heel={[275, 160]} to={[279, 138]} c={FAR} />
      <Flesh c={BODY} p={[[[52, 150], 8], [[82, 148], 17], [[126, 151], 14], [hip, 15]]} />
      <Ghost a={hip} b={[208, 148]} r={11} />
      <Shin a={knee} b={ank} c={BODY} m={1} />
      <Foot at={ank} heel={[ank[0] + 3, ank[1] + 7]} to={[ank[0] + 20, ank[1] - 8]} c={BODY} />
      <Thigh a={hip} b={knee} c={LIT} />
      <LongBone a={hip} b={knee} />
      <UpperArm a={[80, 142]} b={[92, 106]} c={BODY} />
      <Forearm a={[92, 106]} b={[122, 84]} c={BODY} />
      <Hand a={[92, 106]} b={[122, 84]} c={BODY} />
      <Swing o={hip} r={46} from={0} to={-88} />
      <PhoneEdge a={hip} b={knee} k={0.68} off={-15} />
      <Joint x={hip[0]} y={hip[1]} />
    </>
  )
}
function ArmsUpArt() {
  const sh: P = [128, 146]
  const el = tip(sh, 46, -160)
  const wr = tip(el, 42, -164)
  return (
    <>
      <Floor y={166} />
      <Head x={78} y={147} a={-90} />
      <Flesh c={BODY} p={[[[94, 151], 8], [[128, 148], 17], [[172, 151], 14], [[198, 152], 14]]} />
      <Thigh a={[200, 152]} b={[240, 112]} c={BODY} />
      <Shin a={[240, 112]} b={[262, 154]} c={BODY} m={-1} />
      <Foot at={[262, 155]} heel={[259, 161]} to={[282, 163]} c={BODY} />
      <Ghost a={sh} b={[180, 146]} />
      <Forearm a={el} b={wr} c={LIT} />
      <Hand a={el} b={wr} c={LIT} />
      <UpperArm a={sh} b={el} c={LIT} />
      <PairBone a={el} b={wr} s={0.9} />
      <LongBone a={sh} b={el} s={0.95} />
      <Swing o={sh} r={58} from={-8} to={-138} />
      <PhoneEdge a={sh} b={el} k={0.62} off={11} />
      <Joint x={sh[0]} y={sh[1]} />
    </>
  )
}
/** From above, facing down the page */
function TrunkArt() {
  return (
    <>
      <rect x="104" y="44" width="92" height="66" rx="12" fill="#33508f" />
      <Thigh a={[134, 92]} b={[130, 148]} c={FAR} s={1.05} />
      <Thigh a={[166, 92]} b={[170, 148]} c={FAR} s={1.05} />
      <Flesh c={FAR} p={[[[130, 150], 8], [[129, 166], 6]]} />
      <Flesh c={FAR} p={[[[170, 150], 8], [[171, 166], 6]]} />
      <path d="M86 80H214" stroke={LIT} strokeOpacity=".28" strokeWidth="26" strokeLinecap="round" />
      <g transform="rotate(40 150 80)">
        <Flesh c={LIT} p={[[[106, 80], 13], [[136, 80], 21], [[164, 80], 21], [[194, 80], 13]]} />
        <Flesh c={LIT} p={[[[102, 82], 10], [[108, 112], 7.5], [[136, 116], 6]]} />
        <Flesh c={LIT} p={[[[198, 82], 10], [[192, 112], 7.5], [[164, 116], 6]]} />
        <g fill="#f8fafc" stroke="#4b5d8a" strokeWidth="1" strokeLinejoin="round">
          <path d="M144 92Q124 100 104 84L103 79Q124 92 144 86Z" />
          <path d="M156 92Q176 100 196 84L197 79Q176 92 156 86Z" />
          <path d="M108 72Q122 62 140 63L128 76Q118 80 108 72Z" />
          <path d="M192 72Q178 62 160 63L172 76Q182 80 192 72Z" />
        </g>
        <rect x="133" y="108" width="34" height="9" rx="3" fill={YELLOW} stroke="#0b1c4d" strokeWidth="1.8" />
        <ellipse cx="150" cy="80" rx="14" ry="17" fill={BODY} stroke="#0b1c4d" strokeWidth="1.5" />
        <path d="M145.500 96L150 103L154.500 96Z" fill={BODY} stroke="#0b1c4d" strokeWidth="1.2" strokeLinejoin="round" />
      </g>
      <Swing o={[150, 80]} r={78} from={6} to={42} />
    </>
  )
}
/** Two parts: lie down to set the balls, then stride from one toward the other. The balls line up top to bottom. */
function StrideArt({ side }: { side: Side }) {
  const ball = (k: number, at: number, y: number) => (
    <g key={`${k}${y}`}>
      <circle cx={at} cy={y} r="11" fill="#fff" stroke="#dc2626" strokeWidth="3" />
      <text x={at} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="900" fill="#0b1c4d">
        {k}
      </text>
    </g>
  )
  const [hip, knee, ank]: P[] = [[146, 158], [198, 166], [238, 206]]
  return (
    <svg viewBox="0 0 300 250" className="mx-auto w-full max-w-[330px] max-h-[36dvh]" role="img" aria-label="Lying down sets the two balls at your feet and shoulder. Then you stride from one past the other.">
      <Head x={222} y={25} a={90} s={0.9} left />
      <Flesh c={BODY} p={[[[206, 26], 6], [[190, 25], 13], [[160, 27], 10.5], [[140, 27], 11], [[100, 28], 8], [[88, 28], 8.5], [[68, 30], 5]]} />
      <Foot at={[66, 29]} heel={[63, 33]} to={[60, 12]} c={BODY} s={0.9} />
      <UpperArm a={[188, 24]} b={[160, 22]} c={FAR} s={0.75} />
      <Forearm a={[160, 22]} b={[136, 25]} c={FAR} s={0.75} />
      {ball(1, 62, 54)}
      {ball(2, 196, 54)}
      <path d="M62 70V210M196 70V210" stroke="#fff" strokeOpacity=".45" strokeWidth="2.4" strokeDasharray="4 6" />
      <Floor y={214} />
      {/* the balls stay put: going right he starts at ball 2 and heads for ball 1 */}
      <g transform={side === 'L' ? undefined : 'translate(258 0) scale(-1 1)'}>
        <Thigh a={[120, 158]} b={[92, 182]} c={BODY} />
        <Shin a={[92, 182]} b={[66, 203]} c={BODY} m={1} />
        <Flesh c={BODY} p={[[[66, 204], 5.5], [[56, 210], 4]]} />
        <Flesh c={BODY} p={[[[133, 98], 6.5], [[133, 108], 8]]} />
        <FaceHead x={133} y={84} s={0.95} />
        <Flesh c={BODY} p={[[[112, 114], 9], [[154, 114], 9], [hip, 13], [[121, 158], 13], [[112, 114], 9]]} />
        <Flesh c={BODY} p={[[[133, 116], 15], [[133, 156], 16]]} />
        <UpperArm a={[110, 115]} b={[94, 140]} c={BODY} s={0.9} />
        <Forearm a={[94, 140]} b={[112, 156]} c={BODY} s={0.9} />
        <UpperArm a={[156, 115]} b={[172, 140]} c={BODY} s={0.9} />
        <Forearm a={[172, 140]} b={[154, 156]} c={BODY} s={0.9} />
        <Thigh a={hip} b={knee} c={LIT} />
        <Shin a={knee} b={ank} c={LIT} m={-1} />
        <Flesh c={LIT} p={[[ank, 5.5], [[250, 210], 4]]} />
        <LongBone a={hip} b={knee} />
        <PairBone a={knee} b={ank} thick={-1} />
        <Joint x={hip[0]} y={hip[1]} />
        <path d="M212 232H238M238 225V239" stroke={YELLOW} strokeWidth="4" strokeLinecap="round" />
      </g>
      {ball(1, 62, 232)}
      {ball(2, 196, 232)}
    </svg>
  )
}

/** One picture per test. Facing you, his left is on the right, like the body map. */
export function TestArt({ m, side }: { m: Measure; side: Side }) {
  if (m === 'stride') return <StrideArt side={side} />
  const art = {
    ankle: <AnkleArt />,
    hip_flex: <HipFlexArt />,
    hip_ir: <Seated deg={32} />,
    hip_er: <Seated deg={-34} />,
    trunk: <TrunkArt />,
    sh_flex: <ArmsUpArt />,
    sh_er: <Arm9090 deg={-160} />,
    sh_ir: <Arm9090 deg={-38} />,
  }[m]
  const flip = m === 'trunk' ? side === 'L' : side === 'R' && (m === 'hip_ir' || m === 'hip_er')
  // the word (x, y), then its line: from, to
  const tag = ({
    hip_flex: [50, 88, 66, 93, 109, 110],
    hip_ir: [250, 138, 228, 137, 206, 145],
    hip_er: [246, 146, 224, 145, 166, 148],
    trunk: [66, 146, 82, 136, 116, 113],
    sh_flex: [46, 92, 60, 97, 97, 122],
    sh_er: [40, 82, 52, 87, 80, 116],
    sh_ir: [208, 82, 196, 87, 152, 126],
  } as Partial<Record<Measure, number[]>>)[m]
  const fx = (x: number) => (flip ? 300 - x : x)
  return (
    <svg viewBox={{ hip_flex: '4 30 292 150', sh_flex: '4 34 292 150', sh_er: '4 34 292 150', sh_ir: '4 34 292 150', trunk: '30 22 240 152' }[m as string] ?? '20 0 260 206'} className="mx-auto w-full max-w-[330px] max-h-[29dvh]" aria-hidden="true">
      <g transform={flip ? 'translate(300 0) scale(-1 1)' : undefined}>{art}</g>
      {tag && (
        <g>
          <path d={`M${fx(tag[2])} ${tag[3]}L${fx(tag[4])} ${tag[5]}`} stroke={YELLOW} strokeWidth="1.8" strokeLinecap="round" />
          <text x={fx(tag[0])} y={tag[1]} textAnchor="middle" fontSize="11.5" fontWeight="900" fill={YELLOW} stroke="#0b1c4d" strokeWidth="3" paintOrder="stroke">
            PHONE
          </text>
        </g>
      )}
    </svg>
  )
}

const DOT = { good: '#10b981', watch: '#f59e0b', limit: '#ef4444', hurt: '#ef4444' }
const RANK = { good: 0, watch: 1, limit: 2, hurt: 3 }
/** Seen from the front, so his left is on the right */
export function BodyMap({ list }: { list: Limit[] }) {
  const at = (keys: string[], side?: Side) => {
    const l = list.filter((x) => keys.includes(x.key) && (!side || x.side === side)).sort((a, b) => RANK[b.level] - RANK[a.level])[0]
    const any = list.some((x) => keys.includes(x.key))
    return any ? DOT[l?.level ?? 'good'] : '#cbd5e1'
  }
  const dots: [number, number, string][] = [
    [62, 72, at(['sh_flex', 'sh_rot'], 'R')],
    [138, 72, at(['sh_flex', 'sh_rot'], 'L')],
    [100, 106, at(['trunk'])],
    [80, 148, at(['hip_flex', 'hip_ir', 'hip_er', 'hip_sides', 'stride'], 'R')],
    [120, 148, at(['hip_flex', 'hip_ir', 'hip_er', 'hip_sides', 'stride'], 'L')],
    [68, 276, at(['ankle'], 'R')],
    [132, 276, at(['ankle'], 'L')],
  ]
  return (
    <svg viewBox="15 5 170 290" className="w-[92px] shrink-0" aria-hidden="true">
      <circle cx="100" cy="30" r="20" fill="#c7d2e8" />
      <path d="M100 56V145M62 70H138M62 70 40 120 30 165M138 70 160 120 170 165M78 145H122M80 146 72 215 68 280M120 146 128 215 132 280" stroke="#c7d2e8" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {dots.map(([x, y, c]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="13" fill={c} stroke="#fff" strokeWidth="4" />
      ))}
    </svg>
  )
}
