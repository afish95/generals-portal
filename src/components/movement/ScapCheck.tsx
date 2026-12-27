'use client'

import { useState } from 'react'
import type { Scap, Screen } from '@/lib/movement'
import { createClient } from '@/lib/supabase'
import { ArmRaiseArt, GoalPostArt } from './SpineArt'

const ROWS = [
  { k: 'goal', name: 'Field Goal', art: <GoalPostArt />, how: 'Arms up like goalposts, elbows at shoulder height. Relax, then pull both elbows back as far as they go.', look: 'Elbows get behind his shoulders, both sides even.' },
  { k: 'raise', name: 'Weighted Arm Raise', art: <ArmRaiseArt />, how: '5 slow reps in front, 5 out to the side. 3 lb each hand, or 5 lb if he weighs 150 or more.', look: 'Shoulder blades glide. No edge sticking out or jumping, mostly on the way down.' },
] as const

/** Coaches only, by eye. Never changes his limitations or his drills. */
export default function ScapCheck({ screen, onChange }: { /** null for a guest: nothing to save to */ screen: Screen | null; onChange?: () => void }) {
  const was = screen?.results.scap ?? {}
  const [scap, setScap] = useState<Scap>(was)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const changed = JSON.stringify(scap) !== JSON.stringify(was)
  const vals = Object.values(scap)
  const off = vals.filter((x) => x === false).length
  const save = async () => {
    if (!screen) return
    setBusy(true)
    setErr('')
    const { data, error } = await createClient().from('movement_screens').update({ results: { ...screen.results, scap } }).eq('id', screen.id).select('id')
    setBusy(false)
    if (error || !(data as unknown[] | null)?.length) return setErr(error?.message || 'Not saved. Player View is read-only.')
    onChange?.()
  }
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full flex items-center justify-between gap-2 text-left cursor-pointer">
        <span>
          <span className="block text-base font-black">Scap Check</span>
          <span className="block text-xs font-bold text-slate-500">Optional · only coaches see this</span>
        </span>
        <span className={`shrink-0 rounded-lg text-[11px] font-black px-2 py-1 ${!vals.length ? 'bg-blue-50 text-[#1746b8]' : off ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{!vals.length ? 'Start' : off ? 'Needs Work' : 'Looks Good'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-4">
          <p className="text-[13px] font-extrabold text-[#1746b8]">Stand behind him, shirt off or a tank top.</p>
          {ROWS.map((r) => (
            <div key={r.k}>
              <div className="rounded-2xl bg-[#0b1c4d] p-3 text-center">
                <h3 className="text-[13px] font-extrabold uppercase tracking-wide text-[#ffd447] mb-1">{r.name}</h3>
                {r.art}
              </div>
              <p className="text-sm font-extrabold leading-snug mt-2">{r.how}</p>
              <p className="text-[13px] font-bold text-slate-600 leading-snug mt-1">
                <span className="font-black text-emerald-700">Good:</span> {r.look}
              </p>
              {(['L', 'R'] as const).map((s) => {
                const k = `${r.k}_${s}` as keyof Scap
                return (
                  <div key={s} className="flex items-center gap-2 mt-2">
                    <span className="w-12 shrink-0 text-sm font-black">{s === 'L' ? 'Left' : 'Right'}</span>
                    {([[true, 'Good', 'bg-emerald-500 text-white'], [false, 'Needs Work', 'bg-amber-400 text-[#0b1c4d]']] as const).map(([v, t, on]) => (
                      <button key={t} type="button" aria-label={`${r.name}, ${s === 'L' ? 'left' : 'right'}: ${t}`} aria-pressed={scap[k] === v} onClick={() => setScap({ ...scap, [k]: v })} className={`flex-1 min-h-11 rounded-2xl text-sm font-black cursor-pointer ${scap[k] === v ? on : 'bg-slate-100 text-slate-700'}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                )
              })}
            </div>
          ))}
          {err && <p role="alert" className="text-sm font-bold text-red-700">{err}</p>}
          {screen && changed && (
            <button type="button" disabled={busy} onClick={save} className="w-full min-h-12 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer disabled:opacity-50">
              Save Scap Check
            </button>
          )}
        </div>
      )}
    </section>
  )
}
