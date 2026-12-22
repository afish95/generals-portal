'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Dumbbell } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { buildReport, type Ranked } from '@/lib/combine'
import CombineReport, { span } from './CombineReport'

type Row = Ranked & { combine_id: number; name: string; starts_on: string; ends_on: string }

/** Other (players): his own combine reports, once a coach shares them. Shows nothing until then. */
export default function MyCombine({ athleteId, name }: { athleteId: string; name: string }) {
  const [rows, setRows] = useState<Row[]>([])
  const [open, setOpen] = useState<number | null>(null)
  useEffect(() => {
    let live = true
    createClient()
      .rpc('my_combines', { p_athlete: athleteId })
      .then(({ data }) => live && setRows(((data as Row[]) || []).map((r) => ({ ...r, value: r.value == null ? null : Number(r.value) }))))
    return () => {
      live = false
    }
  }, [athleteId])
  const list = useMemo(() => {
    const m = new Map<number, Row[]>()
    rows.forEach((r) => m.set(r.combine_id, [...(m.get(r.combine_id) || []), r]))
    return [...m.values()].sort((a, b) => b[0].starts_on.localeCompare(a[0].starts_on) || b[0].combine_id - a[0].combine_id)
  }, [rows])
  if (!list.length) return null
  const at = list.findIndex((l) => l[0].combine_id === open)
  const last = new Map<string, number>()
  if (at >= 0) for (const older of list.slice(at + 1)) for (const r of older) if (r.value != null && !last.has(r.test)) last.set(r.test, r.value)
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#1746b8] flex items-center justify-center shrink-0"><Dumbbell className="w-5 h-5" /></div>
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-slate-900">Generals Combine</div>
          <div className="text-xs font-medium text-slate-500">Your power, strength and speed next to the team.</div>
        </div>
      </div>
      <ul className="mt-2 divide-y divide-slate-100">
        {list.map((l) => (
          <li key={l[0].combine_id}>
            <button type="button" onClick={() => setOpen(l[0].combine_id)} className="w-full py-2.5 flex items-center gap-2 text-left cursor-pointer">
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-extrabold text-slate-900 truncate">{l[0].name}</span>
                <span className="block text-[11px] font-semibold text-slate-500">{span(l[0].starts_on, l[0].ends_on)}</span>
              </span>
              <span className="text-lg font-black text-[#1746b8] tabular-nums">{buildReport(l).score ?? '–'}</span>
              <ChevronRight className="w-4 h-4 text-slate-300" />
            </button>
          </li>
        ))}
      </ul>
      {at >= 0 && <CombineReport name={name} title={list[at][0].name} dates={span(list[at][0].starts_on, list[at][0].ends_on)} rows={list[at]} last={last} onClose={() => setOpen(null)} />}
    </section>
  )
}
