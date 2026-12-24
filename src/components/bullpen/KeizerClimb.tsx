'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { KEIZER_CAP, KEIZER_ENDS, keizerSlip, type Climb } from '@/lib/bullpenGames'
import KeizerScene from './KeizerScene'

const END = ['bg-[#ffd447] text-[#1a1a1a]', 'bg-emerald-600 text-white', 'bg-[#1746b8] text-white', 'bg-slate-600 text-white', 'bg-red-600 text-white']
const TICK = ['bg-[#ffd447]', 'bg-emerald-400', 'bg-[#6d9bff]', 'bg-slate-300']
const tier = (i: number) => KEIZER_ENDS.findIndex((e) => i < e.max)
const slipOf = (c: Climb) => (c.done && c.cleared < 10 ? 1 : keizerSlip(c.used))

/** One tick a pitch, burning down. Gold is a title, then it drops a place at a time */
function Fuse({ used, className = '' }: { used: number; className?: string }) {
  return (
    <div className={`flex gap-px ${className}`} aria-hidden="true">
      {Array.from({ length: KEIZER_CAP }, (_, i) => (
        <span key={i} className={`flex-1 h-full rounded-[1px] ${i < used ? 'bg-white/20' : TICK[tier(i)]} ${KEIZER_ENDS.some((e) => e.max === i) ? 'ml-1' : ''}`} />
      ))}
    </div>
  )
}

/** Top of the playing screen: the park, the finish he's holding, and the pitches burning down */
export function ClimbBar({ c }: { c: Climb }) {
  const slipping = c.rank > 0 && !c.done
  return (
    <div key={slipping ? c.used : 'up'} className={`relative overflow-hidden rounded-2xl bg-[#0b1026] text-white ${slipping ? 'gen-slip' : ''}`}>
      <KeizerScene strip slip={slipOf(c)} from={keizerSlip(Math.max(0, c.used - 1))} mid={0.5} />
      <div className="absolute inset-0 bg-gradient-to-r from-[#070a1c]/85 via-[#070a1c]/35 to-[#070a1c]/75" />
      <div className="relative px-3 pt-2 pb-2">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold text-white/80">{c.done ? 'Final' : c.rank ? 'Slipped To' : 'Playing For'}</div>
            <div key={c.rank} className={`animate-gen-pop origin-left text-[19px] font-black leading-tight truncate ${c.rank ? '' : 'text-[#ffd447]'}`}>{KEIZER_ENDS[c.rank].short}</div>
          </div>
          <div className="flex items-end gap-3 text-right tabular-nums shrink-0">
            {([['Level', `${c.level}/10`], ['Hits', `${c.hits}/${c.need}`]] as const).map(([l, v]) => (
              <div key={l}>
                <div className="text-[10px] font-extrabold text-white/80">{l}</div>
                <div className="text-[17px] font-black leading-tight">{v}</div>
              </div>
            ))}
            <div>
              <div className="text-[10px] font-extrabold text-white/80">{c.done ? 'Pitches' : c.rank === 3 ? 'Till Out' : 'Till Drop'}</div>
              <div key={c.used} className={`animate-gen-pop origin-right text-[19px] font-black leading-tight ${!c.done && c.left <= 3 ? 'text-[#ff7b6b]' : ''}`}>{c.done ? c.used : c.left}</div>
            </div>
          </div>
        </div>
        <Fuse used={c.used} className="h-1.5 mt-1.5" />
      </div>
    </div>
  )
}

