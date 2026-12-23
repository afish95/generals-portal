/** Strength Combine: the tests, the January schedule and the report. Scores are worked out in the database (combine_scores) so players never download anyone else's numbers. */
import { ordinal } from './rank'

export type TestKey = 'height' | 'weight' | 'shotput' | 'vertical' | 'broad' | 'lateral' | 'trapbar' | 'squat' | 'dbbench' | 'dbrow' | 'chinups' | 'run30' | 'run60' | 'steal'
export type Cat = 'power' | 'lifts' | 'speed'
export type Test = { key: TestKey; name: string; short: string; cat: Cat | 'body'; unit: string; min: number; max: number; lower?: boolean; lift?: boolean; how: string; why: string }

export const TESTS: Test[] = [
  { key: 'height', name: 'Height', short: 'Height', cat: 'body', unit: 'in', min: 50, max: 84, how: 'No shoes, heels on the wall. Type 5-10 or 70.', why: 'Used to score the broad jump for your height.' },
  { key: 'weight', name: 'Body Weight', short: 'Weight', cat: 'body', unit: 'lb', min: 70, max: 350, how: 'No shoes, same scale for everyone.', why: 'Used to score your lifts pound for pound, and for peak power.' },
  { key: 'shotput', name: 'Med Ball Shot Put', short: 'Shot Put', cat: 'power', unit: 'ft', min: 5, max: 80, how: '6 lb ball, throwing side, any footwork. Measure from the back foot to where it lands. Best of 3.', why: 'Rotational power: how hard the hips and trunk can throw something.' },
  { key: 'vertical', name: 'Vertical Jump', short: 'Vertical', cat: 'power', unit: 'in', min: 5, max: 50, how: 'Both feet, arm swing, no step. Best of 3.', why: 'Leg power straight up. With body weight it gives peak power.' },
  { key: 'broad', name: 'Broad Jump', short: 'Broad', cat: 'power', unit: 'in', min: 30, max: 140, how: 'Both feet, stick the landing. Measure to the back heel. Best of 3.', why: 'Leg power going forward, the direction you move off the mound and out of the box.' },
  { key: 'lateral', name: 'Lateral Jump', short: 'Lateral', cat: 'power', unit: 'in', min: 25, max: 130, how: 'Push off one leg and stick it. Measure from the inside of the push-off foot to the outside of that same foot. Better side, best of 3.', why: 'One-leg push sideways, like the back leg in a delivery or swing.' },
  { key: 'trapbar', name: 'Trap Bar Deadlift 3RM', short: 'Trap Bar', cat: 'lifts', unit: 'lb', min: 45, max: 700, lift: true, how: 'Heaviest weight for 3 clean reps. Stop when form breaks.', why: 'Total lower-body strength.' },
  { key: 'squat', name: 'Back Squat 3RM', short: 'Squat', cat: 'lifts', unit: 'lb', min: 45, max: 700, lift: true, how: 'Heaviest weight for 3 clean reps, thighs level with the floor. Use a spotter.', why: 'Leg strength to load and brace.' },
  { key: 'dbbench', name: 'DB Bench 3RM', short: 'DB Bench', cat: 'lifts', unit: 'lb', min: 5, max: 180, lift: true, how: 'Heaviest pair for 3 clean reps. Log one dumbbell.', why: 'Upper-body pushing strength.' },
  { key: 'dbrow', name: 'DB Row 3RM', short: 'DB Row', cat: 'lifts', unit: 'lb', min: 5, max: 220, lift: true, how: 'Heaviest dumbbell for 3 clean reps, no jerking. Log the weaker side.', why: 'Upper-back strength, which helps slow the arm down.' },
  { key: 'chinups', name: 'Chin-Ups 3RM', short: 'Chin-Ups', cat: 'lifts', unit: 'lb', min: 0, max: 250, lift: true, how: 'Most added weight for 3 clean reps from a dead hang. Log only the weight you add: 0 = body weight.', why: 'Pulling strength for your size. Body weight plus added weight counts.' },
  { key: 'run30', name: '30 Yard', short: '30 Yd', cat: 'speed', unit: 's', min: 2.8, max: 8, lower: true, how: 'Home to first distance, from a standing start. Best of 2.', why: 'First-step quickness and acceleration.' },
  { key: 'run60', name: '60 Yard', short: '60 Yd', cat: 'speed', unit: 's', min: 5.8, max: 14, lower: true, how: 'Standing start, full rest between runs. Best of 2.', why: 'Top speed, and the number recruiters ask for.' },
  { key: 'steal', name: 'Steal Time', short: 'Steal', cat: 'speed', unit: 's', min: 2.6, max: 7, lower: true, how: '10 ft lead, clock starts on first move, stops at second. Best of 2.', why: 'Game speed: read, jump and run.' },
]
export const TEST = Object.fromEntries(TESTS.map((t) => [t.key, t])) as Record<TestKey, Test>
export const CATS: { key: Cat; name: string; weight: number }[] = [
  { key: 'power', name: 'Power', weight: 40 },
  { key: 'lifts', name: 'Strength', weight: 40 },
  { key: 'speed', name: 'Speed', weight: 20 },
]
export type Raw = { combine_id: number; athlete_id: string; test: TestKey; value: number | null; form_only: boolean; tested_on: string; entered_by?: string | null }
export type Best = Raw & { first_value: number | null; first_on: string | null; /** what gets scored: lifts per pound of body weight, broad jump per inch of height */ rel: number | null; /** his body weight or height for that test */ size: number | null; /** estimated peak power on that jump */ watts: number | null }
/** Tests scored against body size, and which size */
export const SIZED: Partial<Record<TestKey, 'weight' | 'height'>> = { trapbar: 'weight', squat: 'weight', dbbench: 'weight', dbrow: 'weight', chinups: 'weight', broad: 'height' }
/** One line from combine_scores: key is a test, a category or 'total'. Score is null until 5 players have done it. */
export type Score = { athlete_id: string; key: string; score: number | null; team_rank: number; team_n: number; class_rank: number | null; class_n: number }
export type Day = { date: string; tests: TestKey[]; note?: string }

