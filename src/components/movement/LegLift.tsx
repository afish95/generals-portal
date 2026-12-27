'use client'

import { useEffect, useRef, useState } from 'react'
import { coreZone, show, type Shot } from '@/lib/movement'
import { askMotion, lean, peakTip, pose } from '@/lib/tilt'
import { TestArt } from './Figures'
import { How, SetUp, Tabs, Where, btn, useAwake, useBeep } from './Steps'

const LIFTS = 3
/** Seconds: stand still, lift and hold, set it down */
const STILL = 4
const UP = 3
const DOWN = 2
/** More than any of 347 pitchers came close to: the phone moved, not him */
const SLIPPED = 20

/** Phone on the back of his belt. Three lifts on beeps, hands off, and the most his hips tipped each time. */
export default function LegLift({ shot, fresh, onSave, onSkip }: { shot: Shot; fresh: boolean; onSave: (v: number) => void; onSkip: () => void }) {
  const [setup, setSetup] = useState(fresh)
  const [stage, setStage] = useState<'ready' | 'run' | 'done'>('ready')
  const [say, setSay] = useState<{ big: string; small: string }>({ big: '', small: '' })
  const [got, setGot] = useState<number[]>([])
  const [note, setNote] = useState('')
  const [deaf, setDeaf] = useState(false)
  const { wake, beep } = useBeep()
  const running = stage === 'run'
  useAwake(running)
  const now = useRef<number | null>(null)

  useEffect(() => {
    if (!running) return
    const on = (e: DeviceOrientationEvent) => {
      if (e.beta != null && e.gamma != null) now.current = lean(pose(e.alpha ?? 0, e.beta, e.gamma))
    }
    window.addEventListener('deviceorientation', on)
    let at = Date.now()
    let phase: 'still' | 'up' | 'down' = 'still'
    let still: { t: number; v: number }[] = []
    let moving: number[] = []
    let tick = -1
    const all: number[] = []
    const quit = (why: string) => {
      setNote(why)
      setGot([])
      setStage('ready')
    }
    const id = setInterval(() => {
      const t = Date.now()
      const s = (t - at) / 1000
      const v = now.current
      if (v != null) {
        if (phase === 'still') still = [...still.filter((x) => t - x.t < 800), { t, v }]
        else moving.push(v)
      }
      const len = phase === 'still' ? STILL : phase === 'up' ? UP : DOWN
      const left = Math.max(1, Math.ceil(len - s))
      const key = left + (phase === 'still' ? 0 : phase === 'up' ? 100 : 200)
      if (key !== tick) {
        tick = key
        setSay(phase === 'still' ? { big: String(left), small: 'Stand still, both feet down' } : phase === 'up' ? { big: 'Lift', small: `Hold it · ${left}` } : { big: 'Down', small: 'Slow and steady' })
        if (phase === 'still' && !all.length && left < STILL) beep(520, 90)
      }
      if (s < len) return
      at = t
      if (phase === 'still') {
        if (v == null) {
          setDeaf(true)
          return quit('No reading from this phone. Try another one, or skip this test.')
        }
        beep(880, 260)
        moving = []
        phase = 'up'
      } else if (phase === 'up') {
        beep(620, 260)
        phase = 'down'
      } else {
        const p = peakTip(still.map((x) => x.v), moving)
        if (p > SLIPPED) return quit('The phone slipped. Tighten the belt and go again.')
        all.push(Math.round(p * 10) / 10)
        setGot([...all])
        still = []
        phase = 'still'
        if (all.length < LIFTS) return
        beep(1175, 500)
        navigator.vibrate?.(200)
        setStage('done')
      }
    }, 40)
    return () => {
      clearInterval(id)
      window.removeEventListener('deviceorientation', on)
    }
  }, [running, beep])

  const start = async () => {
    setNote('')
    // the tap has to ask first: iPhones only listen inside it
    const ok = await askMotion()
    wake()
    if (!ok) {
      setDeaf(true)
      return setNote('No motion sensor here. Try another phone, or skip this test.')
    }
    now.current = null
    setGot([])
    setStage('run')
  }
  const avg = got.length ? Math.round((got.reduce((a, b) => a + b, 0) / got.length) * 10) / 10 : 0
  const zone = stage === 'done' ? coreZone(avg) : null
  const where = <Where shot={shot} tape={false} />
  return (
    <>
      <Tabs setup={setup} onPick={setSetup} off={running} />
      {setup ? (
        <SetUp shot={shot} where={where} onReady={() => setSetup(false)} />
      ) : (
        <>
          <section className="rounded-3xl bg-[#0b1c4d] text-white text-center px-4 pt-3.5 pb-4">
            <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-[#ffd447]">{shot.label}</h2>
            <TestArt m={shot.m} side={shot.side} />
            {stage !== 'ready' && (
              <>
                <div role="status" className="text-7xl font-black tabular-nums tracking-tight leading-none py-1">{running ? say.big : `${avg}°`}</div>
                <div className="text-base font-extrabold text-blue-100 mt-1">{running ? say.small : 'average hip tip'}</div>
              </>
            )}
            {stage !== 'ready' && (
              <div className="grid grid-cols-3 gap-1.5 mt-3">
                {Array.from({ length: LIFTS }, (_, i) => (
                  <div key={i} className={`rounded-xl py-1.5 leading-tight ${got[i] != null ? 'bg-white text-[#0b1c4d]' : i === got.length ? 'bg-white/20' : 'bg-white/10'}`}>
                    <div className="text-[11px] font-extrabold">Lift {i + 1}</div>
                    <div className="text-base font-black tabular-nums">{got[i] != null ? `${got[i]}°` : '–'}</div>
                  </div>
                ))}
              </div>
            )}
            {!running && <CoreZones at={zone} />}
          </section>
          {!running && where}
          <How shot={shot} note={note} />
          {stage === 'done' ? (
            <button type="button" onClick={() => onSave(avg)} className={`${btn} bg-[#1746b8] text-white`}>
              Save {show('core', avg)}
            </button>
          ) : (
            <button type="button" onClick={() => (running ? (setGot([]), setStage('ready')) : start())} className={`${btn} ${running ? 'bg-white border border-slate-300 text-slate-700' : 'bg-[#1746b8] text-white'}`}>
              {running ? 'Stop and Redo' : 'Start 3 Lifts'}
            </button>
          )}
          {(stage === 'done' || (deaf && !running)) && (
            <button type="button" onClick={() => (stage === 'done' ? (setGot([]), setStage('ready')) : onSkip())} className="w-full min-h-11 text-sm font-extrabold text-[#1746b8] cursor-pointer">
              {stage === 'done' ? 'Try Again' : 'Skip This Test'}
            </button>
          )}
        </>
      )}
    </>
  )
}
/** Lower is better */
export function CoreZones({ at }: { at: 0 | 1 | 2 | null }) {
  return (
    <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
      {([['Steady', 'Under 4°'], ['OK', '4–7.9°'], ['Needs Work', '8° or more']] as const).map(([k, t], i) => (
        <div key={k} aria-current={at === i || undefined} className={`rounded-xl px-1 py-1.5 leading-tight ${['bg-emerald-400', 'bg-amber-300', 'bg-red-300'][i]} text-[#0b1c4d] ${at === i ? 'ring-[3px] ring-[#ffd447]' : at != null ? 'opacity-40' : ''}`}>
          <div className="text-[12px] font-black">{k}</div>
          <div className="text-[11px] font-extrabold">{t}</div>
        </div>
      ))}
    </div>
  )
}
