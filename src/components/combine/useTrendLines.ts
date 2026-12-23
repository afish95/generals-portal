'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { STAT_EXERCISES } from '@/lib/trainingMetrics'

export type Pt = { day: string; v: number }
export type Lines = { velo: { label: string; pts: Pt[] }; weight: Pt[] }
/** At most n points: always the first and last, the rest spread evenly between */
const thin = (pts: Pt[], n = 6) => (pts.length <= n ? pts : Array.from({ length: n }, (_, i) => pts[Math.round((i * (pts.length - 1)) / (n - 1))]))

/** Velo and body weight history for the report. Pitchers get mound velo, everyone else exit velo (whichever they have logged). */
export function useTrendLines(athleteId: string | null, position: string | null | undefined, until: string): Lines | null {
  const [lines, setLines] = useState<Lines | null>(null)
  useEffect(() => {
    if (!athleteId) return
    let live = true
    const sb = createClient()
    const year = `${Number(until.slice(0, 4)) - 1}${until.slice(4)}`
    Promise.all([
      sb.rpc('drill_trends', { p_athlete: athleteId, p_since: year }),
      sb.from('body_weights').select('measured_on, weight_lb').eq('athlete_id', athleteId).gte('measured_on', year).order('measured_on'),
    ]).then(([t, w]) => {
      if (!live) return
      const rows = (t.data as { exercise_id: number; d: string; best: number }[]) || []
      const series = (metric: string) => {
        const ids = new Set(STAT_EXERCISES.filter((s) => s.metric === metric).map((s) => s.exerciseId))
        const m = new Map<string, number>()
        for (const r of rows) if (ids.has(r.exercise_id)) m.set(String(r.d), Math.max(m.get(String(r.d)) ?? 0, Number(r.best)))
        return [...m].map(([day, v]) => ({ day, v })).filter((p) => p.day <= until).sort((a, b) => a.day.localeCompare(b.day))
      }
      const mound = { label: 'Mound Velo', pts: series('mound_velo') }
      const exit = { label: 'Exit Velo', pts: series('exit_velo') }
      const [first, second] = ['pitcher', 'two_way'].includes(position ?? '') ? [mound, exit] : [exit, mound]
      const pick = first.pts.length || !second.pts.length ? first : second
      setLines({ velo: { label: pick.label, pts: thin(pick.pts) }, weight: thin(((w.data as { measured_on: string; weight_lb: number }[]) || []).map((r) => ({ day: r.measured_on, v: Number(r.weight_lb) })).filter((p) => p.day <= until)) })
    })
    return () => {
      live = false
    }
  }, [athleteId, position, until])
  return lines
}
