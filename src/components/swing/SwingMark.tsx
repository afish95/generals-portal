'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Undo2 } from 'lucide-react'
import { comX, ki, type Clip } from '@/lib/mechanics'
import { paintMoment } from '@/lib/pose'
import type { XY } from '@/lib/rubber'
import type { SwingEv, SwingRead } from '@/lib/swing'
import PicStage from './PicStage'

const BLAST = [
  { k: 'bat', name: 'Bat Speed', unit: 'mph', lo: 25, hi: 95 },
  { k: 'hand', name: 'Peak Hand Speed', unit: 'mph', lo: 8, hi: 32 },
  { k: 'attack', name: 'Attack Angle', unit: 'degrees, minus = down', lo: -40, hi: 45 },
  { k: 'rot', name: 'Rotational Acceleration', unit: 'g', lo: 0, hi: 45 },
  { k: 'ttc', name: 'Time to Contact', unit: 'seconds', lo: 0.08, hi: 0.35 },
] as const
type BlastKey = (typeof BLAST)[number]['k']
export const noBlast = (): Marks['blast'] => ({ bat: '', hand: '', attack: '', rot: '', ttc: '' })
/** The typed Blast numbers that make sense */
export function blastNumbers(b: Marks['blast']): SwingRead {
  const out: SwingRead = {}
  BLAST.forEach(({ k, lo, hi }) => {
    const v = Number(b[k])
    if (b[k].trim() && v >= lo && v <= hi) out[k] = v
  })
  return out
}

/** Everything marked on one swing */
export type Marks = {
  clip: Clip
  video: HTMLVideoElement
  ev: SwingEv
  /** first swing only: the same swing from behind */
  behind?: { clip: Clip; video: HTMLVideoElement; ct: number }
  /** typed in from the Blast app for this swing (optional) */
  blast: Record<BlastKey, string>
}
export type MarkKey = 'load' | 'fp' | 'ct' | 'back' | 'blast'
const INFO: Record<MarkKey, { tag: string; full: string; say: string }> = {
  load: { tag: 'LOAD', full: 'Load', say: 'His body is as far back as it goes. Usually just before his front knee is highest.' },
  fp: { tag: 'FP', full: 'Foot Plant', say: 'His front heel is down and the foot stops moving.' },
  ct: { tag: 'CON', full: 'Contact', say: 'The bat meets the ball. Between two frames? Pick the one just before.' },
  back: { tag: 'CON 2', full: 'Phone #2', say: 'Match the small picture: same contact, from behind.' },
  blast: { tag: 'BLAST', full: 'Optional', say: 'Had a Blast on the bat? Add the numbers for this swing. If not, skip it.' },
}
export const marksFor = (m: Marks): MarkKey[] => ['load', 'fp', 'ct', ...(m.behind ? (['back'] as const) : []), 'blast']

const BODY: [number, number, string][] = [
  [11, 12, '#fbbf24'], [23, 24, '#fbbf24'],
  [11, 13, '#38bdf8'], [13, 15, '#38bdf8'], [12, 14, '#38bdf8'], [14, 16, '#38bdf8'],
]
const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].map(ki)

