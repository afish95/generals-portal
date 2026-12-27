'use client'

import { useCallback, useEffect, useRef } from 'react'
import { Play, Ruler, Smartphone } from 'lucide-react'
import type { Shot } from '@/lib/movement'
import { TestArt } from './Figures'

export const btn = 'w-full min-h-[52px] rounded-2xl text-base font-black cursor-pointer'
export const toTop = (el: HTMLElement) => el.closest('[role=dialog]')?.scrollTo({ top: 0 })

/** Beeps, so nobody has to look at the phone. `wake` has to run inside a tap. */
export function useBeep() {
  const audio = useRef<AudioContext | null>(null)
  useEffect(() => () => void audio.current?.close().catch(() => {}), [])
  const wake = useCallback(() => {
    try {
      audio.current ??= new AudioContext()
      audio.current.resume().catch(() => {})
    } catch {}
  }, [])
  const beep = useCallback((hz: number, ms = 140) => {
    const a = audio.current
    if (!a) return
    const o = a.createOscillator()
    const g = a.createGain()
    o.frequency.value = hz
    g.gain.value = 0.15
    o.connect(g).connect(a.destination)
    o.start()
    o.stop(a.currentTime + ms / 1000)
  }, [])
  return { wake, beep }
}
/** Keeps the screen on while `on` is true, so a two-minute hold doesn't end on a dark phone */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let off = false
    navigator.wakeLock.request('screen').then((l) => (off ? void l.release() : void (lock = l))).catch(() => {})
    return () => {
      off = true
      lock?.release().catch(() => {})
    }
  }, [on])
}

export function Tabs({ setup, onPick, off = false }: { setup: boolean; onPick: (setup: boolean) => void; off?: boolean }) {
  return (
    <div role="tablist" aria-label="Steps" className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white border border-slate-200">
      {([['1 · Set Up', true], ['2 · Move', false]] as const).map(([t, on]) => (
        <button key={t} type="button" role="tab" aria-selected={setup === on} disabled={off} onClick={(e) => (onPick(on), toTop(e.currentTarget))} className={`min-h-10 rounded-xl text-sm font-black cursor-pointer ${setup === on ? 'bg-[#1746b8] text-white' : 'text-slate-600'}`}>
          {t}
        </button>
      ))}
    </div>
  )
}
export function Where({ shot, tape }: { shot: Shot; tape: boolean }) {
  if (!shot.spot) return null
  return (
    <section className="rounded-3xl bg-[#fff6d6] border-2 border-[#ffd447] px-4 py-3 flex items-center gap-3">
      <span className="w-10 h-10 shrink-0 rounded-2xl bg-[#ffd447] text-[#0b1c4d] flex items-center justify-center">{tape ? <Ruler className="w-5 h-5" /> : <Smartphone className="w-5 h-5" />}</span>
      <span className="min-w-0">
        <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#7a5b00]">{tape ? 'Measure' : 'Phone Goes Here'}</span>
        <span className="block text-[15px] font-black leading-snug">{shot.spot}</span>
        {shot.face && <span className="block text-[13px] font-extrabold text-[#1746b8] leading-snug mt-0.5">{shot.face}</span>}
        {shot.hold && <span className="block text-xs font-bold text-slate-600">{shot.hold}</span>}
      </span>
    </section>
  )
}
/** Page one of every test: how he starts, part by part */
export function SetUp({ shot, where, onReady }: { shot: Shot; where?: React.ReactNode; onReady: () => void }) {
  return (
    <>
      <section className="rounded-3xl bg-[#0b1c4d] text-white text-center px-4 pt-3.5 pb-3">
        <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-[#ffd447]">{shot.label}</h2>
        <TestArt m={shot.m} side={shot.side} set />
      </section>
      <dl className="bg-white rounded-3xl border border-slate-200/90 px-4 divide-y divide-slate-100">
        {shot.set.map(([k, t]) => (
          <div key={k} className="flex gap-3 py-2.5">
            <dt className="w-[76px] shrink-0 text-[13px] font-extrabold text-[#1746b8] leading-snug pt-px">{k}</dt>
            <dd className="flex-1 text-[15px] font-extrabold leading-snug">{t}</dd>
          </div>
        ))}
      </dl>
      {where}
      <button type="button" onClick={(e) => (onReady(), toTop(e.currentTarget))} className={`${btn} bg-[#1746b8] text-white flex items-center justify-center gap-2`}>
        <Play className="w-4 h-4" /> I&apos;m Set
      </button>
    </>
  )
}
export function How({ shot, note }: { shot: Shot; note?: string }) {
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 text-[15px] font-extrabold leading-snug space-y-1.5">
      {shot.how.map((h, n) => (
        <p key={h} className="flex gap-2.5">
          <span className="w-6 h-6 shrink-0 rounded-lg bg-blue-50 text-[#1746b8] text-xs font-black flex items-center justify-center">{n + 1}</span>
          <span>{h}</span>
        </p>
      ))}
      {note && <p className="text-sm font-bold text-amber-700">{note}</p>}
    </section>
  )
}
