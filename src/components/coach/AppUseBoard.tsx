'use client'

import { useEffect, useMemo, useState } from 'react'
import { Activity, Flame } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { localDate } from '@/lib/training'
import { className } from '@/lib/points'
import { PlayerName } from '@/components/player/PlayerCardHost'

type Row = { athlete_id: string; full_name: string; grad_year: number | null; streak: number; pct7: number | null; pct30: number | null; perfect30: number; last_active: string | null }
type Sort = 'pct7' | 'pct30' | 'streak'

const daysAgo = (d: string | null) => (d ? Math.round((new Date(`${localDate()}T12:00:00`).getTime() - new Date(`${d}T12:00:00`).getTime()) / 864e5) : null)
const tone = (p: number | null) => (p == null ? 'text-slate-400' : p >= 80 ? 'text-emerald-600' : p >= 50 ? 'text-amber-600' : 'text-red-600')
const bar = (p: number | null) => (p == null ? 'bg-slate-200' : p >= 80 ? 'bg-emerald-500' : p >= 50 ? 'bg-amber-400' : 'bg-red-500')

/** Coach Home: who's using the app consistently — current perfect-day streaks and day scores (% of daily points). */
export default function AppUseBoard() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [sort, setSort] = useState<Sort>('streak') // longest streak going first
  const [all, setAll] = useState(false)
  useEffect(() => {
    createClient()
      .rpc('app_use_cached')
      .then(({ data }) => setRows((data as Row[]) || []))
  }, [])
  const sorted = useMemo(
    () => [...(rows || [])].sort((a, b) => (sort === 'streak' ? b.streak - a.streak || (b.pct7 ?? -1) - (a.pct7 ?? -1) : (b[sort] ?? -1) - (a[sort] ?? -1)) || (b.pct7 ?? 0) - (a.pct7 ?? 0) || a.full_name.localeCompare(b.full_name)),
    [rows, sort]
  )
  const quiet = (rows || []).filter((r) => {
    const n = daysAgo(r.last_active)
    return n == null || n >= 3
  })
  const shown = all ? sorted : sorted.slice(0, 10)

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
      <div className="flex items-center gap-2">
        <Activity className="w-4 h-4 text-[#1746b8]" />
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 flex-1">App Use · Streaks & Day Scores</span>
      </div>
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100">
        {(['streak', 'pct7', 'pct30'] as const).map((s) => (
          <button key={s} type="button" onClick={() => setSort(s)} className={`min-h-9 rounded-lg text-xs font-extrabold cursor-pointer ${sort === s ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
            {s === 'pct7' ? 'Last 7 Days' : s === 'pct30' ? 'Last 30 Days' : 'Streak'}
          </button>
        ))}
      </div>
      {rows === null ? (
        <div className="h-32 rounded-2xl bg-slate-50 animate-pulse" />
      ) : rows.length === 0 ? (
        <p className="text-xs font-semibold text-slate-400">No players with a login yet</p>
      ) : (
        <>
          {quiet.length > 0 && (
            <div className="rounded-xl bg-red-50 border border-red-100 px-3 py-2">
              <div className="text-[11px] font-extrabold text-red-700">Not using the app (3+ days) · {quiet.length}</div>
              <div className="text-[11px] font-semibold text-red-600 leading-snug">{quiet.map((r) => r.full_name).join(', ')}</div>
            </div>
          )}
          <ol className="divide-y divide-slate-100">
            {shown.map((r, i) => {
              const v = sort === 'pct30' ? r.pct30 : r.pct7
              const ago = daysAgo(r.last_active)
              return (
                <li key={r.athlete_id} className="py-2 flex items-center gap-2.5">
                  <span className="w-5 text-right text-[11px] font-extrabold text-slate-400">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      <PlayerName id={r.athlete_id} name={r.full_name} />
                    </div>
                    <div className="text-[11px] font-semibold text-slate-400 truncate">
                      {[r.grad_year ? className(r.grad_year) : null, ago == null ? 'Never logged' : ago === 0 ? 'Active today' : ago === 1 ? 'Active yesterday' : `Last active ${ago} days ago`].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <span className={`flex items-center gap-0.5 text-xs font-extrabold ${r.streak > 0 ? 'text-orange-600' : 'text-slate-300'}`} title="Current perfect-day streak">
                    <Flame className="w-3.5 h-3.5" />
                    {r.streak}
                  </span>
                  <div className="w-16">
                    <div className={`text-right text-sm font-black ${tone(sort === 'streak' ? r.pct7 : v)}`}>{(sort === 'streak' ? r.pct7 : v) ?? '–'}%</div>
                    <div className="h-1 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full ${bar(sort === 'streak' ? r.pct7 : v)}`} style={{ width: `${(sort === 'streak' ? r.pct7 : v) ?? 0}%` }} />
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
          {sorted.length > 10 && (
            <button type="button" onClick={() => setAll((a) => !a)} className="w-full min-h-9 text-xs font-extrabold text-[#1746b8] cursor-pointer">
              {all ? 'Show Top 10' : `Show All ${sorted.length}`}
            </button>
          )}
          <p className="text-[10px] font-semibold text-slate-400">Day score = % of available daily points. Streak = perfect days in a row. Updates every 10 minutes.</p>
        </>
      )}
    </section>
  )
}