export default function SwingMark({ m, step, bats, swing, header, onChange, onStep, onDone }: { m: Marks; step: MarkKey; bats: 'R' | 'L'; /** 1, 2 or 3 */ swing: number; header: ReactNode; onChange: (m: Marks) => void; onStep: (s: MarkKey) => void; onDone: () => void }) {
  const steps = marksFor(m)
  const at = steps.indexOf(step)
  const [seen, setSeen] = useState<Set<MarkKey>>(() => new Set())
  // undo and Fix Dots belong to the step they were used on
  const [past, setPast] = useState<{ step: MarkKey; list: Marks[] }>({ step, list: [] })
  const history = past.step === step ? past.list : []
  const setHistory = (list: Marks[]) => setPast({ step, list })
  const [editing, setEditing] = useState<MarkKey | null>(null)
  const edit = editing === step
  const setEdit = (on: boolean) => setEditing(on ? step : null)
  const go = (k: MarkKey) => {
    setSeen(new Set([...seen, step]))
    setEditing(null)
    onStep(k)
  }
  const keep = () => setHistory([...history.slice(-19), m])
  const undo = () => {
    const last = history[history.length - 1]
    if (!last) return
    setHistory(history.slice(0, -1))
    onChange(last)
  }
  const next = () => (at < steps.length - 1 ? go(steps[at + 1]) : onDone())

  const clip = step === 'back' ? m.behind!.clip : m.clip
  const video = step === 'back' ? m.behind!.video : m.video
  const F = clip.frames
  const moment = step !== 'blast'
  const idx = step === 'back' ? m.behind!.ct : step === 'blast' ? m.ev.ct : m.ev[step]
  const set = (n: number, save = true) => {
    const i = Math.max(0, Math.min(F.length - 1, n))
    if (i === idx) return
    if (save) keep()
    if (step === 'back') onChange({ ...m, behind: { ...m.behind!, ct: i } })
    else if (step !== 'blast') onChange({ ...m, ev: { ...m.ev, [step]: i } })
  }

  const W = clip.width
  const H = clip.height
  const typed = blastNumbers(m.blast)
  const some = Object.values(m.blast).some((v) => v.trim())
  const wrong = BLAST.some((q) => m.blast[q.k].trim() && typed[q.k] == null)
  const label = `${step === 'back' ? 'Contact' : INFO[step].full} · Phone #${step === 'back' ? 2 : 1}`

  return (
    <div className="min-h-full flex flex-col bg-[#0b1020] text-white">
      {header}
      <div className="mx-3.5 mb-2.5 flex gap-1.5" aria-label={`Swing ${swing} of 3`}>
        {[1, 2, 3].map((n) => (
          <span key={n} className={`flex-1 h-8 rounded-full text-[13px] font-black flex items-center justify-center ${n === swing ? 'bg-white text-[#0b1020]' : n < swing ? 'bg-emerald-500/20' : 'bg-white/10 text-slate-300'}`}>
            {n < swing ? '✓ ' : ''}Swing {n}
          </span>
        ))}
      </div>
      <div className="grid gap-1.5 px-3.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((k) => {
          const done = k !== step && (seen.has(k) || steps.indexOf(k) < at)
          return (
            <button key={k} type="button" onClick={() => go(k)} aria-current={k === step ? 'step' : undefined} className={`rounded-xl px-1 py-2 text-center cursor-pointer ${k === step ? 'bg-[#ffd447] text-[#1a1a1a]' : done ? 'bg-emerald-500/20 text-slate-100' : 'bg-white/10 text-slate-300'}`}>
              <span className="block text-[11px] font-black">{done ? '✓ ' : ''}{INFO[k].tag}</span>
              <span className="block text-[11px] font-bold leading-tight mt-0.5">{INFO[k].full}</span>
            </button>
          )
        })}
      </div>

      {moment ? (
        <PicStage
          key={step}
          clip={clip}
          video={video}
          i={idx}
          base={{ x: 0, y: 0, w: W, h: H }}
          tall={H / W}
          dim
          label={label}
          dots={edit ? JOINTS.map((j) => ({ p: F[idx].p[j], color: '#22c55e' })) : []}
          onDot={(k, to) => moveJoint(JOINTS[k], to)}
          corner={
            <>
              {step === 'back' && <SmallShot clip={m.clip} video={m.video} i={m.ev.ct} />}
              <button type="button" onClick={() => (edit ? setEdit(false) : (keep(), setEdit(true)))} aria-pressed={edit} className={`absolute right-3 bottom-3 h-9 px-3.5 rounded-full text-xs font-black cursor-pointer ${edit ? 'bg-emerald-500 text-white' : 'bg-white text-[#0b1020]'}`}>
                {edit ? 'Save Dots' : 'Fix Dots'}
              </button>
            </>
          }
        >
          {(r) => {
            const P = (k: number) => F[idx].p[ki(k)]
            const lead = bats === 'R' ? [23, 25, 27, 31] : [24, 26, 28, 32]
            const rear = bats === 'R' ? [24, 26, 28, 32] : [23, 25, 27, 31]
            const legs = ([[lead, '#f97316'], [rear, '#cbd5e1']] as const).flatMap(([q, c]) => [[q[0], q[1], c], [q[1], q[2], c], [q[2], q[3], c]] as [number, number, string][])
            const far = step === 'load' ? farBack(m.clip, m.ev, bats) : null
            return (
              <>
                {far != null && <line x1={far} x2={far} y1={0} y2={H} stroke="#ffd447" strokeWidth={r * 0.14} strokeDasharray={`${r * 0.5} ${r * 0.4}`} />}
                {[...BODY, ...legs].map(([a, b, c], n) => (
                  <line key={n} x1={P(a).x} y1={P(a).y} x2={P(b).x} y2={P(b).y} stroke={c} strokeWidth={r * 0.26} strokeLinecap="round" />
                ))}
                {!edit && JOINTS.map((j) => <circle key={j} cx={F[idx].p[j].x} cy={F[idx].p[j].y} r={r * 0.3} fill="#fff" stroke="#0ea5e9" strokeWidth={r * 0.1} />)}
                {far != null && <circle cx={comX(F[idx])} cy={(P(23).y + P(11).y) / 2} r={r * 0.5} fill="#ffd447" stroke="#0b1020" strokeWidth={r * 0.12} />}
              </>
            )
          }}
        </PicStage>
      ) : (
        <div className="mx-3.5 mt-4 rounded-2xl bg-white/10 px-4 divide-y divide-white/15">
          {BLAST.map((q) => {
            const v = m.blast[q.k]
            const bad = v.trim() !== '' && typed[q.k] == null
            return (
              <label key={q.k} htmlFor={`sd-${q.k}`} className="flex items-center gap-3 py-3">
                <span className="flex-1">
                  <span className="block text-base font-extrabold">{q.name}</span>
                  <span className={`block text-xs font-bold ${bad ? 'text-amber-200' : 'text-slate-300'}`}>{bad ? 'That number looks off' : q.unit}</span>
                </span>
                {/* text, not decimal: the iPhone number pad has no minus sign */}
                <input id={`sd-${q.k}`} type="text" inputMode={q.k === 'attack' ? 'text' : 'decimal'} autoComplete="off" value={v} onChange={(e) => onChange({ ...m, blast: { ...m.blast, [q.k]: e.target.value.replace('−', '-').replace(/[^0-9.-]/g, '') } })} className="w-28 h-12 rounded-xl bg-white text-[#0b1020] text-xl font-black text-center tabular-nums" />
              </label>
            )
          })}
        </div>
      )}

      <p className="mx-5 mt-3 text-center text-[13px] font-bold text-slate-200 leading-snug min-h-[36px]">{INFO[step].say}</p>

      {moment && (
        <>
          <Ticker clip={clip} idx={idx} marks={step === 'back' ? [['CON', idx]] : [['LOAD', m.ev.load], ['FP', m.ev.fp], ['CON', m.ev.ct]]} on={step === 'load' ? 'LOAD' : step === 'fp' ? 'FP' : 'CON'} onStart={keep} onSet={(n) => set(n, false)} />
          <div className="flex items-center justify-center gap-3 mt-3">
            <Step label="Back one frame" onClick={() => set(idx - 1)}><ChevronLeft className="w-5 h-5" /></Step>
            <UndoBtn on={!!history.length} onClick={undo} />
            <Step label="Forward one frame" onClick={() => set(idx + 1)}><ChevronRight className="w-5 h-5" /></Step>
          </div>
        </>
      )}
      <div className="mt-auto p-3.5" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
        <button type="button" disabled={step === 'blast' && wrong} onClick={next} className="w-full h-12 rounded-2xl text-[15px] font-extrabold bg-[#1746b8] cursor-pointer disabled:opacity-40">
          {step !== 'blast' ? 'Looks Right ✓' : some ? 'See Report' : 'Skip, See Report'}
        </button>
      </div>
    </div>
  )

  /** Neighboring frames ease along with a moved dot, so a fix isn't a one-frame jump */
  function moveJoint(j: number, to: XY) {
    const frames = clip.frames.slice()
    const dx = to.x - frames[idx].p[j].x
    const dy = to.y - frames[idx].p[j].y
    if (!dx && !dy) return
    for (let d = -7; d <= 7; d++) {
      const f0 = frames[idx + d]
      if (!f0 || (d && f0.p[j].pinned)) continue
      const w = Math.exp(-(d * d) / 18)
      const p = f0.p.slice()
      p[j] = { ...p[j], x: p[j].x + dx * w, y: p[j].y + dy * w, ...(d === 0 && { pinned: true }) }
      frames[idx + d] = { ...f0, p }
    }
    const c = { ...clip, frames }
    onChange(step === 'back' ? { ...m, behind: { ...m.behind!, clip: c } } : { ...m, clip: c })
  }
}

