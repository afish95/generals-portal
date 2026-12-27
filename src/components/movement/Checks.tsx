'use client'

import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { Shot } from '@/lib/movement'
import { TestArt } from './Figures'
import { How, SetUp, Tabs, Where, btn, useAwake, useBeep } from './Steps'

type Props = { shot: Shot; fresh: boolean; onSave: (v: number) => void }
const Frame = ({ shot, children }: { shot: Shot; children?: React.ReactNode }) => (
  <section className="rounded-3xl bg-[#0b1c4d] text-white text-center px-4 pt-3.5 pb-4">
    <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-[#ffd447]">{shot.label}</h2>
    <TestArt m={shot.m} side={shot.side} />
    {children}
  </section>
)
const Big = ({ children }: { children: React.ReactNode }) => <div role="status" className="text-7xl font-black tabular-nums tracking-tight leading-none py-1">{children}</div>
const Stepper = ({ v, step = 1, onChange, unit }: { v: number; step?: number; unit: string; onChange: (v: number) => void }) => (
  <div className="flex items-center justify-center gap-4">
    <button type="button" aria-label="Less" onClick={() => onChange(Math.max(0, v - step))} className="w-14 h-14 shrink-0 rounded-2xl bg-white/15 flex items-center justify-center cursor-pointer">
      <Minus className="w-7 h-7" />
    </button>
    <div className="min-w-[110px]">
      <div role="status" className="text-6xl font-black tabular-nums tracking-tight leading-none">{v}</div>
      <div className="text-sm font-extrabold text-blue-100 mt-1">{unit}</div>
    </div>
    <button type="button" aria-label="More" onClick={() => onChange(v + step)} className="w-14 h-14 shrink-0 rounded-2xl bg-white/15 flex items-center justify-center cursor-pointer">
      <Plus className="w-7 h-7" />
    </button>
  </div>
)

/** Lean back: did it hurt? No number. */
export function PainCheck({ shot, fresh, onSave, onPain }: Props & { onPain: () => void }) {
  const [setup, setSetup] = useState(fresh)
  return (
    <>
      <Tabs setup={setup} onPick={setSetup} />
      {setup ? (
        <SetUp shot={shot} onReady={() => setSetup(false)} />
      ) : (
        <>
          <Frame shot={shot} />
          <How shot={shot} />
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={onPain} className={`${btn} bg-white border-2 border-red-300 text-red-700`}>
              It Hurt
            </button>
            <button type="button" onClick={() => onSave(0)} className={`${btn} bg-[#1746b8] text-white`}>
              No Pain
            </button>
          </div>
        </>
      )}
    </>
  )
}

const ROUNDS = 3
const WORK = 15
const REST = 45
/** Three rounds of 15 seconds with 45 seconds between, then the average */
export function Touches({ shot, fresh, onSave }: Props) {
  const [setup, setSetup] = useState(fresh)
  const [stage, setStage] = useState<'ready' | 'count' | 'go' | 'enter' | 'rest' | 'done'>('ready')
  const [got, setGot] = useState<number[]>([])
  const [n, setN] = useState(24) // the middle of the college range
  const [left, setLeft] = useState(0)
  const end = useRef(0)
  const { wake, beep } = useBeep()
  const running = stage === 'count' || stage === 'go' || stage === 'rest'
  useAwake(running)
  useEffect(() => {
    if (!running) return
    let was = -1
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((end.current - Date.now()) / 1000))
      if (s === was) return
      was = s
      setLeft(s)
      if (stage === 'count' && s > 0) beep(520, 90)
      if (s > 0) return
      if (stage === 'count') {
        beep(880, 260)
        end.current = Date.now() + WORK * 1000
        setLeft(WORK)
        setStage('go')
      } else if (stage === 'go') {
        beep(1175, 500)
        navigator.vibrate?.(200)
        setStage('enter')
      } else {
        beep(880, 260)
        setStage('ready')
      }
    }, 80)
    return () => clearInterval(id)
  }, [stage, running, beep])
  const run = (to: 'count' | 'rest', sec: number) => {
    end.current = Date.now() + sec * 1000
    setLeft(sec)
    setStage(to)
  }
  const keep = () => {
    const all = [...got, n]
    setGot(all)
    if (all.length >= ROUNDS) setStage('done')
    else run('rest', REST)
  }
  const avg = got.length ? Math.round((got.reduce((a, b) => a + b, 0) / got.length) * 10) / 10 : 0
  const round = Math.min(ROUNDS, got.length + 1)
  return (
    <>
      <Tabs setup={setup} onPick={setSetup} off={running} />
      {setup ? (
        <SetUp shot={shot} where={<Where shot={shot} tape />} onReady={() => setSetup(false)} />
      ) : (
        <>
          <Frame shot={shot}>
            {stage === 'count' && <><Big>{left}</Big><div className="text-base font-extrabold text-blue-100 mt-1">Get set</div></>}
            {stage === 'go' && <><Big>{left}</Big><div className="text-base font-extrabold text-blue-100 mt-1">Count out loud</div></>}
            {stage === 'rest' && <><Big>{left}</Big><div className="text-base font-extrabold text-blue-100 mt-1">Rest</div></>}
            {stage === 'enter' && <Stepper v={n} onChange={setN} unit={`touches, round ${round}`} />}
            {stage === 'done' && <><Big>{avg}</Big><div className="text-base font-extrabold text-blue-100 mt-1">average touches</div></>}
            <div className="grid grid-cols-3 gap-1.5 mt-3">
              {Array.from({ length: ROUNDS }, (_, i) => (
                <div key={i} className={`rounded-xl py-1.5 leading-tight ${got[i] != null ? 'bg-white text-[#0b1c4d]' : i === got.length ? 'bg-white/20' : 'bg-white/10'}`}>
                  <div className="text-[11px] font-extrabold">Round {i + 1}</div>
                  <div className="text-base font-black tabular-nums">{got[i] ?? '–'}</div>
                </div>
              ))}
            </div>
          </Frame>
          <How shot={shot} />
          {stage === 'ready' && (
            <button type="button" onClick={() => (wake(), run('count', 4))} className={`${btn} bg-[#1746b8] text-white`}>
              Start Round {round}
            </button>
          )}
          {(stage === 'count' || stage === 'go') && (
            <button type="button" onClick={() => setStage('ready')} className={`${btn} bg-white border border-slate-300 text-slate-700`}>
              Stop and Redo
            </button>
          )}
          {stage === 'rest' && (
            <button type="button" onClick={() => setStage('ready')} className={`${btn} bg-white border border-slate-300 text-slate-700`}>
              Skip the Rest
            </button>
          )}
          {stage === 'enter' && (
            <button type="button" disabled={n === 0} onClick={keep} className={`${btn} bg-[#1746b8] text-white disabled:opacity-40`}>
              Save Round {round}
            </button>
          )}
          {stage === 'done' && (
            <button type="button" onClick={() => onSave(avg)} className={`${btn} bg-[#1746b8] text-white`}>
              Save {avg} Touches
            </button>
          )}
        </>
      )}
    </>
  )
}

