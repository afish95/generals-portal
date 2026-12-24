'use client'

import { ChevronDown } from 'lucide-react'
import { PITCH_TYPES, pitchColor, pitchName } from '@/lib/bullpen'
import type { Tone } from '@/lib/bullpenGames'

const TONE: Record<Tone, string> = { gold: 'bg-[#ffd447] text-[#1a1a1a]', good: 'bg-emerald-600 text-white', ok: 'bg-slate-700 text-white', bad: 'bg-red-600 text-white' }

/** One line: the pitch, where it goes, and the velo. What just happened flashes over the first two. */
export default function PitchLine({ type, onType, text, event, from, velo, onVelo }: { type: string; /** he can change it: tap the pitch for the list */ onType?: (t: string) => void; text: string; event?: { text: string; tone: Tone } | null; from?: { delivery: string | null; hold: number | null } | null; velo: string; onVelo: (v: string) => void }) {
  return (
    <div className="flex items-stretch gap-1.5 h-11">
      <div role="status" className={`flex-1 min-w-0 rounded-xl overflow-hidden flex items-stretch font-black ${event ? `${TONE[event.tone]} animate-gen-pop` : 'bg-[#0b1c4d] text-white'}`}>
        {event ? (
          <span className="flex-1 min-w-0 self-center text-center text-sm leading-tight px-2 line-clamp-2">{event.text}</span>
        ) : (
          <>
            <span className="relative shrink-0 flex items-center gap-0.5 px-3 text-[13px] text-white" style={{ background: pitchColor(type) }}>
              {pitchName(type)}
              {onType && (
                <>
                  <ChevronDown className="w-3.5 h-3.5 -mr-1" />
                  <select value={type} onChange={(e) => onType(e.target.value)} aria-label="Pitch" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base text-slate-900">
                    {PITCH_TYPES.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </span>
            <span className="flex-1 min-w-0 self-center px-2.5 text-[13px] leading-[1.15] line-clamp-2">{text}</span>
            {from?.delivery && (
              <span className="shrink-0 self-center mr-1.5 px-1.5 py-1 rounded-lg bg-[#ffd447] text-[#1a1a1a] text-[11px] leading-[1.1] text-center">
                {from.delivery}
                {from.hold ? <span className="block">Hold {from.hold} s</span> : null}
              </span>
            )}
          </>
        )}
      </div>
      <input inputMode="decimal" value={velo} onChange={(e) => onVelo(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} placeholder="Velo" aria-label="Velo (mph)" className="w-16 px-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-center shrink-0" />
    </div>
  )
}
