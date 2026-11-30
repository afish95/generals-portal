'use client'

import { COACH, SCHOOL_ADDRESS, SEASON_END, SESSIONS, WEIGHT_ROOM } from './data'

const esc = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
const DIRECTIONS = 'https://maps.google.com/?q=' + encodeURIComponent('Grant High School, ' + SCHOOL_ADDRESS)

/** One weekly repeating calendar event per session (local time, through the last day of school). */
function downloadCalendar() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const events = SESSIONS.flatMap((s) => [
    'BEGIN:VEVENT',
    `UID:training-${s.byday}-${s.first}@generalsbaseball.org`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${s.first}T${s.start}00`,
    `DTEND:${s.first}T${s.end}00`,
    `RRULE:FREQ=WEEKLY;BYDAY=${s.byday};UNTIL=${SEASON_END}T235959`,
    `SUMMARY:${esc(`${s.what} · ${COACH.program}`)}`,
    `LOCATION:${esc(`${WEIGHT_ROOM}, ${SCHOOL_ADDRESS}`)}`,
    `DESCRIPTION:${esc(`Led by ${COACH.name}, ${COACH.title}.${s.note ? ` ${s.note} only.` : ''}`)}`,
    'END:VEVENT',
  ])
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Generals Baseball//Training Schedule//EN', ...events, 'END:VCALENDAR']
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'Generals Training Schedule.ics'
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
      <a href={DIRECTIONS} className={`${btn} bg-slate-100 text-slate-800`}>
        Get Directions
      </a>
      <button type="button" onClick={() => window.print()} className={`${btn} bg-slate-100 text-slate-800`}>
        Print / Save PDF
      </button>
    </div>
  )
}
