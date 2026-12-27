import { useEffect, useState } from 'react'
import { SCREEN_COLS, readScreen, retestLine, topTwo, type Screen } from '@/lib/movement'
import { createClient } from '@/lib/supabase'

/** A player's latest screen, and one line about it. undefined while it loads. */
export function useLastScreen(athleteId: string, key: unknown = 0) {
  const [s, setS] = useState<Screen | null | undefined>(undefined)
  useEffect(() => {
    let off = false
    createClient()
      .from('movement_screens')
      .select(SCREEN_COLS)
      .eq('athlete_id', athleteId)
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data }) => !off && setS(((data as unknown as Screen[]) || [])[0] ?? null))
    return () => {
      off = true
    }
  }, [athleteId, key])
  const top = s ? topTwo(readScreen(s.results, s.throws))[0] : undefined
  return { screen: s ?? null, line: s === undefined ? ' ' : s ? `${top ? top.name : 'No limitations'} · ${retestLine(s.created_at)}` : '7 tests · phone and tape · ~7 min' }
}
