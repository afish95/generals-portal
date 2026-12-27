import { createClient } from '@/lib/supabase'
import type { Exercise } from '@/lib/training'

// The drill list (500+ rows) is the same on every screen: load it once per visit (10 min) instead of on every Day Plan load.
let cache: { at: number; p: Promise<Exercise[]> } | null = null
export function getExercises(): Promise<Exercise[]> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.p
  const p = Promise.resolve(createClient().from('exercises').select('*')).then(({ data, error }) => {
    if (error) throw error
    return (data as Exercise[]) || []
  })
  cache = { at: Date.now(), p }
  p.catch(() => (cache = null))
  return p
}
/** After a drill is created or edited */
export const clearExerciseCache = () => void (cache = null)
const gone = new Set<number>()
/** The saved list, or a fresh one if a coach has just added one of these drills. Empty if it can't load. */
export async function exercisesFor(ids: number[]): Promise<Exercise[]> {
  try {
    const list = await getExercises()
    const have = new Set(list.map((e) => e.id))
    const missing = ids.filter((id) => !have.has(id) && !gone.has(id))
    if (!missing.length) return list
    clearExerciseCache()
    const fresh = await getExercises()
    // still not there: it's been deleted, so don't look for it again
    missing.forEach((id) => !fresh.some((e) => e.id === id) && gone.add(id))
    return fresh
  } catch {
    return []
  }
}
