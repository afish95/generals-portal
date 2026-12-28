'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CloseX } from '@/components/ui'

const MAX_S = 10
/** With the timer on: this long to get set, then this long to jump */
const WAIT_S = 5
const TIMED_S = 6
const TYPES = ['video/mp4;codecs=avc1.4d002a', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm']

/** Ask for the fastest picture rate the phone will give a web app. Sharper sizes first, but speed matters more than sharpness. */
async function openCamera(): Promise<MediaStream> {
  let last: MediaStream | null = null
  for (const [width, height] of [[1280, 720], [960, 540], [640, 480]]) {
    last?.getTracks().forEach((t) => t.stop())
    last = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 60 } } })
    const track = last.getVideoTracks()[0]
    const top = track.getCapabilities?.().frameRate?.max ?? 0
    if (top > 60) await track.applyConstraints({ width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: top } }).catch(() => {})
    if ((track.getSettings().frameRate ?? 0) >= 50) return last
  }
  // nothing gave 50 or more: go back to the sharp one
  last?.getTracks().forEach((t) => t.stop())
  return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } } })
}

/** Films one jump inside the app. The video goes straight to the reader and is never saved to the phone. */
export default function JumpCamera({ title, onVideo, onClose }: { title: string; onVideo: (f: File) => void; onClose: () => void }) {
  const view = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const sent = useRef(onVideo)
  useEffect(() => {
    sent.current = onVideo
  }, [onVideo])
  const [state, setState] = useState<'opening' | 'ready' | 'wait' | 'rec' | 'denied' | 'none'>('opening')
  const [timer, setTimer] = useState(false)
  const [count, setCount] = useState(0)

  useEffect(() => {
    let off = false
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      Promise.resolve().then(() => !off && setState('none'))
      return () => {
        off = true
      }
    }
    openCamera().then(
      (s) => {
        if (off) return s.getTracks().forEach((t) => t.stop())
        stream.current = s
        // a call or another app can take the camera away
        s.getVideoTracks()[0].addEventListener('ended', () => !off && setState('none'))
        if (view.current) {
          view.current.srcObject = s
          view.current.play().catch(() => {})
        }
        setState('ready')
      },
      (e) => !off && setState((e as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'none'),
    )
    return () => {
      off = true
      if (rec.current && rec.current.state !== 'inactive') {
        rec.current.onstop = null
        rec.current.stop()
      }
      stream.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const stop = useCallback(() => {
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
  }, [])
  const record = useCallback(() => {
    const s = stream.current
    if (!s) return
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t))
    const parts: Blob[] = []
    try {
      const r = new MediaRecorder(s, { ...(type && { mimeType: type }), videoBitsPerSecond: 12_000_000 })
      r.ondataavailable = (e) => e.data.size && parts.push(e.data)
      r.onstop = () => {
        const kind = (r.mimeType || type || 'video/mp4').split(';')[0]
        sent.current(new File(parts, `jump.${kind.endsWith('webm') ? 'webm' : 'mp4'}`, { type: kind }))
      }
      rec.current = r
      r.start()
      setState('rec')
    } catch {
      setState('none')
    }
  }, [])

  // one clock for both: counting down to the jump, then counting the recording
  const limit = timer ? TIMED_S : MAX_S
  useEffect(() => {
    if (state !== 'wait' && state !== 'rec') return
    const from = Date.now()
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - from) / 1000)
      setCount(state === 'wait' ? WAIT_S - s : s)
      if (state === 'wait' && s >= WAIT_S) record()
      if (state === 'rec' && s >= limit) stop()
    }, 100)
    return () => clearInterval(id)
  }, [state, limit, record, stop])

  const problem = state === 'denied' ? 'The camera is blocked. Allow it for this app in your phone’s settings, then open Jump Test again.' : state === 'none' ? 'The camera isn’t available. Close other apps using it and try again.' : null
  return (
    <div className="fixed inset-0 bg-black text-white">
      <video ref={view} muted playsInline autoPlay aria-label="Camera" className="absolute inset-0 w-full h-full object-contain" />
      <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-4 pb-6 bg-gradient-to-b from-black/70 to-transparent" style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
        <h2 className="flex-1 min-w-0 text-2xl font-black tracking-tight">{title}</h2>
        <CloseX onClick={onClose} tone="dark" />
      </div>
      {problem ? (
        <p role="alert" className="absolute inset-x-6 top-1/3 max-w-md mx-auto text-center text-base font-bold">{problem}</p>
      ) : (
        state === 'ready' && <p className="absolute inset-x-0 z-10 px-6 text-center text-sm font-extrabold [text-shadow:0_1px_4px_#000]" style={{ top: 'calc(max(14px, env(safe-area-inset-top)) + 48px)' }}>Head to feet in view. Floor under his feet, room above his hands.</p>
      )}
      {state === 'wait' && <div role="timer" className="absolute inset-0 flex items-center justify-center text-[140px] font-black tabular-nums [text-shadow:0_2px_16px_#000]">{Math.max(1, count)}</div>}
      <div className="absolute inset-x-0 bottom-0 z-10 px-6 pt-8 bg-gradient-to-t from-black/70 to-transparent grid grid-cols-3 items-center" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
        <div>
          {state === 'ready' && (
            <button type="button" aria-pressed={timer} onClick={() => setTimer(!timer)} className={`h-11 px-4 rounded-full text-sm font-extrabold cursor-pointer ${timer ? 'bg-[#ffd447] text-[#1a1a1a]' : 'bg-black/50 text-white'}`}>
              Timer {timer ? `${WAIT_S}s` : 'Off'}
            </button>
          )}
        </div>
        {(state === 'ready' || state === 'rec' || state === 'wait') && (
          <button
            type="button"
            aria-label={state === 'rec' ? 'Stop recording' : state === 'wait' ? 'Cancel timer' : 'Start recording'}
            onClick={() => (state === 'rec' ? stop() : state === 'wait' ? setState('ready') : timer ? (setCount(WAIT_S), setState('wait')) : (setCount(0), record()))}
            className="justify-self-center w-[76px] h-[76px] rounded-full border-4 border-white flex items-center justify-center cursor-pointer"
          >
            <span className={`bg-[#ff3b30] transition-all ${state === 'ready' ? 'w-[60px] h-[60px] rounded-full' : 'w-8 h-8 rounded-lg'}`} />
          </button>
        )}
        {state === 'rec' && <div role="timer" className="col-start-3 justify-self-end px-3 py-1 rounded-full bg-[#d70015] text-sm font-black tabular-nums">0:{String(Math.min(limit, count)).padStart(2, '0')}</div>}
      </div>
    </div>
  )
}
