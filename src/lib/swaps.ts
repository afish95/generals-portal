'use client'

import { createClient } from '@/lib/supabase'
import { getExercises } from '@/lib/exerciseCache'

export type Intent = 'low' | 'med' | 'high'
export type SwapDrill = { key: string; section: string | null; block: string | null; name: string; video_url: string | null; notes: string | null; sets: number | null; reps: string | null }
type Tpl = { id: number; name: string; kind: string; intent: string | null }

let tpls: Promise<Tpl[]> | null = null
const allTemplates = () =>
  (tpls ||= (async () => {
    const { data } = await createClient().from('workout_templates').select('id, name, kind, intent').eq('is_active', true)
    return (data as Tpl[]) || []
  })())

const words = (s: string) => new Set(s.toLowerCase().replace(/[()]/g, ' ').split(/\s+/).filter((w) => w.length > 1))

/** The program's workout of the same kind at the chosen intensity, preferring the same week version (W1/W2, Wk 1-2…) as today's. */
export async function pickTemplate(kind: string, intent: Intent, currentTemplateId: number | null): Promise<Tpl | null> {
  const list = await allTemplates()
  const cur = list.find((t) => t.id === currentTemplateId)
  const options = list.filter((t) => t.kind === kind && t.intent === intent)
  if (!options.length) return null
  const mine = cur ? words(cur.name) : new Set<string>()
  const score = (t: Tpl) => [...words(t.name)].filter((w) => mine.has(w)).length + (/pen\b/i.test(t.name) ? -5 : 0)
  return options.sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))[0]
}

export const templateName = async (id: number | null) => (id ? (await allTemplates()).find((t) => t.id === id)?.name ?? null : null)

/** Throwing Board day at another effort: his own drill group's version */
export async function boardDrills(workoutId: number, athleteId: string, intent: Intent): Promise<SwapDrill[] | null> {
  const { data, error } = await createClient().rpc('throwing_swap', { p_workout: workoutId, p_athlete: athleteId, p_intent: intent })
  // a throwing day always has drills, so nothing back means it didn't load
  return error || !(data as SwapDrill[] | null)?.length ? null : (data as SwapDrill[])
}

/** Where a switched board day is kept on screen: one spot per workout and effort, so a slow answer can't show the wrong day */
export const boardKey = (workoutId: number, intent: Intent) => -(workoutId * 10 + ['low', 'med', 'high'].indexOf(intent))

const drillCache = new Map<number, Promise<SwapDrill[]>>()
/** A workout template's drills in order: each section (Pre-Throw, Throwing, Post-Throw…) and its progression's drills. */
export function templateDrills(templateId: number): Promise<SwapDrill[]> {
  if (!drillCache.has(templateId))
    drillCache.set(
      templateId,
      (async () => {
        const sb = createClient()
        const { data: ti } = await sb.from('workout_template_items').select('position, label, progression_id').eq('template_id', templateId).order('position')
        const rows = (ti as { position: number; label: string | null; progression_id: number | null }[]) || []
        const ids = rows.map((r) => r.progression_id).filter((x): x is number => x != null)
        const [{ data: pi }, ex] = await Promise.all([
          ids.length ? sb.from('progression_items').select('id, progression_id, position, block, exercise_id, label, sets, reps').in('progression_id', ids).order('position') : Promise.resolve({ data: [] }),
          getExercises(),
        ])
        const exMap = new Map(((ex as { id: number; name: string; video_url: string | null; notes: string | null }[]) || []).map((e) => [e.id, e]))
        const items = (pi as { id: number; progression_id: number; position: number; block: string | null; exercise_id: number | null; label: string | null; sets: number | null; reps: string | null }[]) || []
        const out: SwapDrill[] = []
        for (const r of rows) {
          for (const it of items.filter((x) => x.progression_id === r.progression_id)) {
            const e = it.exercise_id ? exMap.get(it.exercise_id) : null
            out.push({ key: `${r.position}-${it.id}`, section: r.label, block: it.block, name: e?.name || it.label || 'Drill', video_url: e?.video_url ?? null, notes: e?.notes ?? null, sets: it.sets, reps: it.reps })
          }
        }
        return out
      })()
    )
  return drillCache.get(templateId)!
}
