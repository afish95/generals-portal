// Single source of truth for the public training schedule page.
// Keep this in step with the Offseason Lifting Program and the Team Lift days.

export const COACH = {
  name: 'Alex Fisher',
  title: 'Strength & Conditioning Coach',
  program: 'Grant Generals Baseball',
}

export const SCHOOL_ADDRESS = '2245 NE 36th Ave, Portland, OR 97212'
export const WEIGHT_ROOM = 'Grant HS Weight Room'
export const LAST_UPDATED = 'November 30, 2026'
export const SEASON_END = '20270608' // last day of school

export type Session = {
  day: string
  byday: string // iCalendar weekday code
  first: string // first date of the season for that weekday (YYYYMMDD)
  start: string // HHMM, 24-hour
  end: string
  time: string
  what: string
  note?: string
}

export const SESSIONS: Session[] = [
  { day: 'Tuesday', byday: 'TU', first: '20261201', start: '1545', end: '1700', time: '3:45 – 5:00 PM', what: 'Team Lift', note: 'School days' },
  { day: 'Wednesday', byday: 'WE', first: '20261202', start: '1530', end: '1700', time: '3:30 – 5:00 PM', what: 'Pitchers Workout (Pitchers Only)', note: 'School days' },
  { day: 'Thursday', byday: 'TH', first: '20261203', start: '1545', end: '1700', time: '3:45 – 5:00 PM', what: 'Team Lift', note: 'School days' },
  { day: 'Saturday', byday: 'SA', first: '20261205', start: '1000', end: '1100', time: '10:00 – 11:00 AM', what: 'Team Lift' },
]
