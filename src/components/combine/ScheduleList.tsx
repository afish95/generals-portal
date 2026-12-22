'use client'

import { TEST, prettyDay, type Day } from '@/lib/combine'

/** The test calendar. Today is highlighted, past days fade. */
export default function ScheduleList({ days, today }: { days: Day[]; today: string }) {
  if (!days.length) return <p className="text-xs font-semibold text-slate-500">No schedule yet. You can log any test on any day.</p>
  return (
    <ul className="divide-y divide-slate-100">
      {days.map((d) => (
        <li key={d.date} className={`py-2.5 flex gap-3 ${d.date < today ? 'opacity-50' : ''}`}>
          <div className={`w-20 shrink-0 text-xs font-black ${d.date === today ? 'text-[#1746b8]' : 'text-slate-500'}`}>{d.date === today ? 'Today' : prettyDay(d.date).replace(',', '')}</div>
          <div className="min-w-0">
            {d.tests.length > 0 && <div className="text-sm font-extrabold text-slate-900">{d.tests.map((t) => TEST[t]?.name).filter(Boolean).join(', ')}</div>}
            {d.note && <div className="text-xs font-semibold text-slate-500">{d.note}</div>}
          </div>
        </li>
      ))}
    </ul>
  )
}
