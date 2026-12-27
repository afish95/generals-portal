import type { Limit, Measure, Side } from '@/lib/movement'
import { BODY, Bench, EDGE, FAR, FaceHead, Floor, Ghost, SLAB, Wall, tip, Flesh, Foot, FootBones, Forearm, Hand, HandBones, Head, Joint, LIT, LongBone, PairBone, Phone, PhoneEdge, Shin, Swing, Thigh, UpperArm, YELLOW, type P } from './Anatomy'
import { BridgeArt, HangArt, LeanArt, LegLiftArt, LegRaiseArt, LockedSet, LockedTurn, TouchArt } from './SpineArt'

/** Small print in a picture. Sits outside any flip, so it never reads backward. */
const Word = ({ x, y, t, c = '#c9d8ff', s = 9.5 }: { x: number; y: number; t: string; c?: string; s?: number }) => (
  <text x={x} y={y} textAnchor="middle" fontSize={s} fontWeight="900" letterSpacing=".4" fill={c} stroke="#0b1c4d" strokeWidth="2.6" paintOrder="stroke">
    {t}
  </text>
)
/** Seated, facing you. `deg` swings his left shin: out is internal rotation, in is external. */
function Seated({ deg }: { deg: number }) {
  const knee: P = [176, 116]
  const foot = tip(knee, 56, 90 - deg)
  const start = tip(knee, 56, 90)
  return (
    <>
      <Bench x={78} w={144} y={104} floor={192} />
      <Floor y={192} x={26} w={248} />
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
      <Swing o={knee} r={70} from={90} to={90 - deg} />
      <Phone a={knee} b={foot} k={0.5} />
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
      <ellipse cx={el[0]} cy="161" rx="13" ry="5.5" fill="#eef2ff" stroke="#8b9cc7" strokeWidth="1.4" />
      <circle cx={el[0]} cy={el[1]} r="13" fill={LIT} />
      <Forearm a={el} b={wr} c={LIT} s={1.15} />
      <Hand a={el} b={wr} c={LIT} s={1.15} />
      <PairBone a={el} b={wr} />
      <HandBones a={el} b={wr} s={1.1} />
      <Swing o={el} r={78} from={-90} to={deg} />
      <PhoneEdge a={el} b={wr} k={0.66} off={9.5} />
      <Joint x={el[0]} y={el[1]} />
    </>
  )
}
/** `set`: before he drives the knee */
function AnkleArt({ set = false }: { set?: boolean }) {
  const [hip, knee, ank]: P[] = [set ? [132, 98] : [150, 98], set ? [190, 106] : [213, 110], [182, 156]]
  const dx = hip[0] - 150
  return (
    <>
      <Floor y={171} x={20} w={260} />
      <Wall x={226} y={171} />
      <Thigh a={[hip[0] - 4, hip[1]]} b={[116, 158]} c={FAR} />
      <Shin a={[116, 160]} b={[66, 163]} c={FAR} m={-1} s={0.95} />
      <Foot at={[64, 163]} heel={[56, 158]} to={[58, 168]} c={FAR} s={0.8} />
      <UpperArm a={[166 + dx, 56]} b={[190 + dx * 0.5, 80]} c={FAR} />
      <Forearm a={[190 + dx * 0.5, 80]} b={[215, 66]} c={FAR} />
      <Hand a={[215, 80]} b={[218, 62]} c={FAR} s={0.8} />
      <Flesh c={BODY} p={[[[167 + dx, 40], 7], [[162 + dx, 58], 15], [[153 + dx, 82], 14], [hip, 15]]} />
      <Head x={173 + dx} y={26} a={6} />
      <Thigh a={hip} b={knee} c={BODY} />
      <Shin a={knee} b={ank} c={LIT} m={1} />
      <Foot at={ank} heel={[176, 165]} to={[206, 167]} c={LIT} />
      <PairBone a={knee} b={ank} thick={1} />
      <FootBones at={ank} heel={[176, 164]} to={[203, 167]} />
      <Joint x={ank[0]} y={ank[1]} />
      {!set && <path d="M210 197H226M210 191V203M226 191V203" stroke={YELLOW} strokeWidth="3.6" strokeLinecap="round" />}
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
      <UpperArm a={[84, 140]} b={[104, 108]} c={FAR} />
      <Forearm a={[104, 108]} b={[146, 100]} c={FAR} />
      <Thigh a={hip} b={knee} c={LIT} />
      <LongBone a={hip} b={knee} />
      <Flesh c={BODY} p={[[[150, 96], 6.5], [[153, 108], 6.5], [[147, 116], 4.5]]} />
      <Swing o={hip} r={62} from={0} to={-62} />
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
      <rect x="104" y="44" width="92" height="66" rx="8" fill={SLAB} stroke={EDGE} strokeWidth="2" />
      <Thigh a={[134, 92]} b={[130, 148]} c={FAR} s={1.05} />
      <Thigh a={[166, 92]} b={[170, 148]} c={FAR} s={1.05} />
      <Flesh c={FAR} p={[[[130, 150], 8], [[129, 166], 6]]} />
      <Flesh c={FAR} p={[[[170, 150], 8], [[171, 166], 6]]} />
      <circle cx="150" cy="146" r="13" fill="#fff" stroke="#8b9cc7" strokeWidth="2" />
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
        <rect x="134" y="113" width="32" height="5" fill="#f3f7ff" stroke={YELLOW} strokeWidth="1.4" />
        <rect x="132" y="108" width="36" height="5.5" rx="2" fill={YELLOW} stroke="#0b1c4d" strokeWidth="1.2" />
        <path d="M150 122V132M146 128.500L150 132.500L154 128.500" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="150" cy="80" rx="14" ry="17" fill={BODY} stroke="#0b1c4d" strokeWidth="1.5" />
        <path d="M145.500 96L150 103L154.500 96Z" fill={BODY} stroke="#0b1c4d" strokeWidth="1.2" strokeLinejoin="round" />
      </g>
      <Swing o={[150, 80]} r={78} from={6} to={42} />
    </>
  )
}
const BallMark = ({ k, x, y }: { k: number; x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r="11" fill="#fff" stroke="#dc2626" strokeWidth="3" />
    <text x={x} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="900" fill="#0b1c4d">
      {k}
    </text>
  </g>
)
/** Lying down sets the balls: heels to the top of the shoulder */
function StrideSet() {
  return (
    <>
      <Floor y={96} />
      <Head x={222} y={76} a={90} left />
      <Flesh c={BODY} p={[[[204, 80], 7], [[190, 79], 15], [[156, 82], 12], [[134, 82], 13], [[96, 85], 9], [[84, 85], 9.5], [[66, 88], 5.5]]} />
      <Foot at={[64, 87]} heel={[60, 91]} to={[57, 67]} c={BODY} />
      <UpperArm a={[188, 80]} b={[156, 84]} c={FAR} s={0.8} />
      <Forearm a={[156, 84]} b={[128, 88]} c={FAR} s={0.8} />
      <path d="M62 62V116M196 58V116" stroke="#fff" strokeOpacity=".5" strokeWidth="2.2" strokeDasharray="4 5" />
      <BallMark k={1} x={62} y={130} />
      <BallMark k={2} x={196} y={130} />
      <path d="M78 130H180" stroke={YELLOW} strokeWidth="2.4" strokeDasharray="1 6" strokeLinecap="round" />
    </>
  )
}
/** The balls stay put: going right he starts at ball 2 and heads for ball 1 */
function StrideArt({ side }: { side: Side }) {
  const [hip, knee, ank]: P[] = [[146, 98], [198, 106], [238, 146]]
  return (
    <>
      <Floor y={155} />
      <g transform={side === 'L' ? undefined : 'translate(258 0) scale(-1 1)'}>
        <Thigh a={[120, 98]} b={[92, 122]} c={BODY} />
        <Shin a={[92, 122]} b={[66, 143]} c={BODY} m={1} />
        <Flesh c={BODY} p={[[[66, 144], 5.5], [[56, 150], 4]]} />
        <Flesh c={BODY} p={[[[133, 38], 6.5], [[133, 48], 8]]} />
        <FaceHead x={133} y={24} s={0.95} />
        <Flesh c={BODY} p={[[[112, 54], 9], [[154, 54], 9], [hip, 13], [[121, 98], 13], [[112, 54], 9]]} />
        <Flesh c={BODY} p={[[[133, 56], 15], [[133, 96], 16]]} />
        <UpperArm a={[110, 55]} b={[92, 78]} c={BODY} s={0.9} />
        <Forearm a={[92, 78]} b={[113, 94]} c={BODY} s={0.9} />
        <UpperArm a={[156, 55]} b={[174, 78]} c={BODY} s={0.9} />
        <Forearm a={[174, 78]} b={[153, 92]} c={BODY} s={0.9} />
        <Thigh a={hip} b={knee} c={LIT} />
        <Shin a={knee} b={ank} c={LIT} m={-1} />
        <Flesh c={LIT} p={[[ank, 5.5], [[250, 150], 4]]} />
        <LongBone a={hip} b={knee} />
        <PairBone a={knee} b={ank} thick={-1} />
        <Joint x={hip[0]} y={hip[1]} />
        <path d="M212 188H241M241 181V195" stroke={YELLOW} strokeWidth="4" strokeLinecap="round" />
      </g>
      <BallMark k={1} x={62} y={188} />
      <BallMark k={2} x={196} y={188} />
    </>
  )
}

/** Set Up for the seated tests, from the side. `feet`: on the floor (trunk) or hanging (hips). */
function SeatedSide({ feet }: { feet: boolean }) {
  const y = feet ? 112 : 96
  const [hip, knee, ank]: P[] = [[112, y], [176, y], [176, y + 56]]
  return (
    <>
      <Floor y={184} x={20} w={260} />
      <Bench x={58} w={feet ? 100 : 108} y={y + 14} floor={184} />
      <Flesh c={BODY} p={[[[114, y - 68], 7], [[108, y - 50], 15], [[107, y - 24], 14], [hip, 15]]} />
      <Head x={119} y={y - 82} a={2} />
      {feet && <circle cx={knee[0] + 5} cy={knee[1] + 9} r="15" fill="#fff" stroke="#8b9cc7" strokeWidth="2" />}
      <Thigh a={hip} b={knee} c={BODY} />
      <Shin a={knee} b={ank} c={feet ? BODY : LIT} m={1} />
      <Foot at={ank} heel={[171, y + 64]} to={[201, y + 66]} c={feet ? BODY : LIT} />
      {feet ? (
        <>
          <PhoneEdge a={[127, y - 64]} b={[126, y - 28]} off={-0.5} />
          <UpperArm a={[104, y - 48]} b={[108, y - 18]} c={LIT} />
          <Forearm a={[108, y - 18]} b={[130, y - 38]} c={LIT} />
          <Hand a={[108, y - 18]} b={[130, y - 38]} c={LIT} s={0.8} />
        </>
      ) : (
        <>
          <PairBone a={knee} b={ank} thick={-1} />
          <PhoneEdge a={knee} b={ank} k={0.42} off={-14} />
          <UpperArm a={[104, y - 48]} b={[92, y - 16]} c={FAR} />
          <Forearm a={[92, y - 16]} b={[98, y + 8]} c={FAR} />
          <Joint x={knee[0]} y={knee[1]} />
        </>
      )}
    </>
  )
}
/** Set Up on his back, legs straight */
function LyingFlat() {
  return (
    <>
      <Floor y={166} />
      <Head x={38} y={146} a={-90} />
      <Thigh a={[150, 151]} b={[212, 153]} c={LIT} />
      <Shin a={[212, 153]} b={[266, 157]} c={BODY} m={1} />
      <Foot at={[268, 156]} heel={[273, 160]} to={[277, 137]} c={BODY} />
      <Flesh c={BODY} p={[[[52, 150], 8], [[82, 148], 17], [[126, 151], 14], [[150, 151], 15]]} />
      <LongBone a={[152, 150]} b={[212, 152]} />
      <UpperArm a={[82, 148]} b={[120, 153]} c={FAR} />
      <Forearm a={[120, 153]} b={[154, 159]} c={FAR} />
      <Hand a={[120, 153]} b={[154, 159]} c={FAR} />
      <PhoneEdge a={[152, 150]} b={[212, 152]} k={0.74} off={-15} />
      <Joint x={152} y={150} />
    </>
  )
}
/** Set Up on his back, knees bent, working arm at his side */
function ArmDown() {
  const [sh, el, wr]: P[] = [[128, 144], [172, 146], [212, 150]]
  return (
    <>
      <Floor y={166} />
      <Head x={78} y={147} a={-90} />
      <Flesh c={BODY} p={[[[94, 151], 8], [[128, 148], 17], [[172, 151], 14], [[198, 152], 14]]} />
      <Thigh a={[200, 152]} b={[240, 112]} c={BODY} />
      <Shin a={[240, 112]} b={[262, 154]} c={BODY} m={-1} />
      <Foot at={[262, 155]} heel={[259, 161]} to={[282, 163]} c={BODY} />
      <Forearm a={el} b={wr} c={LIT} />
      <Hand a={el} b={wr} c={LIT} />
      <UpperArm a={sh} b={el} c={LIT} />
      <PairBone a={el} b={wr} s={0.9} />
      <LongBone a={sh} b={el} s={0.95} />
      <PhoneEdge a={sh} b={el} k={0.66} off={-12} />
      <Joint x={sh[0]} y={sh[1]} />
    </>
  )
}
/** Set Up for 90/90, looking straight down at him on the floor. His left is on the right. */
function FromAbove() {
  return (
    <>
      <rect x="34" y="2" width="232" height="196" rx="8" fill={SLAB} stroke={EDGE} strokeWidth="2" />
      <Flesh c={FAR} p={[[[137, 132], 12], [[135, 160], 9]]} />
      <Flesh c={FAR} p={[[[163, 132], 12], [[165, 160], 9]]} />
      <Flesh c={FAR} p={[[[134, 176], 6], [[133, 188], 5]]} />
      <Flesh c={FAR} p={[[[166, 176], 6], [[167, 188], 5]]} />
      <Flesh c={BODY} p={[[[136, 122], 13], [[134, 150], 11]]} />
      <Flesh c={BODY} p={[[[164, 122], 13], [[166, 150], 11]]} />
      <Flesh c={BODY} p={[[[150, 44], 7], [[150, 56], 9]]} />
      <FaceHead x={150} y={27} />
      <Flesh c={BODY} p={[[[126, 66], 10], [[174, 66], 10], [[164, 112], 14], [[136, 112], 14], [[126, 66], 10]]} />
      <Flesh c={BODY} p={[[[150, 70], 16], [[150, 108], 18]]} />
      <UpperArm a={[122, 68]} b={[106, 104]} c={BODY} />
      <Forearm a={[106, 104]} b={[100, 138]} c={BODY} />
      <Hand a={[106, 104]} b={[100, 138]} c={BODY} />
      <path d="M96 66H256" stroke="#fff" strokeOpacity=".55" strokeWidth="2" strokeDasharray="4 5" />
      <rect x="196" y="48" width="15" height="36" rx="7" fill="#eef2ff" stroke="#8b9cc7" strokeWidth="1.6" />
      <UpperArm a={[178, 66]} b={[228, 66]} c={LIT} />
      <LongBone a={[180, 66]} b={[222, 66]} s={0.95} />
      {/* the forearm comes straight up at you, so it's just the fist */}
      <circle cx="229" cy="66" r="13" fill={LIT} stroke="#0b1c4d" strokeWidth="1.5" />
      <path d="M223 62h12M223 66.500h12M224 71h10" stroke="#4b5d8a" strokeWidth="1.6" strokeLinecap="round" />
      <Joint x={180} y={66} />
    </>
  )
}

type Tag = [t: string, x: number, y: number, line?: [number, number, number, number], sub?: string]
type Pic = { box: string; art: React.ReactNode; flip?: boolean; tags: Tag[] }
/** Two pictures per test, mostly from different angles: how he starts, then the move. Facing you, his left is on the right, like the body map. */
function picture(m: Measure, side: Side, set: boolean): Pic {
  const R = side === 'R'
  /** `face`: which way the screen points */
  const phone = (face: string, x: number, y: number, ...line: [number, number, number, number]): Tag => ['PHONE', x, y - 10, line, face]
  const floor = (x: number, y: number): Tag => ['FLOOR', x, y]
  switch (m) {
    case 'ankle':
      return { box: '20 0 260 206', art: <AnkleArt set={set} />, tags: [floor(140, 184), ['WALL', 258, 60], ...(set ? [] : ([['MEASURE', 176, 201]] as Tag[]))] }
    case 'hip_flex':
      return set
        ? { box: '4 70 292 114', art: <LyingFlat />, tags: [floor(150, 179), phone('SCREEN UP', 238, 104, 222, 107, 206, 124)] }
        : { box: '4 44 292 140', art: <HipFlexArt />, tags: [floor(150, 179), phone('SCREEN TO CHEST', 52, 84, 72, 88, 106, 108), ['HANDS PULL', 214, 84, [184, 86, 160, 98]]] }
    case 'slr':
      return set
        ? { box: '4 70 292 114', art: <LegRaiseArt />, tags: [floor(150, 179), phone('SCREEN UP', 234, 102, 232, 107, 226, 126)] }
        : { box: '4 12 292 172', art: <LegRaiseArt up />, tags: [floor(150, 179), phone('SCREEN TO YOU', 100, 76, 122, 78, 150, 80), ['HELPER LIFTS', 254, 34, [228, 38, 212, 46]], ['KNEE STRAIGHT', 92, 118, [130, 113, 160, 98]]] }
    case 'hip_ext':
      return set
        ? { box: '10 6 280 208', art: <HangArt />, tags: [floor(230, 209), ['BENCH', 100, 142], ['LOW BACK FLAT', 128, 158], phone('SCREEN OUT', 90, 34, 108, 36, 132, 52)] }
        : { box: '10 6 280 208', art: <HangArt down />, tags: [floor(60, 209), ['BENCH', 100, 142], ['LOW BACK FLAT', 128, 158], phone('SCREEN UP', 260, 74, 244, 74, 224, 86), ['LEVEL', 268, 97], ['HUG THIS KNEE', 70, 30, [104, 32, 130, 46]]] }
    case 'hip_ir':
    case 'hip_er':
      return set
        ? { box: '20 -8 260 210', art: <SeatedSide feet={false} />, tags: [floor(222, 197), ['BENCH', 88, 120], phone('SCREEN OUT', 246, 92, 228, 96, 200, 108)] }
        : { box: '14 4 280 206', art: <Seated deg={m === 'hip_ir' ? 32 : -34} />, flip: R, tags: [floor(56, 205), ['BENCH', 98, 114], m === 'hip_ir' ? phone('SCREEN OUT', 256, 134, 230, 128, 208, 138) : phone('SCREEN OUT', 240, 134, 212, 128, 178, 134), m === 'hip_ir' ? ['HELPER GUIDES', 246, 176, [220, 170, 210, 164]] : ['HELPER GUIDES', 232, 164, [194, 163, 158, 167]]] }
    case 'stride':
      return set
        ? { box: '4 44 292 104', art: <StrideSet />, tags: [floor(130, 109), ['HEELS', 40, 60], ['TOP OF SHOULDER', 176, 54]] }
        : { box: '4 0 292 204', art: <StrideArt side={side} />, tags: [floor(130, 168)] }
    case 'trunk':
      return set
        ? { box: '20 0 260 202', art: <SeatedSide feet />, tags: [floor(222, 197), ['BENCH', 84, 136], phone('SCREEN OUT', 206, 46, 178, 44, 137, 52), ['BALL', 232, 104, [218, 104, 200, 112]]] }
        : { box: '30 10 240 168', art: <TrunkArt />, flip: !R, tags: [['FROM ABOVE', 66, 24], phone('SCREEN OUT', 66, 150, 82, 131, 112, 112), ['BALL', 232, 160, [218, 157, 166, 148]]] }
    case 'tspine':
      return set
        ? { box: '40 44 262 140', art: <LockedSet />, tags: [floor(150, 179), phone('SCREEN UP', 180, 68, 164, 74, 147, 87), ['HIPS ON HEELS', 246, 98]] }
        : { box: '30 12 240 186', art: <LockedTurn />, flip: R, tags: [['HEAD-ON VIEW', 74, 24], floor(228, 194), phone('ON UPPER BACK', 74, 66, 92, 72, 124, 100), ['ELBOW TO SKY', 226, 40], ['FOREARM DOWN', 76, 146]] }
    case 'back2':
    case 'back':
      return { box: '40 -8 220 226', art: <LeanArt lean={set ? 0 : 24} leg={m === 'back'} />, flip: m === 'back' && !R, tags: [floor(100, 213), ...(m === 'back' ? ([['WALL', 243, 60]] as Tag[]) : [])] }
    case 'tx_hi':
    case 'tx_lo': {
      const top = m === 'tx_hi'
      return { box: '40 -8 220 226', art: <LeanArt lean={set ? 0 : 24} spot={top ? 'top' : 'low'} />, tags: [floor(100, 213), set ? phone(top ? 'BASE OF NECK' : 'LOWEST RIBS', 82, top ? 20 : 98, 100, top ? 26 : 90, 128, top ? 36 : 80) : phone(top ? 'BASE OF NECK' : 'LOWEST RIBS', top ? 74 : 82, top ? 98 : 128, 84, top ? 84 : 114, top ? 98 : 118, top ? 60 : 92)] }
    }
    case 'ckc':
      return { box: '14 52 272 154', art: <TouchArt reach={!set} />, tags: set ? [['36 INCHES', 150, 200], ['TAPE', 78, 178], ['TAPE', 222, 178]] : [['TOUCH THE OTHER TAPE', 150, 198]] }
    case 'bridge':
      return { box: '4 60 292 124', art: <BridgeArt up={!set} />, flip: !R, tags: [floor(150, 179), ...(set ? [] : ([['ONE STRAIGHT LINE', 206, 88]] as Tag[]))] }
    case 'core':
      return { box: '30 -10 240 230', art: <LegLiftArt up={!set} />, flip: !R, tags: [floor(90, 213), phone('SCREEN OUT', 74, 66, 96, 70, 124, 98), set ? ['SNUG BELT', 222, 84, [204, 88, 172, 99]] : ['4 INCHES', 234, 176]] }
    case 'toe':
    case 'squat':
      return { box: '0 0 300 10', art: null, tags: [] }
    case 'sh_flex':
      return set
        ? { box: '4 70 292 114', art: <ArmDown />, tags: [floor(150, 179), phone('SCREEN UP', 116, 104, 132, 107, 146, 124)] }
        : { box: '4 60 292 124', art: <ArmsUpArt />, tags: [floor(150, 179), phone('SCREEN UP', 40, 94, 56, 98, 93, 119)] }
    case 'sh_er':
    case 'sh_ir':
      return set
        ? { box: '28 -4 244 208', art: <FromAbove />, flip: R, tags: [['FROM ABOVE', 74, 18], floor(236, 188), ['ELBOW LEVEL', 222, 22], ['WITH SHOULDER', 220, 33, [228, 37, 228, 50]], ['ROLLED TOWEL', 222, 104, [204, 95, 204, 86]]] }
        : { box: '4 52 292 132', art: <Arm9090 deg={m === 'sh_er' ? -160 : -38} />, tags: [floor(150, 179), m === 'sh_er' ? phone('SCREEN UP', 40, 82, 52, 86, 74, 114) : phone('SCREEN TO FEET', 222, 82, 204, 86, 152, 122)] }
  }
}
export function TestArt({ m, side, set = false }: { m: Measure; side: Side; set?: boolean }) {
  const p = picture(m, side, set)
  const fx = (x: number) => (p.flip ? 300 - x : x)
  const wide = Number(p.box.split(' ')[3]) < 150
  return (
    <svg viewBox={p.box} className={`mx-auto w-full max-w-[340px] ${wide ? 'max-h-[24dvh]' : 'max-h-[31dvh]'} my-1.5`} role="img" aria-label={set ? 'Starting position' : 'The movement'}>
      <g transform={p.flip ? 'translate(300 0) scale(-1 1)' : undefined}>{p.art}</g>
      {p.tags.map(([t, x, y, l, sub]) => (
        <g key={t}>
          {l && <path d={`M${fx(l[0])} ${l[1]}L${fx(l[2])} ${l[3]}`} stroke={t === 'PHONE' ? YELLOW : '#fff'} strokeWidth="1.7" strokeLinecap="round" />}
          <Word x={fx(x)} y={y} t={t} c={t === 'PHONE' || t === 'MEASURE' ? YELLOW : t === 'FLOOR' || t === 'BENCH' || t === 'WALL' ? '#c9d8ff' : '#fff'} s={t === 'PHONE' ? 11.5 : 9.5} />
          {sub && <Word x={fx(x)} y={y + 10.5} t={sub} s={8.6} />}
        </g>
      ))}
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
    [100, 106, at(['trunk', 'tspine', 'back', 'tx', 'core'])],
    [80, 148, at(['hip_flex', 'slr', 'hip_ext', 'hip_ir', 'hip_er', 'hip_sides', 'stride'], 'R')],
    [120, 148, at(['hip_flex', 'slr', 'hip_ext', 'hip_ir', 'hip_er', 'hip_sides', 'stride'], 'L')],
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
