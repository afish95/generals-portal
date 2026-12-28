'use client'

import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import ProgressionSheet from '@/components/library/ProgressionSheet'
import type { Drill, Folder, Progression } from '@/lib/library'
import { createClient } from '@/lib/supabase'
import { blockNow, type Series } from '@/lib/throwingBoard'
import { localDate, prettyDate } from '@/lib/training'
import { DOT, card, type BoardData } from './ThrowingBoard'

/** Every list the board uses. Same lists as the library: tap one to drag, add and superset drills. */
export default function BoardLists({ d, onChanged }: { d: BoardData; onChanged: () => void }) {
  const [open, setOpen] = useState<{ prog: Progression; drills: Drill[]; folders: Folder[] } | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [err, setErr] = useState('')
  const live = d.board.status === 'live'
  const edit = async (id: number) => {
    setBusy(id)
    setErr('')
    const sb = createClient()
    const [p, dr, f] = await Promise.all([sb.from('progressions').select('*').eq('id', id).single(), sb.from('exercises').select('*').order('name'), sb.from('library_folders').select('*').order('sort_order')])
    setBusy(null)
    if (!p.data || !dr.data) return setErr('Couldn’t open that list. Try again.')
    setOpen({ prog: { ...(p.data as Progression), tags: (p.data as Progression).tags || [] }, drills: (dr.data as Drill[]).map((x) => ({ ...x, tags: x.tags || [] })), folders: (f.data as Folder[]) || [] })
  }
  /** Improve Block → Improve Block · Hips First …: other versions of the same series */
  const versions = (s: Series) => {
    const root = (d.progs.get(s.progression_id)?.name ?? '').split(' · ')[0]
    return [...d.progs.values()].filter((p) => p.name === root || p.name.startsWith(`${root} · `)).sort((a, b) => a.name.length - b.name.length)
  }
  const pick = async (s: Series, id: number) => {
    setErr('')
    const same = id === s.progression_id
    // before the board starts there's nothing to wait for
    const patch = !live ? { progression_id: id } : same ? { next_progression_id: null, next_from: null } : { next_progression_id: id, next_from: blockNow(d.board, localDate()).next }
    const sb = createClient()
    const { data, error } = await sb.from('throwing_series').update(patch).eq('id', s.id).select('id')
    if (error || !data?.length) return setErr(error?.message || 'Not saved. Player View is read-only.')
    if (live) await sb.rpc('rebuild_throwing_board', { p_board: d.board.id })
    onChanged()
  }
  const row = (id: number | undefined, label?: string) => {
    const p = id ? d.progs.get(id) : undefined
    if (!p) return null
    return (
      <button key={`${label}${id}`} type="button" disabled={busy != null} onClick={() => edit(p.id)} className="w-full min-h-13 py-2 flex items-center gap-2 text-left cursor-pointer">
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-extrabold leading-tight">{label ?? p.name}</span>
          {label && <span className="block text-[13px] font-semibold text-slate-600 truncate">{p.name}</span>}
        </span>
        <span className="text-[13px] font-bold text-slate-600">{busy === p.id ? 'Opening…' : `${p.drills.length} drills`}</span>
        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
      </button>
    )
  }
  const r = d.board.routines
  return (
    <div className="space-y-3 lg:space-y-0 lg:columns-2 min-[1400px]:columns-3 lg:gap-3 lg:[&>*]:break-inside-avoid lg:[&>*]:mb-3">
      {err && <p role="alert" className="text-sm font-bold text-red-700">{err}</p>}
      {d.series.map((s) => {
        const v = versions(s)
        const now = s.next_progression_id ?? s.progression_id
        return (
          <section key={s.id} className={card}>
            <div className="flex items-center gap-2.5">
              <span aria-hidden className={`w-3 h-3 rounded-full shrink-0 ${DOT[s.area ?? ''] ?? 'bg-slate-400'}`} />
              <div className="flex-1 min-w-0">{row(s.progression_id)}</div>
            </div>
            <p className="text-[13px] font-semibold text-slate-600 leading-snug">{d.progs.get(s.progression_id)?.drills.join(', ')}</p>
            {v.length > 1 && (
              <div className="mt-3 pt-3 border-t border-slate-100">
                <div className="text-[13px] font-extrabold text-slate-600 mb-2">{live ? `Next Block${s.next_from ? ` · ${prettyDate(s.next_from, { month: 'short', day: 'numeric' })}` : ''}` : 'Start With'}</div>
                <div className="flex flex-wrap gap-2">
                  {v.map((p) => (
                    <button key={p.id} type="button" aria-pressed={p.id === now} onClick={() => p.id !== now && pick(s, p.id)} className={`min-h-11 px-3.5 rounded-2xl border text-[13px] font-extrabold cursor-pointer ${p.id === now ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-300 text-slate-800'}`}>{p.name.split(' · ')[1] ?? 'Main Series'}</button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )
      })}
      <section className={card}>
        <h2 className="text-lg font-black">Everyone</h2>
        <div className="divide-y divide-slate-100">
          {row(r.warm, 'Warm-Up')}
          {row(r.daily, 'First Throws Every Day')}
          {(['A', 'B'] as const).map((x) => row(r.pre?.[x], `Pre-Throw ${x}`))}
          {([['low', 'Low Day'], ['med', 'Medium Day'], ['high', 'High Day']] as const).flatMap(([k, l]) => (['A', 'B'] as const).map((x) => row(r[k]?.[x], `Post-Throw ${x} · ${l}`)))}
        </div>
      </section>
      {open && <ProgressionSheet key={open.prog.id} progression={open.prog} drills={open.drills} folders={open.folders} startEditing onClose={() => setOpen(null)} onChanged={onChanged} />}
    </div>
  )
}
