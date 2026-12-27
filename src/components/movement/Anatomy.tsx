/**
 * Drawn bodies for the Movement Screen, in the look of the Mechanics Check layback guide:
 * the body in one color, the limb being tested lit up with its bones showing.
 */
export type P = readonly [number, number]
export const BODY = '#6379b4'
/** The side away from you */
export const FAR = '#43568c'
export const LIT = '#b9c8ea'
const BONE = { fill: '#f8fafc', stroke: '#4b5d8a', strokeWidth: 1, strokeLinejoin: 'round' as const }
export const YELLOW = '#ffd447'

const n = (v: number) => Math.round(v * 10) / 10
/** The outline around two circles: a limb that narrows */
function hull(a: P, b: P, ra: number, rb: number) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const t = Math.atan2(b[1] - a[1], b[0] - a[0])
  const o = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / d)))
  const at = (c: P, r: number, g: number) => `${n(c[0] + r * Math.cos(g))} ${n(c[1] + r * Math.sin(g))}`
  return `M${at(a, ra, t + o)}A${ra} ${ra} 0 ${o < Math.PI / 2 ? 1 : 0} 1 ${at(a, ra, t - o)}L${at(b, rb, t - o)}A${rb} ${rb} 0 ${o > Math.PI / 2 ? 1 : 0} 1 ${at(b, rb, t + o)}Z`
}
const mix = (a: P, b: P, k: number, off = 0): P => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [a[0] + (b[0] - a[0]) * k - ((b[1] - a[1]) / d) * off, a[1] + (b[1] - a[1]) * k + ((b[0] - a[0]) / d) * off]
}
/** A run of circles joined up: [point, radius] */
export const Flesh = ({ p, c }: { p: [P, number][]; c: string }) => (
  <g fill={c}>
    {p.slice(1).map((x, i) => (
      <path key={i} d={hull(p[i][0], x[0], p[i][1], x[1])} />
    ))}
  </g>
)

