// Single source of truth for the public lifting / training schedule page.
// Copied from the app's schedule and school calendar on Nov 30, 2026.
// Update this file if the schedule changes.

export const COACH = {
  name: 'Alex Fisher',
  title: 'Strength & Conditioning Coach',
  program: 'Grant Generals Baseball',
}

export const SCHOOL_ADDRESS = '2245 NE 36th Ave, Portland, OR 97212'
export const WEIGHT_ROOM = 'Grant HS Weight Room'
export const LAST_UPDATED = 'November 30, 2026'
export const SEASON_START_ISO = '2026-12-01'
export const SEASON_END_ISO = '2027-06-08' // last day of school
export const SEASON_END = SEASON_END_ISO.replace(/-/g, '')

export type Session = {
  day: string
  dow: number // 0 = Sunday ... 6 = Saturday
  byday: string // iCalendar weekday code
  kind: 'lift' | 'pitchers'
  schoolDays: boolean // skipped on days the school is closed
  first: string // first date of the season for that weekday (YYYYMMDD)
  start: string // HHMM, 24-hour
  end: string
  time: string
  startLabel: string
  what: string
}

export const SESSIONS: Session[] = [
  { day: 'Tuesday', dow: 2, byday: 'TU', kind: 'lift', schoolDays: true, first: '20261201', start: '1545', end: '1700', time: '3:45 – 5:00 PM', startLabel: '3:45', what: 'Team Lift' },
  { day: 'Wednesday', dow: 3, byday: 'WE', kind: 'pitchers', schoolDays: true, first: '20261202', start: '1530', end: '1700', time: '3:30 – 5:00 PM', startLabel: '3:30', what: 'Pitchers Workout (Pitchers Only)' },
  { day: 'Thursday', dow: 4, byday: 'TH', kind: 'lift', schoolDays: true, first: '20261203', start: '1545', end: '1700', time: '3:45 – 5:00 PM', startLabel: '3:45', what: 'Team Lift' },
  { day: 'Saturday', dow: 6, byday: 'SA', kind: 'lift', schoolDays: false, first: '20261205', start: '1000', end: '1100', time: '10:00 – 11:00 AM', startLabel: '10:00', what: 'Team Lift' },
]

/** Days school is closed (no Tue/Wed/Thu sessions). Source: PPS 2026–27 calendar. */
export const DAYS_OFF: Record<string, string> = {
  '2026-12-21': 'Winter Break', '2026-12-22': 'Winter Break', '2026-12-23': 'Winter Break', '2026-12-24': 'Winter Break',
  '2026-12-25': 'Winter Break', '2026-12-28': 'Winter Break', '2026-12-29': 'Winter Break', '2026-12-30': 'Winter Break',
  '2026-12-31': 'Winter Break', '2027-01-01': 'Winter Break',
  '2027-01-18': 'MLK Jr. Day',
  '2027-01-25': 'Grading / Planning', '2027-01-26': 'Grading / Planning',
  '2027-02-15': "Presidents' Day",
  '2027-03-22': 'Spring Break', '2027-03-23': 'Spring Break', '2027-03-24': 'Spring Break', '2027-03-25': 'Spring Break', '2027-03-26': 'Spring Break',
  '2027-04-08': 'Grading / Planning', '2027-04-09': 'Grading / Planning',
  '2027-05-31': 'Memorial Day',
}

export type Game = { date: string; title: string; where: string; type: string }

/** 2027 Varsity schedule. Game times are not set yet. */
export const GAMES: Game[] = [
  { date: '2027-03-17', title: '@ Barlow', where: 'Away', type: 'Non-League' },
  { date: '2027-03-19', title: 'vs Beaverton', where: 'Home', type: 'Non-League' },
  { date: '2027-03-22', title: 'vs San Marcos (CA)', where: 'San Marcos High School', type: 'San Diego Lions Tournament' },
  { date: '2027-03-23', title: 'vs Summit (CA)', where: 'St. Augustine', type: 'San Diego Lions Tournament' },
  { date: '2027-03-24', title: 'vs Cathedral Catholic (CA)', where: 'Cathedral Catholic', type: 'San Diego Lions Tournament' },
  { date: '2027-03-25', title: 'vs TBD', where: 'San Diego, CA', type: 'San Diego Lions Tournament' },
  { date: '2027-03-30', title: '@ Westview', where: 'Away', type: 'Non-League' },
  { date: '2027-04-02', title: 'vs Jefferson', where: 'Home', type: 'Non-League' },
  { date: '2027-04-06', title: '@ Wells', where: 'Away', type: 'League' },
  { date: '2027-04-07', title: 'vs Wells', where: 'Home', type: 'League' },
  { date: '2027-04-09', title: '@ Wells', where: 'Away', type: 'League' },
  { date: '2027-04-13', title: 'vs Franklin', where: 'Home', type: 'League' },
  { date: '2027-04-14', title: '@ Franklin', where: 'Away', type: 'League' },
  { date: '2027-04-16', title: 'vs Franklin', where: 'Home', type: 'League' },
  { date: '2027-04-20', title: '@ Cleveland', where: 'Away', type: 'League' },
  { date: '2027-04-21', title: 'vs Cleveland', where: 'Home', type: 'League' },
  { date: '2027-04-23', title: '@ Cleveland', where: 'Away', type: 'League' },
  { date: '2027-04-27', title: 'vs Lincoln', where: 'Home', type: 'League' },
  { date: '2027-04-28', title: '@ Lincoln', where: 'Away', type: 'League' },
  { date: '2027-04-30', title: 'vs Lincoln', where: 'Home', type: 'League' },
  { date: '2027-05-04', title: '@ Roosevelt', where: 'Away', type: 'League' },
  { date: '2027-05-05', title: 'vs Roosevelt', where: 'Home', type: 'League' },
  { date: '2027-05-07', title: '@ Roosevelt', where: 'Away', type: 'League' },
  { date: '2027-05-11', title: 'vs McDaniel', where: 'Home', type: 'League' },
  { date: '2027-05-12', title: '@ McDaniel', where: 'Away', type: 'League' },
  { date: '2027-05-14', title: 'vs McDaniel', where: 'Home', type: 'League' },
  { date: '2027-05-17', title: 'Endowment Game', where: 'TBA', type: 'Non-League' },
  { date: '2027-05-19', title: 'Extra Spring Break Game', where: 'TBA', type: 'Game' },
  { date: '2027-05-24', title: 'Playoffs: First Round', where: 'TBA', type: 'Playoff' },
]

export const dowOf = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay()

export const prettyDate = (iso: string) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
