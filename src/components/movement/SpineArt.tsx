import { BODY, Bench, FAR, FaceHead, Flesh, Floor, Foot, Forearm, Ghost, Hand, Head, Joint, LIT, LongBone, PairBone, PhoneEdge, Shin, Swing, Thigh, UpperArm, Wall, YELLOW, tip, type P } from './Anatomy'

const BONE = { fill: '#f8fafc', stroke: '#4b5d8a', strokeWidth: 1, strokeLinejoin: 'round' as const }
/** The spine as a row of blocks along a bend */
const Spine = ({ p, hot }: { p: P[]; /** how many from the top are the upper back */ hot?: number }) => (
  <g {...BONE}>
    {p.slice(1).map((b, i) => {
      const a = p[i]
      const g = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
      return <rect key={i} x="-3.4" y="-3.6" width="6.8" height="7.2" rx="1.6" fill={hot != null && i < hot ? YELLOW : '#f8fafc'} transform={`translate(${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}) rotate(${g})`} />
    })}
  </g>
)
const along = (a: P, c: P, b: P, n: number): P[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]] })

/** Set Up for the lumbar-locked turn, from the side: hips on heels, one forearm down, one hand behind his head */
export function LockedSet() {
  return (
    <>
      <Floor y={166} />
      <Shin a={[196, 152]} b={[252, 157]} c={FAR} m={-1} />
      <Foot at={[252, 156]} heel={[256, 150]} to={[272, 162]} c={FAR} s={0.85} />
      <Thigh a={[236, 128]} b={[190, 150]} c={BODY} />
      <Flesh c={LIT} p={[[[120, 118], 14], [[160, 112], 17], [[206, 116], 15], [[236, 128], 17]]} />
      <Spine p={along([114, 108], [170, 90], [240, 116], 13)} hot={7} />
      <Head x={88} y={128} a={52} left />
      <UpperArm a={[122, 122]} b={[118, 154]} c={BODY} />
      <Forearm a={[118, 156]} b={[80, 159]} c={BODY} />
      <Hand a={[118, 156]} b={[80, 159]} c={BODY} />
      <UpperArm a={[124, 116]} b={[112, 88]} c={LIT} s={0.9} />
      <Forearm a={[112, 88]} b={[90, 110]} c={LIT} s={0.9} />
      <PhoneEdge a={[122, 104]} b={[158, 98]} k={0.5} off={-9} />
    </>
  )
}
/** The turn, looking at the top of his head: one forearm stays down, the other elbow opens to the sky. */
export function LockedTurn() {
  const c: P = [150, 122]
  const turn = -48
  const at = (x: number, y: number): P => { const g = (turn * Math.PI) / 180; return [c[0] + x * Math.cos(g) - y * Math.sin(g), c[1] + x * Math.sin(g) + y * Math.cos(g)] }
  const [s1, s2] = [at(-40, 0), at(40, 0)]
  return (
    <>
      <Floor y={180} x={30} w={240} />
      <Flesh c={FAR} p={[[[122, 158], 20], [[178, 158], 20]]} />
      <Ghost a={[110, 122]} b={[190, 122]} r={13} />
      <UpperArm a={s1} b={[104, 170]} c={BODY} />
      <Flesh c={BODY} p={[[[104, 170], 8], [[92, 173], 7]]} />
      <Flesh c={LIT} p={[[s1, 12], [at(-14, 0), 19], [at(14, 0), 19], [s2, 12]]} />
      <UpperArm a={s2} b={at(72, 4)} c={LIT} />
      <Forearm a={at(72, 4)} b={at(18, 13)} c={LIT} s={0.9} />
      <FaceHead x={at(0, 14)[0]} y={at(0, 14)[1]} s={0.92} />
      <PhoneEdge a={at(-16, 0)} b={at(16, 0)} k={0.5} off={-22} />
      <Swing o={c} r={94} from={-4} to={-46} />
    </>
  )
}

