'use client'

import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Play } from 'lucide-react'
import { DrillReveal } from '@/components/library/VideoEmbed'
import type { CorrectivesState } from '@/components/movement/Correctives'
import { Grow } from '@/components/motion'
import { CloseX } from '@/components/ui'
import { useBackClose } from '@/lib/backNav'
import { INTENT_LABEL, type Intent } from '@/lib/programs'
import { prettyDate } from '@/lib/training'
import { usePageLock } from '@/lib/usePageLock'
import ProgressTrends from './ProgressTrends'

export type WorkItem = { id: number; section: string | null; label: string; name: string; video: string | null; notes: string | null; dose: string }
type Row = { key: string; label: string; name: string; dose: string; video?: string | null; notes?: string | null; optional?: boolean; done: boolean; set: (on: boolean) => void; /** plan_checks number, so a whole step saves in one go */ id?: number; start?: () => void }
type Step = { key: string; title: string; sub: string; rows: Row[] }

const RPE: Record<Intent, string> = { low: 'RPE 0–5', med: 'RPE 5–7', high: 'RPE 8–10' }
/** The program's sections as steps. Anything else keeps its own name. */
const TITLE: Record<string, string> = { 'Pre-Throw': 'Pre-Throw Arm Care', Throwing: 'Drill Work', 'Post-Throw': 'Post-Throw Arm Care' }

