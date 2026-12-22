/** Generals Combine: the tests, the math and the team comparison. Pure functions, no database calls. */
import { ordinal, percentileRank, rankOf } from './rank'

export type TestKey = 'height' | 'weight' | 'shotput' | 'vertical' | 'broad' | 'lateral' | 'trapbar' | 'squat' | 'dbbench' | 'dbrow' | 'chinups' | 'run30' | 'run60' | 'steal'
export type Cat = 'power' | 'strength' | 'speed'
export type Test = { key: TestKey; name: string; short: string; cat: Cat | 'body'; unit: string; min: number; max: number; lower?: boolean; lift?: boolean; how: string; why: string }

export const TESTS: Test[] = [
  { key: 'height', name: 'Height', short: 'Height', cat: 'body', unit: 'in', min: 50, max: 84, how: 'No shoes, heels on the wall. Type 5-10 or 70.', why: 'Used to compare the broad jump to body size.' },
  { key: 'weight', name: 'Body Weight', short: 'Weight', cat: 'body', unit: 'lb', min: 70, max: 350, how: 'No shoes, same scale for everyone.', why: 'Used for peak power and lifts compared to body weight.' },
  { key: 'shotput', name: 'Med Ball Shot Put', short: 'Shot Put', cat: 'power', unit: 'ft', min: 5, max: 80, how: '6 lb ball, throwing side, any footwork. Measure from the back foot to where it lands. Best of 3.', why: 'Rotational power: how hard the hips and trunk can throw something.' },
  { key: 'vertical', name: 'Vertical Jump', short: 'Vertical', cat: 'power', unit: 'in', min: 5, max: 50, how: 'Both feet, arm swing, no step. Best of 3.', why: 'Leg power straight up. With body weight it gives peak power.' },
  { key: 'broad', name: 'Broad Jump', short: 'Broad', cat: 'power', unit: 'in', min: 30, max: 140, how: 'Both feet, stick the landing. Measure to the back heel. Best of 3.', why: 'Leg power going forward, the direction you move off the mound and out of the box.' },
  { key: 'lateral', name: 'Lateral Jump', short: 'Lateral', cat: 'power', unit: 'in', min: 25, max: 130, how: 'Push off one leg and stick it. Measure from the inside of the push-off foot to the outside of that same foot. Better side, best of 3.', why: 'One-leg push sideways, like the back leg in a delivery or swing.' },
  { key: 'trapbar', name: 'Trap Bar Deadlift', short: 'Trap Bar', cat: 'strength', unit: 'lb', min: 45, max: 700, lift: true, how: 'Heaviest weight for 5 clean reps. Stop when form breaks.', why: 'Total lower-body strength.' },
  { key: 'squat', name: 'Back Squat', short: 'Squat', cat: 'strength', unit: 'lb', min: 45, max: 700, lift: true, how: 'Heaviest weight for 5 clean reps to parallel. Use a spotter.', why: 'Leg strength to load and brace.' },
  { key: 'dbbench', name: 'Dumbbell Bench', short: 'DB Bench', cat: 'strength', unit: 'lb', min: 5, max: 180, lift: true, how: 'Heaviest pair for 5 clean reps. Log one dumbbell.', why: 'Upper-body pushing strength.' },
  { key: 'dbrow', name: 'Dumbbell Row', short: 'DB Row', cat: 'strength', unit: 'lb', min: 5, max: 220, lift: true, how: 'Heaviest dumbbell for 5 clean reps, no jerking. Log the weaker side.', why: 'Upper-back strength, which helps slow the arm down.' },
  { key: 'chinups', name: 'Chin-Ups', short: 'Chin-Ups', cat: 'strength', unit: 'reps', min: 0, max: 60, how: 'Body weight, all the way down each rep, no kicking.', why: 'Pulling strength for your size.' },
  { key: 'run30', name: '30 Yard', short: '30 Yd', cat: 'speed', unit: 's', min: 2.8, max: 8, lower: true, how: 'Home to first distance, from a standing start. Best of 2.', why: 'First-step quickness and acceleration.' },
  { key: 'run60', name: '60 Yard', short: '60 Yd', cat: 'speed', unit: 's', min: 5.8, max: 14, lower: true, how: 'Standing start, full rest between runs. Best of 2.', why: 'Top speed, and the number recruiters ask for.' },
  { key: 'steal', name: 'Steal Time', short: 'Steal', cat: 'speed', unit: 's', min: 2.6, max: 7, lower: true, how: '10 ft lead, clock starts on first move, stops at second. Best of 2.', why: 'Game speed: read, jump and run.' },
]
export const TEST = Object.fromEntries(TESTS.map((t) => [t.key, t])) as Record<TestKey, Test>
export const CATS: { key: Cat; name: string; weight: number }[] = [
  { key: 'power', name: 'Power', weight: 40 },
  { key: 'strength', name: 'Strength', weight: 40 },
  { key: 'speed', name: 'Speed', weight: 20 },
]
/** Fewer players than this on a test: show the rank, but no percentile. */
export const MIN_POOL = 5

export type Raw = { combine_id: number; athlete_id: string; test: TestKey; value: number | null; form_only: boolean; tested_on: string }
export type Best = Raw & { first_value: number | null; first_on: string | null }
export type Ranked = { test: string; value: number | null; form_only: boolean; tested_on: string; first_value: number | null; first_on: string | null; team_rank: number | null; team_n: number; class_rank: number | null; class_n: number }

