'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { stuffOf, type RPitch } from '@/lib/rapsodo'

export type StaffData = { rows: RPitch[]; names: Map<string, string> }
let cache: Promise<StaffData> | null = null

/** Every Rapsodo pitch the coach can see (paged), plus roster names. Loaded once per app session. */
export function loadStaffPitches(): Promise<StaffData> {
  return (cache ??= (async () => {
    const sb = createClient()
    const out: RPitch[] = []
    for (let from = 0; ; from += 1000) {
      const { data } = await sb
        .from('rapsodo_pitches')
        .select('unique_id, athlete_id, player_name, pitch_type, velo, stuff_plus, session_date, ivb, hb, vb_spin, hb_spin, extension, rel_height, rel_side, spin_eff')
        .order('id')
        .range(from, from + 999)
      out.push(...((data as RPitch[]) || []).map((p) => ({ ...p, velo: p.velo == null ? null : Number(p.velo), stuff_plus: stuffOf(p) })))
      if (!data || data.length < 1000) break
    }
    const ids = [...new Set(out.map((p) => p.athlete_id).filter((x): x is string => !!x))]
    const { data: ps } = ids.length ? await sb.from('profiles').select('id, full_name').in('id', ids) : { data: [] }
    return { rows: out, names: new Map(((ps as { id: string; full_name: string }[]) || []).map((p) => [p.id, p.full_name])) }
  })().catch((e) => {
    cache = null
    throw e
  }))
}

export function useStaffPitches() {
  const [d, setD] = useState<StaffData | null>(null)
  useEffect(() => {
    let live = true
    loadStaffPitches().then((x) => live && setD(x)).catch(() => live && setD({ rows: [], names: new Map() }))
    return () => {
      live = false
    }
  }, [])
  return d
}