/** Counts up until his hips drop */
export function HoldTimer({ shot, fresh, onSave }: Props) {
  const [setup, setSetup] = useState(fresh)
  const [stage, setStage] = useState<'ready' | 'go' | 'got'>('ready')
  const [sec, setSec] = useState(0)
  const from = useRef(0)
  const { wake, beep } = useBeep()
  useAwake(stage === 'go')
  useEffect(() => {
    if (stage !== 'go') return
    const id = setInterval(() => setSec(Math.floor((Date.now() - from.current) / 1000)), 100)
    return () => clearInterval(id)
  }, [stage])
  return (
    <>
      <Tabs setup={setup} onPick={setSetup} off={stage === 'go'} />
      {setup ? (
        <SetUp shot={shot} onReady={() => setSetup(false)} />
      ) : (
        <>
          <Frame shot={shot}>
            {stage === 'go' && <Big>{`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`}</Big>}
            {stage === 'got' && <Stepper v={sec} onChange={setSec} unit="seconds" />}
          </Frame>
          <How shot={shot} />
          {stage === 'got' ? (
            <>
              <button type="button" disabled={sec === 0} onClick={() => onSave(sec)} className={`${btn} bg-[#1746b8] text-white disabled:opacity-40`}>
                Save {sec} Seconds
              </button>
              <button type="button" onClick={() => (setSec(0), setStage('ready'))} className="w-full min-h-11 text-sm font-extrabold text-[#1746b8] cursor-pointer">
                Try Again
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (stage === 'go') {
                  setSec(Math.round((Date.now() - from.current) / 1000))
                  beep(1175, 320)
                  return setStage('got')
                }
                wake()
                beep(880, 220)
                from.current = Date.now()
                setSec(0)
                setStage('go')
              }}
              className={`${btn} ${stage === 'go' ? 'bg-red-600' : 'bg-[#1746b8]'} text-white`}
            >
              {stage === 'go' ? 'Hips Dropped · Stop' : 'Start Timer'}
            </button>
          )}
        </>
      )}
    </>
  )
}
