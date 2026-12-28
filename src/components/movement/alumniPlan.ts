import { SCREEN_COLS, draftPlan, isStability, readScreen, stepUp, type PlanDrill, type Screen } from '@/lib/movement'
import { createClient } from '@/lib/supabase'

/**
 * Alumni run on their own: the app's drafted drills go straight to their Day Plan, with no coach approval.
 * Returns null for a current player (his drills wait for a coach). Throws when it can't tell.
 */
export async function alumniPlan(s: Screen): Promise<PlanDrill[] | null> {
  if (isStability(s)) return null
  const sb = createClient()
  const who = await sb.from('profiles').select('is_alumni').eq('id', s.athlete_id).maybeSingle()
  if (who.error) throw new Error(who.error.message)
  if (!(who.data as { is_alumni: boolean | null } | null)?.is_alumni) return null
  // still limited after doing the last drills enough days = harder ones, same as the coach's draft
  const { data } = await sb.from('movement_screens').select(SCREEN_COLS).eq('athlete_id', s.athlete_id).eq('status', 'approved').order('created_at', { ascending: false }).limit(1)
  const prev = ((data as unknown as Screen[]) || [])[0]
  let days = 0
  if (prev?.plan.length) {
    const c = await sb.from('movement_checks').select('check_date').eq('athlete_id', s.athlete_id).eq('screen_id', prev.id)
    days = new Set(((c.data as { check_date: string }[]) || []).map((x) => x.check_date)).size
  }
  return draftPlan(readScreen(s.results, s.throws), prev?.plan.length ? stepUp(prev, days) : undefined)
}
