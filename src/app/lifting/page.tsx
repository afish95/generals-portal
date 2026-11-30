import type { Metadata } from 'next'
import CalendarActions from './CalendarActions'
import ScheduleCalendar from './ScheduleCalendar'
import { COACH, GAMES, LAST_UPDATED, SCHOOL_ADDRESS, SESSIONS, WEIGHT_ROOM, prettyDate } from './data'

// Public page (no sign-in). Shows the strength coach's real weekly schedule.
export const metadata: Metadata = {
  title: 'Lifting Schedule · Generals Baseball',
  description: 'Weekly strength and conditioning schedule for Grant Generals Baseball.',
  robots: { index: false, follow: false },
}

const MAP_URL = 'https://maps.apple.com/?q=' + encodeURIComponent('Grant High School, ' + SCHOOL_ADDRESS)

const CERTIFICATION = {
  title: 'Foundations of Strength',
  issuer: 'Driveline Baseball Enterprises, Inc.',
  issued: 'October 24, 2025',
  id: 'dlcvkbaq18',
  url: 'https://edu.drivelinebaseball.com/student_certificates/dlcvkbaq18',
}

const card = 'rounded-3xl bg-white p-5 shadow-sm'

export default function LiftingPage() {
  return (
    <main className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-gradient-to-b from-[#1746b8] to-[#113694] px-5 pb-12 pt-8 text-white print:bg-white print:text-slate-900">
        <div className="mx-auto flex max-w-6xl items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/logo-512.png" alt="Generals Baseball" width={64} height={64} className="h-16 w-16 rounded-2xl" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-blue-100 print:text-slate-500">{COACH.program}</p>
            <h1 className="text-2xl font-extrabold leading-tight lg:text-3xl">Weekly Lifting &amp; Training Schedule</h1>
          </div>
        </div>
      </header>

      <div className="mx-auto -mt-8 max-w-6xl px-4 lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <aside className="space-y-4 lg:sticky lg:top-4">
          <section className={`${card} flex items-center gap-4 lg:flex-col lg:items-stretch`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/lifting/alex-fisher.jpg"
              alt={`${COACH.name}, ${COACH.title}`}
              width={640}
              height={800}
              className="h-28 w-24 shrink-0 rounded-2xl object-cover object-top lg:h-auto lg:w-full lg:aspect-[4/5]"
            />
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Led By</p>
              <h2 className="text-2xl font-extrabold text-slate-900">{COACH.name}</h2>
              <p className="text-sm font-semibold text-slate-600">{COACH.title}</p>
              <p className="text-sm text-slate-500">{COACH.program} · Grant High School, Portland, OR</p>
            </div>
          </section>

          <section className={card}>
            <h2 className="mb-3 text-base font-extrabold text-slate-900">Weekly Sessions</h2>
            <ul className="divide-y divide-slate-100">
              {SESSIONS.map((s) => (
                <li key={s.day} className="flex items-start justify-between gap-4 py-3">
                  <div>
                    <p className="font-extrabold text-slate-900">{s.day}</p>
                    <p className="text-sm text-slate-600">{s.what}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-slate-900">{s.time}</p>
                    <p className="text-sm text-slate-500">{WEIGHT_ROOM}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm font-bold text-slate-700">{SESSIONS.length} Sessions a Week</p>
            <p className="text-sm text-slate-500">
              Season: December 2026 – June 2027. Tuesday, Wednesday and Thursday sessions run on school days.
            </p>
            <a href={MAP_URL} className="mt-3 inline-block text-sm font-bold text-[#1746b8] underline">
              Grant High School · {SCHOOL_ADDRESS}
            </a>
            <div className="mt-4">
              <CalendarActions />
            </div>
          </section>

          <section className={card}>
            <h2 className="mb-2 text-base font-extrabold text-slate-900">Training Credential</h2>
            <p className="font-bold text-slate-900">{CERTIFICATION.title}</p>
            <p className="text-sm text-slate-600">
              {CERTIFICATION.issuer} · Certificate of Completion · Issued {CERTIFICATION.issued}
            </p>
            <a href={CERTIFICATION.url} className="mt-1 inline-block text-sm font-bold text-[#1746b8] underline">
              Verify Certificate ({CERTIFICATION.id})
            </a>
          </section>
        </aside>

        <div className="mt-4 space-y-4 lg:mt-0">
          <ScheduleCalendar />

          <section className={card}>
            <h2 className="text-base font-extrabold text-slate-900">Spring 2027 Varsity Game Schedule</h2>
            <p className="mb-3 text-xs font-semibold text-slate-500">Game times are announced closer to each game.</p>
            <ul className="divide-y divide-slate-100">
              {GAMES.map((g, i) => (
                <li key={i} className="grid grid-cols-[92px_minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                  <span className="text-sm font-bold text-slate-900">{prettyDate(g.date)}</span>
                  <span className="truncate text-sm font-semibold text-slate-700">{g.title}</span>
                  <span className="text-right text-xs font-semibold text-slate-500">
                    {g.where} · {g.type}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <p className="mt-6 px-2 text-center text-xs text-slate-400">
        Generals Baseball · Grant High School · Portland, Oregon · Last Updated {LAST_UPDATED}
      </p>
    </main>
  )
}
