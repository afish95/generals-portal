'use client'

import { useState } from 'react'
import { INTENT_LABEL, INTENT_STYLE, type Intent } from '@/lib/programs'
import { createClient } from '@/lib/supabase'
import { armSet, blockNow, mondays, testsIn, type Board, type DayKind } from '@/lib/throwingBoard'
import { addDays, localDate, prettyDate } from '@/lib/training'
import { card, type BoardData } from './ThrowingBoard'

const RPE: Record<DayKind, string> = { off: '', low: 'RPE 0–5', med: 'RPE 5–7', high: 'RPE 8–10' }
const NEXT: Record<DayKind, DayKind> = { off: 'low', low: 'med', med: 'high', high: 'off' }
const FULL = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** The week, the block, Test Week, and starting or stopping the board */
export default function BoardSchedule({ d, onChanged }: { d: BoardData; onChanged: () => void }) {
  const [b, setB] = useState<Board>(d.board)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState<'start' | 'stop' | null>(null)
  const today = localDate()
  const live = b.status === 'live'
  const dates = mondays(d.busyUntil ? addDays(d.busyUntil, 1) : today)
  const [start, setStart] = useState(dates[0])
  const sb = createClient()
  const save = async (patch: Partial<Board>) => {
    const old = b
    setB({ ...b, ...patch })
    setErr('')
    const { data, error } = await sb.from('throwing_boards').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', b.id).select('id')
    if (error || !data?.length) {
      setB(old)
      return setErr(error?.message || 'Not saved. Player View is read-only.')
    }
    // days someone already did stay as they were
    if (live && patch.week) {
      const { error: e } = await sb.rpc('rebuild_throwing_board', { p_board: b.id })
      if (e) return setErr('Saved, but the Day Plans didn’t update. Tap the day again.')
    }
    onChanged()
  }
  const run = async (what: 'start' | 'stop') => {
    if (sure !== what) return setSure(what)
    setBusy(true)
    setErr('')
    const { error } = what === 'start' ? await sb.rpc('start_throwing_board', { p_board: b.id, p_start: start }) : await sb.rpc('stop_throwing_board', { p_board: b.id })
    setBusy(false)
    setSure(null)
    if (error) return setErr(error.message)
    setB({ ...b, status: what === 'start' ? 'live' : 'draft', start_date: what === 'start' ? start : b.start_date })
    onChanged()
  }
  const now = blockNow(b, today)
  const upcoming = live && b.start_date! > today
  // week 1 of this block, counted from the start, so A/B matches the Day Plans
  const first = now.week - now.n + 1
  const highs = b.week.filter((x) => x === 'high').length
  const throwing = b.week.filter((x) => x !== 'off').length
  const placed = d.people.filter((p) => d.placed.has(p.id)).length
  const chip = (on: boolean) => `min-h-11 rounded-xl border-2 text-sm font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-800'}`

  return (
    <div className="space-y-3 lg:space-y-0 lg:columns-2 lg:gap-3 lg:[&>*]:break-inside-avoid lg:[&>*]:mb-3">
      {err && <p role="alert" className="text-sm font-bold text-red-700">{err}</p>}
      {!live && (
        <section className="bg-white rounded-3xl border-2 border-[#1746b8] p-4 shadow-xs space-y-3">
          <div>
            <h2 className="text-lg font-black">Start the Board</h2>
            <p className="text-[13px] font-semibold text-slate-600 mt-0.5">{placed} of {d.people.length} placed. Everyone else gets the Standard Series.</p>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {dates.map((x) => (
              <button key={x} type="button" aria-pressed={x === start} onClick={() => (setStart(x), setSure(null))} className={chip(x === start)}>{prettyDate(x, { month: 'short', day: 'numeric' })}</button>
            ))}
          </div>
          <button type="button" disabled={busy} onClick={() => run('start')} className="w-full min-h-12 rounded-2xl bg-[#ffd447] text-[#0b1c4d] text-[15px] font-black cursor-pointer disabled:opacity-50">
            {sure === 'start' ? `Yes, Put It on ${d.people.length} Day Plans` : `Start ${prettyDate(start)}`}
          </button>
        </section>
      )}

      <section className={`${card} space-y-3`}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-black">Block Length</h2>
          <span className="text-[13px] font-extrabold text-slate-600">{upcoming ? `Starts ${prettyDate(b.start_date!)}` : live ? `Week ${now.n} of ${b.block_weeks}` : 'Not Started'}</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[2, 3, 4, 8].map((n) => (
            <button key={n} type="button" aria-pressed={b.block_weeks === n} onClick={() => n !== b.block_weeks && save({ block_weeks: n })} className={chip(b.block_weeks === n)}>{n} Wks</button>
          ))}
        </div>
        <ol className="grid grid-cols-4 gap-2">
          {Array.from({ length: b.block_weeks }, (_, i) => {
            const on = live && !upcoming && i + 1 === now.n
            return (
              <li key={i} className={`rounded-xl px-1 py-2 text-center min-h-[4.5rem] ${on ? 'bg-[#1746b8] text-white' : 'bg-slate-100'}`}>
                <span className="block text-[13px] font-black">Week {i + 1}</span>
                <span className="block text-xs font-bold mt-1">Arm Care {armSet((live ? first : 0) + i)}</span>
                {testsIn((live ? first : 0) + i, b.block_weeks) && <span className="block text-xs font-black mt-1">Test</span>}
              </li>
            )
          })}
        </ol>
        <p className="text-[13px] font-semibold text-slate-600">Repeats until you change it.</p>
      </section>

      <section className={card}>
        <h2 className="text-lg font-black">The Week</h2>
        <p className="text-[13px] font-semibold text-slate-600">Tap a day to change it for everyone.</p>
        <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
          {b.week.map((w, i) => (
            <li key={i}>
              <button type="button" aria-label={`${FULL[i + 1]}: ${w === 'off' ? 'Off' : INTENT_LABEL[w as Intent]}`} onClick={() => save({ week: b.week.map((x, j) => (j === i ? NEXT[x] : x)) })} className="w-full min-h-13 py-1.5 flex items-center gap-3 cursor-pointer">
                <span className="flex-1 text-left text-[15px] font-extrabold">{FULL[i + 1]}</span>
                <span className="text-[13px] font-bold text-slate-600">{RPE[w]}</span>
                <span className={`w-20 py-2 rounded-xl text-[13px] font-black text-center border ${w === 'off' ? 'bg-slate-100 text-slate-700 border-slate-200' : INTENT_STYLE[w as Intent].chip}`}>{w === 'off' ? 'Off' : INTENT_LABEL[w as Intent]}</span>
              </button>
            </li>
          ))}
        </ul>
        {highs > 1 && <p className="text-[13px] font-extrabold text-red-700 pt-2">{highs} High days. The limit is 1.</p>}
        {throwing > 6 && <p className="text-[13px] font-extrabold text-red-700 pt-2">Add at least 1 off day.</p>}
        {throwing < 5 && <p className="text-[13px] font-extrabold text-amber-800 pt-2">{throwing} throwing days. The goal is at least 5.</p>}
      </section>

      <section className={card}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-black">Test Week</h2>
          <button type="button" aria-pressed={b.reminders} onClick={() => save({ reminders: !b.reminders })} className={`min-h-11 px-4 rounded-full text-[13px] font-extrabold cursor-pointer ${b.reminders ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-700'}`}>Reminders {b.reminders ? 'On' : 'Off'}</button>
        </div>
        <ul className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
          {[['Movement Screen', 'On a Low day. About 10 minutes'], ['Mechanics Check', 'On the High day'], ['Phone Reminder', b.reminders ? 'Monday to everyone, Friday to anyone not done' : 'Off']].map(([a, c]) => (
            <li key={a} className="py-2.5">
              <span className="block text-[15px] font-extrabold">{a}</span>
              <span className="block text-[13px] font-semibold text-slate-600">{c}</span>
            </li>
          ))}
        </ul>
      </section>

      {live && (
        <button type="button" disabled={busy} onClick={() => run('stop')} className="w-full min-h-12 rounded-2xl bg-red-50 text-red-800 text-sm font-extrabold cursor-pointer disabled:opacity-50">
          {sure === 'stop' ? 'Yes, Take the Coming Days Off Day Plans' : 'Stop the Board'}
        </button>
      )}
    </div>
  )
}
