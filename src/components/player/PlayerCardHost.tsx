'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import { AthleteSheet, PlayerCard } from '@/components/parts'
import RecentLogs from '@/components/coach/RecentLogs'
import { PROFILE_FIELDS, type Profile } from '@/lib/training'

const EVENT = 'generals-player-card'

/** Open a player's Player Card from anywhere (coaches: any player; players: their own). */
export function openPlayerCard(id: string | null | undefined) {
  if (!id || typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id }))
}

/** A player's name that opens their Player Card for coaches (plain text for everyone else). */
export function PlayerName({ id, name, className = '' }: { id: string | null | undefined; name: string; className?: string }) {
  const { isCoach, profile } = useProfile()
  if (!id || (!isCoach && id !== profile.id)) return <span className={className}>{name}</span>
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        openPlayerCard(id)
      }}
      className={`text-left hover:underline underline-offset-2 cursor-pointer ${className}`}
    >
      {name}
    </button>
  )
}

/** Mounted once in the app shell: shows the Player Card sheet when openPlayerCard() fires. */
export function PlayerCardHost() {
  const { isCoach, profile } = useProfile()
  const [person, setPerson] = useState<Profile | null>(null)
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      if (!isCoach && id !== profile.id) return
      createClient()
        .from('profiles')
        .select(PROFILE_FIELDS)
        .eq('id', id)
        .maybeSingle()
        .then(({ data }) => data && setPerson(data as Profile))
    }
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [isCoach, profile.id])
  if (!person) return null
  if (isCoach) return <AthleteSheet athlete={person} onClose={() => setPerson(null)} />
  return <MyCardSheet id={person.id} onClose={() => setPerson(null)} />
}

/** A player's own card as a full-screen sheet. */
export function MyCardSheet({ id, onClose }: { id: string; onClose: () => void }) {
  useBackClose(onClose)
  return (
    <div className="gen-wipe-up fixed inset-0 lg:left-[var(--side-w,220px)] z-[55] bg-[#D9DADB] overflow-y-auto">
      <div className="max-w-6xl mx-auto px-4 py-4 space-y-4" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
        <div className="flex items-center">
          <div className="flex-1 text-[11px] font-extrabold tracking-[0.2em] text-[#55585C]">PLAYER CARD</div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 rounded-2xl bg-white/70 flex items-center justify-center cursor-pointer text-[#0E3D72]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <PlayerCard id={id} coach={false} />
        <div className="max-w-xl mx-auto lg:mx-0">
          <RecentLogs athleteId={id} />
        </div>
      </div>
    </div>
  )
}
