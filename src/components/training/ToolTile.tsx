import type { ReactNode } from 'react'
import type { GameKey } from '@/lib/bullpenGames'

/** Which cover a tool gets: a Bullpen Game's key, or 'zones' for Intended Zones and anything new */
type Art = GameKey | 'zones'
const Y = '#ffd447'
const line = { fill: 'none', stroke: '#fff', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function Ball({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 10})`}>
      <circle r="10" fill="#fff" stroke="#0b1c4d" strokeOpacity=".35" strokeWidth="1" />
      <path d="M-5.6-8.1C-2-4-2 4-5.6 8.1M5.6-8.1C2-4 2 4 5.6 8.1" fill="none" stroke="#dc2626" strokeWidth="1.7" strokeLinecap="round" />
    </g>
  )
}
const arc = (from: number, to: number) => {
  const p = (d: number) => `${50 + 30 * Math.cos((d * Math.PI) / 180)} ${62 + 30 * Math.sin((d * Math.PI) / 180)}`
  return `M${p(from)}A30 30 0 0 1 ${p(to)}`
}

/** Drawn on a 100 × 80 card */
const ART: Record<Art, { bg: string; art: ReactNode }> = {
  zones: {
    bg: 'linear-gradient(135deg,#2f6bea,#0f2f8a)',
    art: (
      <>
        <rect x="31" y="12" width="38" height="54" rx="2" fill="#fff" fillOpacity=".12" />
        <rect x="56.4" y="48" width="12.6" height="18" fill={Y} />
        <path d="M31 12h38v54H31zM43.7 12v54M56.4 12v54M31 30h38M31 48h38" {...line} strokeWidth="2.4" />
        <Ball x={62.7} y={57} r={7.5} />
      </>
    ),
  },
  shrink: {
    bg: 'linear-gradient(135deg,#17b8a6,#0b5f6b)',
    art: (
      <>
        <circle cx="50" cy="40" r="31" {...line} strokeOpacity=".4" strokeDasharray="5 6" />
        <circle cx="50" cy="40" r="21" {...line} strokeOpacity=".75" />
        <circle cx="50" cy="40" r="12.5" fill={Y} />
        <Ball x={50} y={40} r={7.5} />
        <path d="M12 40h12m-5-5 5 5-5 5M88 40H76m5-5-5 5 5 5" {...line} />
      </>
    ),
  },
  corners: {
    bg: 'linear-gradient(135deg,#8b5cf6,#4c1d95)',
    art: (
      <>
        <rect x="30" y="14" width="40" height="52" rx="2" {...line} strokeOpacity=".8" />
        {[[30, 14], [70, 14], [30, 66]].map(([x, y]) => (
          <g key={`${x}${y}`}>
            <circle cx={x} cy={y} r="8.5" fill="#22c55e" stroke="#fff" strokeWidth="2" />
            <path d={`M${x - 3.6} ${y + 0.2}l2.6 2.8 4.8-5.4`} {...line} strokeWidth="2.6" />
          </g>
        ))}
        <circle cx="70" cy="66" r="11.5" fill={Y} fillOpacity=".35" />
        <Ball x={70} y={66} r={8.5} />
      </>
    ),
  },
  race2k: {
    bg: 'linear-gradient(135deg,#ff9838,#d4341c)',
    art: (
      <>
        <path d="M8 26h18M4 40h16M10 54h15" {...line} strokeOpacity=".7" strokeWidth="4" />
        <text x="60" y="43" textAnchor="middle" dominantBaseline="middle" fontSize="46" fontWeight="900" fontStyle="italic" fill="#fff" stroke="#8f1d0c" strokeWidth="5" paintOrder="stroke" fontFamily="system-ui,-apple-system,Arial,sans-serif">
          2K
        </text>
      </>
    ),
  },
  putaway: {
    bg: 'linear-gradient(135deg,#3b4664,#0a1026)',
    art: (
      <>
        <path d="M84 6C62 10 40 20 26 40c-6 9-3 22 8 25 12 3 20-5 21-14 4 3 5 6 5 9C74 48 82 26 84 6z" fill="#f0451f" />
        <path d="M70 20C56 25 42 34 34 45c-4 7-1 15 6 16 8 1 12-5 12-11 4 1 5 3 6 5 7-9 11-22 12-35z" fill="#ff9d1c" />
        <Ball x={35} y={52} r={13} />
      </>
    ),
  },
  golf: {
    bg: 'linear-gradient(135deg,#4cc764,#12703a)',
    art: (
      <>
        <ellipse cx="50" cy="66" rx="38" ry="10" fill="#0d5a2e" fillOpacity=".55" />
        <ellipse cx="58" cy="65" rx="9" ry="3.2" fill="#06331a" />
        <path d="M58 65V11" {...line} strokeWidth="3.4" />
        <path d="M58 11 30 20.5 58 30z" fill={Y} />
        <Ball x={32} y={59} r={8.5} />
      </>
    ),
  },
  pressure: {
    bg: 'linear-gradient(135deg,#f43f5e,#8a1036)',
    art: (
      <>
        <g fill="none" strokeWidth="10" strokeLinecap="butt">
          <path d={arc(180, 238)} stroke="#4ade80" />
          <path d={arc(241, 299)} stroke={Y} />
          <path d={arc(302, 360)} stroke="#fff" />
        </g>
        <path d="M50 62 71 41" {...line} strokeWidth="5" stroke="#0b1026" />
        <circle cx="50" cy="62" r="6.5" fill="#0b1026" stroke="#fff" strokeWidth="2.4" />
      </>
    ),
  },
  keizer: {
    bg: 'linear-gradient(135deg,#1f3f9e,#0a1741)',
    art: (
      <>
        <path d="M33 18H21c0 14 6 21 15 22M67 18h12c0 14-6 21-15 22" {...line} stroke={Y} strokeWidth="4.2" />
        <path d="M32 11h36v17c0 13-8 21-18 21s-18-8-18-21z" fill={Y} />
        <path d="M46 48h8v9h-8zM36 57h28v9H36z" fill={Y} />
        <path d="m50 17 3.2 6.6 7.2 1-5.2 5.1 1.2 7.2L50 33.500l-6.4 3.4 1.2-7.2-5.2-5.1 7.2-1z" fill="#0f2a73" />
      </>
    ),
  },
  ninepocket: {
    bg: 'linear-gradient(160deg,#58b7f3 0 34%,#3aa648 34%,#1f7a34)',
    art: (
      <>
        <path d="M50 72 14 43q36-32 72 0z" fill="#e2a35a" />
        <path d="M50 65 27 46.5 50 31l23 15.500z" fill="#3aa648" />
        <path d="M50 72 14 43M50 72l36-29" {...line} strokeWidth="2" />
        {([[50, 70, '#fff'], [75, 47, Y], [50, 29, Y], [25, 47, '#fff']] as const).map(([x, y, c]) => (
          <rect key={`${x}${y}`} x="-4.6" y="-4.6" width="9.2" height="9.2" rx=".8" fill={c} stroke="#0b1c4d" strokeOpacity=".5" strokeWidth="1" transform={`translate(${x} ${y}) scale(1 .72) rotate(45)`} />
        ))}
        <Ball x={50} y={49} r={6.5} />
      </>
    ),
  },
}

export function ToolArt({ game, className = '' }: { game: GameKey | null; className?: string }) {
  const a = ART[game ?? 'zones'] ?? ART.zones
  return (
    <div className={className} style={{ background: a.bg }} aria-hidden="true">
      <svg viewBox="0 0 100 80" className="w-full h-full" preserveAspectRatio="xMidYMid meet">
        {a.art}
      </svg>
    </div>
  )
}

/** One training tool: its cover, its name, and one line about you */
export default function ToolTile({ title, game, line: note, onOpen }: { title: string; game: GameKey | null; line: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`${title}. ${note}`} className="w-full h-full flex flex-col text-left rounded-3xl overflow-hidden bg-white border border-slate-200/90 shadow-xs cursor-pointer">
      <ToolArt game={game} className="w-full h-24 sm:h-32 py-1.5" />
      <span className="block px-3.5 pt-2.5 pb-3">
        <span className="block text-[15px] font-black text-slate-900 leading-tight">{title}</span>
        <span className="block text-[11px] font-semibold text-slate-500 mt-0.5 leading-snug">{note}</span>
      </span>
    </button>
  )
}

/** Two across on phones, three on tablets. An odd one out goes full width. */
export function ToolGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">{children}</div>
}
/** "Put Away (2K Execution)" reads as "Put Away" on a tile */
export const shortTool = (t: string) => t.replace(/ \(.*\)$/, '').replace(' Bullpen', '')
