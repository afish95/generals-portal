'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CloseX } from '@/components/ui'
import { BullpenReportSheet, MechViewer } from '@/components/parts'
import { createClient } from '@/lib/supabase'
import { bestMark, dayOf, markUnit, setMark, type LogRow, type SetLog } from '@/lib/logFeed'
import { prettyDate, round1 } from '@/lib/training'
import { usePageLock } from '@/lib/usePageLock'

/** Opens a log from any Recent Logs list: the bullpen report, the Mechanics Check report, or a stat's sets and history. */
export default function LogOpener({ row, name, onClose }: { row: LogRow; name?: string; onClose: () => void }) {
  const o = row.opens
  if (o?.kind === 'pen') return createPortal(<BullpenReportSheet sessionId={o.id} onClose={onClose} />, document.body)
  if (o?.kind === 'mech') return <MechOpener athleteId={row.athlete} id={o.id} name={name} onClose={onClose} />
  if (o?.kind === 'stat') return createPortal(<StatSheet row={row} exerciseId={o.exerciseId} day={o.day} name={name} onClose={onClose} />, document.body)
  if (o?.kind === 'combine')
    return createPortal(
      <Sheet row={row} day={row.day} name={name} onClose={onClose}>
        <ul className="divide-y divide-slate-100">
          {o.rows.map(([test, value]) => (
            <li key={test} className="flex items-center justify-between py-2 text-sm">
              <span className="font-semibold text-slate-600">{test}</span>
              <span className="font-black tabular-nums">{value}</span>
            </li>
          ))}
        </ul>
      </Sheet>,
      document.body,
    )
  return null
}

function Sheet({ row, day, name, onClose, children }: { row: LogRow; day: string; name?: string; onClose: () => void; children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page, { hideApp: false })
  useBackClose(onClose)
  return (
    <div ref={page} className="gen-page gen-dim-in fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={row.title} onClick={(e) => e.stopPropagation()} className="gen-wipe-up w-full max-w-md max-h-[85dvh] overflow-y-auto overscroll-contain bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-4">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-black leading-tight">{row.title}</h2>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">{[name, prettyDate(day)].filter(Boolean).join(' · ')}</p>
          </div>
          <CloseX onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  )
}

function MechOpener({ athleteId, id, name, onClose }: { athleteId: string; id: number; name?: string; onClose: () => void }) {
  const [who, setWho] = useState(name || '')
  useEffect(() => {
    if (name) return
    createClient().from('profiles').select('full_name').eq('id', athleteId).maybeSingle().then(({ data }) => setWho((data as { full_name: string } | null)?.full_name || ''))
  }, [athleteId, name])
  return <MechViewer athleteId={athleteId} athleteName={who} initialId={id} onClose={onClose} />
}

function StatSheet({ row, exerciseId, day, name, onClose }: { row: LogRow; exerciseId: number; day: string; name?: string; onClose: () => void }) {
  const [data, setData] = useState<{ sets: SetLog[]; tracking: string; unit: string | null } | null>(null)
  useEffect(() => {
    let off = false
    const sb = createClient()
    Promise.all([
      sb.from('set_logs').select('id, athlete_id, exercise_id, value, reps, weight, attempts, logged_at').eq('athlete_id', row.athlete).eq('exercise_id', exerciseId).order('logged_at', { ascending: false }).limit(200),
      sb.from('exercises').select('tracking, unit').eq('id', exerciseId).maybeSingle(),
    ]).then(([s, e]) => {
      if (off) return
      const ex = e.data as { tracking: string; unit: string | null } | null
      setData({ sets: (s.data as SetLog[]) || [], tracking: ex?.tracking || 'reps', unit: ex?.unit ?? null })
    })
    return () => {
      off = true
    }
  }, [row.athlete, exerciseId])
  const show = (n: number | null, reps?: number | null) => (n != null && data ? `${round1(n)}${markUnit(data.tracking, data.unit)}` : reps ? `${reps} reps` : 'Done')
  const today = (data?.sets || []).filter((x) => dayOf(x.logged_at) === day).reverse()
  const days = [...new Set((data?.sets || []).map((x) => dayOf(x.logged_at)))]
  return (
    <Sheet row={row} day={day} name={name} onClose={onClose}>
        {!data ? (
          <div className="h-24 rounded-2xl bg-slate-50 animate-pulse" />
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {today.map((x, i) => (
                <li key={x.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-semibold text-slate-600">{today.length > 1 ? `Set ${i + 1}` : 'Logged'}</span>
                  <span className="font-black tabular-nums">
                    {show(setMark(data.tracking, x), x.reps)}
                    {data.tracking === 'weight' && x.reps ? ` × ${x.reps}` : ''}
                  </span>
                </li>
              ))}
            </ul>
            {days.length > 1 && (
              <div>
                <h3 className="text-sm font-black">Last {Math.min(8, days.length)} Days Logged</h3>
                <ul className="divide-y divide-slate-100">
                  {days.slice(0, 8).map((d) => {
                    const g = data.sets.filter((x) => dayOf(x.logged_at) === d)
                    return (
                      <li key={d} className={`flex items-center justify-between py-2 text-sm ${d === day ? 'text-[#1746b8]' : ''}`}>
                        <span className="font-semibold">{prettyDate(d, { month: 'short', day: 'numeric' })}</span>
                        <span className="font-black tabular-nums">{show(bestMark(data.tracking, g), g.reduce((s, x) => s + (x.reps ?? 0), 0))}</span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </>
        )}
    </Sheet>
  )
}
