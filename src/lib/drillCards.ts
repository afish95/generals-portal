import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { DRILL_CARDS, type DrillCard, type DrillKey } from '@/lib/mechPlan'
import { createClient } from '@/lib/supabase'

/**
 * Coach wording for the Mechanics Check drill cards. The words built into mechPlan.ts are the original; a saved row
 * holds only what a coach changed, so everything he left alone still follows the original.
 */
export type CardWords = { goal: string; dose: string; how: string[]; cue: string; miss: string }
type Edits = Partial<Record<DrillKey, Partial<CardWords>>>
export const CARD_KEYS = Object.keys(DRILL_CARDS) as DrillKey[]
/** Longest each one can be and still fit its card */
export const LONGEST = { goal: 200, dose: 90, how: 180, cue: 80, miss: 200 }
export const MAX_STEPS = 8

const NONE: Edits = {}
let edits: Edits = NONE
let asked = 0
const ears = new Set<() => void>()
const set = (e: Edits) => {
  edits = e
  ears.forEach((f) => f())
}
const line = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined)
/** Only what's really there and the right shape */
function clean(c: unknown): Partial<CardWords> {
  const o = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>
  const how = Array.isArray(o.how) ? o.how.map((h) => line(h, LONGEST.how)).filter((h): h is string => !!h).slice(0, MAX_STEPS) : []
  const out: Partial<CardWords> = {}
  for (const k of ['goal', 'dose', 'cue', 'miss'] as const) {
    const v = line(o[k], LONGEST[k])
    if (v) out[k] = v
  }
  if (how.length) out.how = how
  return out
}
export const original = (k: DrillKey): CardWords => {
  const c = DRILL_CARDS[k] as DrillCard
  return { goal: c.goal, dose: c.dose, how: c.how, cue: c.cues[0], miss: c.miss }
}
/** What a coach changed, against the original */
export function changes(k: DrillKey, w: CardWords): Partial<CardWords> {
  const o = original(k)
  const n = clean(w)
  for (const f of ['goal', 'dose', 'cue', 'miss'] as const) if (n[f] === o[f]) delete n[f]
  if (n.how && JSON.stringify(n.how) === JSON.stringify(o.how)) delete n.how
  return n
}

/** Get the saved words. True when they came through, so an editor never starts from an old copy. */
export async function load(): Promise<boolean> {
  asked = Date.now()
  const { data, error } = await createClient().from('drill_card_edits').select('key, card')
  if (error || !data) {
    asked = 0
    return false
  }
  set(Object.fromEntries((data as { key: string; card: unknown }[]).filter((r) => r.key in DRILL_CARDS).map((r) => [r.key, clean(r.card)])))
  return true
}
/** `null` = back to the original. Returns what went wrong, or nothing. */
export async function saveCard(k: DrillKey, words: CardWords | null): Promise<string | undefined> {
  const card = words ? changes(k, words) : {}
  const sb = createClient().from('drill_card_edits')
  const empty = !Object.keys(card).length
  const { data, error } = empty ? await sb.delete().eq('key', k).select('key') : await sb.upsert({ key: k, card, updated_at: new Date().toISOString() }, { onConflict: 'key' }).select('key')
  if (error) return error.message || 'No connection'
  if (!empty && !(data as unknown[] | null)?.length) return 'Not saved. Only full coaches can change these.'
  const next = { ...edits }
  if (empty) delete next[k]
  else next[k] = card
  set(next)
}

/** Every drill card as players see it: a coach's words where he changed them */
export function useDrillCards() {
  const e = useSyncExternalStore((f) => (ears.add(f), () => void ears.delete(f)), () => edits, () => NONE)
  useEffect(() => {
    if (Date.now() - asked > 60_000) load().catch(() => (asked = 0))
  }, [])
  const card = useCallback(
    (k: DrillKey): DrillCard => {
      const { cue, ...rest } = e[k] ?? {}
      const c = DRILL_CARDS[k] as DrillCard
      return { ...c, ...rest, cues: cue ? [cue] : c.cues }
    },
    [e],
  )
  return { card, edited: (k: DrillKey) => !!e[k] && Object.keys(e[k]!).length > 0 }
}
