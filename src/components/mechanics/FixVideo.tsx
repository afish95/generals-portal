'use client'

import { useEffect, useRef } from 'react'
import type { Clip } from '@/lib/mechanics'
import { paintMoment, type Diagnosis } from '@/lib/pose'

type View = 'side' | 'front'
export type FixCard = { view: View; d: Diagnosis; clip?: Clip; video?: HTMLVideoElement }
const NAME: Record<View, string> = { side: 'Phone Location #1 · Chest Side', front: 'Phone Location #2 · Behind' }

/** Which video is wrong, why (his own picture next to the right one), and a button to replace only that one */
export default function FixVideo({ cards, throws, opening, err, onFile, onRetry, onHand, onUse }: { cards: FixCard[]; throws: 'R' | 'L'; opening: boolean; err: string | null; onFile: (view: View, f: File) => void; onRetry: () => void; onHand: (t: 'R' | 'L') => void; onUse: () => void }) {
  const has = (c: Diagnosis['code']) => cards.some((k) => k.d.code === c)
  const other = throws === 'R' ? 'L' : 'R'
  const quiet = 'w-full h-12 rounded-2xl bg-white text-[#1746b8] text-[15px] font-extrabold cursor-pointer'
  return (
    <div className="px-3.5 space-y-2.5 w-full max-w-xl mx-auto" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-semibold text-red-800">{err}</div>}
      {[...cards].sort((a, b) => Number(a.d.ok) - Number(b.d.ok)).map(({ view, d, clip, video }) =>
        d.ok ? (
          <div key={view} className="rounded-2xl bg-white p-3.5 flex items-center gap-2 text-[15px] font-black">
            <span className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center text-sm">✓</span>
            <span className="flex-1">{NAME[view]}</span>
            <span className="text-sm font-bold text-emerald-700">Good</span>
          </div>
        ) : (
          <div key={view} className="rounded-2xl bg-white p-3.5 border-2 border-red-300">
            <div className="flex items-center gap-2 text-[15px] font-black">
              <span className="w-7 h-7 rounded-full bg-red-500 text-white flex items-center justify-center text-sm">!</span>
              <span className="flex-1">{NAME[view]}</span>
              {d.stats && d.code !== 'cutoff' && <span className="text-[11px] font-bold text-slate-500 text-right">{d.stats}</span>}
            </div>
            <div className="mt-2 text-[17px] font-extrabold text-red-800">{d.title}</div>
            <div className="mt-0.5 text-sm font-semibold text-slate-700">{d.fix}</div>
            {d.code !== 'tracker' && (
              <div className={`mt-3 grid gap-2 text-center text-xs font-bold text-slate-500 ${d.code === 'hand' ? 'w-1/2 mx-auto' : 'grid-cols-2'}`}>
                <div className="min-w-0">
                  <Still d={d} clip={clip} video={video} />
                  <div className="mt-1">Yours</div>
                </div>
                {d.code !== 'hand' && (
                  <div className="min-w-0">
                    <div className={BOX}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={view === 'side' ? '/mechanics/chest-side.jpg' : '/mechanics/behind.jpg'} alt="How it should look" className={`w-full h-full object-contain ${throws === 'L' ? '-scale-x-100' : ''}`} />
                    </div>
                    <div className="mt-1">Should Look Like</div>
                  </div>
                )}
              </div>
            )}
            {d.code !== 'tracker' && (
              <label className={`mt-3 w-full h-11 rounded-xl text-white text-sm font-extrabold flex items-center justify-center ${opening ? 'bg-slate-400' : 'bg-[#1746b8] cursor-pointer'}`}>
                {opening ? 'Opening Video…' : `Replace Video #${view === 'side' ? 1 : 2}`}
                <input
                  type="file"
                  accept="video/*"
                  disabled={opening}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f) onFile(view, f)
                  }}
                />
              </label>
            )}
          </div>
        ),
      )}
      {has('tracker') && (
        <button type="button" onClick={onRetry} className="w-full h-12 rounded-2xl bg-[#1746b8] text-white text-[15px] font-extrabold cursor-pointer">
          Try Again
        </button>
      )}
      {has('hand') && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onHand(other)} className={quiet}>
            He Throws {other === 'R' ? 'Right' : 'Left'}
          </button>
          <button type="button" onClick={() => onHand(throws)} className={quiet}>
            Keep {throws === 'R' ? 'Right' : 'Left'}
          </button>
        </div>
      )}
      {has('angle') && (
        <button type="button" onClick={onUse} className={quiet}>
          Use It Anyway
        </button>
      )}
    </div>
  )
}

const BOX = 'relative w-full aspect-square rounded-lg overflow-hidden bg-black'

/** The moment in his own video that shows the problem */
function Still({ d, clip, video }: { d: Diagnosis; clip?: Clip; video?: HTMLVideoElement }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const swap = !!clip?.way?.startsWith('swap')
  const W = video ? (swap ? video.videoHeight : video.videoWidth) : 16
  const H = video ? (swap ? video.videoWidth : video.videoHeight) : 9
  const k = Math.min(1, 640 / Math.max(W, H))
  useEffect(() => {
    if (!video || !ref.current) return
    let off = false
    const f = clip?.frames[d.at ?? clip.frames.length >> 1] ?? { ct: (video.duration || 0) / 2 }
    paintMoment(f, video, clip?.way, ref.current, () => off).catch(() => {})
    return () => {
      off = true
    }
  }, [d, clip, video])
  return (
    <div className={BOX}>
      <canvas ref={ref} width={Math.round(W * k)} height={Math.round(H * k)} role="img" aria-label="A picture from this video" className="absolute inset-0 w-full h-full object-contain" />
    </div>
  )
}