/** Estimated peak power in watts from jump height, arms allowed (Sayers equation). */
export const peakWatts = (jumpIn: number, weightLb: number) => Math.round(60.7 * jumpIn * 2.54 + 45.3 * (weightLb / 2.20462) - 2055)

/** Average fastball by jump power, from 57 pitchers tested on force plates (project doc claude/force-plate-jump-velo-study.md). r = 0.74, about +4.7 mph per 1,000 W; much weaker once a pitcher throws 84+. */
export const POWER_TIERS = [
  { from: 0, label: 'Under 4,000', mph: 75.8 },
  { from: 4000, label: '4,000–5,000', mph: 83.8 },
  { from: 5000, label: '5,000–6,000', mph: 86.7 },
  { from: 6000, label: '6,000+', mph: 88.3 },
]
/** Watts gained per extra inch of vertical, same body weight */
export const WATTS_PER_INCH = 60.7 * 2.54

export const fmtHeight = (inches: number) => `${Math.floor(inches / 12)}'${+(inches % 12).toFixed(1)}"`
export function fmtValue(key: TestKey, v: number) {
  if (key === 'height') return fmtHeight(v)
  if (key === 'chinups') return v === 0 ? 'BW' : `+${+v.toFixed(1)} lb`
  const t = TEST[key]
  return t.cat === 'speed' ? `${v.toFixed(2)} s` : `${+v.toFixed(1)} ${t.unit}`
}

/** Read what a coach typed. Height takes 70, 5-10, 5'10 or 5 10. */
export function parseEntry(key: TestKey, text: string): { value: number } | { error: string } {
  const s = text.trim().replace(key === 'chinups' ? /^\+/ : /^(?!)/, '')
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
  // body size on the day of a test: the latest logged by then, or the first one after (same rule as combine_calc)
  const sizeOn = (athlete: string, test: 'weight' | 'height', day: string) => {
    const s = (m.get(`${athlete}:${test}`) || []).filter((r) => r.value != null).sort((a, b) => a.tested_on.localeCompare(b.tested_on))
    return (s.filter((r) => r.tested_on <= day).pop() ?? s[0])?.value ?? null
  }
  const sizeOf = (r: Raw) => (SIZED[r.test] ? sizeOn(r.athlete_id, SIZED[r.test]!, r.tested_on) : null)
  const relOf = (r: Raw) => {
    const size = sizeOf(r)
    // chin-ups move his body weight too
    return size && r.value != null ? (r.value + (r.test === 'chinups' ? size : 0)) / size : null
  }
  const wattsOf = (r: Raw) => {
    const w = r.test === 'vertical' ? sizeOn(r.athlete_id, 'weight', r.tested_on) : null
    return w && r.value != null ? peakWatts(r.value, w) : null
  }
  return [...m.values()].map((list) => {
    const byDay = [...list].sort((a, b) => a.tested_on.localeCompare(b.tested_on))
    const scored = byDay.filter((r) => !r.form_only && r.value != null)
    if (!scored.length) return { ...byDay[byDay.length - 1], first_value: null, first_on: null, rel: null, size: null, watts: null }
    const t = TEST[scored[0].test]
    const best = t.cat === 'body' ? scored[scored.length - 1] : scored.reduce((a, b) => {
            const [x, y] = [relOf(a) ?? (a.value as number), relOf(b) ?? (b.value as number)]
            return (t.lower ? y < x : y > x) ? b : a
          })
    return { ...best, first_value: scored[0].value, first_on: scored[0].tested_on, rel: relOf(best), size: sizeOf(best), watts: t.key === 'vertical' ? scored.map(wattsOf).reduce<number | null>((a, w) => (w != null && (a == null || w > a) ? w : a), null) : null }
  })
}

export const rankText = (rank: number, n: number) => `${ordinal(rank)} of ${n}`
export const SCORED = TESTS.filter((t) => t.cat !== 'body').length

