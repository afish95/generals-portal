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
/** The saved list, or a fresh one if a coach has just added one of these drills. Empty if it can't load. */
export async function exercisesFor(ids: number[]): Promise<Exercise[]> {
  try {
    const list = await getExercises()
    const have = new Set(list.map((e) => e.id))
    if (ids.every((id) => have.has(id))) return list
    clearExerciseCache()
    return await getExercises()
  } catch {
    return []
  }
}
