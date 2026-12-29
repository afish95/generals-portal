'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { TEAM } from './ScoreBug'
import KeizerScene from './KeizerScene'
import { XOBadge } from './XO'

type Pair = [string, string]

/** HORSE letters: the ones he has are lit */
function Letters({ word, n, big = false, fresh = false }: { word: string; n: number; big?: boolean; fresh?: boolean }) {
  return (
    <span className={`flex ${big ? 'gap-[1.6vw] justify-center' : 'gap-0.5'}`}>
      {[...word].map((ch, i) => (
        <span
          key={i}
          className={`flex items-center justify-center font-black ${big ? 'w-[min(15vw,96px)] h-[min(18vw,116px)] rounded-2xl text-[min(12vw,76px)]' : 'w-[19px] h-5 rounded text-[13px]'} ${i < n ? 'bg-[#ffd447] text-[#1a1a1a]' : big ? 'bg-black/25 text-white/45' : 'bg-white/15 text-white/45'} ${fresh && i === n - 1 ? 'gen-slam' : ''}`}
        >
          {ch}
        </span>
      ))}
    </span>
  )
}

/** Both guys, the score, and who's up */
export function MatchBar({ names, turn, done, score, sub, round, word, letters, xo }: { names: Pair; turn: 0 | 1; done: boolean; score?: Pair; sub: Pair; round: string; word?: string; letters?: [number, number]; /** Tic-Tac-Toe: X or O by each name */ xo?: boolean }) {
  return (
    <div className="flex items-stretch overflow-hidden rounded-xl bg-[#0a1230] text-white" role="img" aria-label={names.map((n, i) => `${n} ${word ? word.slice(0, letters![i]) || 'no letters' : score![i]}`).join(', ')}>
      <div className="flex-1 min-w-0">
        {([0, 1] as const).map((i) => {
          const up = !done && turn === i
          return (
            <div key={i} className={`flex items-center h-7 transition-opacity ${up || done ? '' : 'opacity-60'}`} style={{ background: `linear-gradient(90deg, ${TEAM[i]}, ${TEAM[i]}99)` }}>
              <span className={`w-1.5 self-stretch ${up ? 'bg-[#ffd447]' : ''}`} />
              {xo && <XOBadge side={i} />}
              <span className="flex-1 min-w-0 truncate uppercase italic pl-2 text-[14px] font-black">{names[i]}</span>
              <span className="text-[10px] font-bold text-white/85 tabular-nums px-2 whitespace-nowrap">{sub[i]}</span>
              {word ? (
                <span className="pr-1.5">
                  <Letters word={word} n={letters![i]} />
                </span>
              ) : (
                <span key={score![i]} className="min-w-11 px-1.5 self-stretch flex items-center justify-center bg-white text-[#0a1230] text-[16px] font-black tabular-nums animate-gen-pop">{score![i]}</span>
              )}
            </div>
          )
        })}
      </div>
      <div className="w-[68px] flex items-center justify-center text-center px-1.5 text-[12px] font-black leading-tight bg-black/30">{done ? 'Final' : round}</div>
    </div>
  )
}

const CONFETTI = Array.from({ length: 40 }, (_, i) => ({ left: `${(i * 37) % 100}%`, delay: `${((i * 13) % 20) / 10}s`, time: `${2.4 + ((i * 7) % 16) / 10}s`, color: ['#ffd447', '#ffffff', '#5b8cff', '#ff7b6b'][i % 4] }))

/** Full screen: a letter handed out, or the match is over. Tap to go on. */
export function MatchCall({ kick, big, sub, side, word, letters, win, keizer, art, onClose }: { kick: string; big: string; sub?: string; side: 0 | 1; word?: string; letters?: number; win?: boolean; keizer?: boolean; /** a picture under the name */ art?: ReactNode; onClose: () => void }) {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (win) return
    const t = setTimeout(() => close.current(), 2600)
    return () => clearTimeout(t)
  }, [win])
  return createPortal(
    <button type="button" onClick={onClose} aria-label={`${kick} ${big}. ${sub ?? ''} Tap to continue.`} className="gen-dim-in fixed inset-0 z-[70] overflow-hidden text-white text-center cursor-pointer" style={{ background: `radial-gradient(circle at 50% 42%, ${side ? '#f2503f' : '#3b7bf5'}, ${side ? '#5e0a16' : '#0b1c4d'} 78%)` }}>
      {keizer && win ? <KeizerScene slip={0} win mid={0.56} /> : win && <span aria-hidden="true" className="gen-rays absolute left-1/2 top-[42%] w-[220vmax] h-[220vmax] -ml-[110vmax] -mt-[110vmax]" />}
      {keizer && <span className="absolute inset-x-0 top-0 h-[36%] bg-gradient-to-b from-[#060818]/85 to-transparent" />}
      {win && !keizer && CONFETTI.map((f, i) => <span key={i} className="animate-gen-confetti absolute top-0 left-0 w-2.5 h-4 rounded-[2px]" style={{ left: f.left, background: f.color, animationDelay: f.delay, animationDuration: f.time }} />)}
      <span className={`absolute inset-0 flex flex-col items-center px-5 ${keizer && win ? 'justify-between pt-[max(5dvh,calc(env(safe-area-inset-top)+10px))] pb-[max(3dvh,calc(env(safe-area-inset-bottom)+10px))]' : 'justify-center gap-[3dvh]'}`}>
        <span className={`block w-full ${keizer && win ? 'gen-crown' : ''}`}>
          <span className="block text-[clamp(14px,2.3dvh,24px)] font-black uppercase tracking-[0.18em] [text-shadow:0_2px_8px_rgb(0_0_0/.5)]">{kick}</span>
          <span className={`${win ? 'gen-gold' : '[text-shadow:0_4px_16px_rgb(0_0_0/.45)]'} animate-gen-burst block font-black italic uppercase leading-[0.95] tracking-tight mt-1.5 break-words`} style={{ fontSize: `min(${Math.min(19, 118 / Math.max(5, Math.max(...big.split(' ').map((w) => w.length))))}vw, 15dvh, 150px)` }}>
            {big}
          </span>
        </span>
        {art}
        {word && <Letters word={word} n={letters ?? 0} big fresh={!win} />}
        {sub && <span className={`${keizer && win ? 'gen-crown' : ''} block rounded-2xl bg-white text-[#0b1c4d] px-6 py-3 text-xl font-black tabular-nums`}>{sub}</span>}
      </span>
    </button>,
    document.body,
  )
}
