import type { TestKey } from './combine'

/** What opens under each test: a demo video, one or two cues to think about, then short checks. Coaching cues follow the coach's strength course and that lab's own articles; sources per test are in project docs claude/lift-cues-database.md and claude/build-plan-addendum.md. Lines that are only test rules or safety are ours. */
export type Guide = { video?: string; think: string[]; setup: string[]; go: string[]; avoid: string[] }
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`

export const GUIDES: Partial<Record<TestKey, Guide>> = {
  trapbar: {
    video: yt('ExCsIo12A_A'),
    think: ['Hide your armpits', 'Press the floor away'],
    setup: ['Stand in the middle of the bar, feet shoulder width', 'Hips back first, then down to the handles', 'Back flat, squeeze your armpits shut', 'Big breath and brace'],
    go: ['Pull the slack out of the bar', 'Press the floor away', 'Fire your hips through and stand tall'],
    avoid: ['Back rounding', 'Loose armpits', 'Skipping the slack pull', 'Knees caving in'],
  },
  lunge: {
    video: yt('GGpRkBUbHxo'),
    think: ['Hips and feet forward', 'Float the back knee'],
    setup: ['Safety bars set, spotter ready', 'Everyone holds the bar the same way', 'Hips and feet pointing straight ahead', 'Pack your core'],
    go: ['Step straight back', 'Float your back knee just above the floor', 'Return to the start with your core still packed', '3 reps on each leg, log the weaker side'],
    avoid: ['Bouncing the back knee off the floor', 'Front knee caving in', 'Hips or feet turning', 'Losing your core'],
  },
  dbbench: {
    video: yt('ubth0rGYhKQ'),
    think: ['Elbows under knuckles', 'Control down, drive up'],
    setup: ['Feet planted', 'Whole body tight', 'Forearms straight up and down', 'Have a partner spot your wrists'],
    go: ['Control it on the way down', 'Elbows about 45 degrees from your sides', 'Drive straight up'],
    avoid: ['Elbows flaring out', 'Feet coming off the floor', 'Dumbbells drifting off a straight path'],
  },
  dbrow: {
    video: yt('Y0yKE6HVEiA'),
    think: ['Hinge and stay tight', 'Pull to the top'],
    setup: ['Feet shoulder width, free hand on the bench', 'Hips back, back flat', 'Core tight', 'Let your arm and shoulder reach long'],
    go: ['Pull all the way to the top', 'Squeeze your shoulder blade back', 'Reach long again at the bottom', 'Test both sides, log the weaker one'],
    avoid: ['Back rounding', 'Squatting instead of hinging', 'Stopping short of the top'],
  },
  chinups: {
    video: yt('lMj_T0buO_c'),
    think: ['Dead hang every rep', 'Pull with your lats'],
    setup: ['Hang the weight from a belt, or hold a DB between your feet', 'Palms facing you, hands shoulder width', 'Squeeze the bar, dead hang', 'Ribs down'],
    go: ['Start the pull with your lats', 'Shoulders away from your ears', 'Chin over the bar, legs still', 'Back to a dead hang'],
    avoid: ['Swinging or kicking', 'Ribs flaring', 'Shrugging', 'Skipping the dead hang'],
  },
  shotput: {
    video: yt('4c-Fu9s71Kg'),
    think: ['Hips lead, chest follows'],
    setup: ['Stand sideways, ball at your chest', 'Clear the landing area'],
    go: ['Get your weight over your back leg', 'Let your hips lead the way', 'Keep your chest back until your front foot lands', 'Throw it as hard and as fast as you can'],
    avoid: ['Chest going before your hips', 'Never loading the back leg', 'Easing into it'],
  },
  vertical: {
    video: yt('pu5dYtr1gFE'),
    think: ['Jump straight up, as high as you can'],
    setup: ['Measure your standing reach first', 'Both feet set, no step into it', 'Rest about 10 seconds between jumps'],
    go: ['Dip quickly to the depth that feels natural', 'Jump straight up', 'Land quiet and stop'],
    avoid: ['Knees diving in', 'Chest collapsing', 'Loud landing'],
  },
  broad: {
    video: yt('50AsIqD0C0c'),
    think: ['Explode through your hips', 'Slam on the brakes'],
    setup: ['Toes behind the line', 'Both feet set, no step into it'],
    go: ['Hips back, then snap them through hard', 'Jump out as far as you can', 'Land quiet and stop completely'],
    avoid: ['Knees diving in', 'Chest collapsing', 'Extra steps on the landing', 'Loud landing'],
  },
  lateral: {
    video: yt('e2WreUSXvbU'),
    think: ['Push the ground away', 'Slam on the brakes'],
    setup: ['Stand on one leg, inside of that foot on the line', 'Drop into your hip and knee'],
    go: ['Explode sideways off that leg', 'Get as far out as you can', 'Land quiet and stop completely', 'Do both legs, log the better one'],
    avoid: ['Knee diving in', 'Chest collapsing', 'Extra hops or steps', 'Arms flying around'],
  },
  run30: {
    think: ['Push the ground away every step', 'Attack with your arms'],
    setup: ['Full warm-up first', 'Lean in, front shin angled forward', 'Same timer and same start for everyone'],
    go: ['Push the ground away every step', 'Drive your arms hard', 'Full speed through the line'],
    avoid: ['Popping straight up', 'Anything less than full effort'],
  },
  run60: {
    think: ['Push the ground away every step', 'Attack with your arms'],
    setup: ['Full warm-up first, hamstrings ready', 'Lean in, front shin angled forward', 'Same timer and same start for everyone'],
    go: ['Push the ground away every step', 'Go from a lean to running tall by about 20 yards', 'Full speed through the line'],
    avoid: ['Going cold', 'Staying bent over the whole way', 'Slowing before the line'],
  },
  steal: {
    think: ['Push the ground away every step', 'Attack with your arms'],
    setup: ['10 ft lead', 'Athletic stance', 'Clock starts on your first move'],
    go: ['Push the ground away every step', 'Drive your arms hard', 'Run through the bag. Slide only if a coach says so'],
    avoid: ['Standing straight up first', 'Leaning before you go', 'Anything less than full effort'],
  },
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
