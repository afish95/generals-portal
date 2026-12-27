import type { Limit, Measure, Side } from '@/lib/movement'

const Y = '#ffd447'
const W = { fill: 'none', stroke: '#fff', strokeWidth: 9, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const Head = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="14" fill="#fff" />
/** The phone, laid along a limb: center and tilt */
const Phone = ({ x, y, a }: { x: number; y: number; a: number }) => <rect x={x - 8} y={y - 16} width="16" height="32" rx="4" fill={Y} transform={`rotate(${a} ${x} ${y})`} />
const Floor = ({ y = 132 }: { y?: number }) => <path d={`M14 ${y}H286`} stroke="#33508f" strokeWidth="5" strokeLinecap="round" />
const Dash = ({ d }: { d: string }) => <path d={d} stroke="#fff" strokeOpacity=".5" strokeWidth="3" strokeDasharray="5 7" fill="none" />
const Arc = ({ d }: { d: string }) => <path d={d} stroke={Y} strokeWidth="5" strokeLinecap="round" fill="none" />

/** One simple picture per test. Standing and seated he faces you, so his left is on the right, like the body map. */
export function TestArt({ m, side }: { m: Measure; side: Side }) {
  const art = {
    ankle: (
      <>
        <Floor />
        <path d="M232 14V132" stroke="#33508f" strokeWidth="7" strokeLinecap="round" />
        <Head x={128} y={24} />
        <path d="M130 42 140 84M140 84 110 104 88 128M140 84 222 88 196 126H214" {...W} />
        <path d="M216 142H232M216 137V147M232 137V147" stroke={Y} strokeWidth="4" />
      </>
    ),
    hip_flex: (
      <>
        <Floor />
        <Head x={50} y={114} />
        <path d="M70 118H150M150 118H262M150 118 172 58 218 78" {...W} />
        <Phone x={172} y={86} a={20} />
        <Arc d="M196 112A48 48 0 0 0 178 78" />
      </>
    ),
    hip_ir: (
      <>
        <rect x="78" y="62" width="150" height="14" rx="7" fill="#33508f" />
        <Head x={150} y={14} />
        <path d="M150 32V62M150 62H118V132M150 62H182L222 126" {...W} />
        <Dash d="M182 62V136" />
        <Arc d="M182 118A56 56 0 0 0 211 109" />
        <Phone x={205} y={98} a={-32} />
      </>
    ),
    hip_er: (
      <>
        <rect x="78" y="62" width="150" height="14" rx="7" fill="#33508f" />
        <Head x={150} y={14} />
        <path d="M150 32V62M150 62H112V132M150 62H196L158 126" {...W} />
        <Dash d="M196 62V136" />
        <Arc d="M196 118A56 56 0 0 1 167 109" />
        <Phone x={174} y={98} a={31} />
      </>
    ),
    stride: null,
    trunk: (
      <>
        <ellipse cx="150" cy="78" rx="62" ry="24" fill="none" stroke="#33508f" strokeWidth="10" />
        <path d="M128 100 122 136M172 100 178 136" {...W} strokeWidth="14" />
        <g transform="rotate(38 150 78)">
          <path d="M90 78H210" {...W} strokeWidth="18" />
          <rect x="134" y="90" width="32" height="11" rx="4" fill={Y} />
        </g>
        <circle cx="150" cy="78" r="16" fill="#fff" stroke="#0b1c4d" strokeWidth="3" />
        <Arc d="M232 78A82 50 0 0 1 206 116" />
        <path d="M218 116 204 118 206 103" stroke={Y} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    sh_flex: (
      <>
        <Floor />
        <Head x={104} y={114} />
        <path d="M124 118H198L226 82 252 126M130 116 60 84" {...W} />
        <Dash d="M130 108H182" />
        <Arc d="M172 102A44 44 0 0 0 98 82" />
        <Phone x={92} y={94} a={-65} />
      </>
    ),
    sh_er: (
      <>
        <Floor />
        <Head x={96} y={112} />
        <path d="M116 118H262M150 118 104 74" {...W} />
        <Dash d="M150 112V44" />
        <Arc d="M150 62A56 56 0 0 0 112 76" />
        <Phone x={122} y={91} a={-46} />
      </>
    ),
    sh_ir: (
      <>
        <Floor />
        <Head x={96} y={112} />
        <path d="M116 118H262M150 118 196 74" {...W} />
        <Dash d="M150 112V44" />
        <Arc d="M150 62A56 56 0 0 1 188 76" />
        <Phone x={178} y={91} a={46} />
      </>
    ),
  }[m]
  if (m === 'stride') return <StrideArt side={side} />
  return (
    <svg viewBox="0 0 300 152" className="mx-auto w-full max-w-[320px] max-h-[22dvh]" aria-hidden="true">
      <g transform={(m === 'trunk' ? side === 'L' : side === 'R' && ['hip_ir', 'hip_er'].includes(m)) ? 'translate(300 0) scale(-1 1)' : undefined}>{art}</g>
    </svg>
  )
}

/** Two parts: lie down to set the balls, then stride from one toward the other. The balls line up top to bottom. */
function StrideArt({ side }: { side: Side }) {
  // the balls stay put: going right he starts at ball 2 and heads for ball 1
  const x = (n: number) => (side === 'L' ? n : 258 - n)
  const ball = (n: number, at: number, y: number) => (
    <g key={`${n}${y}`}>
      <circle cx={at} cy={y} r="11" fill="#fff" stroke="#dc2626" strokeWidth="3" />
      <text x={at} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="900" fill="#0b1c4d">
        {n}
      </text>
    </g>
  )
  const go = (p: [number, number][]) => p.map(([a, b]) => `${x(a)},${b}`).join(' ')
  return (
    <svg viewBox="0 0 300 226" className="mx-auto w-full max-w-[320px] max-h-[34dvh]" role="img" aria-label="Lying down sets the two balls at your feet and shoulder. Then you stride from one past the other.">
      <path d="M62 10V24H196" {...W} />
      <Head x={219} y={22} />
      {ball(1, 62, 50)}
      {ball(2, 196, 50)}
      <Dash d={`M${x(62)} 66V196M${x(196)} 66V196`} />
      <Head x={x(132)} y={92} />
      <polyline points={go([[62, 188], [132, 148], [132, 110]])} {...W} />
      <polyline points={go([[132, 148], [200, 158], [240, 188]])} {...W} />
      <Floor y={196} />
      {ball(1, 62, 213)}
      {ball(2, 196, 213)}
      <polyline points={go([[213, 213], [240, 213]])} stroke={Y} strokeWidth="5" />
      <polyline points={go([[240, 205], [240, 221]])} stroke={Y} strokeWidth="5" />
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