type Limb = { a: P; b: P; c: string; s?: number; /** which side the muscle sits on */ m?: 1 | -1 }
export const Thigh = ({ a, b, c, s = 1 }: Limb) => <Flesh c={c} p={[[a, 15 * s], [mix(a, b, 0.4), 14 * s], [b, 9.5 * s]]} />
export const Shin = ({ a, b, c, s = 1, m = 1 }: Limb) => <Flesh c={c} p={[[a, 9.5 * s], [mix(a, b, 0.32, 2.5 * m * s), 10.5 * s], [b, 5.5 * s]]} />
export const UpperArm = ({ a, b, c, s = 1 }: Limb) => <Flesh c={c} p={[[a, 11 * s], [mix(a, b, 0.45), 9 * s], [b, 7 * s]]} />
export const Forearm = ({ a, b, c, s = 1 }: Limb) => <Flesh c={c} p={[[a, 7.5 * s], [mix(a, b, 0.3), 8 * s], [b, 4.8 * s]]} />
/** Past the wrist, along the forearm */
export const Hand = ({ a, b, c, s = 1 }: Limb) => <Flesh c={c} p={[[b, 5 * s], [mix(a, b, 1 + (9 * s) / Math.hypot(b[0] - a[0], b[1] - a[1])), 6 * s], [mix(a, b, 1 + (18 * s) / Math.hypot(b[0] - a[0], b[1] - a[1])), 3.2 * s]]} />
/** Heel behind the ankle, toes at `to` */
export const Foot = ({ at, heel, to, c, s = 1 }: { at: P; heel: P; to: P; c: string; s?: number }) => <Flesh c={c} p={[[to, 3.4 * s], [heel, 5 * s], [at, 5.5 * s], [to, 3.4 * s]]} />
export const Head = ({ x, y, a = 0, c = BODY, s = 1, left = false }: { x: number; y: number; /** tilt; 0 faces right */ a?: number; c?: string; s?: number; left?: boolean }) => (
  <g transform={`translate(${x} ${y}) rotate(${a}) scale(${left ? -s : s} ${s})`} fill={c}>
    <path d="M-14 -2C-14 -13 -6 -18 2 -18C10 -18 14 -12 14 -6L17 1L14 3L14 8Q13 13 7 13L2 14L-6 14Q-14 10 -14 -2Z" />
  </g>
)
export const FaceHead = ({ x, y, c = BODY, s = 1 }: { x: number; y: number; c?: string; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={c}>
    <path d="M-12.500 -4C-12.500 -14 -7 -18 0 -18S12.500 -14 12.500 -4C12.500 6 7 15 0 15S-12.500 6 -12.500 -4Z" />
    <ellipse cx="-12.500" cy="-1" rx="2.4" ry="4" />
    <ellipse cx="12.500" cy="-1" rx="2.4" ry="4" />
  </g>
)

/** One long bone: ball on the near end, hinge on the far end */
export function LongBone({ a, b, s = 1, ball = true }: { a: P; b: P; s?: number; ball?: boolean }) {
  const [l, r] = [mix(a, b, 1, 3.2 * s), mix(a, b, 1, -3.2 * s)]
  return (
    <g {...BONE}>
      <path d={hull(mix(a, b, 0.06), mix(a, b, 0.96), 2.9 * s, 2.9 * s)} />
      <circle cx={l[0]} cy={l[1]} r={3.7 * s} />
      <circle cx={r[0]} cy={r[1]} r={3.7 * s} />
      {ball && <circle cx={a[0]} cy={a[1]} r={5.4 * s} />}
      <path d={hull(mix(a, b, 0.2), mix(a, b, 0.9), 2.2 * s, 2.2 * s)} stroke="none" />
    </g>
  )
}
/** Two bones side by side: the shin, or the forearm */
export function PairBone({ a, b, s = 1, thick = 1 }: { a: P; b: P; s?: number; /** which side the bigger one sits on */ thick?: 1 | -1 }) {
  return (
    <g {...BONE}>
      <path d={hull(mix(a, b, 0.12, 3.8 * thick * s), mix(a, b, 0.97, 2.9 * thick * s), 1.5 * s, 1.7 * s)} />
      <path d={hull(mix(a, b, 0.05, -1 * thick * s), mix(a, b, 0.98, -1.4 * thick * s), 4.2 * s, 2.7 * s)} />
    </g>
  )
}
export const HandBones = ({ a, b, s = 1 }: { a: P; b: P; s?: number }) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  return (
    <path
      d={[-3, -1, 1, 3].map((o) => { const [p, q] = [mix(a, b, 1 + (5 * s) / L, o * 0.8 * s), mix(a, b, 1 + (16 * s) / L, o * 1.1 * s)]; return `M${n(p[0])} ${n(p[1])}L${n(q[0])} ${n(q[1])}` }).join('')}
      stroke="#f8fafc"
      strokeWidth={1.4 * s}
      strokeLinecap="round"
    />
  )
}
export const FootBones = ({ at, heel, to, s = 1 }: { at: P; heel: P; to: P; s?: number }) => (
  <g {...BONE}>
    <path d={hull(heel, mix(heel, at, 0.6), 3.4 * s, 3 * s)} />
    <path d={hull(mix(heel, at, 0.7), to, 3 * s, 1.5 * s)} />
  </g>
)
/** Where it turns */
export const Joint = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r="6.5" fill="#fb923c" stroke="#0b1c4d" strokeWidth="2" />
    <circle cx={x} cy={y} r="1.6" fill="#0b1c4d" />
  </g>
)
/** The phone with its screen facing you: full size, top end toward `a` */
export function Phone({ a, b, k = 0.5, off = 0 }: { a: P; b: P; k?: number; off?: number }) {
  const [x, y] = mix(a, b, k, off)
  return (
    <g transform={`translate(${n(x)} ${n(y)}) rotate(${n((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI - 90)})`}>
      <rect x="-11.500" y="-22" width="23" height="44" rx="5" fill={YELLOW} stroke="#0b1c4d" strokeWidth="2" />
      <rect x="-8.500" y="-19" width="17" height="38" rx="3" fill="#f3f7ff" />
      <rect x="-3.500" y="-17" width="7" height="2.4" rx="1.2" fill="#0b1c4d" />
      <circle cx="0" cy="0" r="5.6" fill="none" stroke="#1746b8" strokeWidth="2.2" />
      <path d="M0 0V-5.600" stroke="#1746b8" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="-5" y="11" width="10" height="3.6" rx="1.8" fill="#1746b8" />
    </g>
  )
}
/** The phone seen from its side: a thin slab, back against the skin, the screen just showing on the side it faces */
export function PhoneEdge({ a, b, k = 0.5, off }: { a: P; b: P; k?: number; /** its sign is the side of the limb, and the way the screen faces */ off: number }) {
  const [x, y] = mix(a, b, k, off)
  return (
    <g transform={`translate(${n(x)} ${n(y)}) rotate(${n((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI - 90)}) scale(${off > 0 ? -1 : 1} 1)`}>
      <path d="M1 -17L6 -14V20L1 17Z" fill="#f3f7ff" stroke={YELLOW} strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="-3" y="-18" width="4.6" height="36" rx="1.8" fill={YELLOW} stroke="#0b1c4d" strokeWidth="1.2" />
      {/* where the screen points */}
      <path d="M10 1.500H20M16.500 -2L20.500 1.500L16.500 5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}
/** The swing, with an arrow at the end. Degrees on the page: 0 right, 90 down. */
export function Swing({ o, r, from, to }: { o: P; r: number; from: number; to: number }) {
  const at = (g: number, q = r): P => [o[0] + q * Math.cos((g * Math.PI) / 180), o[1] + q * Math.sin((g * Math.PI) / 180)]
  const [a, b] = [at(from), at(to)]
  const back = at(to - Math.sign(to - from) * (560 / r))
  const g = Math.atan2(b[1] - back[1], b[0] - back[0])
  const wing = (t: number) => `${n(b[0] - 9 * Math.cos(g + t))} ${n(b[1] - 9 * Math.sin(g + t))}`
  return (
    <g fill="none" stroke={YELLOW} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={`M${n(a[0])} ${n(a[1])}A${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${n(b[0])} ${n(b[1])}`} />
      <path d={`M${wing(0.55)}L${n(b[0])} ${n(b[1])}L${wing(-0.55)}`} />
    </g>
  )
}

export const EDGE = '#7fa0ea'
export const SLAB = '#24407f'
/** The ground, drawn as a solid slab so it reads as a surface */
export const Floor = ({ y, x = 6, w = 288 }: { y: number; x?: number; w?: number }) => (
  <g>
    <rect x={x} y={y} width={w} height="17" fill={SLAB} />
    <path d={Array.from({ length: Math.floor(w / 12) }, (_, i) => `M${x + 6 + i * 12} ${y + 16}l7 -13`).join('')} stroke={EDGE} strokeOpacity=".22" strokeWidth="1.6" />
    <path d={`M${x} ${y}H${x + w}`} stroke={EDGE} strokeWidth="3" />
  </g>
)
export const Bench = ({ x, w, y, floor }: { x: number; w: number; y: number; floor: number }) => (
  <g>
    <path d={`M${x + 12} ${y + 10}V${floor}M${x + w - 12} ${y + 10}V${floor}`} stroke={SLAB} strokeWidth="8" />
    <rect x={x} y={y} width={w} height="13" rx="4" fill={SLAB} stroke={EDGE} strokeWidth="2" />
  </g>
)
export const Wall = ({ x, y }: { x: number; y: number }) => (
  <g>
    <rect x={x} y="4" width="15" height={y - 4} fill={SLAB} />
    <path d={Array.from({ length: Math.floor((y - 8) / 12) }, (_, i) => `M${x + 1} ${18 + i * 12}l13 -9`).join('')} stroke={EDGE} strokeOpacity=".22" strokeWidth="1.6" />
    <path d={`M${x} 4V${y}`} stroke={EDGE} strokeWidth="3" />
  </g>
)
/** Where the limb started */
export const Ghost = ({ a, b, r = 8 }: { a: P; b: P; r?: number }) => <path d={`M${a.join(' ')}L${b.join(' ')}`} stroke={LIT} strokeOpacity=".3" strokeWidth={r * 2} strokeLinecap="round" />
export const tip = (o: P, len: number, deg: number): P => [o[0] + len * Math.cos((deg * Math.PI) / 180), o[1] + len * Math.sin((deg * Math.PI) / 180)]