/** Standing, seen from his right side. `lean` back in degrees; `leg`: on one foot; `spot`: where the phone sits. */
export function LeanArt({ lean = 0, leg = false, spot }: { lean?: number; leg?: boolean; spot?: 'top' | 'low' }) {
  const hip: P = [150, 112]
  const g = -90 - lean
  const low = tip(hip, 34, g + lean * 0.35)
  const top = tip(low, 40, g - lean * 0.35)
  const head = tip(top, 22, g - lean * 0.3)
  const mid = tip(hip, 38, g + lean * 0.9 - 4)
  const back = (p: P, d: number): P => [p[0] - d, p[1]]
  const knee: P = [152, 152]
  const el: P = [low[0] - 20, low[1] + 2]
  return (
    <>
      <Floor y={200} x={40} w={220} />
      {leg && <Wall x={226} y={200} />}
      {leg ? (
        <>
          <Thigh a={[150, 114]} b={[166, 150]} c={FAR} />
          <Shin a={[166, 150]} b={[134, 172]} c={FAR} m={-1} />
          <Foot at={[132, 173]} heel={[127, 170]} to={[122, 190]} c={FAR} s={0.9} />
        </>
      ) : null}
      {lean > 0 && <path d={`M${hip.join(' ')}L150 30`} stroke={LIT} strokeOpacity=".35" strokeWidth="20" strokeLinecap="round" />}
      <Thigh a={hip} b={knee} c={BODY} />
      <Shin a={knee} b={[150, 188]} c={BODY} m={-1} />
      <Foot at={[150, 189]} heel={[145, 195]} to={[173, 197]} c={BODY} />
      <Flesh c={spot ? LIT : BODY} p={[[top, 15], [low, 14], [hip, 16]]} />
      <Flesh c={spot ? LIT : BODY} p={[[top, 9], [tip(top, 15, g - lean * 0.3), 7]]} />
      <Head x={head[0] + 5} y={head[1] - 5} a={-lean * 1.2} />
      <Spine p={along(back(tip(top, 10, g), 7), back(mid, lean ? 3 : 7), back(hip, 8), 12)} hot={spot ? 7 : undefined} />
      <UpperArm a={[top[0] + 3, top[1] + 4]} b={el} c={FAR} s={0.85} />
      <Forearm a={el} b={[hip[0] + 4, hip[1] - 12]} c={FAR} s={0.85} />
      {spot === 'top' && <PhoneEdge a={back(tip(top, 10, g), 0)} b={back(top, 0)} k={0.4} off={16} />}
      {spot === 'low' && <PhoneEdge a={back(tip(low, 10, g), 0)} b={back(low, 0)} k={0.4} off={16} />}
      {lean > 0 && <Swing o={hip} r={104} from={-88} to={-90 - lean * 1.25} />}
      {!spot && lean > 0 && <Joint x={hip[0] - 7} y={hip[1] - 14} />}
    </>
  )
}