export type Report = { cats: { key: Cat; name: string; weight: number; score: number | null; /** where the category ranks */ s: Score | null; tests: (Best & { s: Score | null })[] }[]; total: Score | null; score: number | null; /** scored tests, best first */ ranked: (Best & { s: Score | null })[]; missing: string[]; done: number; /** estimated peak power and where it ranks */ watts: number | null; power: Score | null }

/** One player's report. The total needs a score in all three categories; a missed test is never a zero. */
export function buildReport(best: Best[], scores: Score[]): Report {
  const by = new Map(scores.map((x) => [x.key, x]))
  const cats = CATS.map((c) => ({
    ...c,
    score: by.get(c.key)?.score ?? null,
    s: by.get(c.key) ?? null,
    tests: TESTS.filter((t) => t.cat === c.key).flatMap((t) => best.filter((r) => r.test === t.key).map((r) => ({ ...r, s: r.form_only ? null : by.get(t.key) ?? null }))),
  }))
  const ranked = cats.flatMap((c) => c.tests).filter((t) => t.s?.score != null).sort((a, b) => (b.s!.score as number) - (a.s!.score as number))
  return { cats, total: by.get('total') ?? null, score: by.get('total')?.score ?? null, ranked, missing: cats.filter((c) => c.score == null).map((c) => c.name), done: best.filter((r) => TEST[r.test].cat !== 'body').length, watts: best.find((r) => r.test === 'vertical')?.watts ?? null, power: by.get('watts') ?? null }
}

/** The order tests go in: fresh and easy first, trap bar and squat a week apart, sprints away from heavy legs, room to retest at the end. */
const PLAN: Omit<Day, 'date'>[] = [
  { tests: ['height', 'weight'], note: 'Practice every lift light. Learn the test setups.' },
  { tests: ['vertical', 'broad'], note: 'Right after the warm-up, before you lift.' },
  { tests: [], note: 'Practice trap bar and squat form.' },
  { tests: ['shotput', 'lateral'] },
  { tests: ['dbbench', 'chinups'] },
  { tests: ['trapbar'], note: 'Only heavy leg lift this week.' },
  { tests: ['run30', 'run60'], note: 'Full warm-up. Rest 5 minutes between runs.' },
  { tests: ['dbrow'] },
  { tests: ['squat'], note: 'Use a spotter.' },
  { tests: ['steal'], note: 'Plus make-ups.' },
  { tests: [], note: 'Make-ups.' },
  { tests: ['weight'], note: 'Weigh in again. Make-ups and lift retests. One heavy leg lift, not both.' },
  { tests: [], note: 'Make-ups and jump, throw and sprint retests.' },
]
/** January 2027 works around the Survivor Challenge (Jan 7 and 9) and the no-school day (Jan 26) */
const JAN_NOTES: Record<string, string> = {
  '2027-01-07': 'No testing. Survivor Challenge Day 1.',
  '2027-01-10': 'Day after the Survivor Challenge. If your legs are heavy, do these next time.',
  '2027-01-26': 'No school, no Team Lift. Make-ups on your own.',
}
/** Every Sunday, Tuesday and Thursday from the first day to the last, with the tests laid out in order. */
export function draftSchedule(from: string, to: string): Day[] {
  const out: Day[] = []
  for (const d = new Date(`${from}T12:00:00Z`), end = new Date(`${to}T12:00:00Z`); d <= end && out.length < 60; d.setUTCDate(d.getUTCDate() + 1)) {
    if (![0, 2, 4].includes(d.getUTCDay())) continue
    const date = d.toISOString().slice(0, 10)
    const p = PLAN[out.length] ?? { tests: [], note: 'Make-ups and retests.' }
    out.push({ date, ...p, tests: [...p.tests], ...(from === '2027-01-03' && JAN_NOTES[date] ? { note: JAN_NOTES[date] } : {}) })
  }
  return out
}
export const prettyDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

/** Where a rank sits: top, middle or bottom third */
export type Third = 'top' | 'middle' | 'bottom'
export const third = (rank: number, n: number): Third => (rank * 3 <= n ? 'top' : rank * 3 <= n * 2 ? 'middle' : 'bottom')
export const thirdOf = (s: Score | null | undefined): Third | null => (s?.score == null ? null : third(s.team_rank, s.team_n))
/** Improvement from the first test, positive = better. Percent makes pounds, inches and seconds comparable. */
export function gainOf(test: TestKey, from: number, to: number, bodyWeight?: number | null) {
  const base = test === 'chinups' ? from + (bodyWeight ?? 160) : from
  const d = +(TEST[test].lower ? from - to : to - from).toFixed(2)
  const unit = TEST[test].unit
  return { d, pct: base ? (100 * d) / base : 0, text: TEST[test].lower ? `${Math.abs(d)} s ${d >= 0 ? 'faster' : 'slower'}` : `${d > 0 ? '+' : ''}${d} ${unit}` }
}
