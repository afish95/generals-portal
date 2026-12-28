'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Minus, Pencil, Plus } from 'lucide-react'
import { VideoThumb } from '@/components/library/VideoEmbed'
import { useProfile } from '@/components/shell/AppShell'
import { CloseX } from '@/components/ui'
import { CARD_KEYS, LONGEST, MAX_STEPS, changes, load, saveCard, useDrillCards, type CardWords } from '@/lib/drillCards'
import type { DrillKey } from '@/lib/mechPlan'
import { usePageLock } from '@/lib/usePageLock'
import { libraryFor } from './MechReport'

/** Full coaches only, and never while looking at the app as a player */
export function useCanEditCards() {
  const { isCoach, profile, viewAs } = useProfile()
  return isCoach && !viewAs.active && profile?.coach_access === 'full'
}

function Page({ title, sub, z, onClose, children }: { title: string; sub?: string; z: string; onClose: () => void; children: React.ReactNode }) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  useBackClose(onClose)
  return createPortal(
    <div ref={page} role="dialog" aria-modal="true" aria-label={title} className={`gen-page fixed inset-0 ${z} bg-[#f2f2f7] text-slate-900 overflow-y-auto overscroll-contain`}>
      <div className="w-full max-w-lg mx-auto">
        <div className="sticky top-0 z-10 bg-[#f2f2f7] px-4 pb-3 flex items-center gap-3" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold tracking-tight leading-tight">{title}</h1>
            {sub && <div className="text-[13px] font-semibold text-slate-600">{sub}</div>}
          </div>
          <CloseX onClick={onClose} />
        </div>
        <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+32px)] space-y-3">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

const box = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold text-slate-900 leading-snug resize-none'
/** Grows with what's typed, so nothing hides inside the box */
function Words({ id, value, max, onChange, label }: { id: string; value: string; max: number; label?: string; onChange: (v: string) => void }) {
  const el = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const t = el.current
    if (!t) return
    t.style.height = 'auto'
    t.style.height = `${t.scrollHeight + 2}px`
  }, [value])
  return <textarea ref={el} id={id} aria-label={label} rows={1} maxLength={max} value={value} onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))} className={box} />
}
const head = 'block text-sm font-bold text-slate-900 mb-1.5'

/** Change the words on one drill card. Every player sees them. Always starts from what's saved right now. */
export function DrillCardEditor(p: { k: DrillKey; onClose: () => void }) {
  const [ready, setReady] = useState<boolean | null>(null)
  const get = () => load().then(setReady, () => setReady(false))
  useEffect(() => {
    get()
  }, [])
  if (ready) return <Editor {...p} />
  return (
    <Page title="Drill Card" z="z-[95]" onClose={p.onClose}>
      {ready === null ? (
        <p className="text-sm font-bold text-slate-600 py-8 text-center">Loading…</p>
      ) : (
        <button type="button" onClick={() => (setReady(null), get())} className="w-full min-h-14 rounded-2xl bg-white border border-slate-300 px-4 text-sm font-bold text-slate-700 cursor-pointer">
          No Connection. Tap to Try Again
        </button>
      )}
    </Page>
  )
}

