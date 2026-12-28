'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import LoadRetry from '@/components/LoadRetry'
import { MovementScreen, MovementViewer } from '@/components/parts'
import { GUEST, GUEST_ID, isGuest, testFirst } from '@/lib/guest'
import { AREA, SCREEN_COLS, daysSince, draftPlan, isStability, readScreen, retestIn, topTwo, type Screen } from '@/lib/movement'
import { createClient } from '@/lib/supabase'
import { useCohorts } from '@/components/stats/training/useCohorts'

type Need = { id: string; name: string; line: string; tag: string; tone: string; rank: number }

/** Stats → Training → Movement Screen (coaches): who needs you, what limits the team, and screen anybody */
export default function CoachMovement({ initialPlayer = '' }: { initialPlayer?: string }) {
  const { players } = useCohorts()
  const [rows, setRows] = useState<Screen[] | null>(null)
  const [bad, setBad] = useState(false)
  const [pid, setPid] = useState(initialPlayer)
  const [open, setOpen] = useState<'new' | 'view' | null>(null)
  const [key, setKey] = useState(0)
  useEffect(() => {
    let off = false
    createClient()
      .from('movement_screens')
      .select(SCREEN_COLS)
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data, error }) => {
        if (off) return
        setBad(!!error)
        if (!error) setRows((data as unknown as Screen[]) || [])
      })
    return () => {
      off = true
    }
  }, [key])

  const { test, rest } = useMemo(() => testFirst(players), [players])
  const last = useMemo(() => {
    const m = new Map<string, Screen>()
    rows?.forEach((s) => !isStability(s) && !m.has(s.athlete_id) && m.set(s.athlete_id, s))
    return m
  }, [rows])
  const steady = useMemo(() => {
    const m = new Map<string, Screen>()
    rows?.forEach((s) => isStability(s) && !m.has(s.athlete_id) && m.set(s.athlete_id, s))
    return m
  }, [rows])
  const board = useMemo(() => {
    const need: Need[] = []
    const areas = new Map<string, number>()
    let n = 0
    let approve = 0
    let due = 0
    for (const p of [...rest, ...(test ? [test] : [])]) {
      const st = steady.get(p.id)
      const ache = !!st && st.results.hurt.length > 0 && daysSince(st.created_at) < 14
      const s = last.get(p.id)
      if (!s) {
        if (ache) need.push({ id: p.id, name: p.full_name, line: 'Stability', tag: 'Pain', tone: 'bg-red-100 text-red-700', rank: 0 })
        continue
      }
      const list = readScreen(s.results, s.throws)
      const top = topTwo(list)
      const real = p !== test
      const hurt = list.filter((l) => l.level === 'hurt')
      const what = [...new Set(top.map((l) => AREA[l.key]))].join(' · ')
      const wants = s.status === 'draft' && draftPlan(list).length > 0
      const late = retestIn(s.created_at) <= 0
      if (real) {
        n++
        if (wants) approve++
        if (late) due++
        new Set(list.filter((l) => !l.only && (l.level === 'limit' || l.level === 'watch')).map((l) => AREA[l.key])).forEach((a) => areas.set(a, (areas.get(a) || 0) + 1))
      }
      const row = (tag: string, line: string, tone: string, rank: number) => need.push({ id: p.id, name: p.full_name, line, tag, tone, rank })
      const sore = [...(daysSince(s.created_at) < 14 ? hurt.map((h) => h.name) : []), ...(ache ? ['Stability'] : [])]
      if (sore.length) row('Pain', sore.join(', '), 'bg-red-100 text-red-700', 0)
      else if (wants) row('Approve', what, 'bg-blue-100 text-[#1746b8]', 1)
      else if (late) row('Retest', `Last screen ${daysSince(s.created_at)} days ago`, 'bg-amber-100 text-amber-800', 2)
    }
    return { need: need.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name)), areas: [...areas].sort((a, b) => b[1] - a[1]).slice(0, 5), n, approve, due }
  }, [rest, test, last, steady])

  const player = isGuest(pid) ? GUEST : players.find((p) => p.id === pid)
  const card = 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs'
  const label = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-500'
  if (bad) return <LoadRetry onRetry={() => setKey((k) => k + 1)} />
  if (!rows) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  return (
    <div className="space-y-3 text-slate-900">
      <section className={card}>
        <label htmlFor="move-player" className={label}>Player</label>
        <select id="move-player" value={pid} onChange={(e) => setPid(e.target.value)} className="mt-1.5 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold bg-white">
          <option value="">Choose a player</option>
          <option value={GUEST_ID}>Guest (not saved)</option>
          {test && <option value={test.id}>Test Player (only you see this)</option>}
          {rest.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
            </option>
          ))}
        </select>
        <div className="flex gap-2 mt-3 lg:max-w-md">
          <button type="button" disabled={!player} onClick={() => setOpen('new')} className="flex-1 h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer disabled:opacity-40">
            Screen Him
          </button>
          <button type="button" disabled={!player || !(last.has(pid) || steady.has(pid))} onClick={() => setOpen('view')} className="flex-1 h-11 rounded-2xl bg-white border border-slate-300 text-slate-700 text-sm font-extrabold cursor-pointer disabled:opacity-40">
            Report
          </button>
        </div>
      </section>
      <div className="grid grid-cols-3 gap-2.5">
        {([[`${board.n}/${rest.length}`, 'Screened'], [board.approve, 'To Approve'], [board.due, 'Retest Due']] as const).map(([a, b]) => (
          <div key={b} className="bg-white rounded-3xl border border-slate-200/90 px-1 py-3 shadow-xs text-center">
            <div className="text-2xl font-black text-[#1746b8] tabular-nums">{a}</div>
            <div className="text-xs font-bold text-slate-500">{b}</div>
          </div>
        ))}
      </div>
      {board.need.length > 0 && (
        <section className={card}>
          <h2 className={label}>Needs You</h2>
          <ul className="divide-y divide-slate-100">
            {board.need.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => (setPid(x.id), setOpen('view'))} className="w-full flex items-center gap-2.5 py-2.5 text-left cursor-pointer">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-black truncate">{x.name}</span>
                    <span className="block text-xs font-bold text-slate-500">{x.line}</span>
                  </span>
                  <span className={`shrink-0 rounded-lg text-[11px] font-black px-2 py-1 ${x.tone}`}>{x.tag}</span>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {board.areas.length > 0 && (
        <section className={card}>
          <h2 className={label}>Team&apos;s Top Limitations</h2>
          {board.areas.map(([a, c]) => {
            const pct = Math.round((100 * c) / board.n)
            return (
              <div key={a} className="flex items-center gap-2.5 mt-2.5 text-[13px] font-extrabold">
                <span className="w-[122px] shrink-0">{a}</span>
                <span className="flex-1 h-2.5 rounded-full bg-blue-50 overflow-hidden">
                  <span className="block h-full rounded-full bg-[#1746b8]" style={{ width: `${pct}%` }} />
                </span>
                <span className="w-10 text-right font-black tabular-nums">{pct}%</span>
              </div>
            )
          })}
        </section>
      )}
      {open === 'new' && player && <MovementScreen athleteId={player.id} athleteName={player.full_name} onClose={() => setOpen(null)} onSaved={() => setKey((k) => k + 1)} />}
      {open === 'view' && player && <MovementViewer coach athleteId={player.id} athleteName={player.full_name} onClose={() => setOpen(null)} onChange={() => setKey((k) => k + 1)} />}
    </div>
  )
}
