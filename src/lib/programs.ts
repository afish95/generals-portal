import { itemLabel } from './training'
export type Intent = 'low' | 'med' | 'high'
export type ProgramKind = 'throwing' | 'hitting' | 'catching' | 'lifting'
export const PROGRAM_KINDS: ProgramKind[] = ['throwing', 'hitting', 'catching', 'lifting']
/** Labels for each kind of program (the builder's three slots and the day note). */
export const KIND_INFO: Record<ProgramKind, { label: string; pre: string; main: string; post: string; note: string; days: string }> = {
  throwing: { label: 'Throwing', pre: 'Pre-Throw', main: 'Throwing', post: 'Post-Throw', note: 'Throwing note (e.g. Long toss to 180 ft, 25 throws)', days: 'throwing days' },
  hitting: { label: 'Hitting', pre: 'Warm-Up', main: 'Hitting', post: 'Finish', note: 'Hitting note (e.g. 5 rounds front toss, 2 rounds BP)', days: 'hitting days' },
  lifting: { label: 'Lifting', pre: 'Warm-Up', main: 'Lift', post: 'Finish', note: 'Lift note (e.g. Team Lift · Grant HS Weight Room)', days: 'lift days' },
  catching: { label: 'Catching', pre: 'Warm-Up', main: 'Catching', post: 'Finish', note: 'Catching note (e.g. 30 blocks, 20 throws to 2B)', days: 'catching days' },
}

export type Program = {
  id: number
  name: string
  description: string | null
  weeks: number
  kind?: ProgramKind
  focus_intents: Intent[]
  is_active: boolean
  phase?: string | null
  weekly_goals?: string[]
}

export type ProgramDay = {
  id?: number
  program_id?: number
  week: number
  dow: number // 1 = Mon … 7 = Sun
  intent: Intent
  pre_progression_id: number | null
  throw_progression_id: number | null
  post_progression_id: number | null
  throw_note: string | null
  script_id: number | null
  template_id?: number | null
}

export type ProgramAddon = { id?: number; program_id?: number; group_id: number; progression_id: number | null; script_id: number | null }

export type ProgramAssignment = { id: number; program_id: number; group_id: number | null; target_label: string | null; start_date: string; weeks: number; status: 'active' | 'stopped' }

export const INTENTS: Intent[] = ['low', 'med', 'high']
export const INTENT_LABEL: Record<Intent, string> = { low: 'Low', med: 'Med', high: 'High' }
export const INTENT_LONG: Record<Intent, string> = { low: 'Low / Recovery', med: 'Medium', high: 'High' }
/** High = green, Med = yellow, Low / Recovery = red (Coach, Nov 25) */
export const INTENT_STYLE: Record<Intent, { chip: string; solid: string; dot: string; stripe: string }> = {
  low: { chip: 'bg-red-50 text-red-700 border-red-200', solid: 'bg-red-500 text-white', dot: 'bg-red-500', stripe: 'border-l-red-500' },
  med: { chip: 'bg-yellow-50 text-yellow-800 border-yellow-200', solid: 'bg-yellow-400 text-yellow-950', dot: 'bg-yellow-400', stripe: 'border-l-yellow-400' },
  high: { chip: 'bg-emerald-50 text-emerald-700 border-emerald-200', solid: 'bg-emerald-500 text-white', dot: 'bg-emerald-500', stripe: 'border-l-emerald-500' },
}
export const DOW_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Workout item notes start with the section ("Pre-throw · PlyoCare"); returns just the section name. */
// Section labels stamped on program workout items ("Post-Throw · …"); matched case-insensitively
const SECTION_LABELS = ['Pre-Throw', 'Throwing', 'Post-Throw', 'Focus', 'Warm-Up', 'Hitting', 'Finish', 'Catching', 'Receiving Warm-Up', 'Receiving', 'Arm Care', 'Lift']
export const sectionOf = (notes: string | null | undefined) => {
  const s = (notes || '').split(' · ')[0].trim().toLowerCase()
  return SECTION_LABELS.find((l) => l.toLowerCase() === s) || null
}

/** A progression block's name from a workout item's notes ("Post-Throw · Superset A" → "Superset A", "Blend" → "Blend").
 *  Section labels alone (Pre-Throw…) aren't block names; long text is a coach note, not a name. */
export const blockNameOf = (notes: string | null | undefined) => {
  const parts = (notes || '').split(' · ').map((s) => s.trim()).filter(Boolean)
  if (parts.length && sectionOf(parts[0])) parts.shift()
  const name = parts.join(' · ').replace(/^\((.*)\)$/, '$1').trim()
  return name && name.length <= 24 ? name : null
}

/** Item labels for a sorted workout: letters restart at A for each section (Pre-Throw A–D, Throwing A–G, Post-Throw A1…). */
export function itemLabels(sorted: { id: number; block_index: number; item_index: number; notes?: string | null }[]) {
  const counts = new Map<number, number>()
  sorted.forEach((i) => counts.set(i.block_index, (counts.get(i.block_index) || 0) + 1))
  const letterIdx = new Map<number, number>()
  let n = -1
  let prevBlock: number | null = null
  let prevSection: string | null = null
  for (const i of sorted) {
    if (i.block_index === prevBlock) continue
    const sec = sectionOf(i.notes)
    n = prevBlock !== null && sec !== prevSection ? 0 : n + 1
    letterIdx.set(i.block_index, n)
    prevBlock = i.block_index
    prevSection = sec
  }
  return new Map(sorted.map((i) => [i.id, itemLabel(letterIdx.get(i.block_index) ?? i.block_index, i.item_index, counts.get(i.block_index) || 1)]))
}
