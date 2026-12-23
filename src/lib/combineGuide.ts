import type { TestKey } from './combine'

/** What the (i) button shows for each test: a demo video, then short cues. Plain words, one idea per line. */
export type Guide = { video?: string; setup: string[]; go: string[]; avoid: string[] }
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`

export const GUIDES: Partial<Record<TestKey, Guide>> = {
  trapbar: {
    video: yt('ExCsIo12A_A'),
    setup: ['Stand in the middle of the bar, feet hip width', 'Grab the center of the handles', 'Hips back, chest up, back flat', 'Big breath, belly tight'],
    go: ['Pull the slack out of the bar first', 'Push the floor away', 'Hips and chest rise together', 'Stand tall, then lower it under control'],
    avoid: ['Back rounding', 'Hips shooting up first', 'Knees caving in', 'Jerking the bar off the floor'],
  },
  squat: {
    video: yt('0Bsyd3UW5Ag'),
    setup: ['Safety bars set, spotter ready', 'Bar on your upper back, not your neck', 'Feet shoulder width, toes out a little', 'Big breath, belly tight'],
    go: ['Sit down and back', 'Knees follow your toes', 'Thighs level with the floor', 'Push through your whole foot, chest up'],
    avoid: ['Heels lifting', 'Knees caving in', 'Chest dropping', 'Cutting reps short'],
  },
  dbbench: {
    video: yt('ubth0rGYhKQ'),
    setup: ['Feet flat, hips and head on the bench', 'Squeeze your shoulder blades back and down', 'Start with the dumbbells over your shoulders', 'Have a partner spot your wrists'],
    go: ['Lower slow, elbows halfway between your ribs and shoulders', 'Dumbbells come down beside your chest', 'Forearms stay straight up and down', 'Press both up together'],
    avoid: ['Elbows flared straight out', 'Bouncing at the bottom', 'Hips coming off the bench', 'Dropping dumbbells to the side'],
  },
  dbrow: {
    video: yt('Y0yKE6HVEiA'),
    setup: ['One hand on the bench, feet planted', 'Back flat, hips and shoulders level', 'Let your arm hang long', 'Belly tight'],
    go: ['Pull your elbow to your back pocket', 'Pause at the top', 'Lower all the way under control', 'Test both sides, log the weaker one'],
    avoid: ['Twisting to lift it', 'Jerking from the bottom', 'Shrugging to your ear', 'Back rounding'],
  },
  chinups: {
    video: yt('lMj_T0buO_c'),
    setup: ['Palms facing you, hands shoulder width', 'Start from a full hang', 'Ribs down, legs still'],
    go: ['Drive your elbows down', 'Chin over the bar', 'Lower until your arms are straight', 'Every rep looks the same'],
    avoid: ['Kicking or swinging', 'Half reps', 'Reaching with your chin', 'Dropping fast at the bottom'],
  },
  shotput: {
    video: yt('4c-Fu9s71Kg'),
    setup: ['Stand sideways, ball at your chest', 'Back elbow up behind the ball', 'Clear the landing area'],
    go: ['Load your back hip', 'Hips go first, then your chest', 'Push the ball up and out', 'Finish through the ball'],
    avoid: ['All arm', 'Throwing it like a baseball', 'Turning hips and chest together', 'Throwing it flat'],
  },
  vertical: {
    video: yt('pu5dYtr1gFE'),
    setup: ['Feet hip width', 'Measure your standing reach first', 'No step into it'],
    go: ['Dip fast, arms back', 'Swing your arms up hard', 'Push through the floor', 'Land soft on both feet'],
    avoid: ['Pausing at the bottom', 'Squatting too deep', 'Knees caving on the landing'],
  },
  broad: {
    video: yt('50AsIqD0C0c'),
    setup: ['Toes behind the line', 'Feet hip width', 'Arms up to start'],
    go: ['Swing arms back, hips back', 'Jump out and a little up', 'Bring your knees through', 'Land on both feet and hold it'],
    avoid: ['Stepping into it', 'Falling back', 'Landing stiff'],
  },
  lateral: {
    video: yt('e2WreUSXvbU'),
    setup: ['Stand on one leg, inside of that foot on the line', 'Hips back, chest over your knee'],
    go: ['Swing your arms with you', 'Push the ground away sideways', 'Land soft and hold it', 'Do both legs, log the better one'],
    avoid: ['Extra hops on the landing', 'Knee caving in', 'Jumping up instead of out'],
  },
  run30: {
    setup: ['Full warm-up first', 'Strong foot forward, lean in', 'Same timer and same start for everyone'],
    go: ['Push hard for the first 5 steps', 'Big arm swing', 'Run through the line'],
    avoid: ['Popping straight up', 'Slowing before the line'],
  },
  run60: {
    setup: ['Full warm-up, then 2 or 3 build-up runs', 'Strong foot forward, lean in', 'Same timer and same start for everyone'],
    go: ['Push hard, then rise tall slowly', 'Loose face, loose hands', 'Run 5 yards past the line'],
    avoid: ['Going cold', 'Tight shoulders', 'Leaning at the line too early'],
  },
  steal: {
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
