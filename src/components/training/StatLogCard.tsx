'use client'

import CoachEdit from '@/components/CoachEdit'
import { useState } from 'react'
import { localDate } from '@/lib/training'
import RecentLogs from '@/components/coach/RecentLogs'
import LogStat from './LogStat'

/** Overview widget: log any training stat for today, with everything he's logged underneath (stats, drills, bullpens, Mechanics Checks). */
export default function StatLogCard({ athleteId, interactive = true, refreshKey = 0, onLogged }: { athleteId: string; interactive?: boolean; refreshKey?: number; onLogged?: () => void }) {
  const [version, setVersion] = useState(0)

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Stat Log</div>
        <CoachEdit href={`/office?tab=data&player=${athleteId}&sub=logs`} label="Edit All" />
      </div>
      <LogStat
        athleteId={athleteId}
        date={localDate()}
        interactive={interactive}
        onLogged={() => {
          setVersion((n) => n + 1)
          onLogged?.()
        }}
      />
      <div className="pt-1">
        <RecentLogs athleteId={athleteId} embedded refreshKey={version + refreshKey} />
      </div>
    </section>
  )
}
