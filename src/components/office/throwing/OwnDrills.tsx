'use client'

import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Repeat2, Search, X } from 'lucide-react'
import { VideoThumb } from '@/components/library/VideoEmbed'
import { SheetFrame } from '@/components/office/roster/shared'
import { createClient } from '@/lib/supabase'
import type { OwnDrill, Series } from '@/lib/throwingBoard'
import type { BoardData, Person } from './ThrowingBoard'

type Lib = { id: number; name: string; video_url: string | null; default_reps: string | null; tags: string[] | null }
const same = (a: OwnDrill[], b: OwnDrill[]) => a.length === b.length && a.every((x, i) => x.exercise_id === b[i].exercise_id && (x.reps || '') === (b[i].reps || '') && (x.block || '') === (b[i].block || ''))

/** One player's own throwing drills. He stays in his group and still gets everyone's warm-up, first throws and arm care. */
export default function OwnDrills({ d, p, s, onSaved, onClose }: { d: BoardData; p: Person; s: Series; onSaved: () => void; onClose: () => void }) {
  const group = d.progs.get(s.progression_id)
  const own = d.own.get(p.id)
  const [rows, setRows] = useState<OwnDrill[]>(own?.items ?? group?.items ?? [])
  const [find, setFind] = useState<number | 'add' | null>(null)
  const [q, setQ] = useState('')
  const [lib, setLib] = useState<Lib[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    let off = false
    createClient().from('exercises').select('id, name, video_url, default_reps, tags').eq('is_active', true).order('name').then(({ data }) => !off && setLib((data as Lib[]) || []))
    return () => {
      off = true
    }
  }, [])
  const root = group?.name.split(' · ')[0] ?? ''
  const versions = [...d.progs.values()].filter((x) => x.id !== s.progression_id && (x.name === root || x.name.startsWith(`${root} · `)))
  const starts = [...(group ? [group] : []), ...versions]
  const first = own?.items ?? group?.items ?? []
  const backToGroup = !!own && !!group && same(rows, group.items)
  const changed = !same(rows, first)
  const move = (i: number, by: number) => {
    const n = [...rows]
    ;[n[i], n[i + by]] = [n[i + by], n[i]]
    // the superset letters stay with the spots, not the drills
    setRows(n.map((x, k) => ({ ...x, block: rows[k].block })))
  }
  const pick = (x: Lib) => {
    const drill = { exercise_id: x.id, name: x.name, reps: x.default_reps }
    setRows(find === 'add' ? [...rows, { ...drill, block: null }] : rows.map((r, i) => (i === find ? { ...drill, reps: x.default_reps || r.reps, block: r.block } : r)))
    setFind(null)
    setQ('')
  }
  const save = async () => {
    setBusy(true)
    setErr('')
    const items = backToGroup ? null : rows.map(({ exercise_id, block, reps }) => ({ exercise_id, block, reps }))
    const { error } = await createClient().rpc('save_own_series', { p_board: d.board.id, p_athlete: p.id, p_items: items })
    setBusy(false)
    if (error) return setErr(error.message)
    onSaved()
  }
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const throwing = (x: Lib) => !(x.tags || []).some((t) => /^(pitch grip|lift|strength)/i.test(t))
  const hits = words.length ? (lib || []).filter((x) => throwing(x) && words.every((w) => x.name.toLowerCase().includes(w) || (x.tags || []).some((t) => t.toLowerCase().includes(w)))).slice(0, 25) : []
  const search = (
    <div className="mt-2 rounded-2xl bg-slate-50 border border-slate-200 p-2">
      <label className="flex items-center gap-2 h-11 px-3 rounded-xl bg-white border border-slate-300">
        <Search aria-hidden className="w-4 h-4 text-slate-500" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Drills" aria-label="Search Drills" className="flex-1 min-w-0 bg-transparent text-base font-semibold outline-none" />
      </label>
      {words.length > 0 && !hits.length && <p className="p-3 text-[13px] font-semibold text-slate-600">{lib ? 'No drill by that name.' : 'Loading…'}</p>}
      <ul className="divide-y divide-slate-200">
        {hits.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => pick(x)} className="w-full min-h-14 py-1.5 px-1 flex items-center gap-3 text-left cursor-pointer">
              <VideoThumb url={x.video_url} className="w-16 h-10 shrink-0" />
              <span className="flex-1 min-w-0 text-[15px] font-extrabold leading-tight">{x.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
  const icon = 'w-11 h-11 shrink-0 flex items-center justify-center rounded-xl text-slate-700 cursor-pointer disabled:opacity-25'
  return (
    <SheetFrame title={`${p.full_name.split(' ')[0]}’s Drills`} subtitle={`Just him. The rest of ${root} doesn’t change.`} onClose={onClose}>
      {starts.length > 1 && (
        <div>
          <div className="text-[13px] font-extrabold text-slate-600 mb-2">Start From</div>
          <div className="flex flex-wrap gap-2">
            {starts.map((x) => {
              const on = same(rows, x.items)
              return (
                <button key={x.id} type="button" aria-pressed={on} onClick={() => (setRows(x.items), setFind(null))} className={`min-h-11 px-3.5 rounded-2xl border text-[13px] font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-300 text-slate-800'}`}>
                  {x.id === s.progression_id ? 'Group List' : x.name.split(' · ')[1] ?? x.name}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <section className="rounded-3xl bg-white border border-slate-200 px-3 py-1">
        <ul className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <li key={`${r.exercise_id}-${i}`} className="py-2">
              <div className="flex items-start gap-2">
                <span className="flex-1 min-w-0 text-base font-extrabold leading-tight pt-1">{r.name}</span>
                <label className="shrink-0 flex items-center gap-1.5 text-[13px] font-bold text-slate-600">
                  <input value={r.reps ?? ''} onChange={(e) => setRows(rows.map((x, k) => (k === i ? { ...x, reps: e.target.value.slice(0, 12) } : x)))} aria-label={`${r.name} reps`} className="w-14 h-11 rounded-xl border border-slate-300 text-center text-base font-extrabold text-slate-900" />
                  reps
                </label>
              </div>
              <div className="flex -ml-2.5">
                <button type="button" aria-label={`Move ${r.name} up`} disabled={!i} onClick={() => move(i, -1)} className={icon}><ArrowUp className="w-5 h-5" /></button>
                <button type="button" aria-label={`Move ${r.name} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} className={icon}><ArrowDown className="w-5 h-5" /></button>
                <button type="button" aria-expanded={find === i} onClick={() => (setFind(find === i ? null : i), setQ(''))} className="min-h-11 px-3 flex items-center gap-1.5 text-sm font-extrabold text-[#1746b8] cursor-pointer"><Repeat2 aria-hidden className="w-4 h-4" />Swap</button>
                <button type="button" aria-label={`Remove ${r.name}`} disabled={rows.length === 1} onClick={() => (setRows(rows.filter((_, k) => k !== i)), setFind(null))} className={`${icon} ml-auto`}><X className="w-5 h-5" /></button>
              </div>
              {find === i && search}
            </li>
          ))}
        </ul>
      </section>
      {find === 'add' ? search : rows.length < 20 && (
        <button type="button" onClick={() => (setFind('add'), setQ(''))} className="w-full min-h-12 rounded-2xl bg-white border border-slate-300 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"><Plus aria-hidden className="w-4 h-4" />Add a Drill</button>
      )}
      {err && <p role="alert" className="text-sm font-bold text-red-700">{err}</p>}
      <button type="button" disabled={busy || !changed} onClick={save} className="w-full min-h-12 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer disabled:opacity-40">
        {busy ? 'Saving…' : backToGroup ? 'Save Back to Group List' : `Save for ${p.full_name.split(' ')[0]} Only`}
      </button>
    </SheetFrame>
  )
}
