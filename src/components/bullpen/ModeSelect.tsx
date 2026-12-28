'use client'

import type { GameKey } from '@/lib/bullpenGames'
import { TEAMS } from '@/lib/versus'
import { ToolArt } from '@/components/training/ToolTile'

/** A pitcher at the top of his leg kick */
function Guy({ x, flip = false, cap }: { x: number; flip?: boolean; cap: string }) {
  return (
    <g transform={`translate(${x} 0) scale(${flip ? -1 : 1} 1)`} fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
      <path d="M0 62 1 88M0 62l15-9 1 17" strokeWidth="8" />
      <path d="M0 60 0 36" strokeWidth="14" />
      <path d="M1 36l11 7-3 6" strokeWidth="6" />
      <circle cx="1" cy="18" r="9" fill="#fff" stroke="none" />
      <path d="M-8.5 17a9.5 9.5 0 0 1 19 0h7" fill={cap} stroke={cap} strokeWidth="2.5" />
      <circle cx="10" cy="49" r="5.5" fill={cap} stroke="#fff" strokeWidth="1.5" />
    </g>
  )
}

/** First thing on a game two can play: who's playing? */
export default function ModeSelect({ game, title, onPick }: { game: GameKey; title: string; onPick: (players: 1 | 2) => void }) {
  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-3xl">
        <ToolArt game={game} className="w-full h-36 sm:h-52 pt-2 pb-9" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent pt-8 pb-3 px-4">
          <h2 className="text-[clamp(18px,5.9vw,24px)] sm:text-3xl font-black italic text-white text-center leading-tight">{title}</h2>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {([1, 2] as const).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPick(n)}
            className="gen-mode relative overflow-hidden rounded-3xl h-[min(46dvh,340px)] text-white cursor-pointer"
            style={{ background: n === 1 ? 'linear-gradient(160deg,#3b7bf5,#113694)' : 'linear-gradient(160deg,#f2503f,#8e1020)', animationDelay: `${n * 0.07}s` }}
          >
            <span aria-hidden="true" className="absolute inset-0 opacity-15" style={{ background: 'repeating-linear-gradient(115deg,#fff 0 14px,transparent 14px 44px)' }} />
            <svg viewBox="0 0 100 100" className="absolute inset-x-0 top-[7%] h-[58%] w-full" aria-hidden="true">
              {n === 1 ? <Guy x={47} cap="#ffd447" /> : <><Guy x={26} cap="#ffd447" /><Guy x={74} flip cap="#0b1c4d" /></>}
            </svg>
            <span className="absolute inset-x-0 bottom-0 pb-[9%]">
              <span className="block text-[min(17vw,88px)] font-black italic leading-[0.85] tabular-nums [text-shadow:0_4px_0_rgb(0_0_0/.28)]">{n === 2 && game === 'golf' ? '2–4' : n === 2 && (TEAMS as string[]).includes(game) ? '2+' : n}</span>
              <span className="block text-lg sm:text-2xl font-black italic uppercase mt-1">{n === 1 ? 'Player' : (TEAMS as string[]).includes(game) ? 'or Teams' : 'Players'}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Top of the setup screen, to change your mind */
export function ModeSwitch({ value, more = false, teams = false, onPick }: { value: 1 | 2; /** up to 4 can play */ more?: boolean; /** teams can play */ teams?: boolean; onPick: (players: 1 | 2) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-200/70" role="radiogroup" aria-label="Players">
      {([1, 2] as const).map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => onPick(n)} className={`h-10 rounded-xl text-sm font-black cursor-pointer ${value === n ? (n === 1 ? 'bg-[#1746b8] text-white' : 'bg-[#c81e1e] text-white') : 'text-slate-600'}`}>
          {n === 1 ? '1 Player' : more ? '2–4 Players' : teams ? '2+ Players' : '2 Players'}
        </button>
      ))}
    </div>
  )
}
