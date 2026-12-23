'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, ClipboardList } from 'lucide-react'
import LogOpener from '@/components/training/LogOpener'
import Trend from '@/components/Trend'
import { loadLogs, type LogKind, type LogRow } from '@/lib/logFeed'
import { localDate, prettyDate } from '@/lib/training'

const STEP = 6

/**
 * Everything one player logged, newest first, grouped by day: stats, drills, bullpens, Mechanics Checks, combine scores and
 * Rapsodo pens (src/lib/logFeed.ts). Tap a row to open it. Used on player cards, his Training page and Player Data.
 */
export default function RecentLogs({ athleteId, embedded = false, refreshKey = 0, only, title = 'Recent Logs' }: { athleteId: string; /** no card around it */ embedded?: boolean; refreshKey?: number; only?: LogKind[]; title?: string }) {
  const [rows, setRows] = useState<LogRow[] | null>(null)
  const [n, setN] = useState(STEP)
  const [open, setOpen] = useState<LogRow | null>(null)
  const kinds = only?.join()

  useEffect(() => {
    let cancelled = false
    loadLogs({ athleteId, only: kinds ? (kinds.split(',') as LogKind[]) : undefined }).then((r) => {
      if (!cancelled) setRows(r.sort((a, c) => (a.day === c.day ? c.at.localeCompare(a.at) : a.day < c.day ? 1 : -1)))
    })
    return () => {
      cancelled = true
    }
  }, [athleteId, refreshKey, kinds])

  if (rows === null) return <div className="h-24 rounded-3xl bg-white/60 animate-pulse" />

  const days = [...new Set(rows.map((r) => r.day))]
  const shown = days.slice(0, n)

  return (
    <section className={embedded ? '' : 'bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs'}>
      {open && <LogOpener row={open} onClose={() => setOpen(null)} />}
      <div className="flex items-center gap-2 mb-2">
        <ClipboardList className="w-4 h-4 text-[#1746b8]" />
        <span className="flex-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{title}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs font-medium text-slate-500">Nothing logged yet.</p>
      ) : (
        <div className="space-y-3">
          {shown.map((d) => (
            <div key={d}>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">{prettyDate(d, d.slice(0, 4) === localDate().slice(0, 4) ? { weekday: 'short', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })}</div>
              <ul className="divide-y divide-slate-100">
                {rows
                  .filter((r) => r.day === d)
                  .map((r) => {
                    const body = (
                      <>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate">{r.title}</div>
                          <div className="text-xs font-semibold text-slate-500 truncate">{r.line}</div>
                        </div>
                        {r.pr && <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-amber-400 text-white text-[10px] font-black">PR</span>}
                        <Trend delta={r.delta} lowerIsBetter={r.lower} digits={r.digits} className="shrink-0 text-[11px]" />
                        {r.opens && <ChevronRight className="w-4 h-4 shrink-0 text-slate-300" />}
                      </>
                    )
                    return (
                      <li key={r.key}>
                        {r.opens?.kind === 'link' ? (
                          <Link href={r.opens.href} className="py-2 flex items-center gap-2">{body}</Link>
                        ) : r.opens ? (
                          <button type="button" onClick={() => setOpen(r)} className="w-full text-left py-2 flex items-center gap-2 cursor-pointer">{body}</button>
                        ) : (
                          <div className="py-2 flex items-center gap-2">{body}</div>
                        )}
                      </li>
                    )
                  })}
              </ul>
            </div>
          ))}
          {days.length > STEP && (
            <button type="button" onClick={() => setN(n >= days.length ? STEP : n + 10)} className="w-full py-2 rounded-xl bg-slate-50 text-xs font-extrabold text-[#1746b8] cursor-pointer">
              {n >= days.length ? 'Show Less' : 'Show More'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