/** Full screen every 5 pitches, every time he drops a place, and at the end. Tap to get back on the mound. */
export function ClimbCall({ c, onClose }: { c: Climb; onClose: () => void }) {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (c.done) return
    const t = setTimeout(() => close.current(), 5500)
    return () => clearTimeout(t)
  }, [c.done])
  const end = KEIZER_ENDS[c.rank]
  const dropped = !c.done && KEIZER_ENDS.some((e) => e.max === c.used)
  const kick = c.champ ? 'Grant Generals' : c.done ? (c.cleared < 10 ? 'Out of Pitches' : `Finished in ${c.used}`) : dropped ? 'You Slipped To' : c.rank ? 'Hanging On' : 'Still Alive For'
  const last = c.rank === 3 ? 'before your season is over' : 'before you drop'
  return createPortal(
    <button type="button" onClick={onClose} aria-label={`${kick} ${end.name}. ${c.done ? '' : `Level ${c.level}. ${c.left} pitches ${last}. `}Tap to continue.`} className="gen-dim-in fixed inset-0 z-[70] overflow-hidden bg-[#0b1026] text-white text-center cursor-pointer">
      <KeizerScene slip={slipOf(c)} from={keizerSlip(Math.max(0, c.used - (dropped || c.done ? 5 : 4)))} win={c.champ} mid={c.champ ? 0.56 : 0.4} />
      <span className="absolute inset-x-0 top-0 h-[34%] bg-gradient-to-b from-[#060818]/85 to-transparent" />
      <span className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#060818] to-transparent ${c.champ ? 'h-[34%]' : 'h-[56%] via-[#060818]/80'}`} />
      <span className="absolute inset-0 flex flex-col items-center justify-between px-5 pt-[max(5dvh,calc(env(safe-area-inset-top)+10px))] pb-[max(3dvh,calc(env(safe-area-inset-bottom)+10px))]">
        <span className={`block ${c.champ ? 'gen-crown' : ''}`}>
          <span className="block text-[clamp(13px,2dvh,20px)] font-black uppercase tracking-[0.2em] [text-shadow:0_2px_8px_#000]">{kick}</span>
          {c.champ ? (
            <span className="gen-gold block text-[min(23vw,15dvh,190px)] font-black uppercase italic leading-[0.86] tracking-tight mt-1.5">
              State
              <br />
              Champs
            </span>
          ) : (
            <span className={`animate-gen-burst block text-[min(13.5vw,9dvh,96px)] font-black leading-none tracking-tight mt-1 [text-shadow:0_4px_18px_#000] ${c.rank ? '' : 'text-[#ffd447]'}`}>{end.short}</span>
          )}
        </span>
        {c.champ ? (
          <span className="gen-crown block rounded-2xl bg-[#ffd447] text-[#0b1c4d] px-6 py-3 text-lg font-black">Won It in {c.used} Pitches</span>
        ) : (
          <span className="block w-full max-w-sm">
            {!c.done && (
              <span className="flex items-center justify-center gap-3 mb-[1.6dvh]">
                <span className={`animate-gen-burst text-[min(19vw,10dvh,110px)] font-black leading-none tabular-nums ${c.left <= 3 ? 'text-[#ff7b6b]' : ''}`}>{c.left}</span>
                <span className="text-left text-base font-black leading-tight">
                  pitch{c.left === 1 ? '' : 'es'} left
                  <br />
                  {last}
                </span>
              </span>
            )}
            <span className="block rounded-3xl bg-[#0a0f28]/80 border border-white/10 p-2.5">
              <span className="flex items-center gap-2 px-2 pt-0.5 pb-2">
                <span className="text-[13px] font-black whitespace-nowrap">Level {c.cleared >= 10 ? 10 : c.level}</span>
                <span className="flex-1 flex gap-1">
                  {Array.from({ length: 10 }, (_, i) => (
                    <span key={i} className={`flex-1 h-2 rounded-full ${i < c.cleared ? 'bg-[#ffd447]' : i === c.cleared && !c.done ? 'bg-white animate-pulse' : 'bg-white/20'}`} />
                  ))}
                </span>
              </span>
              {KEIZER_ENDS.slice(0, 4).map((e, i) => (
                <span key={e.name} className={`flex items-center justify-between rounded-2xl px-4 h-[clamp(26px,4.3dvh,42px)] text-[15px] font-black ${i === c.rank ? `${END[i]} animate-gen-pop` : i < c.rank ? 'text-white/35 line-through' : 'text-white/80'}`}>
                  <span>{e.name}</span>
                  <span className="text-[13px] tabular-nums">{i === 0 ? `${e.max} or fewer` : `${KEIZER_ENDS[i - 1].max + 1}–${e.max}`}</span>
                </span>
              ))}
              {c.rank === 4 && <span className={`flex items-center justify-center rounded-2xl px-4 h-[clamp(26px,4.3dvh,42px)] text-[15px] font-black ${END[4]}`}>{end.name}</span>}
            </span>
          </span>
        )}
      </span>
    </button>,
    document.body,
  )
}
