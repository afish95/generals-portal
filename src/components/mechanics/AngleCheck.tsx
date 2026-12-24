'use client'

import { useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'

export type AngleClip = { url: string; view: 'side' | 'front'; wide: boolean; seconds: number }
const ANGLES: ['side' | 'front', string][] = [['side', '#1 Chest Side'], ['front', '#2 Behind']]

/** After picking: watch each clip and confirm which phone it came from. Picking an angle for one clip swaps the other. */
export default function AngleCheck({ clips, onPick }: { clips: AngleClip[]; onPick: () => void }) {
  return (
    <div className="mb-3">
      <div className="text-[17px] font-semibold px-1">{clips.length === 2 ? 'Is Each Angle Right?' : 'Which Angle Is This?'}</div>
      <div className="text-[13px] text-[#8e8e93] px-1 pb-2">Tap the correct angle if one is wrong.</div>
      <div className="grid grid-cols-2 gap-2.5">
        {clips.map((c, i) => (
          <div key={c.url} className="bg-white rounded-xl p-2 min-w-0">
            <Preview url={c.url} label={`Video ${i + 1}`} />
            <div className="text-[13px] text-[#8e8e93] text-center py-1.5">
              {c.wide ? 'Sideways' : 'Upright'} · {c.seconds.toFixed(1)} s
            </div>
            <div role="radiogroup" aria-label={`Angle for video ${i + 1}`} className="space-y-1.5">
              {ANGLES.map(([v, name]) => (
                <button key={v} type="button" role="radio" aria-checked={c.view === v} onClick={() => c.view !== v && onPick()} className={`w-full h-10 rounded-[10px] text-[15px] font-semibold cursor-pointer ${c.view === v ? 'bg-[#1746b8] text-white' : 'bg-[#f2f2f7] text-black'}`}>
                  {name}
                </button>
              ))}
            </div>
            {c.wide !== (c.view === 'side') && <p className="text-[13px] font-medium text-amber-800 leading-snug mt-1.5 px-0.5">{c.wide ? '#2 is usually filmed upright. Double-check this one.' : '#1 is usually filmed sideways. Double-check this one.'}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Plays on a loop with no sound. Tap to pause or play (Low Power Mode on iPhone waits for a tap). */
function Preview({ url, label }: { url: string; label: string }) {
  const ref = useRef<HTMLVideoElement | null>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    v.muted = true
    v.src = `${url}#t=0.01`
    v.play().catch(() => {})
    // let go of the player: iPhones only allow a few at once, and the reader needs them
    return () => {
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
  }, [url])
  const toggle = () => {
    const v = ref.current
    if (!v) return
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }
  return (
    <button type="button" onClick={toggle} aria-label={`${on ? 'Pause' : 'Play'} ${label}`} style={{ width: 'min(100%, 45vh)' }} className="relative block mx-auto aspect-[3/4] rounded-lg overflow-hidden bg-black cursor-pointer">
      <video ref={ref} muted loop playsInline preload="auto" onPlay={() => setOn(true)} onPause={() => setOn(false)} className="absolute inset-0 w-full h-full object-contain" />
      {!on && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="w-11 h-11 rounded-full bg-black/60 text-white flex items-center justify-center">
            <Play className="w-5 h-5" fill="currentColor" />
          </span>
        </span>
      )}
    </button>
  )
}
