// Perfect-day streak: consecutive days where a player earned every available daily point.
// Today counts once it's perfect; until then the streak runs through yesterday (today can still be saved).

/** First streak goal (14 days); after it the goal moves to 30, then 60, then 90, then every 30 more. */
export const STREAK_GOAL = 14
export const STREAK_MILESTONES = [14, 30, 60, 90]
/** The next goal above n days */
export function nextMilestone(n: number) {
  const m = STREAK_MILESTONES.find((x) => x > n)
  return m ?? Math.floor(n / 30) * 30 + 30
}
/** The biggest goal already reached at n days (0 = none) */
export function lastMilestone(n: number) {
  if (n >= 90) return Math.floor(n / 30) * 30
  return [...STREAK_MILESTONES].reverse().find((x) => x <= n) ?? 0
}
/** How many goals a streak of n days has passed (14, 30, 60, 90, 120…) */
export const milestonesReached = (n: number) => STREAK_MILESTONES.filter((x) => x <= n).length + (n >= 120 ? Math.floor((n - 90) / 30) : 0)

/** `ok` (from athlete_days.streak_ok) decides whether the day counts: sleep 8+, classes, check-in, and every other row answered (Done or Rest). */
export type DayScore = { d: string; earned: number; available: number; ok?: boolean; rest?: boolean }

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return t.toISOString().slice(0, 10)
}

export const isPerfect = (s?: DayScore) => !!s && (s.ok ?? (s.available > 0 && s.earned >= s.available))

export function computeStreak(days: DayScore[], today: string) {
  const byDay = new Map(days.map((s) => [s.d, s]))
  const todayScore = byDay.get(today)
  const todayPerfect = isPerfect(todayScore)
  const lastDay = todayPerfect ? today : addDays(today, -1)
  let streak = 0
  let cursor = lastDay
  while (isPerfect(byDay.get(cursor))) {
    streak++
    cursor = addDays(cursor, -1)
  }
  const reached = lastMilestone(streak)
  // On the day a goal is hit it shows full (14/14); the next day the goal moves up (15/30)
  const goal = reached > 0 && streak === reached ? reached : nextMilestone(streak)
  // Day the latest goal was reached (for the award record)
  const milestoneDay = reached > 0 ? addDays(lastDay, -(streak - reached)) : null
  return {
    streak,
    todayPerfect,
    todayEarned: todayScore?.earned ?? 0,
    todayAvailable: todayScore?.available ?? 0,
    /** goals reached in this run (14, 30, 60, 90, …) */
    completions: milestonesReached(streak),
    /** the goal reached most recently (0 = none) */
    reached,
    /** the goal being worked toward (or just hit) */
    goal,
    progress: Math.min(streak, goal),
    milestoneDay,
    lastDay,
  }
}

export { addDays as streakAddDays }
