'use client'

import { useEffect, useState } from 'react'
import { DrillReveal } from '@/components/library/VideoEmbed'
import { useDrillInfo } from '@/components/movement/PlanBox'
import { SheetFrame } from '@/components/office/roster/shared'
import { DOW_SHORT, INTENT_LABEL, INTENT_STYLE, type Intent } from '@/lib/programs'
import { createClient } from '@/lib/supabase'
import type { SwapDrill } from '@/lib/swaps'
import { addDays, localDate } from '@/lib/training'
import OwnDrills from './OwnDrills'
import { card, type BoardData, type Person } from './ThrowingBoard'

/** Off until the database allows a player's own list (index throwing_series_area) */
const OWN_READY: boolean = false
const weekday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() || 7

/** What one player sees on each day of the week. Works before the board starts. */
export default function PlayerDay({ d, p, onChanged, onMove, onMech, onScreen, onClose }: { d: BoardData; p: Person; onChanged: () => void; onMove: () => void; onMech?: () => void; onScreen?: () => void; onClose: () => void }) {
  const today = localDate()
  const base = d.board.start_date && d.board.start_date > today ? d.board.start_date : today
  const monday = addDays(base, 1 - weekday(base))
  const [n, setN] = useState(() => (d.board.week[weekday(base) - 1] === 'off' ? Math.max(0, d.board.week.findIndex((x) => x !== 'off')) : weekday(base) - 1))
  const kind = d.board.week[n]
  const [edit, setEdit] = useState(false)
  const [got, setGot] = useState<{ key: string; rows: SwapDrill[] } | null>(null)
  const date = addDays(monday, n)
  const own = d.own.get(p.id)
  // a new list is a new day
  const key = `${kind}${date}${own?.items.map((x) => `${x.exercise_id}.${x.reps}`) ?? ''}`
  useEffect(() => {
    if (kind === 'off') return
    let off = false
    createClient().rpc('throwing_preview', { p_board: d.board.id, p_athlete: p.id, p_intent: kind, p_date: date }).then(({ data }) => !off && setGot({ key, rows: (data as SwapDrill[]) || [] }))
    return () => {
      off = true
    }
  }, [kind, date, key, d.board.id, p.id])
  const screen = d.screens.get(p.id)
  const plan = screen?.status === 'approved' ? screen.plan : []
  const info = useDrillInfo(plan)
  const at = d.placed.get(p.id)
  const s = d.series.find((x) => (at ? x.id === at.series_id : !x.area))
  const rows = got?.key === key ? got.rows : null
  const sections = [...new Set((rows || []).map((r) => r.section))]
  const line = (k: string, label: string, name: string, dose: string, video?: string | null, notes?: string | null) => (
    <li key={k} className="flex items-start gap-2 py-1.5">
      <span className="shrink-0 min-w-8 h-6 px-1 rounded-md bg-amber-100 text-amber-900 text-xs font-black flex items-center justify-center">{label}</span>
      <DrillReveal compact className="flex-1 min-w-0 pt-0.5" name={name} videoUrl={video} notes={notes} meta={dose} />
    </li>
  )
  return (
    <SheetFrame title={p.full_name} subtitle={[s && d.progs.get(s.progression_id)?.name, own && 'His Own Drills', at?.why].filter(Boolean).join(' · ')} onClose={onClose}>
      <div className="grid grid-cols-7 gap-1">
        {d.board.week.map((w, i) => (
          <button key={i} type="button" aria-pressed={i === n} onClick={() => setN(i)} className={`min-h-14 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer border-2 bg-white ${i === n ? 'border-[#1746b8]' : 'border-slate-200'}`}>
            <span className="text-xs font-extrabold">{DOW_SHORT[i + 1]}</span>
            <span className={`text-[11px] font-black rounded-md px-1.5 ${w === 'off' ? 'bg-slate-100 text-slate-600' : INTENT_STYLE[w as Intent].chip}`}>{w === 'off' ? 'Off' : INTENT_LABEL[w as Intent]}</span>
          </button>
        ))}
      </div>
      {kind === 'off' ? (
        <p className={`${card} text-center text-sm font-extrabold`}>Off Day</p>
      ) : !rows ? (
        <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
      ) : (
        <>
          <section className={card}>
            <h2 className="text-base font-black">Correctives</h2>
            {plan.length ? (
              <ul>{plan.map((x, i) => line(`c${x.id}`, String.fromCharCode(65 + i), x.name, x.dose, info.get(x.id)?.video_url, info.get(x.id)?.notes))}</ul>
            ) : (
              <p className="text-[13px] font-semibold text-slate-600 mt-1">{screen ? 'Movement Screen waiting for you to approve' : 'No Movement Screen yet'}</p>
            )}
          </section>
          {sections.map((x) => (
            <section key={x} className={card}>
              <div className="flex items-center gap-2">
                <h2 className="flex-1 text-base font-black">{x}</h2>
                {OWN_READY && x === 'Throwing' && <button type="button" onClick={() => setEdit(true)} className="min-h-11 px-4 rounded-xl bg-blue-50 text-[#113694] text-sm font-extrabold cursor-pointer">Change His Drills</button>}
              </div>
              <ul>{rows.filter((r) => r.section === x).map((r) => line(r.key, r.block || '', r.name, kind === 'low' && x === 'Throwing' && !r.block?.startsWith('A') ? `Optional · ${r.reps ?? ''}` : [r.sets, r.reps].filter(Boolean).join(' × '), r.video_url, r.notes))}</ul>
            </section>
          ))}
        </>
      )}
      <div className="grid gap-2">
        <button type="button" onClick={onMove} className="min-h-12 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer">Change Drill Group</button>
        {onMech && <button type="button" onClick={onMech} className="min-h-12 rounded-2xl bg-white border border-slate-300 text-sm font-extrabold cursor-pointer">Mechanics Check</button>}
        {onScreen && <button type="button" onClick={onScreen} className="min-h-12 rounded-2xl bg-white border border-slate-300 text-sm font-extrabold cursor-pointer">Movement Screen</button>}
      </div>
      {edit && s && <OwnDrills d={d} p={p} s={s} onClose={() => setEdit(false)} onSaved={() => (setEdit(false), onChanged())} />}
    </SheetFrame>
  )
}
