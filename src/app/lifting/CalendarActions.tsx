'use client'

import DirectionsButton from '@/components/DirectionsButton'
import { COACH, DAYS_OFF, SCHOOL_ADDRESS, SEASON_END, SEASON_END_ISO, SEASON_START_ISO, SESSIONS, WEIGHT_ROOM, dowOf } from './data'

const esc = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')

/** One weekly repeating calendar event per session (local time, through the last day of school, skipping days off). */
function downloadCalendar() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const events = SESSIONS.flatMap((s) => {
    const skipped = s.schoolDays
      ? Object.keys(DAYS_OFF)
          .filter((d) => d >= SEASON_START_ISO && d <= SEASON_END_ISO && dowOf(d) === s.dow)
          .map((d) => `${d.replace(/-/g, '')}T${s.start}00`)
      : []
    return [
      'BEGIN:VEVENT',
      `UID:lifting-${s.byday}-${s.first}@generalsbaseball.org`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${s.first}T${s.start}00`,
      `DTEND:${s.first}T${s.end}00`,
      `RRULE:FREQ=WEEKLY;BYDAY=${s.byday};UNTIL=${SEASON_END}T235959`,
      ...(skipped.length ? [`EXDATE:${skipped.join(',')}`] : []),
      `SUMMARY:${esc(`${s.what} · ${COACH.program}`)}`,
      `LOCATION:${esc(`${WEIGHT_ROOM}, ${SCHOOL_ADDRESS}`)}`,
      `DESCRIPTION:${esc(`Led by ${COACH.name}, ${COACH.title}.${s.schoolDays ? ' School days only.' : ''}`)}`,
      'END:VEVENT',
    ]
  })
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Generals Baseball//Lifting Schedule//EN', ...events, 'END:VCALENDAR']
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'Generals Lifting Schedule.ics'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const btn = 'rounded-2xl px-4 py-2.5 text-sm font-bold'

export default function CalendarActions() {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button type="button" onClick={downloadCalendar} className={`${btn} bg-[#1746b8] text-white`}>
        Add to Calendar
      </button>
      <DirectionsButton e={{ location: 'Home' }} label="Get Directions" className={`${btn} bg-slate-100 text-slate-800 inline-flex items-center gap-1.5 cursor-pointer`} />
      <button type="button" onClick={() => window.print()} className={`${btn} bg-slate-100 text-slate-800`}>
        Print / Save PDF
      </button>
    </div>
  )
}