/** Today's throwing day, one step at a time: correctives, pre-throw, drills, throwing, post-throw, lift. Same checks as the Day Plan. */
export default function TodaysWork({
  athleteId, day, title, wait, onRetry, intent, plan, items, note, board, group, tools, correctives, lift, checks, complete, interactive, workoutId, onCheck, onIntent, onFinish, onClose,
}: {
  athleteId: string
  day: string
  title: string
  /** the effort he switched to is still loading, or didn't load */
  wait?: 'loading' | 'failed' | null
  onRetry?: () => void
  intent: Intent
  /** what the program has today */
  plan: Intent
  items: WorkItem[]
  note: string | null
  board: boolean
  group: { name: string; why: string | null } | null
  tools: { id: number; title: string; done: boolean; start?: () => void }[]
  correctives: CorrectivesState
  lift: { done: boolean; rest: boolean; line: string; toggle: () => void } | null
  checks: Set<string>
  complete: boolean
  interactive: boolean
  workoutId: number
  onCheck: (ids: number[], on: boolean) => void
  onIntent: (i: Intent) => void
  onFinish: () => void
  onClose: () => void
}) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  useBackClose(onClose)
  const saved = (id: number) => checks.has(`drill:${id}`)
  const row = (x: WorkItem, optional = false): Row => ({ key: `d${x.id}`, id: x.id, label: x.label, name: x.name, dose: x.dose, video: x.video, notes: x.notes, optional, done: saved(x.id), set: (on) => onCheck([x.id], on) })
  // throwing itself has no drill rows in the program, so its checks use numbers of their own
  const own = (n: number, name: string, dose: string, optional = false): Row => {
    const id = -(workoutId * 1000 + 900 + n)
    return { key: `t${n}`, id, label: '', name, dose, optional, done: saved(id), set: (on) => onCheck([id], on) }
  }

  const steps: Step[] = []
  const warm = items.filter((x) => x.section === 'Warm-Up')
  const plans = correctives.plan.map((p, i): Row => ({ key: `c${p.id}`, label: String.fromCharCode(65 + i), name: p.name, dose: p.dose, video: correctives.info.get(p.id)?.video_url, notes: correctives.info.get(p.id)?.notes, done: correctives.done.has(p.id), set: (on) => correctives.flip(p.id, on) }))
  if (plans.length || warm.length) steps.push({ key: 'cor', title: plans.length ? 'Correctives' : 'Warm-Up', sub: `${plans.length + warm.length} drills`, rows: [...plans, ...warm.map((x, i) => ({ ...row(x), label: String.fromCharCode(65 + plans.length + i) }))] })
  const sections = [...new Set(items.map((x) => x.section))].filter((s) => s !== 'Warm-Up')
  for (const s of sections) {
    const list = items.filter((x) => x.section === s)
    const work = s === 'Throwing'
    const optional = board && intent === 'low' && work
    const line = !work ? `${list.length} drills` : [group?.name, optional ? 'Optional after A' : board && intent === 'high' ? '2 rounds of each block' : `${list.length} drills`].filter(Boolean).join(' · ')
    steps.push({ key: s || 'other', title: TITLE[s || ''] ?? s ?? 'Drills', sub: line, rows: list.map((x) => row(x, optional && !x.label.startsWith('A'))) })
    if (work)
      steps.push({
        key: 'throw',
        title: 'Throwing / Bullpen',
        sub: note && !board ? note : intent === 'low' ? 'Long toss by feel' : 'Long toss, then mound work',
        rows: [
          own(0, 'Long Toss', 'By feel'),
          ...tools.map((t): Row => ({ key: `b${t.id}`, label: '', name: t.title, dose: t.done ? '' : 'Bullpen', optional: true, done: t.done, set: () => {}, start: t.done ? undefined : t.start })),
          ...(intent === 'low' ? [] : [own(1, 'Short Box', 'Optional', true), own(2, 'Flat Ground', 'Optional', true), own(3, 'Bullpen', 'Optional', true)]),
        ],
      })
  }
  if (lift) steps.push({ key: 'lift', title: 'Lift', sub: lift.rest ? 'Rest Day' : lift.line, rows: [{ key: 'lift', label: '', name: 'Today’s Lift', dose: '', done: lift.done || lift.rest, set: (on) => on !== (lift.done || lift.rest) && lift.toggle() }] })

  // Marked complete in the Day Plan = every throwing step is done
  const full = (s: Step) => (complete && s.key !== 'lift' && s.key !== 'cor') || s.rows.every((r) => r.done || r.optional)
  const first = steps.find((s) => !full(s))?.key ?? null
  const [open, setOpen] = useState<string | null>(first)
  const nextAfter = (key: string) => {
    const at = steps.findIndex((s) => s.key === key)
    return steps.find((s, i) => i > at && !full(s))?.key ?? null
  }
  /** Was that the last throwing step? Then the Day Plan's row checks itself. */
  const settle = (key: string) => {
    setOpen(nextAfter(key))
    if (key !== 'lift' && steps.every((s) => s.key === key || s.key === 'lift' || full(s))) onFinish()
  }
  const finish = (s: Step) => {
    if (!interactive) return
    if (full(s)) {
      if (complete && s.key !== 'lift' && s.key !== 'cor') return setOpen(s.key)
      onCheck(s.rows.filter((r) => r.id != null && r.done).map((r) => r.id!), false)
      s.rows.filter((r) => r.id == null && r.done && !r.start).forEach((r) => r.set(false))
      return setOpen(s.key)
    }
    onCheck(s.rows.filter((r) => r.id != null && !r.done && !r.optional).map((r) => r.id!), true)
    s.rows.filter((r) => r.id == null && !r.done && !r.optional).forEach((r) => r.set(true))
    settle(s.key)
  }
  const tap = (s: Step, r: Row) => {
    if (!interactive) return
    r.set(!r.done)
    if (!r.done && !r.optional && s.rows.every((x) => x === r || x.done || x.optional)) settle(s.key)
  }
  const n = steps.filter(full).length

  return createPortal(
    <div ref={page} role="dialog" aria-modal="true" aria-label={title} className="gen-wipe-up fixed inset-0 z-50 bg-[#f3f5f9] overflow-y-auto text-slate-900">
      <div className="sticky top-0 z-10 bg-[#1746b8] text-white" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="max-w-2xl mx-auto px-4 pt-3 pb-3 space-y-2.5">
          <div className="flex items-center gap-3">
            <h1 className="flex-1 min-w-0 truncate text-xl font-black">{prettyDate(day, { weekday: 'long' })}</h1>
            {!wait && <span className="text-sm font-extrabold">{n} of {steps.length}</span>}
            <CloseX tone="dark" onClick={onClose} />
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#113694]">
            {(['low', 'med', 'high'] as Intent[]).map((i) => (
              <button key={i} type="button" disabled={!interactive} aria-pressed={intent === i} onClick={() => i !== intent && onIntent(i)} className={`min-h-12 rounded-xl text-center cursor-pointer disabled:cursor-default ${intent === i ? 'bg-white text-[#113694]' : 'text-white'}`}>
                <span className="block text-sm font-black leading-tight">{INTENT_LABEL[i]}</span>
                <span className="block text-[11px] font-bold leading-tight mt-0.5">{RPE[i]}{plan === i && intent !== i ? ' · Plan' : ''}</span>
              </button>
            ))}
          </div>
          {interactive && intent !== 'low' && <p className="text-center text-[13px] font-bold">Not feeling good? Go easier.</p>}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-3 py-3 space-y-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 2rem)' }}>
        {wait === 'loading' && <div role="status" aria-label="Loading" className="h-64 rounded-3xl bg-slate-200 animate-pulse" />}
        {wait === 'failed' && (
          <button type="button" onClick={onRetry} className="w-full min-h-20 rounded-3xl bg-white border border-slate-200 px-4 text-[15px] font-black text-[#1746b8] cursor-pointer">
            Your {INTENT_LABEL[intent]} Day Didn’t Load. Try Again
          </button>
        )}
        {!wait && steps.map((s, i) => {
          const done = full(s)
          const on = open === s.key
          return (
            <section key={s.key} className={`bg-white rounded-3xl border ${on ? 'border-[#1746b8]' : 'border-slate-200'} shadow-xs`}>
              <div className="flex items-center pr-3">
                <button type="button" disabled={!interactive} onClick={() => finish(s)} aria-label={`${done ? 'Undo' : 'Finish'} ${s.title}`} aria-pressed={done} className="shrink-0 w-14 min-h-16 flex items-center justify-center cursor-pointer disabled:cursor-default">
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black ${done ? 'bg-emerald-600 text-white' : on ? 'bg-[#1746b8] text-white' : 'bg-slate-200 text-slate-700'}`}>{done ? <Check className="w-4.5 h-4.5" strokeWidth={3.5} /> : i + 1}</span>
                </button>
                <button type="button" onClick={() => setOpen(on ? null : s.key)} aria-expanded={on} className="flex-1 min-w-0 min-h-16 py-2.5 flex items-center gap-2 text-left cursor-pointer">
                  <span className="flex-1 min-w-0">
                    <span className="block text-base font-black leading-tight">{s.title}</span>
                    <span className="block text-[13px] font-bold text-slate-600 leading-snug mt-0.5">{s.sub}</span>
                  </span>
                  <ChevronDown className={`w-5 h-5 shrink-0 text-slate-500 transition ${on ? 'rotate-180' : ''}`} />
                </button>
              </div>
              {on && (
                <Grow>
                  <div className="px-3 pb-2">
                    {s.key === 'Throwing' && group?.why && <p className="pb-2 text-[13px] font-bold text-slate-700">{group.why}</p>}
                    <ul>
                      {s.rows.map((r, j) => {
                        const ticked = r.done || (done && !r.optional)
                        // a line above each new block, none inside a superset
                        const joined = j > 0 && /\d$/.test(r.label) && !/^[A-Z]1$/.test(r.label)
                        return (
                          <li key={r.key} className={`flex items-start gap-2.5 py-2.5 ${joined ? '' : 'border-t border-slate-200'}`}>
                            {r.start ? (
                              <button type="button" onClick={r.start} aria-label={`Start ${r.name}`} className="shrink-0 w-7 h-7 rounded-full bg-[#1746b8] text-white flex items-center justify-center cursor-pointer">
                                <Play className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button type="button" role="checkbox" aria-checked={ticked} aria-label={`${r.name} done`} disabled={!interactive} onClick={() => tap(s, r)} className={`gen-hit shrink-0 w-7 h-7 rounded-full border-2 flex items-center justify-center cursor-pointer disabled:cursor-default ${ticked ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-400 bg-white'}`}>
                                {ticked && <Check className="w-4 h-4" strokeWidth={3.5} />}
                              </button>
                            )}
                            {r.label && <span className="shrink-0 min-w-8 h-7 px-1 rounded-lg bg-amber-100 text-amber-900 text-xs font-black flex items-center justify-center">{r.label}</span>}
                            <DrillReveal compact className="flex-1 min-w-0 pt-1" name={r.name} videoUrl={r.video} notes={r.notes} meta={r.optional && r.label ? `Optional · ${r.dose}` : r.dose} />
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                </Grow>
              )}
            </section>
          )
        })}
        <ProgressTrends athleteId={athleteId} />
      </div>
    </div>,
    document.body
  )
}
