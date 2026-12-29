import type { ReactNode } from 'react'
import type { GameKey } from '@/lib/bullpenGames'
import { hasTwo } from '@/lib/versus'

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
        <rect x="32" y="8" width="42" height="60" rx="2" fill="#fff" fillOpacity=".12" />
        <path d="M32 8h42v60H32zM46 8v60M60 8v60M32 28h42M32 48h42" {...line} strokeWidth="2.2" />
        {/* the glove he aimed at, then the line to where the ball went */}
        <image href="/icons/catcher-mitt.png" x="22" y="45.4" width="30" height="25.2" />
        <path d="M37 58 66 20" {...line} stroke="#0b1c4d" strokeWidth="4" strokeDasharray="3.4 5" />
        <path d="M37 58 66 20" {...line} stroke={Y} strokeWidth="2.2" strokeDasharray="3.4 5" />
        <circle cx="37" cy="58" r="3.4" fill="#4ade80" stroke="#0b1c4d" strokeWidth="1.2" />
        <Ball x={66} y={20} r={8.5} />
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
  horse: {
    bg: 'linear-gradient(135deg,#d97b16,#5b1f08)',
    art: (
      <>
        <path d="M32 68C17 50 18 12 50 10c32 2 33 40 18 58" fill="none" stroke="#5b2a08" strokeOpacity=".45" strokeWidth="17" strokeLinecap="round" transform="translate(0 2)" />
        <path d="M32 68C17 50 18 12 50 10c32 2 33 40 18 58" fill="none" stroke={Y} strokeWidth="14" strokeLinecap="round" />
        {[[31, 62], [25.5, 46], [27, 30], [38, 17], [62, 17], [73, 30], [74.5, 46], [69, 62]].map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r="2.4" fill="#6b3108" />
        ))}
        <Ball x={50} y={45} r={14} />
      </>
    ),
  },
  tictactoe: {
    bg: 'linear-gradient(135deg,#7a35d8,#25106b)',
    art: (
      <>
        <path d="M39.500 7v66M60.500 7v66M18 29h64M18 51h64" {...line} strokeWidth="4.500" strokeLinecap="round" />
        <g fill="none" stroke={Y} strokeWidth="5" strokeLinecap="round">
          <path d="m23 12 11 11M34 12 23 23M66 57l11 11M77 57 66 68" />
        </g>
        <g fill="none" stroke="#ff8a78" strokeWidth="5">
          <circle cx="71.500" cy="17.500" r="6" />
          <circle cx="28.500" cy="62.500" r="6" />
        </g>
        <Ball x={50} y={40} r={8.5} />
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

/** What a game trains. The order here is the order on the page. */
const GOALS = [
  { key: 'command', label: 'Command' },
  { key: 'count', label: 'Win the Count' },
  { key: 'compete', label: 'Compete' },
] as const
type Goal = (typeof GOALS)[number]['key']
/** A new game goes here too; until then it sits under Command */
const GOAL_OF: Partial<Record<Art, Goal>> = { race2k: 'count', putaway: 'count', pressure: 'compete', ninepocket: 'compete', horse: 'compete', tictactoe: 'compete' }
const goalOf = (g: GameKey | null): Goal => GOAL_OF[g ?? 'zones'] ?? 'command'

/** Crosshair = command, K = win the count, crossed swords = compete */
function GoalIcon({ goal, className = '' }: { goal: Goal; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {goal === 'command' && <path d="M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 1.500v6M12 16.500v6M1.5 12h6M16.5 12h6" />}
      {goal === 'count' && <path d="M7 4v16M18 4 7 14M10.8 10.6 18 20" strokeWidth="3.4" />}
      {goal === 'compete' && <path d="M14.5 17.5 3 6V3h3l11.5 11.500M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5 18 3h3v3l-4.5 4.500M5 14l4 4M7 17l-3 3M3 19l2 2" />}
    </svg>
  )
}

/** One training tool: its cover with its goal in the corner, its name, and one line about you */
function ToolTile({ title, game, line: note, goal, onOpen }: { title: string; game: GameKey | null; line: string; goal: Goal; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`${title}. ${note}${hasTwo(game) ? '. 2 player' : ''}`} className="w-full h-full flex flex-col text-left rounded-3xl overflow-hidden bg-white border border-slate-200/90 shadow-xs cursor-pointer">
      <span className="relative block w-full">
        <ToolArt game={game} className="w-full h-24 sm:h-32 py-1.5" />
        {hasTwo(game) && <span className="absolute top-2 left-2.5 h-[22px] px-1.5 rounded-lg border-2 border-white text-white text-[12px] sm:text-sm sm:h-7 sm:px-2 font-black leading-none flex items-center">{game === 'ninepocket' ? '2P+' : '2P'}</span>}
        <GoalIcon goal={goal} className="absolute top-2.5 right-3 w-[18px] h-[18px] sm:w-6 sm:h-6 text-white" />
      </span>
      <span className="block px-3.5 pt-2.5 pb-3">
        <span className="block text-[15px] font-black text-slate-900 leading-tight">{title}</span>
        <span className="block text-[11px] font-semibold text-slate-500 mt-0.5 leading-snug">{note}</span>
      </span>
    </button>
  )
}

/** Rows always fill: two across on phones, three on tablets, with the leftovers sharing the last row */
const span = (i: number, n: number) => {
  const wide = n % 3 === 0 ? 0 : n % 3 === 2 ? 2 : Math.min(n, 4)
  return `${n % 2 && i === n - 1 ? 'col-span-6' : 'col-span-3'} ${n === 1 ? 'sm:col-span-6' : i >= n - wide ? 'sm:col-span-3' : 'sm:col-span-2'}`
}

/** Every tool as a tile, grouped by what it trains */
export default function ToolSections<T extends { id: number; title: string; game: GameKey | null }>({ tools, line: note, onOpen }: { tools: T[]; line: (t: T) => string; onOpen: (t: T) => void }) {
  // the key to the 2P badge sits on the first row
  const keyed = tools.some((t) => hasTwo(t.game)) ? GOALS.find((g) => tools.some((t) => goalOf(t.game) === g.key))?.key : null
  return GOALS.map((g) => {
    const mine = tools.filter((t) => goalOf(t.game) === g.key)
    if (!mine.length) return null
    return (
      <section key={g.key} aria-label={g.label}>
        <div className="flex items-center justify-between px-1 pt-2 pb-2">
          <h2 className="flex items-center gap-1.5 text-[13px] font-black text-slate-700">
            <GoalIcon goal={g.key} className="w-4 h-4 text-[#1746b8]" /> {g.label}
          </h2>
          {g.key === keyed && (
            <span className="flex items-center gap-1.5 text-[12px] font-bold text-slate-600">
              <span className="h-5 px-1.5 rounded-md border-2 border-[#1746b8] text-[#1746b8] text-[11px] font-black leading-none flex items-center">2P</span> 2 Player Option
            </span>
          )}
        </div>
        <div className="grid grid-cols-6 gap-3">
          {mine.map((t, i) => (
            <div key={t.id} className={span(i, mine.length)}>
              <ToolTile title={shortTool(t.title)} game={t.game} line={note(t)} goal={g.key} onOpen={() => onOpen(t)} />
            </div>
          ))}
        </div>
      </section>
    )
  })
}

/** "Put Away (2K Execution)" reads as "Put Away" on a tile */
const shortTool = (t: string) => t.replace(/ \(.*\)$/, '').replace(' Bullpen', '')
