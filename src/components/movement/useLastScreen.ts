import { useEffect, useState } from 'react'
import { SCREEN_COLS, isStability, readScreen, retestLine, topTwo, type Screen } from '@/lib/movement'
import { createClient } from '@/lib/supabase'

/** A player's latest screen, and one line about it. undefined while it loads. */
export function useLastScreen(athleteId: string, key: unknown = 0) {
  const [any, setAny] = useState(false)
  const [s, setS] = useState<Screen | null | undefined>(undefined)
  useEffect(() => {
    let off = false
    createClient()
      .from('movement_screens')
      .select(SCREEN_COLS)
      .eq('athlete_id', athleteId)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (off) return
        const all = (data as unknown as Screen[]) || []
        setAny(all.length > 0)
        setS(all.find((x) => !isStability(x)) ?? null)
      })
    return () => {
      off = true
    }
  }, [athleteId, key])
  const top = s ? topTwo(readScreen(s.results, s.throws))[0] : undefined
  return { any, line: s === undefined ? ' ' : s ? `${top ? top.name : 'No limitations'} · ${retestLine(s.created_at)}` : 'Mobility and stability · phone and tape' }
}