/** Hands on the tape, from the front. `reach`: the right hand crosses to the far strip. */
export function TouchArt({ reach = false }: { reach?: boolean }) {
  return (
    <>
      <Floor y={164} x={14} w={272} />
      <Flesh c={FAR} p={[[[134, 116], 9], [[126, 152], 6]]} />
      <Flesh c={FAR} p={[[[166, 116], 9], [[174, 152], 6]]} />
      <Flesh c={BODY} p={[[[112, 88], 13], [[150, 90], 21], [[188, 88], 13]]} />
      <g {...BONE}>
        <path d="M118 78L140 82L132 100Z" />
        <path d="M182 78L160 82L168 100Z" />
      </g>
      {reach && <path d="M108 90L86 156" stroke={LIT} strokeOpacity=".28" strokeWidth="15" strokeLinecap="round" />}
      <UpperArm a={[192, 90]} b={[204, 124]} c={LIT} />
      <Forearm a={[204, 124]} b={[214, 154]} c={LIT} />
      <LongBone a={[192, 90]} b={[204, 122]} s={0.9} />
      <PairBone a={[204, 125]} b={[213, 152]} s={0.9} />
      <Flesh c={LIT} p={[[[214, 156], 5], [[222, 160], 4]]} />
      <UpperArm a={[108, 90]} b={reach ? [146, 124] : [96, 124]} c={LIT} />
      <Forearm a={reach ? [146, 124] : [96, 124]} b={reach ? [192, 152] : [86, 154]} c={LIT} />
      <LongBone a={[108, 90]} b={reach ? [144, 122] : [96, 122]} s={0.9} />
      <PairBone a={reach ? [147, 125] : [96, 125]} b={reach ? [190, 151] : [87, 152]} s={0.9} />
      <Flesh c={LIT} p={reach ? [[[193, 153], 5], [[201, 158], 4]] : [[[86, 156], 5], [[78, 160], 4]]} />
      <FaceHead x={150} y={80} s={0.95} />
      <rect x="66" y="161" width="24" height="6" rx="1.5" fill={YELLOW} />
      <rect x="210" y="161" width="24" height="6" rx="1.5" fill={YELLOW} />
      {reach ? <path d="M92 146Q132 176 188 164M179 158.500L188 164L179 170" fill="none" stroke={YELLOW} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M82 188H218M82 182V194M218 182V194" stroke={YELLOW} strokeWidth="3" strokeLinecap="round" />}
    </>
  )
}

/** Side bridge on his right side, facing you: head to the left */
export function BridgeArt({ up = false }: { up?: boolean }) {
  const [sh, hip, ank]: P[] = up ? [[92, 108], [162, 126], [246, 152]] : [[92, 112], [162, 148], [246, 156]]
  return (
    <>
      <Floor y={166} />
      <Flesh c={FAR} p={[[hip, 15], [[204, (hip[1] + ank[1]) / 2 + 2], 10], [[250, 158], 6]]} />
      <Foot at={[248, 157]} heel={[250, 161]} to={[266, 160]} c={FAR} s={0.8} />
      <Flesh c={up ? LIT : BODY} p={[[[sh[0], sh[1] - 4], 13], [[sh[0] + 34, (sh[1] + hip[1]) / 2 - 2], 16], [hip, 17]]} />
      <Flesh c={BODY} p={[[hip, 16], [[202, (hip[1] + ank[1]) / 2 - 3], 10.5], [ank, 6]]} />
      <Foot at={ank} heel={[ank[0] + 4, ank[1] + 6]} to={[ank[0] + 8, ank[1] - 12]} c={BODY} s={0.9} />
      <FaceHead x={sh[0] - 26} y={sh[1] - 18} s={0.98} />
      <UpperArm a={[sh[0] - 2, sh[1] + 4]} b={[92, 150]} c={LIT} />
      <Flesh c={LIT} p={[[[92, 156], 8], [[74, 159], 6.5], [[64, 160], 4.5]]} />
      <LongBone a={[sh[0] - 2, sh[1] + 4]} b={[92, 150]} s={0.95} />
      <UpperArm a={[sh[0] + 14, sh[1] - 10]} b={[sh[0] + 34, sh[1] + 8]} c={FAR} s={0.8} />
      <Forearm a={[sh[0] + 34, sh[1] + 8]} b={[sh[0] + 2, sh[1] + 2]} c={FAR} s={0.8} />
      {up && <path d={`M${sh[0] + 6} ${sh[1] - 32}L248 128`} stroke={YELLOW} strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round" />}
      <Joint x={hip[0]} y={hip[1]} />
    </>
  )
}

/** The coach's view from behind, so left is on the left. */
const Blade = ({ x, y, r, flip }: { x: number; y: number; r: number; flip?: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1) rotate(${r})`} {...BONE}>
    <path d="M10 -16L-14 -12L-20 -6L-13 -3L6 20Q12 6 10 -16Z" />
    <path d="M9 -8L-17 -10" stroke="#4b5d8a" strokeWidth="2.4" fill="none" />
  </g>
)
const Back = () => (
  <>
    <Flesh c={BODY} p={[[[150, 46], 8], [[150, 60], 10]]} />
    <path d="M137.500 24C137.500 12 143 8 150 8S162.500 12 162.500 24C162.500 36 157 43 150 43S137.500 36 137.500 24Z" fill={BODY} />
    <Flesh c={BODY} p={[[[116, 72], 12], [[184, 72], 12], [[170, 140], 14], [[130, 140], 14], [[116, 72], 12]]} />
    <Flesh c={BODY} p={[[[150, 74], 20], [[150, 140], 20]]} />
    <Spine p={along([150, 52], [150, 96], [150, 146], 11)} />
  </>
)
export function GoalPostArt() {
  return (
    <svg viewBox="30 0 240 160" className="w-full max-h-40" role="img" aria-label="From behind: arms up like goalposts, elbows pulled back">
      <Back />
      {[false, true].map((f) => (
        <g key={String(f)} transform={f ? 'translate(300 0) scale(-1 1)' : undefined}>
          <UpperArm a={[114, 72]} b={[70, 74]} c={LIT} />
          <Forearm a={[70, 74]} b={[68, 32]} c={LIT} />
          <Hand a={[70, 74]} b={[68, 32]} c={LIT} />
          <LongBone a={[112, 72]} b={[74, 74]} s={0.95} />
          <PairBone a={[70, 70]} b={[68, 34]} s={0.95} />
          <path d="M56 96Q78 112 102 104M94 98L102 104L93.500 110" fill="none" stroke={YELLOW} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
      <Blade x={128} y={88} r={8} />
      <Blade x={172} y={88} r={8} flip />
    </svg>
  )
}
export function ArmRaiseArt() {
  return (
    <svg viewBox="30 -26 240 186" className="w-full max-h-40" role="img" aria-label="From behind: arms raised overhead with light weights, then lowered slowly">
      {[false, true].map((f) => (
        <g key={String(f)} transform={f ? 'translate(300 0) scale(-1 1)' : undefined}>
          <UpperArm a={[114, 70]} b={[90, 34]} c={LIT} />
          <Forearm a={[90, 34]} b={[78, -2]} c={LIT} />
          <LongBone a={[113, 68]} b={[92, 37]} s={0.95} />
          <PairBone a={[90, 31]} b={[79, 1]} s={0.95} />
          <path d="M66 -8H88" stroke="#e2e8f0" strokeWidth="5" />
          <path d="M65 -15V-1M89 -15V-1" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" />
          <path d="M62 24Q44 62 60 100M52 93L60 100L65 90" fill="none" stroke={YELLOW} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
      <Back />
      <Blade x={126} y={86} r={34} />
      <Blade x={174} y={86} r={34} flip />
    </svg>
  )
}

/** On his back: `up` lifts the leg straight with a helper's hand at the heel */
export function LegRaiseArt({ up = false }: { up?: boolean }) {
  const hip: P = [150, 148]
  const g = up ? -72 : 3
  const [knee, ank] = [tip(hip, 58, g), tip(hip, 110, g)]
  const at = (d: number, off: number): P => { const r = (g * Math.PI) / 180; const p = tip(hip, d, g); return [p[0] - Math.sin(r) * off, p[1] + Math.cos(r) * off] }
  return (
    <>
      <Floor y={166} />
      <Head x={38} y={146} a={-90} />
      <Thigh a={[152, 151]} b={[212, 154]} c={FAR} />
      <Shin a={[212, 154]} b={[266, 158]} c={FAR} m={1} />
      <Foot at={[268, 157]} heel={[273, 160]} to={[277, 138]} c={FAR} />
      <Flesh c={BODY} p={[[[52, 150], 8], [[82, 148], 17], [[126, 151], 14], [hip, 15]]} />
      {up && <Ghost a={hip} b={[252, 153]} r={9} />}
      <Thigh a={hip} b={knee} c={LIT} />
      <Shin a={knee} b={ank} c={LIT} m={1} />
      <Foot at={ank} heel={at(116, 4)} to={at(118, -20)} c={LIT} />
      <LongBone a={hip} b={knee} />
      <PairBone a={knee} b={ank} />
      {!up && (
        <>
          <UpperArm a={[82, 148]} b={[120, 153]} c={FAR} />
          <Forearm a={[120, 153]} b={[154, 159]} c={FAR} />
        </>
      )}
      {up && <Flesh c={BODY} p={[[at(112, 34), 6], [at(110, 14), 6.5], [at(118, 6), 4]]} />}
      {up && <Swing o={hip} r={92} from={0} to={-62} />}
      <PhoneEdge a={knee} b={ank} k={0.36} off={-14} />
      <Joint x={hip[0]} y={hip[1]} />
    </>
  )
}
/** Tailbone at the end of a bench. `down` lets the near leg hang; the other knee stays hugged. */
export function HangArt({ down = false }: { down?: boolean }) {
  const hip: P = [172, 98]
  const far = tip(hip, 56, -128)
  const knee = down ? tip(hip, 60, 8) : tip(hip, 60, -112)
  const ank = down ? tip(knee, 54, 78) : tip(knee, 50, 14)
  return (
    <>
      <Floor y={196} x={14} w={272} />
      <Bench x={24} w={152} y={116} floor={196} />
      <Thigh a={hip} b={far} c={FAR} />
      <Shin a={far} b={tip(far, 50, 26)} c={FAR} m={1} />
      <Head x={48} y={97} a={-90} />
      <Flesh c={BODY} p={[[[62, 101], 8], [[92, 99], 16], [[138, 102], 13], [hip, 15]]} />
      <UpperArm a={[94, 92]} b={[112, 66]} c={BODY} />
      <Forearm a={[112, 66]} b={[far[0] + 2, far[1] + 6]} c={BODY} />
      {down && <path d="M172 98H252" stroke="#fff" strokeOpacity=".6" strokeWidth="2" strokeDasharray="4 5" />}
      <Shin a={knee} b={ank} c={LIT} m={1} />
      <Foot at={ank} heel={down ? [ank[0] - 5, ank[1] + 7] : [ank[0] + 3, ank[1] + 7]} to={down ? [ank[0] + 20, ank[1] + 8] : [ank[0] + 20, ank[1] - 6]} c={LIT} />
      <Thigh a={hip} b={knee} c={LIT} />
      <LongBone a={hip} b={knee} />
      {down && <Swing o={hip} r={84} from={-86} to={-42} />}
      <PhoneEdge a={hip} b={knee} k={0.68} off={-15} />
      <Joint x={hip[0]} y={hip[1]} />
    </>
  )
}

/** Leg-Lift Control from his right side: the phone rides on the back of his belt. `up`: front foot off the floor. */
export function LegLiftArt({ up = false }: { up?: boolean }) {
  const hip: P = [150, 108]
  return (
    <>
      <Floor y={200} x={40} w={220} />
      {up ? (
        <>
          <Thigh a={[152, 110]} b={[176, 146]} c={LIT} />
          <Shin a={[176, 146]} b={[168, 180]} c={LIT} m={-1} />
          <Foot at={[168, 180]} heel={[163, 185]} to={[191, 187]} c={LIT} />
          <path d="M204 199V181M198 188L204 180L210 188" fill="none" stroke={YELLOW} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <Thigh a={[153, 110]} b={[158, 150]} c={LIT} />
          <Shin a={[158, 150]} b={[156, 187]} c={LIT} m={-1} />
          <Foot at={[156, 188]} heel={[151, 194]} to={[180, 196]} c={LIT} />
        </>
      )}
      <Thigh a={hip} b={[150, 150]} c={BODY} />
      <Shin a={[150, 150]} b={[148, 187]} c={BODY} m={-1} />
      <Foot at={[148, 188]} heel={[143, 194]} to={[171, 196]} c={BODY} />
      <Flesh c={BODY} p={[[[150, 38], 15], [[150, 74], 14], [hip, 17]]} />
      <Flesh c={BODY} p={[[[150, 38], 9], [[151, 24], 7]]} />
      <Head x={156} y={12} />
      <Spine p={along([143, 28], [140, 66], [142, 98], 11)} />
      <UpperArm a={[152, 42]} b={[150, 74]} c={FAR} s={0.85} />
      <Forearm a={[150, 74]} b={[156, 104]} c={FAR} s={0.85} />
      <Hand a={[150, 74]} b={[156, 104]} c={FAR} s={0.85} />
      <PhoneEdge a={[150, 90]} b={[150, 128]} k={0.5} off={19} />
      <path d="M122 103L134 101Q150 105 168 100" fill="none" stroke="#0b1c4d" strokeWidth="7" strokeLinejoin="round" />
      <path d="M122 103L134 101Q150 105 168 100" fill="none" stroke="#e2e8f0" strokeWidth="4" strokeLinejoin="round" />
      {up && <path d="M96 92Q92 108 96 124M91 99L96 91L103 97M91 117L96 125L103 119" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
    </>
  )
}
