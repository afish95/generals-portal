'use client'

import { withTimeout } from '@/components/LoadRetry'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { addDays, localDate } from '@/lib/training'
import { weekStart } from '@/components/stats/WeeklyRecap'
import { CUP_CLASSES, CUP_SEASON_START } from '@/lib/points'
import { METRICS } from '@/components/stats/PositionLeaderboard'
import type { GcLine } from '@/lib/gcStats'
import type { EarlyAheadRow } from '@/components/stats/useGcData'
import { kindOf, type ScheduleEvent } from '@/lib/schedule'
import type { Opponent } from '@/lib/opponents'

export type LbRow = { athlete_id: string; full_name: string; position_group: string | null; metric: string; value: number; sample: number }
export type Player = { id: string; full_name: string; grad_year: number | null; position_group: string | null }
export type Standing = { grad_year: number; players: number; earned: number; available: number; pct: number; perfect_days: number }
export type Period = 'week' | '30d' | 'all'
export const PERIOD_LABEL: Record<Period, string> = { week: 'This Week', '30d': 'Last 30 Days', all: 'All-Time' }

export type MetricDef = (typeof METRICS)['pitchers'][number] & { side: 'pitchers' | 'hitters' }
export const ALL_METRICS: MetricDef[] = [
  ...METRICS.pitchers.map((m) => ({ ...m, side: 'pitchers' as const })),
  ...METRICS.hitters.map((m) => ({ ...m, side: 'hitters' as const })),
]
export const metricDef = (k: string) => ALL_METRICS.find((m) => m.key === k) ?? ALL_METRICS[0]
export const fmtVal = (m: MetricDef, v: number) => (m.unit === 's' ? v.toFixed(2) : m.unit === '%' ? Math.round(v).toString() : (Math.round(v * 10) / 10).toString())
export const unitOf = (m: MetricDef) => m.unit.trim()

export type GfxData = {
  players: Player[]
  lb: Record<Period, LbRow[]>
  lines: GcLine[]
  ea: EarlyAheadRow[]
  games: (ScheduleEvent & { opponent_id?: number | null })[]
  opponents: Map<number, Opponent>
  cupWeek: Standing[]
  cupSeason: Standing[]
  logo: string | null
  weekOf: string
}

async function toDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => resolve(null)
      r.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}
/** Opponent logos are on other sites: embed them as data so the PNG export can draw them (falls back to initials). */
const logoCache = new Map<string, Promise<string | null>>()
export const embedImage = (url: string) => {
  if (!logoCache.has(url)) logoCache.set(url, toDataUrl(url))
  return logoCache.get(url)!
}

const num = (r: Record<string, unknown>) => ({ ...r, value: Number(r.value), sample: Number(r.sample) }) as LbRow
const cupRows = (data: unknown) => {
  const got = new Map(((data as Standing[]) || []).map((r) => [Number(r.grad_year), { grad_year: Number(r.grad_year), players: Number(r.players), earned: Number(r.earned), available: Number(r.available), pct: Number(r.pct), perfect_days: Number(r.perfect_days) }]))
  return CUP_CLASSES.map((g) => got.get(g) || { grad_year: g, players: 0, earned: 0, available: 0, pct: 0, perfect_days: 0 }).sort((a, b) => b.pct - a.pct || b.earned - a.earned)
}

/** Everything the Graphics templates draw from, loaded once when the tab opens. */
export function useGraphicsData() {
  const [d, setD] = useState<GfxData | null>(null)
  const [error, setError] = useState(false)
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    let cancelled = false
    setError(false)
    const sb = createClient()
    const today = localDate()
    const wk = weekStart(today)
    const load = async () => {
      const lines: GcLine[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('gc_season_stats').select('id, player_id, player_name, season_year, season_type, stat_type, stats').order('id').range(from, from + 999)
        if (error || !data) break
        lines.push(...(data as GcLine[]))
        if (data.length < 1000) break
      }
      const [players, all, d30, week, ea, games, opps, cw, cs, logo] = await Promise.all([
        sb.from('profiles').select('id, full_name, grad_year, position_group').eq('role', 'player').eq('is_active', true).order('full_name'),
        sb.rpc('position_leaderboard', { p_since: '2000-01-01' }),
        sb.rpc('position_leaderboard', { p_since: addDays(today, -29) }),
        sb.rpc('position_leaderboard', { p_since: wk }),
        sb.from('pitcher_early_ahead').select('player_name, early, ahead, season_year, season_type'),
        sb.from('team_schedule').select('*').gte('event_date', addDays(today, -21)).order('event_date').limit(200),
        sb.from('opponents').select('id, name, short, color, logo_url'),
        sb.rpc('class_points_cached', { p_from: wk, p_to: today }),
        sb.rpc('class_points_cached', { p_from: CUP_SEASON_START, p_to: today }),
        toDataUrl('/icons/logo-512.png'),
      ])
      if (cancelled) return
      setD({
        players: (players.data as Player[]) || [],
        lb: { all: ((all.data as Record<string, unknown>[]) || []).map(num), '30d': ((d30.data as Record<string, unknown>[]) || []).map(num), week: ((week.data as Record<string, unknown>[]) || []).map(num) },
        lines,
        ea: (ea.data as EarlyAheadRow[]) || [],
        games: ((games.data as ScheduleEvent[]) || []).filter((e) => kindOf(e.event_type) === 'game'),
        opponents: new Map(((opps.data as Opponent[]) || []).map((o) => [o.id, o])),
        cupWeek: cupRows(cw.data),
        cupSeason: cupRows(cs.data),
        logo,
        weekOf: wk,
      })
    }
    withTimeout(load(), 45000).catch(() => {
      if (!cancelled) setError(true)
    })
    return () => {
      cancelled = true
    }
  }, [nonce])
  return { d, error: error && d === null, retry: () => setNonce((n) => n + 1) }
}
