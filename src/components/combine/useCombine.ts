'use client'

import { useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase'
import type { Day, Raw, Score, TestKey } from '@/lib/combine'
import type { BoardRow } from './StrengthBoard'

export type Combine = { id: number; name: string; starts_on: string; ends_on: string; shared_at: string | null; all_names: boolean; schedule: Day[] }
export const COMBINE_COLS = 'id, name, starts_on, ends_on, shared_at, all_names, schedule'
export const keyOf = (a: string, t: string) => `${a}:${t}`

/** Saved scores: one player's, or everyone's (the database hands back 1,000 rows at a time) */
export async function loadResults(athlete?: string): Promise<Raw[] | null> {
  const out = new Map<string, Raw>()
  for (let from = 0; from < 50_000; from += 1000) {
    let q = createClient().from('combine_results').select('combine_id, athlete_id, test, value, form_only, tested_on, entered_by')
    if (athlete) q = q.eq('athlete_id', athlete)
    const { data, error } = await q.order('combine_id').order('athlete_id').order('test').order('tested_on').range(from, from + 999)
    if (error) return null
    const rows = (data as Raw[]) || []
    rows.forEach((r) => out.set(`${r.combine_id}:${keyOf(r.athlete_id, r.test)}:${r.tested_on}`, { ...r, value: r.value == null ? null : Number(r.value) }))
    if (rows.length < 1000) break
  }
  return [...out.values()]
}
export async function loadScores(combine: number, athlete?: string): Promise<Score[]> {
  const { data } = await createClient().rpc('combine_scores', { p_combine: combine, p_athlete: athlete ?? null })
  return (data as Score[]) || []
}
const T = [null, 'top', 'middle', 'bottom'] as const
/** The leaderboard players see: names under 50 only if a coach shows every name */
export async function loadBoard(combine: number): Promise<BoardRow[]> {
  const { data } = await createClient().rpc('combine_board', { p_combine: combine })
  return ((data as { team_rank: number; name: string | null; grad_year: number | null; total: number; power: number | null; lifts: number | null; speed: number | null; me: boolean; total_third: number | null; power_third: number | null; lifts_third: number | null; speed_third: number | null }[]) || []).map((r) => ({ key: `${r.team_rank}-${r.me}`, rank: r.team_rank, name: r.name, grad: r.grad_year, total: r.total, power: r.power, lifts: r.lifts, speed: r.speed, at: { total: T[r.total_third ?? 0], power: T[r.power_third ?? 0], lifts: T[r.lifts_third ?? 0], speed: T[r.speed_third ?? 0] }, me: r.me }))
}
/** Save, or clear when there's nothing left, one score on one day */
export async function writeScore(combine: number, athlete: string, test: TestKey, day: string, value: number | null, form: boolean): Promise<string | null> {
  const sb = createClient()
  const { error } =
    value == null && !form
      ? await sb.from('combine_results').delete().eq('combine_id', combine).eq('athlete_id', athlete).eq('test', test).eq('tested_on', day)
      : await sb.from('combine_results').upsert({ combine_id: combine, athlete_id: athlete, test, value, form_only: form, tested_on: day }, { onConflict: 'combine_id,athlete_id,test,tested_on' })
  return error?.message ?? null
}
/** The local copy after a save */
export const applyScore = (rows: Raw[], r: Raw) => [...rows.filter((x) => !(x.combine_id === r.combine_id && x.athlete_id === r.athlete_id && x.test === r.test && x.tested_on === r.tested_on)), ...(r.value == null && !r.form_only ? [] : [r])]

/** A refresh never overwrites a score still on its way: it waits for saves, and reads again if one landed meanwhile. */
export function useSafeReads() {
  const saving = useRef(new Set<Promise<unknown>>())
  const saves = useRef(0)
  const track = useCallback(<T,>(p: Promise<T>): Promise<T> => {
    saves.current++
    saving.current.add(p)
    p.finally(() => saving.current.delete(p))
    return p
  }, [])
  const read = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    for (;;) {
      await Promise.allSettled([...saving.current])
      const seen = saves.current
      const got = await fn()
      if (saves.current === seen) return got
    }
  }, [])
  return { track, read }
}
