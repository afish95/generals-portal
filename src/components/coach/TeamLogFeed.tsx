'use client'

import { useEffect, useMemo, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { timeAgo } from '@/lib/training'
import { CUP_CLASSES } from '@/lib/points'
import { PlayerName } from '@/components/player/PlayerCardHost'
import LogOpener from '@/components/training/LogOpener'
import { loadLogs, type LogRow } from '@/lib/logFeed'

const STEP = 12

/** Coach Home: the team's latest logs (stats, drills, bullpens, Mechanics Checks, combine scores), newest first, with class filters. */
export default function TeamLogFeed() {
  const [rows, setRows] = useState<LogRow[] | null>(null)
  const [people, setPeople] = useState<Map<string, { name: string; grad: number | null }>>(new Map())
  const [cls, setCls] = useState<number | 'all'>('all')
  const [n, setN] = useState(STEP)
  const [open, setOpen] = useState<LogRow | null>(null)

  useEffect(() => {
    let cancelled = false
    const since = new Date(Date.now() - 21 * 864e5).toISOString()
    Promise.all([loadLogs({ since }), createClient().from('profiles').select('id, full_name, grad_year').eq('role', 'player')]).then(([r, p]) => {
      if (cancelled) return
      setPeople(new Map(((p.data as { id: string; full_name: string; grad_year: number | null }[]) || []).map((x) => [x.id, { name: x.full_name, grad: x.grad_year }])))
      setRows(r)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const shown = useMemo(() => (rows || []).filter((r) => people.has(r.athlete) && (cls === 'all' || people.get(r.athlete)?.grad === cls)), [rows, people, cls])

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-2.5">
      <div className="flex items-center gap-2">
        <ClipboardList className="w-4 h-4 text-[#1746b8]" />
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 flex-1">Recent Logs</span>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {(['all', ...CUP_CLASSES] as const).map((c) => (
          <button key={c} type="button" onClick={() => (setCls(c), setN(STEP))} className={`shrink-0 min-h-8 px-3 rounded-full border text-[11px] font-extrabold cursor-pointer ${cls === c ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
            {c === 'all' ? 'All' : `’${String(c).slice(2)}`}
          </button>
        ))}
      </div>
      {rows === null ? (
        <div className="h-24 rounded-2xl bg-slate-50 animate-pulse" />
      ) : shown.length === 0 ? (
        <p className="text-xs font-semibold text-slate-400">No logs in the last 3 weeks{cls !== 'all' ? ` for the Class of ${cls}` : ''}</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {shown.slice(0, n).map((r) => {
              const who = people.get(r.athlete)!
              return (
                <li key={r.key}>
                  <div
                    role={r.opens ? 'button' : undefined}
                    tabIndex={r.opens ? 0 : undefined}
                    onClick={r.opens ? () => setOpen(r) : undefined}
                    onKeyDown={r.opens ? (e) => e.key === 'Enter' && e.target === e.currentTarget && setOpen(r) : undefined}
                    className={`py-2 flex items-center gap-3 ${r.opens ? 'cursor-pointer' : ''}`}
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-50 text-[#1746b8] text-[11px] font-extrabold flex items-center justify-center shrink-0">
                      {who.name.split(' ').map((s) => s[0]).join('').slice(0, 2)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        <PlayerName id={r.athlete} name={who.name} /> <span className="font-semibold text-slate-500">· {r.title}</span>
                      </div>
                      <div className="text-xs font-semibold text-slate-500 truncate">
                        {r.line}
                        {r.pr && <span className="ml-1.5 text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-400 text-white align-middle">PR</span>}
                        {(r.opens?.kind === 'pen' || r.opens?.kind === 'mech') && <span className="ml-1.5 text-[#1746b8] font-extrabold">Report ›</span>}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-slate-400 shrink-0">{timeAgo(r.at)}</span>
                  </div>
                </li>
              )
            })}
          </ul>
          {shown.length > n && (
            <button type="button" onClick={() => setN((x) => x + STEP)} className="w-full min-h-9 text-xs font-extrabold text-[#1746b8] cursor-pointer">
              Show More
            </button>
          )}
        </>
      )}
      {open && <LogOpener row={open} name={people.get(open.athlete)?.name} onClose={() => setOpen(null)} />}
    </section>
  )
}
