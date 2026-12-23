import type { TestKey } from './combine'

/** What opens under each test: a demo video, one or two cues, one thing to avoid. Keep it this short (Coach, Dec 23 2026). Test rules are `how` in combine.ts. Cue sources: project docs claude/lift-cues-database.md and claude/build-plan-addendum.md. */
export type Guide = { video?: string; cues: string[]; avoid: string }
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`

export const GUIDES: Partial<Record<TestKey, Guide>> = {
  trapbar: { video: yt('ExCsIo12A_A'), cues: ['Hide your armpits', 'Press the floor away'], avoid: 'Back rounding' },
  lunge: { video: yt('GGpRkBUbHxo'), cues: ['Hips and feet forward', 'Float the back knee'], avoid: 'Bouncing the knee' },
  dbbench: { video: yt('ubth0rGYhKQ'), cues: ['Elbows under knuckles', 'Control down, drive up'], avoid: 'Elbows flaring' },
  dbrow: { video: yt('Y0yKE6HVEiA'), cues: ['Hinge and stay tight', 'Pull to the top'], avoid: 'Back rounding' },
  chinups: { video: yt('lMj_T0buO_c'), cues: ['Dead hang', 'Pull with your lats'], avoid: 'Swinging' },
  shotput: { cues: ['Load the back leg', 'Hips lead, chest follows'], avoid: 'Chest going first' },
  vertical: { video: yt('pu5dYtr1gFE'), cues: ['Jump straight up'], avoid: 'Knees diving in' },
  broad: { video: yt('50AsIqD0C0c'), cues: ['Explode through your hips', 'Slam on the brakes'], avoid: 'Knees diving in' },
  lateral: { video: yt('e2WreUSXvbU'), cues: ['Push the ground away', 'Slam on the brakes'], avoid: 'Extra hops' },
  run30: { cues: ['Push the ground away', 'Attack with your arms'], avoid: 'Popping straight up' },
  run60: { cues: ['Push the ground away', 'Attack with your arms'], avoid: 'Slowing before the line' },
  steal: { cues: ['Push the ground away', 'Attack with your arms'], avoid: 'Standing up first' },
}

/** How to warm up to a 3-rep max. Percent of what you think your 3-rep max is. */
export const WARMUP: { set: string; reps: string; pct: number; attempt?: boolean }[] = [
  { set: 'Warm-Up 1', reps: '6-8', pct: 40 },
  { set: 'Warm-Up 2', reps: '5', pct: 60 },
  { set: 'Warm-Up 3', reps: '2', pct: 82 },
  { set: 'Warm-Up 4', reps: '1', pct: 92 },
  { set: 'Attempt 1', reps: '3', pct: 95, attempt: true },
  { set: 'Attempt 2 (Target)', reps: '3', pct: 100, attempt: true },
  { set: 'Attempt 3 (Optional)', reps: '3', pct: 105, attempt: true },
]
export const roundTo5 = (lb: number) => Math.round(lb / 5) * 5
