import { BODY, Flesh, Floor, Foot, Forearm, Head, LIT, Shin, Thigh, UpperArm, YELLOW, type P } from './Anatomy'

const svg = 'mx-auto w-full max-w-[340px] max-h-[27dvh] min-h-[130px]'
/** A clean toe touch, from the side */
export function ToeArt() {
  const h: P = [128, 74]
  const s: P = [178, 112]
  return (
    <svg viewBox="50 44 200 152" className={svg} role="img" aria-label="Touching his toes with straight knees">
      <Floor y={176} x={50} w={200} />
      <Thigh a={h} b={[132, 120]} c={BODY} />
      <Shin a={[132, 120]} b={[134, 162]} c={BODY} m={-1} />
      <Foot at={[134, 163]} heel={[129, 170]} to={[162, 172]} c={BODY} />
      <Flesh c={BODY} p={[[h, 17], [[158, 86], 15], [s, 13]]} />
      <Flesh c={BODY} p={[[s, 10], [[170, 128], 7.5]]} />
      <Head x={166} y={142} a={165} s={0.9} />
      <UpperArm a={s} b={[192, 140]} c={LIT} />
      <Forearm a={[192, 140]} b={[174, 162]} c={LIT} />
      <Flesh c={LIT} p={[[[172, 163], 5], [[163, 168], 3.6]]} />
    </svg>
  )
}
/** A clean overhead squat, from the side: heels down, thighs past level, bat over his feet */
export function SquatArt() {
  const hip: P = [112, 140]
  const knee: P = [168, 128]
  const ank: P = [146, 180]
  const sh: P = [142, 78]
  return (
    <svg viewBox="40 -14 220 230" className={svg} role="img" aria-label="Deep squat with a bat overhead, heels down, arms over his feet">
      <Floor y={196} x={40} w={220} />
      <path d="M150 190V6" stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeDasharray="4 5" />
      <Shin a={knee} b={ank} c={BODY} m={1} />
      <Foot at={ank} heel={[139, 189]} to={[178, 192]} c={BODY} />
      <Thigh a={hip} b={knee} c={BODY} />
      <Flesh c={BODY} p={[[hip, 18], [[124, 108], 15], [sh, 15]]} />
      <Flesh c={BODY} p={[[sh, 9], [[150, 62], 7]]} />
      <Head x={156} y={50} />
      <UpperArm a={sh} b={[142, 40]} c={LIT} />
      <Forearm a={[142, 40]} b={[147, 8]} c={LIT} />
      <circle cx="148" cy="2" r="8" fill={YELLOW} stroke="#0b1c4d" strokeWidth="2" />
      <path d="M122 176V188M117 184L122 190L127 184" fill="none" stroke={YELLOW} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <text x="76" y="187" fontSize="10.5" fontWeight="800" fill="#fff" fontFamily="inherit">HEELS</text>
    </svg>
  )
}
