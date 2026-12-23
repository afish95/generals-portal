'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Info, PlayCircle } from 'lucide-react'
import { CloseX } from '@/components/ui'
import VideoEmbed from '@/components/library/VideoEmbed'
import { TEST, type TestKey } from '@/lib/combine'
import { GUIDES, WARMUP, roundTo5 } from '@/lib/combineGuide'

/** A test's name that expands its video and cues in place, like a drill in a throwing workout. */
export function TestTitle({ test, open, onToggle, className = 'text-sm' }: { test: TestKey; open: boolean; onToggle: () => void; className?: string }) {
  const t = TEST[test]
  const g = GUIDES[test]
  if (!g) return <span className={`font-extrabold text-slate-900 ${className}`}>{t.name}</span>
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className={`gen-hit min-w-0 flex items-center gap-1.5 text-left font-extrabold text-slate-900 leading-tight cursor-pointer ${className}`}>
      <span className="min-w-0">{t.name}</span>
      {g.video ? <PlayCircle className="w-4 h-4 text-[#1746b8] shrink-0" aria-label="Has video" /> : <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />}
    </button>
  )
}

/** What opens under the name: the video plays right here (its own button goes full screen), then short cues. */
export function GuideBody({ test, how = true }: { test: TestKey; how?: boolean }) {
  const t = TEST[test]
  const g = GUIDES[test]
  if (!g) return null
  return (
    <div className="pt-1 pb-3 space-y-3">
      {g.video && <VideoEmbed url={g.video} title={t.name} />}
      <div className="rounded-2xl bg-blue-50 px-3.5 py-2.5">
        <div className="text-[11px] font-extrabold text-[#1746b8]">Think</div>
        {g.think.map((x) => <div key={x} className="text-[15px] font-black text-[#113694] leading-snug">{x}</div>)}
      </div>
      {how && <p className="text-xs font-semibold text-slate-600">{t.how}</p>}
      <Cues title="Set Up" items={g.setup} />
      <Cues title="Do It" items={g.go} />
      <Cues title="Avoid" items={g.avoid} bad />
    </div>
  )
}

function Cues({ title, items, bad }: { title: string; items: string[]; bad?: boolean }) {
  return (
    <section>
      <h4 className="text-[13px] font-black text-slate-900">{title}</h4>
      <ul className="mt-1 space-y-1">
        {items.map((x) => (
          <li key={x} className="flex gap-2 text-[13px] font-semibold text-slate-700">
            <span aria-hidden="true" className={`w-4 shrink-0 text-center font-black ${bad ? 'text-red-500' : 'text-emerald-600'}`}>{bad ? '✕' : '✓'}</span>
            {x}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The (i) on a 3RM lift: how to warm up safely to a 3-rep max. */
export function WarmupInfo({ test, best, bodyWeight }: { test: TestKey; /** his best so far, to fill in the weights */ best?: number | null; bodyWeight?: number | null }) {
  const [open, setOpen] = useState(false)
  if (!TEST[test].lift) return null
  return (
    <>
      <button type="button" aria-label={`Warm up for ${TEST[test].name}`} onClick={() => setOpen(true)} className="gen-hit shrink-0 w-7 h-7 rounded-full text-[#1746b8] flex items-center justify-center cursor-pointer">
        <Info className="w-[18px] h-[18px]" strokeWidth={2.5} />
      </button>
      {open && createPortal(<WarmupSheet test={test} best={best} bodyWeight={bodyWeight} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

function WarmupSheet({ test, best, bodyWeight, onClose }: { test: TestKey; best?: number | null; bodyWeight?: number | null; onClose: () => void }) {
  const chin = test === 'chinups'
  const [est, setEst] = useState(best != null && (best > 0 || chin) ? String(best) : '')
  const [bw, setBw] = useState(bodyWeight ? String(bodyWeight) : '')
  const body = Number(bw) >= 70 && Number(bw) <= 350 ? Number(bw) : null
  const lb = est !== '' && Number(est) >= (chin ? 0 : 5) && Number(est) <= 900 ? Number(est) : null
  /** Chin-ups: percents are of body weight plus added weight. Anything under body weight is done on the pulldown. */
  const weightFor = (pct: number): string | null => {
    if (lb == null || (chin && !body)) return null
    if (!chin) return `${roundTo5((lb * pct) / 100)} lb`
    const total = ((lb + body!) * pct) / 100
    if (total < body! - 2.5) return `Pulldown ${roundTo5(total)} lb`
    const add = roundTo5(total - body!)
    return add > 0 ? `+${add} lb` : 'Body weight'
  }
  return (
    <div className="gen-dim-in fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Warm up for ${TEST[test].name}`} className="gen-wipe-up w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-black leading-tight">How to Safely Warm Up</h2>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">{TEST[test].name}</p>
          </div>
          <CloseX onClick={onClose} />
        </div>
        <label className="flex items-center gap-2">
          <span className="flex-1 text-xs font-bold text-slate-600">Your best guess at your 3RM{test === 'dbbench' || test === 'dbrow' ? ' (one DB)' : chin ? ' (added weight)' : ''}</span>
          <input value={est} onChange={(e) => setEst(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="lb" aria-label="Estimated 3RM in pounds" className="gen-field w-20 h-10 px-3 rounded-xl border border-slate-300 bg-white text-base font-black tabular-nums" />
        </label>
        {chin && (
          <label className="flex items-center gap-2">
            <span className="flex-1 text-xs font-bold text-slate-600">Your body weight</span>
            <input value={bw} onChange={(e) => setBw(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="lb" aria-label="Body weight in pounds" className="gen-field w-20 h-10 px-3 rounded-xl border border-slate-300 bg-white text-base font-black tabular-nums" />
          </label>
        )}
        <div className="rounded-2xl border border-slate-200 overflow-hidden">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[11px] font-extrabold text-slate-500 bg-slate-50">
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
                  <td className="px-3.5 py-2 text-right tabular-nums">{weightFor(w.pct) ? <>{weightFor(w.pct)} <span className="text-[11px] font-semibold text-slate-500">{w.pct}%</span></> : `${w.pct}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs font-semibold text-slate-600">Rest 2-4 minutes between attempts. Stop if a rep gets ugly or anything hurts. {chin ? 'Log only the weight you add. Percents include your body weight. No pulldown? Use a band.' : 'Log your heaviest 3 clean reps.'}</p>
      </div>
    </div>
  )
}
