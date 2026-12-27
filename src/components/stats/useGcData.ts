'use client'

import { withTimeout } from '@/components/LoadRetry'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { lastUser } from '@/lib/offline'
import type { EarlyAhead, GcLine, SeasonType } from '@/lib/gcStats'

let gcCache: { who: string; at: number; p: Promise<{ lines: GcLine[]; ea: EarlyAheadRow[] }> } | null = null
/** Call after importing game stats or editing Early/Ahead so the next screen reloads them. */
export const clearGcCache = () => void (gcCache = null)

export type EarlyAheadRow = EarlyAhead & { season_year: number; season_type: SeasonType }

/** Loads every GameChanger stat line (all seasons) plus coach-entered Early/Ahead counts.
 *  forPlayer (parents): the same data through guardian_gc_data, with every other player anonymous. */
export function useGcData(skip = false, forPlayer?: string) {
  const [lines, setLines] = useState<GcLine[] | null>(null)
  const [ea, setEa] = useState<EarlyAheadRow[]>([])
  const [error, setError] = useState(false)
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    if (skip) return
    let cancelled = false
    setError(false)
    const supabase = createClient()
    const load = async () => {
      if (forPlayer) {
        const { data } = await supabase.rpc('guardian_gc_data', { p_player: forPlayer })
        if (cancelled) return
        const d = (data as { lines?: GcLine[]; ea?: EarlyAheadRow[] }) || {}
        setLines(d.lines || [])
        setEa(d.ea || [])
        return
      }
      // The whole stat history is the same on every screen: load it once per visit (10 min), not per chart
      const who = lastUser() || 'anon'
      const hit = gcCache && gcCache.who === who && Date.now() - gcCache.at < 10 * 60_000 ? gcCache : null
      if (hit) {
        const v = await hit.p
        if (cancelled) return
        setLines(v.lines)
        setEa(v.ea)
        return
      }
      const p = fetchAll(supabase)
      gcCache = { who, at: Date.now(), p }
      p.catch(() => (gcCache = null))
      const v = await p
      if (cancelled) return
      setLines(v.lines)
      setEa(v.ea)
    }
    const fetchAll = async (supabase: ReturnType<typeof createClient>) => {
      const all: GcLine[] = []
      const page = async (from: number) =>
        supabase
          .from('gc_season_stats')
          .select('id, player_id, player_name, season_year, season_type, stat_type, stats')
          .order('id')
          .range(from, from + 999)
      // The API returns at most 1000 rows per request and the history fills two, so ask for both (and Early/Ahead) at once
      const early = (async () => supabase.from('pitcher_early_ahead').select('player_name, early, ahead, season_year, season_type'))()
      const first = [page(0), page(1000)]
      for (let i = 0; ; i++) {
        const { data, error } = await (first[i] ?? page(i * 1000))
        if (error || !data) break
        all.push(...(data as GcLine[]))
        if (data.length < 1000) break
      }
      const { data: e } = await early
      return { lines: all, ea: (e as EarlyAheadRow[]) || [] }
    }
    withTimeout(load(), 30000).catch(() => {
      if (!cancelled) setError(true)
    })
    return () => {
      cancelled = true
    }
  }, [skip, forPlayer, nonce])
  return { lines, ea, error: error && lines === null, retry: () => setNonce((n) => n + 1) }
}

export const TYPE_ORDER: SeasonType[] = ['Spring', 'JV', 'JV2', 'Summer']
export const TYPE_LABEL: Record<SeasonType, string> = { Spring: 'Spring Varsity', JV: 'Spring JV', JV2: 'Spring JV2', Summer: 'Summer' }
