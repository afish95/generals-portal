'use client'

import { createClient } from '@/lib/supabase'

/** Last known points per athlete + day on this device, so a check-off needs one points lookup instead of two. */
const known = new Map<string, { earned: number; at: number }>()
const keyOf = (athleteId: string, date: string) => `${athleteId}|${date}`

/** The signed-in athlete's daily points earned on a given date. */
export async function myEarned(athleteId: string, date: string): Promise<number> {
  const { data } = await createClient().rpc('athlete_points', { p_athlete: athleteId, p_from: date, p_to: date })
  const row = ((data as { athlete_id: string; earned: number }[]) || []).find((r) => r.athlete_id === athleteId)
  const earned = Number(row?.earned ?? 0)
  known.set(keyOf(athleteId, date), { earned, at: Date.now() })
  return earned
}

/**
 * Runs an action and reports how many daily points it added (0 if none).
 * Use it to decide whether to play the "+1 point" animation.
 * The "before" count comes from the last lookup on this device when it's under 2 minutes old.
 */
export async function withPointsDelta(athleteId: string, date: string, action: () => Promise<unknown>): Promise<number> {
  const k = keyOf(athleteId, date)
  const last = known.get(k)
  const before = last && Date.now() - last.at < 120_000 ? last.earned : await myEarned(athleteId, date)
  await action()
  const after = await myEarned(athleteId, date)
  return Math.max(0, after - before)
}
