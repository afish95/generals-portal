// Mechanics Check engine: who needs the coach, retest timing, velo tie-in.
// Pure functions (no network) so the coach screen and the daily server job use the same rules.
import { focusOf } from '@/lib/mechPlan'
import { METRICS, dayPoints, flagImpact, flagsOn, trendOf, type MechResult, type Metrics } from '@/lib/mechanics'

export type MRow = { athlete_id: string; created_at: string; bucket: string | null; ceiling_mph: number | null; metrics: Metrics; extras: MechResult['extras'] }
export const CYCLE_DAYS = 21
export type NeedKind = 'due' | 'drop' | 'quality' | 'strength' | 'stuck' | 'flag'
export type Need = { kind: NeedKind; text: string }
export type PitcherStatus = { athleteId: string; last: string; due: string; daysLeft: number; days: number; focus: string | null; needs: Need[] }

const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000)

/** One pitcher's checks (any order) → retest date and the reasons a coach should look */
export function pitcherStatus(rows: MRow[], today: string): PitcherStatus | null {
  if (!rows.length) return null
  const rs = [...rows].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  const lastRow = rs[rs.length - 1]
  const pts = dayPoints(rs)
  const lastGood = pts.length ? pts[pts.length - 1].day : dayOf(lastRow.created_at)
  const due = addDays(lastGood, CYCLE_DAYS)
  const daysLeft = diffDays(today, due)
  const needs: Need[] = []

  if (daysLeft <= 0) needs.push({ kind: 'due', text: daysLeft === 0 ? 'Retest due today' : `Retest ${-daysLeft} day${daysLeft === -1 ? '' : 's'} overdue` })
  if (lastRow.extras?.quality?.grade === 'C') needs.push({ kind: 'quality', text: 'Last check was C quality: re-film' })

  // Real drops on high/medium measurements
  const drops = METRICS.filter((m) => m.importance !== 'Low' && trendOf(m, pts).status === 'down').map((m) => m.name.split(' · ')[0])
  if (drops.length) needs.push({ kind: 'drop', text: `Real drop: ${drops.slice(0, 2).join(', ')}${drops.length > 2 ? ` +${drops.length - 2}` : ''}` })

  // Velo tie-in: mechanics improving but velo flat over 2+ cycles → strength is the limit
  if (pts.length >= 3 && diffDays(pts[0].day, pts[pts.length - 1].day) >= 2 * CYCLE_DAYS - 7) {
    const first = pts[0]
    const last = pts[pts.length - 1]
    const veloPts = pts.filter((p) => p.velo != null)
    const veloGain = veloPts.length >= 2 ? (veloPts[veloPts.length - 1].velo as number) - (veloPts[0].velo as number) : null
    const mechGain = first.mph - last.mph
    if (mechGain >= 1 && veloGain != null && veloGain < 0.5) needs.push({ kind: 'strength', text: `Mechanics +${mechGain.toFixed(1)} mph but velo flat: switch focus to strength` })
    else if (mechGain < 0.5) needs.push({ kind: 'stuck', text: 'No real progress in 2 cycles: change the plan' })
  }

  // A new flag worth 1+ mph that wasn't on the check before
  if (rs.length >= 1) {
    const asRes = (r: MRow) => ({ metrics: r.metrics, extras: r.extras || {} }) as MechResult
    const big = (r: MRow) => new Set(flagsOn(asRes(r)).filter((f) => flagImpact(f, asRes(r)).level === 'big').map((f) => f.name))
    const now = big(lastRow)
    const before = rs.length > 1 ? big(rs[rs.length - 2]) : new Set<string>()
    const fresh = [...now].filter((n) => !before.has(n))
    if (fresh.length) needs.push({ kind: 'flag', text: `New flag: ${fresh.join(', ')}` })
  }

  return { athleteId: lastRow.athlete_id, last: dayOf(lastRow.created_at), due, daysLeft, days: pts.length, focus: focusOf({ metrics: lastRow.metrics || {}, extras: lastRow.extras || {} } as MechResult).bucket, needs }
}

/** All checks → status per pitcher */
export function teamStatus(rows: MRow[], today: string): PitcherStatus[] {
  const by = new Map<string, MRow[]>()
  rows.forEach((r) => by.set(r.athlete_id, [...(by.get(r.athlete_id) || []), r]))
  return [...by.values()].map((rs) => pitcherStatus(rs, today)).filter((x): x is PitcherStatus => !!x)
}

/** Columns the engine needs (never the skeleton: keeps it fast) */
export const STATUS_COLS = 'athlete_id, created_at, bucket, ceiling_mph, metrics, extras'
export const portlandToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
