import type { TestKey } from './combine'

/** What opens under each test: a demo video, one or two cues to think about, then short checks. Lift, row, pull-up, bench and landing cues follow the coach's strength course notes (project doc claude/lift-cues-database.md). */
export type Guide = { video?: string; think: string[]; setup: string[]; go: string[]; avoid: string[] }
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`

export const GUIDES: Partial<Record<TestKey, Guide>> = {
  trapbar: {
    video: yt('ExCsIo12A_A'),
    think: ['Hide your armpits', 'Press the floor away'],
    setup: ['Stand in the middle of the bar, feet shoulder width', 'Hips back first, then down to the handles', 'Back flat, squeeze your armpits shut', 'Big breath, belly tight'],
    go: ['Pull the slack out of the bar', 'Press the floor away', 'Drive your hips through and stand tall', 'Lower it under control'],
    avoid: ['Back rounding', 'Loose armpits', 'Jerking the bar off the floor', 'Knees caving in'],
  },
  lunge: {
    video: yt('GGpRkBUbHxo'),
    think: ['Hips and feet forward', 'Float the back knee'],
    setup: ['Safety bars set, spotter ready', 'Everyone holds the bar the same way', 'Hips and feet pointing straight ahead', 'Big breath, belly tight'],
    go: ['Step straight back', 'Lower until your back knee floats just above the floor', 'Drive through your front foot to stand', '3 reps on each leg, log the weaker side'],
    avoid: ['Bouncing the back knee off the floor', 'Front knee caving in', 'Hips or feet turning', 'Losing your brace'],
  },
  dbbench: {
    video: yt('ubth0rGYhKQ'),
    think: ['Elbows under knuckles', 'Control down, drive up'],
    setup: ['Feet planted', 'Whole body tight', 'Knuckles stacked straight over your elbows', 'Have a partner spot your wrists'],
    go: ['Lower it slow and controlled', 'Elbows about 45 degrees from your sides', 'Forearms stay straight up and down', 'Drive straight up'],
    avoid: ['Elbows flaring out', 'Feet moving', 'Dumbbells drifting', 'Bouncing at the bottom'],
  },
  dbrow: {
    video: yt('Y0yKE6HVEiA'),
    think: ['Hinge and stay tight', 'Pull to the top'],
    setup: ['Feet shoulder width, free hand on the bench', 'Hips back, back flat', 'Belly tight', 'Let your arm and shoulder reach long'],
    go: ['Pull all the way to the top', 'Squeeze your shoulder blade back', 'Reach long again at the bottom', 'Test both sides, log the weaker one'],
    avoid: ['Back rounding', 'Squatting instead of hinging', 'Twisting to lift it', 'Jerking from the bottom'],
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
    think: ['Hips first, then chest'],
    setup: ['Stand sideways, ball at your chest', 'Back elbow up behind the ball', 'Clear the landing area'],
    go: ['Load your back hip', 'Hips go first, then your chest', 'Push the ball up and out', 'Finish through the ball'],
    avoid: ['All arm', 'Throwing it like a baseball', 'Turning hips and chest together', 'Throwing it flat'],
  },
  vertical: {
    video: yt('pu5dYtr1gFE'),
    think: ['Push the floor away'],
    setup: ['Feet hip width', 'Measure your standing reach first', 'No step into it'],
    go: ['Dip fast, arms back', 'Swing your arms up hard', 'Push through the floor', 'Land quiet on both feet'],
    avoid: ['Pausing at the bottom', 'Squatting too deep', 'Knees caving on the landing'],
  },
  broad: {
    video: yt('50AsIqD0C0c'),
    think: ['Jump out, then slam on the brakes'],
    setup: ['Toes behind the line', 'Feet hip width', 'Arms up to start'],
    go: ['Swing arms back, hips back', 'Jump out and a little up', 'Bring your knees through', 'Land quiet on both feet and stop'],
    avoid: ['Stepping into it', 'Loud landing', 'Extra steps', 'Knees way past your toes'],
  },
  lateral: {
    video: yt('e2WreUSXvbU'),
    think: ['Push the ground away', 'Slam on the brakes'],
    setup: ['Stand on one leg, inside of that foot on the line', 'Hips back, chest over your knee'],
    go: ['Swing your arms with you', 'Push the ground away sideways', 'Land quiet and stop', 'Do both legs, log the better one'],
    avoid: ['Extra hops or steps', 'Arms flying around', 'Knee caving in', 'Jumping up instead of out'],
  },
  run30: {
    think: ['Push for the first 5 steps'],
    setup: ['Full warm-up first', 'Strong foot forward, lean in', 'Same timer and same start for everyone'],
    go: ['Push hard for the first 5 steps', 'Big arm swing', 'Run through the line'],
    avoid: ['Popping straight up', 'Slowing before the line'],
  },
  run60: {
    think: ['Push, then rise tall'],
    setup: ['Full warm-up, then 2 or 3 build-up runs', 'Strong foot forward, lean in', 'Same timer and same start for everyone'],
    go: ['Push hard, then rise tall slowly', 'Loose face, loose hands', 'Run 5 yards past the line'],
    avoid: ['Going cold', 'Tight shoulders', 'Leaning at the line too early'],
  },
  steal: {
    think: ['Crossover and go'],
    setup: ['10 ft lead', 'Athletic stance, weight even', 'Clock starts on your first move'],
    go: ['Crossover step at the base', 'Stay low for 3 steps', 'Run through the bag. Slide only if a coach says so'],
    avoid: ['Standing up first', 'False step back', 'Leaning before you go'],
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