/** Estimated peak power in watts from jump height, arms allowed (Sayers equation). */
export const peakWatts = (jumpIn: number, weightLb: number) => Math.round(60.7 * jumpIn * 2.54 + 45.3 * (weightLb / 2.20462) - 2055)

export const fmtHeight = (inches: number) => `${Math.floor(inches / 12)}'${+(inches % 12).toFixed(1)}"`
export function fmtValue(key: TestKey, v: number) {
  if (key === 'height') return fmtHeight(v)
  const t = TEST[key]
  return t.cat === 'speed' ? `${v.toFixed(2)} s` : `${+v.toFixed(1)} ${t.unit}`
}

/** Read what a coach typed. Height takes 70, 5-10, 5'10 or 5 10. */
export function parseEntry(key: TestKey, text: string): { value: number } | { error: string } {
  const s = text.trim()
  const ft = key === 'height' ? s.match(/^(\d)\s*(?:['’\-\s]|ft)\s*(\d{1,2}(?:\.\d+)?)\s*(?:"|”|in)?$/) : null
  if (ft && Number(ft[2]) >= 12) return { error: 'Check inches' }
  const v = ft ? Number(ft[1]) * 12 + Number(ft[2]) : /^\d*\.?\d+$|^\d+\.$/.test(s) ? Number(s) : NaN
  const t = TEST[key]
  if (!Number.isFinite(v)) return { error: 'Numbers only' }
  if (v < t.min || v > t.max) return { error: `Expected ${t.min}–${t.max} ${t.unit}` }
  return { value: v }
}

/** A combine runs for weeks: each player's best score per test counts (latest for height and weight), with his first score kept to show the gain. */
export function bestRows(rows: Raw[]): Best[] {
  const m = new Map<string, Raw[]>()
  rows.forEach((r) => m.set(`${r.athlete_id}:${r.test}`, [...(m.get(`${r.athlete_id}:${r.test}`) || []), r]))
  return [...m.values()].map((list) => {
    const byDay = [...list].sort((a, b) => a.tested_on.localeCompare(b.tested_on))
    const scored = byDay.filter((r) => !r.form_only && r.value != null)
    if (!scored.length) return { ...byDay[byDay.length - 1], first_value: null, first_on: null }
    const t = TEST[scored[0].test]
    const best = t.cat === 'body' ? scored[scored.length - 1] : scored.reduce((a, b) => ((t.lower ? (b.value as number) < (a.value as number) : (b.value as number) > (a.value as number)) ? b : a))
    return { ...best, first_value: scored[0].value, first_on: scored[0].tested_on }
  })
}

/** One player's scores ranked against everyone in the same combine and against his class. */
export function rankPlayer(rows: Best[], athlete: string, classOf: Map<string, number | null>): Ranked[] {
  const cls = classOf.get(athlete)
  return rows
    .filter((r) => r.athlete_id === athlete)
    .map((r) => {
      const pool = rows.filter((x) => x.test === r.test && !x.form_only && x.value != null)
      const team = pool.map((x) => x.value as number)
      const mates = pool.filter((x) => cls != null && classOf.get(x.athlete_id) === cls).map((x) => x.value as number)
      const up = !TEST[r.test].lower
      const scored = !r.form_only && r.value != null
      return {
        test: r.test,
        value: r.value,
        form_only: r.form_only,
        tested_on: r.tested_on,
        first_value: r.first_value,
        first_on: r.first_on,
        team_rank: scored ? rankOf(team, r.value as number, up) : null,
        team_n: team.length,
        class_rank: scored && cls != null ? rankOf(mates, r.value as number, up) : null,
        class_n: mates.length,
      }
    })
}

export const pctOf = (r: Ranked) => (r.team_rank == null || r.team_n < MIN_POOL ? null : percentileRank(r.team_rank, r.team_n))
export const rankText = (rank: number, n: number) => `${ordinal(rank)} of ${n}`

export type Report = { cats: { key: Cat; name: string; pct: number | null; tests: (Ranked & { pct: number | null })[] }[]; score: number | null; focus: Test | null; missing: string[] }

/** Category scores are the average percentile of the tests taken. The total needs all three categories; a missed test is never a zero. */
export function buildReport(rows: Ranked[]): Report {
  const cats = CATS.map((c) => {
    const tests = TESTS.filter((t) => t.cat === c.key).flatMap((t) => rows.filter((r) => r.test === t.key).map((r) => ({ ...r, pct: pctOf(r) })))
    const p = tests.map((t) => t.pct).filter((x): x is number => x != null)
    return { key: c.key, name: c.name, tests, pct: p.length ? p.reduce((a, b) => a + b, 0) / p.length : null }
  })
  const missing = cats.filter((c) => c.pct == null).map((c) => c.name)
  const score = missing.length ? null : Math.round(cats.reduce((a, c) => a + (c.pct as number) * CATS.find((x) => x.key === c.key)!.weight, 0) / 100)
  const low = cats.filter((c) => c.pct != null).sort((a, b) => (a.pct as number) - (b.pct as number))[0]
  const worst = low?.tests.filter((t) => t.pct != null).sort((a, b) => (a.pct as number) - (b.pct as number))[0]
  return { cats: cats.map((c) => ({ ...c, pct: c.pct == null ? null : Math.round(c.pct) })), score, focus: worst ? TEST[worst.test as TestKey] : null, missing }
}
