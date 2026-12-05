'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'

export type Mark = { athlete_id: string; full_name: string; is_active: boolean; grad_year: number | null; position_group: string | null; metric: string; value: number; day: string }
export type MetricDef = { key: string; label: string; short: string; unit: string; lower?: boolean; dp?: number }

/** Training stats with history (logged marks), in display order */
export const TREND_METRICS: MetricDef[] = [
  { key: 'mound_velo', label: 'Mound Velo', short: 'Mound', unit: 'mph' },
  { key: 'pulldown_velo', label: 'Pulldown Velo', short: 'Pulldown', unit: 'mph' },
  { key: 'plyo_velo', label: 'Plyo Velo (150g)', short: 'Plyo Velo', unit: 'mph' },
  { key: 'long_toss', label: 'Long Toss', short: 'Long Toss', unit: 'ft', dp: 0 },
  { key: 'bat_speed', label: 'Bat Speed', short: 'Bat Speed', unit: 'mph' },
  { key: 'exit_velo', label: 'Exit Velo', short: 'Exit Velo', unit: 'mph' },
  { key: 'pos_velo', label: 'Positional Velo', short: 'Pos. Velo', unit: 'mph' },
  { key: 'time_to_first', label: 'Home to 1st', short: 'Home-1st', unit: 's', lower: true, dp: 2 },
  { key: 'pop_time', label: 'Pop Time', short: 'Pop Time', unit: 's', lower: true, dp: 2 },
]
export const metricDef = (k: string) => TREND_METRICS.find((m) => m.key === k) ?? { key: k, label: k, short: k, unit: '' }
export const fmtMark = (m: MetricDef, v: number) => `${v.toFixed(m.dp ?? 1)}${m.unit === 's' ? 's' : ` ${m.unit}`}`
export const better = (m: MetricDef, a: number, b: number) => (m.lower ? a < b : a > b)

let cache: Promise<Mark[]> | null = null
export const loadMarks = () =>
  (cache ??= Promise.resolve(createClient().rpc('training_marks'))
    .then(({ data }) => ((data as Mark[]) || []).map((r) => ({ ...r, value: Number(r.value) })))
    .catch(() => {
      cache = null
      return [] as Mark[]
    }))

export function useMarks() {
  const [d, setD] = useState<Mark[] | null>(null)
  useEffect(() => {
    let live = true
    loadMarks().then((x) => live && setD(x))
    return () => {
      live = false
    }
  }, [])
  return d
}

export type Pr = Mark & { prev: number; prevDay: string }
/** A mark is a PR when it beats that player's earlier best for the stat (first-ever marks aren't PRs) */
export function findPrs(marks: Mark[]): Pr[] {
  const best = new Map<string, Mark>()
  const out: Pr[] = []
  for (const r of marks) {
    const k = `${r.athlete_id}|${r.metric}`
    const b = best.get(k)
    const m = metricDef(r.metric)
    if (!b) best.set(k, r)
    else if (better(m, r.value, b.value)) {
      out.push({ ...r, prev: b.value, prevDay: b.day })
      best.set(k, r)
    }
  }
  return out.reverse()
}
