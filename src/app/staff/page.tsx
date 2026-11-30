import type { Metadata } from 'next'

// Public page (no sign-in). Shows the strength coach's real weekly schedule.
// Keep this in step with the Offseason Lifting Program and the Team Lift days.
export const metadata: Metadata = {
  title: 'Strength & Conditioning Schedule · Generals Baseball',
  description: 'Weekly strength and conditioning schedule for Grant Generals Baseball.',
  robots: { index: false, follow: false },
}

const SCHOOL_ADDRESS = '2245 NE 36th Ave, Portland, OR 97212'
const MAP_URL = 'https://maps.apple.com/?q=' + encodeURIComponent('Grant High School, ' + SCHOOL_ADDRESS)

const COACH = {
  name: 'Alex Fisher',
  title: 'Strength & Conditioning Coach',
  program: 'Grant Generals Baseball',
}

const SESSIONS = [
  { day: 'Tuesday', time: '3:45 – 5:00 PM', what: 'Team Lift', where: 'Grant HS Weight Room' },
  { day: 'Wednesday', time: '3:30 – 5:00 PM', what: 'Pitchers Workout (Pitchers Only)', where: 'Grant HS Weight Room' },
  { day: 'Thursday', time: '3:45 – 5:00 PM', what: 'Team Lift', where: 'Grant HS Weight Room' },
  { day: 'Saturday', time: '10:00 – 11:00 AM', what: 'Team Lift', where: 'Grant HS Weight Room' },
]

const CERTIFICATION = {
  title: 'Foundations of Strength',
  issuer: 'Driveline Baseball Enterprises, Inc.',
  issued: 'October 24, 2025',
  id: 'dlcvkbaq18',
  url: 'https://edu.drivelinebaseball.com/student_certificates/dlcvkbaq18',
}

export default function StaffSchedulePage() {
  return (
    <main className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-gradient-to-b from-[#1746b8] to-[#113694] px-5 pb-10 pt-8 text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/logo-512.png" alt="Generals Baseball" width={64} height={64} className="h-16 w-16 rounded-2xl" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-blue-100">{COACH.program}</p>
            <h1 className="text-2xl font-extrabold leading-tight">Weekly Training Schedule</h1>
          </div>
        </div>
      </header>

      <div className="mx-auto -mt-6 max-w-2xl space-y-4 px-4">
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Led By</p>
          <h2 className="text-2xl font-extrabold text-slate-900">{COACH.name}</h2>
          <p className="text-sm font-semibold text-slate-600">{COACH.title}</p>
          <p className="text-sm text-slate-500">{COACH.program} · Grant High School, Portland, OR</p>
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
                  <p className="text-sm text-slate-500">{s.where}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm font-bold text-slate-700">4 Sessions a Week</p>
          <p className="text-sm text-slate-500">
            Season: December 2026 – June 2027. Tuesday and Thursday lifts run on school days.
          </p>
          <a href={MAP_URL} className="mt-3 inline-block text-sm font-bold text-[#1746b8] underline">
            {SCHOOL_ADDRESS}
          </a>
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
          Generals Baseball · Grant High School · Portland, Oregon
        </p>
      </div>
    </main>
  )
}