function Editor({ k, onClose }: { k: DrillKey; onClose: () => void }) {
  const { card, edited } = useDrillCards()
  const c = card(k)
  const [w, setW] = useState<CardWords>(() => ({ goal: c.goal, dose: c.dose, how: c.how, cue: c.cues[0], miss: c.miss }))
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [err, setErr] = useState('')
  const now: CardWords = { goal: c.goal, dose: c.dose, how: c.how, cue: c.cues[0], miss: c.miss }
  const same = JSON.stringify(changes(k, w)) === JSON.stringify(changes(k, now))
  const put = (p: Partial<CardWords>) => setW({ ...w, ...p })
  const send = async (words: CardWords | null) => {
    setBusy(true)
    setErr('')
    const e = await saveCard(k, words)
    setBusy(false)
    if (e) return setErr(e)
    onClose()
  }
  const field = (f: 'cue' | 'goal' | 'dose' | 'miss', label: string) => (
    <section className="bg-white rounded-2xl p-4">
      <label htmlFor={`card-${f}`} className={head}>{label}</label>
      <Words id={`card-${f}`} value={w[f]} max={LONGEST[f]} onChange={(v) => put({ [f]: v })} />
    </section>
  )
  return (
    <Page title={c.name} sub="Every player sees your wording" z="z-[95]" onClose={onClose}>
      {field('cue', 'Cue')}
      <section className="bg-white rounded-2xl p-4">
        <div className={head}>How To Do It</div>
        <ol className="space-y-2">
          {w.how.map((h, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="w-5 shrink-0 text-sm font-bold text-slate-500 text-right">{i + 1}</span>
              <Words id={`card-how-${i}`} label={`Step ${i + 1}`} value={h} max={LONGEST.how} onChange={(v) => put({ how: w.how.map((x, n) => (n === i ? v : x)) })} />
              {w.how.length > 1 && (
                <button type="button" aria-label={`Remove step ${i + 1}`} onClick={() => put({ how: w.how.filter((_, n) => n !== i) })} className="w-11 h-11 shrink-0 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer">
                  <Minus className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
        </ol>
        {w.how.length < MAX_STEPS && (
          <button type="button" onClick={() => put({ how: [...w.how, ''] })} className="mt-2.5 w-full h-11 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> Add Step
          </button>
        )}
      </section>
      {field('miss', 'Watch Out For')}
      {field('goal', 'Goal')}
      {field('dose', 'Sets and Reps')}
      {err && <p role="alert" className="text-sm font-bold text-red-700 bg-red-50 rounded-2xl p-3">{err}</p>}
      <button type="button" disabled={busy || same} onClick={() => send(w)} className="w-full h-12 rounded-2xl bg-[#1746b8] text-white text-[15px] font-extrabold cursor-pointer disabled:opacity-40">
        Save Card
      </button>
      {edited(k) && (
        <button type="button" disabled={busy} onClick={() => (sure ? send(null) : setSure(true))} className={`w-full h-12 rounded-2xl text-[15px] font-extrabold cursor-pointer ${sure ? 'bg-red-600 text-white' : 'bg-white border border-slate-300 text-slate-700'}`}>
          {sure ? 'Tap Again to Erase Your Changes' : 'Go Back to the Original'}
        </button>
      )}
      <p className="text-center text-xs font-semibold text-slate-500 px-3">A blank box goes back to the original.</p>
    </Page>
  )
}

/** The small Edit button on a card in a player's drill plan */
export function EditCard({ k }: { k: DrillKey }) {
  const can = useCanEditCards()
  const [open, setOpen] = useState(false)
  if (!can) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full h-11 rounded-xl bg-slate-100 text-[#1746b8] text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer">
        <Pencil className="w-4 h-4" /> Edit Card
      </button>
      {open && <DrillCardEditor k={k} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Every Mechanics Check drill card in one list */
export default function DrillCards({ onClose }: { onClose: () => void }) {
  const { card, edited } = useDrillCards()
  const [k, setK] = useState<DrillKey | null>(null)
  const [lib, setLib] = useState<Awaited<ReturnType<typeof libraryFor>>>(new Map())
  useEffect(() => {
    let off = false
    libraryFor(CARD_KEYS).then((m) => !off && setLib(m)).catch(() => {})
    return () => {
      off = true
    }
  }, [])
  return (
    <Page title="Drill Cards" sub="Used in every Mechanics Check drill plan" z="z-[85]" onClose={onClose}>
      <ul className="bg-white rounded-2xl divide-y divide-slate-100 overflow-hidden">
        {CARD_KEYS.map((x) => {
          const c = card(x)
          return (
            <li key={x}>
              <button type="button" onClick={() => setK(x)} className="w-full flex items-center gap-3 p-3 text-left cursor-pointer">
                <VideoThumb url={lib.get(x)?.video_url} className="w-16 h-11 shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-base font-bold leading-tight">{c.name}</span>
                  <span className="block text-[13px] font-semibold text-slate-600 leading-snug">{c.cues[0]}</span>
                </span>
                {edited(x) && <span className="shrink-0 rounded-lg bg-blue-100 text-[#1746b8] text-[11px] font-black px-2 py-1">Edited</span>}
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </li>
          )
        })}
      </ul>
      {k && <DrillCardEditor k={k} onClose={() => setK(null)} />}
    </Page>
  )
}
