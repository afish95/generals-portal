'use client'

import { useState } from 'react'
import { SQUAT, type Measure, type Results, type SquatKey } from '@/lib/movement'
import { SquatArt, ToeArt } from './LookArt'
import { btn } from './Steps'

/** One look, no numbers. Whatever comes up short gets measured at the end. */
export default function QuickLook({ m, how, was, onSave }: { m: Measure; how: string; was: Results; onSave: (v: 0 | 1, squat?: SquatKey[]) => void }) {
  const [off, setOff] = useState<SquatKey[]>(was.squat ?? [])
  const toe = m === 'toe'
  return (
    <>
      <section className="rounded-3xl bg-[#0b1c4d] text-white text-center px-4 pt-3.5 pb-4">
        {toe ? <ToeArt /> : <SquatArt />}
        <p className="text-[17px] font-black leading-snug text-balance mt-1">{how}</p>
      </section>
      {toe ? (
        <>
          <button type="button" onClick={() => onSave(1)} className={`${btn} bg-[#1746b8] text-white`}>
            Touches His Toes
          </button>
          <button type="button" onClick={() => onSave(0)} className={`${btn} bg-white border border-slate-300 text-slate-800`}>
            Comes Up Short
          </button>
        </>
      ) : (
        <>
          <div className="space-y-2">
            {SQUAT.map(([k, t]) => {
              const on = off.includes(k)
              return (
                <button key={k} type="button" aria-pressed={on} onClick={() => setOff(on ? off.filter((x) => x !== k) : [...off, k])} className={`${btn} ${on ? 'bg-[#ffd447] text-[#0b1c4d]' : 'bg-white border border-slate-300 text-slate-800'}`}>
                  {t}
                </button>
              )
            })}
          </div>
          <button type="button" onClick={() => onSave(off.length ? 0 : 1, off)} className={`${btn} bg-[#1746b8] text-white`}>
            {off.length ? `Save ${off.length} to Check` : 'Save Looks Good'}
          </button>
        </>
      )}
    </>
  )
}
