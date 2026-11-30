import type { Metadata } from 'next'
import CalendarActions from './CalendarActions'
import { COACH, LAST_UPDATED, SCHOOL_ADDRESS, SESSIONS, WEIGHT_ROOM } from './data'

// Public page (no sign-in). Shows the strength coach's real weekly schedule.
export const metadata: Metadata = {
  title: 'Training Schedule · Generals Baseball',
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

export default function TrainingSchedulePage() {
  return (
    <main className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-gradient-to-b from-[#1746b8] to-[#113694] px-5 pb-10 pt-8 text-white print:bg-white print:text-slate-900">
        <div className="mx-auto flex max-w-2xl items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/logo-512.png" alt="Generals Baseball" width={64} height={64} className="h-16 w-16 rounded-2xl" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-blue-100 print:text-slate-500">{COACH.program}</p>
            <h1 className="text-2xl font-extrabold leading-tight">Weekly Training Schedule</h1>
          </div>
        </div>
      </header>

      <div className="mx-auto -mt-6 max-w-2xl space-y-4 px-4">
        <section className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/training-schedule/alex-fisher.jpg"
            alt={`${COACH.name}, ${COACH.title}`}
            width={96}
            height={120}
            className="h-28 w-24 shrink-0 rounded-2xl object-cover object-top"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Led By</p>
            <h2 className="text-2xl font-extrabold text-slate-900">{COACH.name}</h2>
            <p className="text-sm font-semibold text-slate-600">{COACH.title}</p>
            <p className="text-sm text-slate-500">{COACH.program} · Grant High School, Portland, OR</p>
          </div>
        </section>

        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-extrabold text-slate-900">Sessions</h2>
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

        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="mb-2 text-base font-extrabold text-slate-900">Training Credential</h2>
          <p className="font-bold text-slate-900">{CERTIFICATION.title}</p>
          <p className="text-sm text-slate-600">
            {CERTIFICATION.issuer} · Certificate of Completion · Issued {CERTIFICATION.issued}
          </p>
          <a href={CERTIFICATION.url} className="mt-1 inline-block text-sm font-bold text-[#1746b8] underline">
            Verify Certificate ({CERTIFICATION.id})
          </a>
        </section>

        <p className="px-2 text-center text-xs text-slate-400">
          Generals Baseball · Grant High School · Portland, Oregon · Last Updated {LAST_UPDATED}
        </p>
      </div>
    </main>
  )
}