/** Where his body is farthest back, from a second before foot plant */
function farBack(c: Clip, ev: SwingEv, bats: 'R' | 'L') {
  const F = c.frames
  const w = bats === 'R' ? 1 : -1
  let best = Infinity
  F.forEach((f, i) => {
    if (i <= ev.fp && f.t > F[ev.fp].t - 1.1) best = Math.min(best, comX(f) * w)
  })
  return best * w
}
const Step = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-label={label} onClick={onClick} className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
    {children}
  </button>
)
const UndoBtn = ({ on, onClick }: { on: boolean; onClick: () => void }) => (
  <button type="button" disabled={!on} onClick={onClick} className="h-12 px-3.5 rounded-xl bg-white/10 flex items-center gap-1.5 text-sm font-extrabold cursor-pointer disabled:opacity-35">
    <Undo2 className="w-[18px] h-[18px]" /> Undo
  </button>
)
/** Phone #1's contact, small, to match Phone #2 to */
function SmallShot({ clip, video, i }: { clip: Clip; video: HTMLVideoElement; i: number }) {
  const cv = useRef<HTMLCanvasElement | null>(null)
  const f = clip.frames[i]
  useEffect(() => {
    const c = cv.current
    if (!c || !f) return
    let off = false
    paintMoment(f, video, clip.way, c, () => off).catch(() => {})
    return () => {
      off = true
    }
  }, [f, video, clip.way])
  const k = Math.min(1, 480 / Math.max(clip.width, clip.height))
  return (
    <div className="absolute right-2 top-2 w-[38%] rounded-lg overflow-hidden border-2 border-[#ffd447] bg-black pointer-events-none">
      <canvas ref={cv} width={Math.round(clip.width * k)} height={Math.round(clip.height * k)} role="img" aria-label="Phone 1 at contact" className="block w-full h-auto" />
      <div className="px-1.5 py-0.5 text-[11px] font-black text-[#1a1a1a] bg-[#ffd447]">#1 Contact</div>
    </div>
  )
}

