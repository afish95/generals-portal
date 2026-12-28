'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import { Pause, Play } from 'lucide-react'

type Hand = 'L' | 'R'
const KEY = 'generals.gripHand'
let picked: Hand | null = null
const ears = new Set<() => void>()
const read = (): Hand => {
  if (picked) return picked
  let v: string | null = null
  try {
    v = localStorage.getItem(KEY)
  } catch {}
  return (picked = v === 'L' ? 'L' : 'R')
}
const pick = (h: Hand) => {
  picked = h
  try {
    localStorage.setItem(KEY, h)
  } catch {}
  ears.forEach((f) => f())
}
/** Righty or Lefty: one choice for every grip, kept on this phone */
const useHand = () => useSyncExternalStore((f) => (ears.add(f), () => void ears.delete(f)), read, () => 'R' as Hand)

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const SPEEDS = [1, 0.5, 0.25]

/**
 * A grip filmed on one hand, shown for either: it mirrors the picture when the player throws with the other one.
 * The phone's own buttons would come out backwards too, so this has its own play, scrub and speed.
 */
export default function GripVideo({ src, poster, filmed, title, onFail }: { src: string; poster?: string; filmed: Hand; title?: string; onFail?: () => void }) {
  const hand = useHand()
  const v = useRef<HTMLVideoElement>(null)
  const [on, setOn] = useState(false)
  const [at, setAt] = useState(0)
  const [len, setLen] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [shape, setShape] = useState(16 / 9)
  const flip = hand !== filmed
  const toggle = () => {
    const el = v.current
    if (!el) return
    if (el.paused) el.play().catch(() => {})
    else el.pause()
  }
  const go = (n: number) => {
    setSpeed(n)
    if (v.current) v.current.playbackRate = n
  }
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Throwing hand" className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
        {(['R', 'L'] as const).map((h) => (
          <button key={h} type="button" aria-pressed={hand === h} onClick={() => pick(h)} className={`min-h-10 rounded-lg text-sm font-extrabold cursor-pointer ${hand === h ? 'bg-[#1746b8] text-white' : 'text-slate-700'}`}>
            {h === 'R' ? 'Righty' : 'Lefty'}
          </button>
        ))}
      </div>
      <button type="button" onClick={toggle} aria-label={`${on ? 'Pause' : 'Play'} ${title || 'video'}`} className="relative block w-full max-h-[70svh] rounded-2xl overflow-hidden bg-black cursor-pointer" style={{ aspectRatio: shape }}>
        <video
          ref={v}
          src={src}
          poster={poster}
          playsInline
          loop
          preload="metadata"
          data-flip={flip || undefined}
          style={{ transform: flip ? 'scaleX(-1)' : undefined }}
          className="w-full h-full object-contain"
          onPlay={(e) => {
            e.currentTarget.playbackRate = speed
            setOn(true)
          }}
          onPause={() => setOn(false)}
          onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            const { duration, videoWidth: w, videoHeight: h } = e.currentTarget
            setLen(Number.isFinite(duration) ? duration : 0)
            // Upright phone clips get a taller frame, so the hand isn't tiny
            if (w && h) setShape(Math.min(16 / 9, Math.max(4 / 5, w / h)))
          }}
          onError={onFail}
        />
        {!on && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-14 h-14 rounded-full bg-black/65 text-white flex items-center justify-center">
              <Play className="w-7 h-7 fill-current" />
            </span>
          </span>
        )}
      </button>
      <div className="flex items-center gap-2">
        <button type="button" onClick={toggle} aria-label={on ? 'Pause' : 'Play'} className="w-11 h-11 shrink-0 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center cursor-pointer">
          {on ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
        </button>
        <input
          type="range"
          aria-label="Move through the video"
          aria-valuetext={clock(at)}
          min={0}
          max={len || 1}
          step={0.01}
          value={Math.min(at, len || 1)}
          disabled={!len}
          onChange={(e) => {
            const t = Number(e.target.value)
            setAt(t)
            if (v.current) v.current.currentTime = t
          }}
          className="flex-1 min-w-0 h-11 accent-[#1746b8]"
        />
        <button type="button" aria-label={`Speed, now ${speed}`} onClick={() => go(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} className="min-w-12 h-11 px-2 shrink-0 rounded-xl bg-slate-100 text-slate-800 text-sm font-extrabold cursor-pointer">
          {speed === 1 ? '1×' : speed === 0.5 ? '½×' : '¼×'}
        </button>
      </div>
    </div>
  )
}
