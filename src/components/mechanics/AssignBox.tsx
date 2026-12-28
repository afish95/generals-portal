'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check } from 'lucide-react'
import MoveSheet from '@/components/office/throwing/MoveSheet'
import { loadBoard, savePlacement, type BoardData } from '@/components/office/throwing/ThrowingBoard'
import type { MechResult } from '@/lib/mechanics'
import { suggest, type Series } from '@/lib/throwingBoard'

/** Head coaches, on top of a pitcher's newest Mechanics Check: put him in the drill group it points to. Only for players on a started Throwing Board. */
export default function AssignBox({ athleteId, checkId }: { athleteId: string; checkId: number }) {
  const [d, setD] = useState<BoardData | null>(null)
  const [pick, setPick] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    let off = false
    loadBoard().then((x) => !off && setD(x), () => {})
    return () => {
      off = true
    }
  }, [athleteId])
  const p = d?.people.find((x) => x.id === athleteId)
  const c = d?.checks.get(athleteId)
  if (!d || d.board.status !== 'live' || !p || c?.id !== checkId) return null
  const at = d.placed.get(p.id)
  const tip = suggest({ metrics: c.metrics || {}, extras: c.extras || {} } as MechResult)
  const to = tip ? d.series.find((s) => s.area === tip.area) : undefined
  const now = d.series.find((s) => s.id === at?.series_id) ?? d.series.find((s) => !s.area)
  const name = (s?: Series) => (s && d.progs.get(s.progression_id)?.name) || 'Standard Series'
  const decided = at?.check_id === checkId
  const place = async (s: Series, why: string | null) => {
    setPick(false)
    setBusy(true)
    setErr('')
    const row = { board_id: d.board.id, athlete_id: p.id, series_id: s.id, why, check_id: checkId }
    const bad = await savePlacement(row, d)
    setBusy(false)
    if (bad) return setErr(bad)
    setD({ ...d, placed: new Map(d.placed).set(p.id, row) })
  }
  const ask = tip && to && !decided
  return (
    <div className="max-w-2xl mx-auto px-3 pt-3">
      <section aria-label="Assign Drills" className={ask ? 'rounded-3xl bg-[#0b1c4d] text-white p-4' : 'rounded-3xl bg-white border border-slate-200 p-4 flex items-center gap-3'}>
        <div className="flex-1 min-w-0">
          <div className={`text-xs font-extrabold ${ask ? 'text-[#ffd447]' : 'text-slate-600'}`}>{ask ? 'Assign Drills' : 'Drill Group'}</div>
          <div className={`font-black leading-tight mt-0.5 flex items-center gap-1.5 ${ask ? 'text-xl' : 'text-base'}`}>
            {!ask && decided && <Check aria-hidden className="w-4 h-4 text-emerald-700 shrink-0" strokeWidth={3.5} />}
            {name(ask ? to : now)}
          </div>
          {ask && <p className="text-sm font-semibold text-blue-100 mt-1 leading-snug">{[tip.why, tip.call].filter(Boolean).join('. ')}</p>}
          {!ask && at?.why && <p className="text-[13px] font-semibold text-slate-600 leading-snug">{at.why}</p>}
        </div>
        <div className={ask ? 'flex gap-2 mt-3' : ''}>
          {/* what the video can't settle, he picks himself */}
          {ask && !tip.call && <button type="button" disabled={busy} onClick={() => place(to, tip.why)} className="flex-[1.6] min-h-12 rounded-2xl bg-[#ffd447] text-[#0b1c4d] text-[15px] font-black cursor-pointer disabled:opacity-60">Approve</button>}
          <button type="button" disabled={busy} onClick={() => setPick(true)} className={ask ? `flex-1 min-h-12 rounded-2xl text-[15px] font-black cursor-pointer disabled:opacity-60 ${tip.call ? 'bg-[#ffd447] text-[#0b1c4d]' : 'bg-white/15'}` : 'min-h-11 px-4 rounded-2xl bg-slate-100 text-sm font-extrabold text-slate-800 cursor-pointer disabled:opacity-60'}>{ask && tip.call ? 'Pick His Group' : 'Change'}</button>
        </div>
      </section>
      {err && <p role="alert" className="mt-2 text-sm font-bold text-red-700">{err}</p>}
      {pick && createPortal(<div className="relative z-[80] text-slate-900"><MoveSheet d={d} p={p} tip={decided ? null : tip} onPick={place} onClose={() => setPick(false)} /></div>, document.body)}
    </div>
  )
}