/** Drag across to scrub frame by frame (one undo step per drag) */
function Ticker({ clip, idx, marks, on, onStart, onSet }: { clip: Clip; idx: number; marks: [string, number][]; on: string; onStart: () => void; onSet: (i: number) => void }) {
  const bar = useRef<HTMLDivElement | null>(null)
  const busy = useRef(false)
  const n = clip.frames.length
  const to = (x: number) => {
    const b = bar.current?.getBoundingClientRect()
    if (b) onSet(Math.round(((x - b.left) / b.width) * (n - 1)))
  }
  const pos = (k: number) => `${(k / Math.max(1, n - 1)) * 100}%`
  return (
    <div className="mx-3.5 mt-1 rounded-2xl bg-white/10 px-3 pt-2 pb-2.5">
      <div className="flex justify-between text-[10px] font-extrabold text-slate-400 tabular-nums">
        <span>Frame {idx + 1} of {n}</span>
        <span>{(clip.frames[idx].t - clip.frames[0].t).toFixed(3)} s</span>
      </div>
      <div
        ref={bar}
        role="slider"
        aria-label="Scrub frames"
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={idx + 1}
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'ArrowLeft' ? onSet(idx - 1) : e.key === 'ArrowRight' ? onSet(idx + 1) : null)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId)
          onStart()
          busy.current = true
          to(e.clientX)
        }}
        onPointerMove={(e) => busy.current && to(e.clientX)}
        onPointerUp={() => (busy.current = false)}
        onPointerCancel={() => (busy.current = false)}
        className="relative h-12 mt-1 touch-none cursor-ew-resize"
      >
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-between items-center pointer-events-none">
          {Array.from({ length: 41 }, (_, k) => (
            <span key={k} className={`w-px bg-white/45 ${k % 5 === 0 ? 'h-6' : 'h-3'}`} />
          ))}
        </div>
        {marks.map(([t, k]) => (
          <span key={t} className={`absolute top-0 text-[9px] font-black pointer-events-none ${t === 'FP' ? '-translate-x-full pr-0.5' : t === 'CON' ? 'pl-0.5' : '-translate-x-1/2'} ${t === on ? 'text-[#ffd447]' : 'text-blue-200'}`} style={{ left: pos(k) }}>
            {t}
          </span>
        ))}
        <div className="absolute top-1/2 -translate-y-1/2 w-1.5 h-10 -ml-[3px] rounded-full bg-[#ffd447] shadow pointer-events-none" style={{ left: pos(idx) }} />
      </div>
    </div>
  )
}
