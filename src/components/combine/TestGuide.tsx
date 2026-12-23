'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Info } from 'lucide-react'
import { CloseX } from '@/components/ui'
import VideoEmbed from '@/components/library/VideoEmbed'
import { TEST, type TestKey } from '@/lib/combine'
import { GUIDES, WARMUP, roundTo5 } from '@/lib/combineGuide'

/** The (i) next to a test: demo video, 3-rep max warm-up, and short cues. */
export default function TestGuide({ test, best }: { test: TestKey; /** his best so far, to fill in the warm-up weights */ best?: number | null }) {
  const [open, setOpen] = useState(false)
  if (!GUIDES[test]) return null
  return (
    <>
      <button type="button" aria-label={`How to do ${TEST[test].name}`} onClick={() => setOpen(true)} className="gen-hit shrink-0 w-7 h-7 rounded-full text-[#1746b8] flex items-center justify-center cursor-pointer">
        <Info className="w-[18px] h-[18px]" strokeWidth={2.5} />
      </button>
      {open && createPortal(<Sheet test={test} best={best} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

function Sheet({ test, best, onClose }: { test: TestKey; best?: number | null; onClose: () => void }) {
  const t = TEST[test]
  const g = GUIDES[test]!
  const [est, setEst] = useState(best ? String(best) : '')
  const lb = Number(est) >= 5 && Number(est) <= 900 ? Number(est) : null
  return (
    <div className="gen-dim-in fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`How to do ${t.name}`} className="gen-wipe-up w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-white pt-5 pb-2 -mb-2 flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-black">{t.name}</h2>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">{t.how}</p>
          </div>
          <CloseX onClick={onClose} />
        </div>
        {g.video && <VideoEmbed url={g.video} title={`${t.name} Demo`} />}
        <Cues title="Set Up" items={g.setup} />
        <Cues title="Do It" items={g.go} />
        <Cues title="Avoid" items={g.avoid} bad />
        {t.lift && (
          <section className="rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-3.5 bg-slate-50">
              <h3 className="text-sm font-black">Warm Up for a 3-Rep Max</h3>
              <label className="mt-2 flex items-center gap-2">
                <span className="flex-1 text-xs font-bold text-slate-600">Your best guess at your 3-rep max{test === 'dbbench' || test === 'dbrow' ? ' (one dumbbell)' : ''}</span>
                <input value={est} onChange={(e) => setEst(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="lb" aria-label="Estimated 3-rep max in pounds" className="gen-field w-20 h-10 px-3 rounded-xl border border-slate-300 bg-white text-base font-black tabular-nums" />
              </label>
            </div>
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[11px] font-extrabold text-slate-500 border-t border-slate-200">
                  <th className="px-3.5 py-2">Set</th>
                  <th className="py-2 text-center">Reps</th>
                  <th className="px-3.5 py-2 text-right">Weight</th>
                </tr>
              </thead>
              <tbody className="font-bold">
                {WARMUP.map((w) => (
                  <tr key={w.set} className={`border-t border-slate-100 ${w.attempt ? 'bg-blue-50/60 text-[#113694] font-black' : ''}`}>
                    <td className="px-3.5 py-2">{w.set}</td>
                    <td className="py-2 text-center tabular-nums">{w.reps}</td>
                    <td className="px-3.5 py-2 text-right tabular-nums">{lb ? <>{roundTo5((lb * w.pct) / 100)} lb <span className="text-[11px] font-semibold text-slate-500">{w.pct}%</span></> : `${w.pct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-3.5 py-3 border-t border-slate-200 text-xs font-semibold text-slate-600">Rest 2-4 minutes between attempts. Stop if a rep gets ugly or anything hurts. Log your heaviest 3 clean reps.</p>
          </section>
        )}
      </div>
    </div>
  )
}

function Cues({ title, items, bad }: { title: string; items: string[]; bad?: boolean }) {
  return (
    <section>
      <h3 className="text-sm font-black">{title}</h3>
      <ul className="mt-1.5 space-y-1.5">
        {items.map((x) => (
          <li key={x} className="flex gap-2 text-sm font-semibold text-slate-700">
            <span aria-hidden="true" className={`w-4 shrink-0 text-center font-black ${bad ? 'text-red-500' : 'text-emerald-600'}`}>{bad ? '✕' : '✓'}</span>
            {x}
          </li>
        ))}
      </ul>
    </section>
  )
}
