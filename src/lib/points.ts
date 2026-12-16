export type DayPoints = {
  athlete_id: string
  full_name: string
  grad_year: number | null
  d: string
  sleep_ok: boolean
  readiness_ok: boolean
  attend_avail: boolean
  attend_ok: boolean
  lift_avail: boolean
  lift_ok: boolean
  throw_avail: boolean
  throw_ok: boolean
  available: number
  earned: number
  /** from athlete_days (new rules): rested items keep the streak; streak_ok = the day counts */
  lift_rest?: boolean
  rested?: number
  rest_day?: boolean
  streak_ok?: boolean
}

export const normalizePoints = (rows: unknown): DayPoints[] =>
  ((rows as DayPoints[]) || []).map((r) => ({ ...r, d: String(r.d), available: Number(r.available), earned: Number(r.earned) }))

export const pct = (earned: number, available: number) => (available ? Math.round((100 * earned) / available) : 0)

/** Class Cup season start (Coach reset it on Nov 25, 2026). */
export const CUP_SEASON_START = '2026-11-25'
/** The four classes in the Class Cup. */
export const CUP_CLASSES = [2027, 2028, 2029, 2030]

/** Start of the school-year season: Aug 1 of the current school year. */
export function seasonStart(today: string) {
  const [y, m] = today.split('-').map(Number)
  return `${m >= 8 ? y : y - 1}-08-01`
}

export const className = (grad: number | null) => (grad ? `Class of ${grad}` : 'No class set')
