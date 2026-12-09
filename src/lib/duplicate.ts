import { createClient } from '@/lib/supabase'

/** Guidebook §4: Duplicate makes "{Name} (Copy)" with a new id, same folder/tags/content, assigned to nobody. */

type Row = Record<string, unknown>
const strip = (r: Row, drop: string[]) => Object.fromEntries(Object.entries(r).filter(([k]) => !['id', 'created_at', 'updated_at', ...drop].includes(k)))

/** Insert with "(Copy)", then "(Copy 2)"… when the name must be unique (drills). */
async function insertNamed(table: string, row: Row, name: string): Promise<Row> {
  const sb = createClient()
  for (let n = 1; n <= 20; n++) {
    const copyName = `${name} (Copy${n > 1 ? ` ${n}` : ''})`
    const { data, error } = await sb.from(table).insert({ ...row, name: copyName }).select('*').single()
    if (!error && data) return data as Row
    if (error && error.code !== '23505') throw new Error(error.message)
  }
  throw new Error('Could not find a free name for the copy')
}

export async function duplicateDrill(id: number): Promise<Row> {
  const sb = createClient()
  const { data, error } = await sb.from('exercises').select('*').eq('id', id).single()
  if (error || !data) throw new Error(error?.message || 'Drill not found')
  const d = data as Row
  // metric_key ties a drill to a leaderboard stat and external_id to the VeloBeam import: the copy gets neither
  return insertNamed('exercises', { ...strip(d, ['external_id', 'metric_key']), is_demo: false }, String(d.name))
}

export async function duplicateProgression(id: number): Promise<Row> {
  const sb = createClient()
  const [{ data: p, error }, { data: items }] = await Promise.all([
    sb.from('progressions').select('*').eq('id', id).single(),
    sb.from('progression_items').select('*').eq('progression_id', id).order('position'),
  ])
  if (error || !p) throw new Error(error?.message || 'Progression not found')
  const copy = await insertNamed('progressions', strip(p as Row, ['external_id']), String((p as Row).name))
  const list = ((items as Row[]) || []).map((i) => ({ ...strip(i, ['progression_id']), progression_id: copy.id }))
  if (list.length) {
    const { error: e } = await sb.from('progression_items').insert(list)
    if (e) throw new Error(e.message)
  }
  return copy
}

export async function duplicateWorkout(id: number): Promise<Row> {
  const sb = createClient()
  const [{ data: t, error }, { data: items }] = await Promise.all([
    sb.from('workout_templates').select('*').eq('id', id).single(),
    sb.from('workout_template_items').select('*').eq('template_id', id).order('position'),
  ])
  if (error || !t) throw new Error(error?.message || 'Workout not found')
  const copy = await insertNamed('workout_templates', strip(t as Row, []), String((t as Row).name))
  const list = ((items as Row[]) || []).map((i) => ({ ...strip(i, ['template_id']), template_id: copy.id }))
  if (list.length) {
    const { error: e } = await sb.from('workout_template_items').insert(list)
    if (e) throw new Error(e.message)
  }
  return copy
}

export async function duplicateProgram(id: number): Promise<Row> {
  const sb = createClient()
  const [{ data: p, error }, { data: days }, { data: addons }] = await Promise.all([
    sb.from('programs').select('*').eq('id', id).single(),
    sb.from('program_days').select('*').eq('program_id', id),
    sb.from('program_addons').select('*').eq('program_id', id),
  ])
  if (error || !p) throw new Error(error?.message || 'Program not found')
  const copy = await insertNamed('programs', strip(p as Row, []), String((p as Row).name))
  const d = ((days as Row[]) || []).map((x) => ({ ...strip(x, ['program_id']), program_id: copy.id }))
  const a = ((addons as Row[]) || []).map((x) => ({ ...strip(x, ['program_id']), program_id: copy.id }))
  if (d.length) {
    const { error: e } = await sb.from('program_days').insert(d)
    if (e) throw new Error(e.message)
  }
  if (a.length) await sb.from('program_addons').insert(a)
  return copy
}
