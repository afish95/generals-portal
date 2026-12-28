// Throwing Board: which drill group a Mechanics Check points to, and the block calendar. Pure functions, shared by the screen and the reminder job.
import type { Bucket, MechResult } from '@/lib/mechanics'
import { focusOf, needsRefilm, watchList } from '@/lib/mechPlan'
import { addDays } from '@/lib/training'

export type DayKind = 'off' | 'low' | 'med' | 'high'
export type Board = { id: number; name: string; group_id: number; status: 'draft' | 'live'; start_date: string | null; block_weeks: number; week: DayKind[]; routines: Routines; reminders: boolean; paused?: boolean }
export type Routines = { warm?: number; daily?: number } & Partial<Record<'pre' | 'low' | 'med' | 'high', { A?: number; B?: number }>>
export type Series = { id: number; board_id: number; area: Bucket | null; progression_id: number; next_progression_id: number | null; next_from: string | null; sort: number; /** one player's own copy of this group */ parent_id?: number | null; athlete_id?: string | null }
export type Placement = { board_id: number; athlete_id: string; series_id: number; why: string | null; check_id: number | null }

/** A drill on one player's own list */
export type OwnDrill = { exercise_id: number; name: string; block: string | null; reps: string | null }

/** What he needs, in a few words. The first word of each list is the report's own fix. */
export const NEEDS: Record<Bucket, string[]> = {
  CoG: ['Get moving sooner at leg lift', 'Too slow into landing'],
  Block: ['Poor hip rotation into the front leg', 'Front knee doesn’t straighten', 'Front foot lands short'],
  Posture: ['Chest leans home before landing', 'Chest behind hips at landing', 'Chest doesn’t get over the front leg'],
  'Arm Action': ['Elbow low at landing', 'Arm pushes the ball'],
}
const LINE: Record<string, string> = {
  load: NEEDS.CoG[0],
  stride: NEEDS.CoG[1],
  block: NEEDS.Block[1],
  plant: NEEDS.Posture[0],
  back: NEEDS.Posture[1],
  turn: NEEDS.Posture[2],
}

/** `call`: the video can't settle it, so the coach picks */
export type Suggestion = { area: Bucket; why: string; call?: string }
export function suggest(r: MechResult): Suggestion | null {
  if (needsRefilm(r)) return null
  const { fix } = focusOf(r)
  if (fix) {
    const why = fix.id === 'stride' && fix.bucket === 'Block' ? NEEDS.Block[2] : LINE[fix.id] ?? fix.title
    // late hips can't be measured on video: the report asks for the back view
    return { area: fix.bucket, why, ...(fix.id === 'block' && { call: 'Check the back view for late hips' }) }
  }
  const arm = watchList(r).find((w) => w.id === 'arm' && w.drill === 'lasso')
  return arm ? { area: 'Arm Action', why: NEEDS['Arm Action'][0], call: 'Check his video' } : null
}

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000)
/** Weeks since the board started, from 0 */
export const weekNo = (b: Pick<Board, 'start_date'>, day: string) => (b.start_date ? Math.floor(days(b.start_date, day) / 7) : 0)
/** Arm care switches every 2 weeks, straight through (so a 2-week block still alternates) */
export const armSet = (week: number) => (Math.floor(Math.max(week, 0) / 2) % 2 ? 'B' : 'A')
/** n = week of the block, from 1. Tests come in the last week, and every 4th week of a longer block. */
export const isTestWeek = (n: number, len: number) => n === len || n % 4 === 0
/** `week` counts from the start (0): the very first week tests everyone, so groups begin from real results */
export const testsIn = (week: number, len: number) => week === 0 || isTestWeek((week % len) + 1, len)
export function blockNow(b: Pick<Board, 'start_date' | 'block_weeks'>, day: string) {
  const w = Math.max(weekNo(b, day), 0)
  const n = (w % b.block_weeks) + 1
  return { week: w, n, test: testsIn(w, b.block_weeks), next: b.start_date ? addDays(b.start_date, (w - n + 1 + b.block_weeks) * 7) : null }
}
/** The next Mondays he can start on */
export function mondays(from: string, n = 4): string[] {
  const dow = new Date(`${from}T12:00:00Z`).getUTCDay()
  const first = addDays(from, (8 - dow) % 7)
  return Array.from({ length: n }, (_, i) => addDays(first, i * 7))
}
