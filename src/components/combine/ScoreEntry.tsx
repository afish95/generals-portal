'use client'

import { useState } from 'react'
import { Check, CloudOff, Lock, Video, X } from 'lucide-react'
import { TEST, fmtValue, parseEntry, type Best, type Raw, type TestKey } from '@/lib/combine'
import { GuideBody, TestTitle, WarmupInfo } from './TestGuide'

/** One score box. Saves on leaving the box or tapping return, which jumps to the next one. Used by players (one line per test) and coaches (one line per player). */
export default function ScoreEntry({ guide, bodyWeight, title, sub, test, row, best, last, locked, confirm, film, filmOnly, onSave }: { /** the score has to come from the film: no typing, but it can be cleared */ filmOnly?: boolean; /** opens the Jump Test for this box */ film?: () => void; /** the title is the test itself: tap it for the video and cues */ guide?: boolean; /** for the chin-up warm-up */ bodyWeight?: number | null; title: string; sub?: string | null; test: TestKey; /** the score on the chosen day */ row?: Raw; best?: Best; last?: number; /** a coach entered it, so the player can't change it */ locked?: boolean; /** coaches: confirm a score the player typed */ confirm?: () => Promise<string | null>; onSave: (v: number | null) => Promise<string | null> }) {
  const t = TEST[test]
  const shown = row?.value == null ? '' : test === 'height' ? `${Math.floor(row.value / 12)}-${+(row.value % 12).toFixed(1)}` : String(row.value)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [clearing, setClearing] = useState(false)
  const filmed = !!filmOnly && !locked
  const run = async (p: Promise<string | null>) => {
    setBusy(true)
    const e = await p
    setBusy(false)
    setMsg(e ? 'Not saved. Try again.' : null)
    if (!e) setText(null)
  }
  const commit = () => {
    if (text == null || text.trim() === shown) {
      setText(null)
      return setMsg(null)
    }
    if (!text.trim()) return void run(onSave(null))
    const r = parseEntry(test, text)
    if ('error' in r) return setMsg(r.error)
    run(onSave(r.value))
  }
  const older = best?.value != null && best.tested_on !== row?.tested_on ? `${t.cat === 'body' ? 'Last' : 'Best'} ${fmtValue(test, best.value)}` : last != null ? `Last Combine ${fmtValue(test, last)}` : null
  const saved = row?.value != null && text == null
  return (
    <>
    <div className="py-2 flex items-center gap-2">
      <div className="flex-1 min-w-0">
        {guide ? <div className="flex items-center gap-0.5"><TestTitle test={test} open={open} onToggle={() => setOpen((o) => !o)} /><WarmupInfo test={test} best={best?.value} bodyWeight={bodyWeight} /></div> : <div className="text-sm font-extrabold text-slate-900 truncate">{title}</div>}
        <div className={`text-[11px] font-semibold ${msg ? 'text-red-600' : 'text-slate-500'}`} role={msg ? 'alert' : undefined}>
          {clearing ? 'Tap X again to clear this jump' : msg ?? ([locked && 'Entered by a coach', confirm && 'Player entered', older].filter(Boolean).join(' · ') || sub || (filmed ? 'Film it. Arm swing, no step' : null) || (test === 'chinups' ? 'Added weight. 0 = body weight' : null))}
        </div>
      </div>
      {confirm ? (
        <button type="button" disabled={busy} onClick={() => run(confirm())} className="h-10 px-2.5 rounded-xl bg-blue-50 text-[#1746b8] text-[11px] font-extrabold cursor-pointer">Confirm</button>
      ) : null}
      {film && !locked && (
        <button type="button" onClick={film} aria-label={`Film a jump test${guide ? '' : ` for ${title}`}`} className="shrink-0 h-10 px-2.5 rounded-xl bg-blue-50 text-[#1746b8] text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"><Video className="w-4 h-4" />{guide && ' Film'}</button>
      )}
      <div className="relative w-24 shrink-0">
        <input
          data-entry
          aria-label={`${title} ${t.name}`}
          value={text ?? shown}
          readOnly={locked || filmed}
          onClick={filmed && !saved ? film : undefined}
          placeholder={test === 'height' ? '5-10' : test === 'chinups' ? '+ lb' : t.unit}
          inputMode={test === 'height' ? 'text' : 'decimal'}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            const boxes = [...document.querySelectorAll<HTMLInputElement>('input[data-entry]')]
            const next = boxes[boxes.indexOf(e.currentTarget) + 1]
            if (next) next.focus()
            else e.currentTarget.blur()
          }}
          className={`w-full h-10 pl-3 pr-7 rounded-xl border text-base font-black tabular-nums ${msg ? 'border-red-400 bg-red-50' : locked ? 'border-slate-200 bg-slate-100 text-slate-600' : saved ? 'border-emerald-300 bg-emerald-50' : 'border-slate-300 bg-white'}`}
        />
        {filmed && saved ? (
          <span className="absolute right-1.5 top-2"><button type="button" disabled={busy} aria-label="Clear this jump" onBlur={() => setClearing(false)} onClick={() => (clearing ? (setClearing(false), run(onSave(null))) : setClearing(true))} className={`gen-hit w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${clearing ? 'bg-red-600 text-white' : 'text-slate-500'}`}>
            <X className="w-4 h-4" />
          </button></span>
        ) : (
        <span className="absolute right-2 top-3 pointer-events-none">{msg?.startsWith('Not') ? <CloudOff className="w-4 h-4 text-red-500" /> : locked ? <Lock className="w-4 h-4 text-slate-400" /> : saved ? <Check className="w-4 h-4 text-emerald-600" /> : null}</span>
        )}
      </div>
    </div>
    {guide && open && <GuideBody test={test} />}
    </>
  )
}
