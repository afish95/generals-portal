'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronLeft, ChevronRight, Lock, Video, X } from 'lucide-react'
import { CloseX } from '@/components/ui'
import GuestNote from '@/components/GuestNote'
import JumpCamera from './JumpCamera'
import { Foot, Group, Row } from '@/components/mechanics/SetupGuides'
import { usePicView } from '@/components/mechanics/usePicView'
import ZoomNote from '@/components/mechanics/ZoomNote'
import { COMBINE_COLS, writeScore, type Combine } from '@/components/combine/useCombine'
import { useBackClose } from '@/lib/backNav'
import { prettyDay } from '@/lib/combine'
import { notifySaved } from '@/lib/feedback'
import { isGuest } from '@/lib/guest'
import { findJump, foot, jumpWindow, readJump, slowBy, tall, type Flag, type Jump, type Marks } from '@/lib/jump'
import { ki, stillClip, type Clip } from '@/lib/mechanics'
import { fpsOf, frameTimes } from '@/lib/mp4Times'
import { analyzeClip, loadPose, paintMoment, probeFps, videoFromFile } from '@/lib/pose'
import { createClient } from '@/lib/supabase'
import { localDate } from '@/lib/training'
import { usePageLock } from '@/lib/usePageLock'

/** Where a finished test goes: the vertical jump box on one day of a combine */
export type JumpLog = { name: string; day: string; /** what's in the box now */ current: number | null; /** a coach entered it, so a player can't change it */ locked?: boolean; save: (inches: number) => Promise<string | null> }
type Reading = { video: HTMLVideoElement; /** as filmed, for the picture */ clip: Clip; /** as if the phone never moved, for measuring */ still: Clip; marks: Marks; slow: number }
type Done = Jump & { id: number }

const WHY: Record<Flag, string> = {
  coarse: 'Not enough frames a second to time it. Film in brighter light.',
  speed: 'Time up and time down don’t match. Check both marks, or make the whole jump slow in Photos.',
  bent: 'Landed with bent legs, which adds height. Land tall, then bend.',
}
class Stop extends Error {}

/** Jump Test: film one jump in Slo-Mo, confirm takeoff and landing, get inches. Best of 3 can go straight into the combine. */
export default function JumpTest({ athleteId, athleteName, log, onClose }: { athleteId: string; athleteName: string; /** opened from a combine score box. Left out: finds the open combine itself */ log?: JumpLog; onClose: () => void }) {
  const guest = isGuest(athleteId)
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  const [step, setStep] = useState<'home' | 'camera' | 'reading' | 'mark'>('home')
  const [progress, setProgress] = useState(0)
  const [read, setRead] = useState<Reading | null>(null)
  const [jumps, setJumps] = useState<Done[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [left, setLeft] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const queue = useRef<File[]>([])
  /** filmed in the app: plays at real speed */
  const live = useRef(false)
  const nextId = useRef(1)
  const gone = useRef(false)
  const video = useRef<HTMLVideoElement | null>(null)

  const dropVideo = useCallback(() => {
    const v = video.current
    if (!v) return
    v.remove()
    URL.revokeObjectURL(v.src)
    video.current = null
  }, [])
  useEffect(() => {
    gone.current = false
    loadPose().catch(() => {})
    return () => {
      gone.current = true
      dropVideo()
    }
  }, [dropVideo])
  useEffect(() => {
    if (page.current) page.current.scrollTop = 0
  }, [step])

  // opened from Training Tools: log to today's combine if one is open
  const [found, setFound] = useState<JumpLog | null>(null)
  useEffect(() => {
    if (log || guest) return
    let off = false
    ;(async () => {
      const sb = createClient()
      const day = localDate()
      const { data } = await sb.from('combines').select(COMBINE_COLS).not('shared_at', 'is', null).lte('starts_on', day).gte('ends_on', day).order('starts_on', { ascending: false }).order('id', { ascending: false }).limit(1)
      const c = (data as Combine[] | null)?.[0]
      if (!c) return
      const { data: r, error } = await sb.from('combine_results').select('value').eq('combine_id', c.id).eq('athlete_id', athleteId).eq('test', 'vertical').eq('tested_on', day).maybeSingle()
      // without knowing what's there, saving could replace a better jump
      if (off || error) return
      const v = (r as { value: number | null } | null)?.value
      setFound({ name: c.name, day, current: v == null ? null : Number(v), save: (inches) => writeScore(c.id, athleteId, 'vertical', day, inches, false) })
    })()
    return () => {
      off = true
    }
  }, [log, guest, athleteId])
  const goes = log ?? found

  const good = jumps.filter((j) => !j.flags.length)
  const best = good.length ? Math.max(...good.map((j) => j.inches)) : null
  const inBox = Math.max(goes?.current ?? 0, savedAt ?? 0)
  const unsaved = (step !== 'home' && step !== 'camera') || (!!jumps.length && !(best != null && goes && inBox >= best))
  const close = () => (step === 'camera' ? setStep('home') : unsaved ? setLeaving(true) : onClose())
  useBackClose(close)
  useBackClose(() => setLeaving(false), leaving)

  const next = async () => {
    const file = queue.current.shift()
    setLeft(queue.current.length)
    if (!file) return setStep('home')
    setErr(null)
    setProgress(0)
    setStep('reading')
    try {
      const v = await videoFromFile(file)
      if (gone.current) return void (v.remove(), URL.revokeObjectURL(v.src))
      video.current = v
      if (!(await settleLength(v))) throw new Stop('This phone couldn’t read the video. Try again.')
      const cuts = await frameTimes(file)
      const fps = cuts ? fpsOf(cuts) : await probeFps(v)
      // a Slo-Mo clip can come in already slowed down. This guess only sets how long a clip may be: gravity settles the real speed.
      const guess = !live.current && fps < 90 && v.duration > 5 ? 0.25 : 1
      const looks = Math.max(50, Math.min(150, Math.ceil((v.duration * guess) / 0.08)))
      const { clip: raw, diag } = await analyzeClip(v, { timeScale: guess, cuts, fps, world: false, find: { looks, window: jumpWindow }, size: 1280, onProgress: (p) => !gone.current && setProgress(p) })
      if (gone.current) return
      if (diag.code === 'tracker') throw new Stop('The body tracker didn’t download. Check your signal and try again.')
      if (diag.code === 'decode') throw new Stop('This phone couldn’t read the video. In Settings › Camera › Formats, pick Most Compatible and film again.')
      if (diag.code === 'short') throw new Stop('The clip is too short. Start filming before he dips and stop after he lands.')
      if (diag.code === 'long') throw new Stop('The clip is too long. Trim it to one jump in Photos.')
      if (diag.code === 'nobody') throw new Stop('Couldn’t find him in the video. Film one person, in good light.')
      if (diag.code === 'small') throw new Stop('He’s too small in the video. Move closer.')
      const clip: Clip = { ...raw, frames: raw.frames.map((f) => ({ ...f, t: f.ct ?? f.t })) }
      const still = stillClip(clip, 0)
      const marks = findJump(still)
      if (!marks) throw new Stop('Couldn’t find a full jump. Show his feet on the ground before and after, all the way through.')
      if ([marks.up, marks.down].some((k) => foot(clip.frames[k]) > clip.height * 0.98)) throw new Stop('His feet leave the bottom of the video. Leave floor showing under them.')
      const slow = slowBy(still, marks)
      if (live.current && slow !== 1) throw new Stop('Couldn’t follow him through the jump. Keep the phone still and his whole body in view.')
      if (!slow) throw new Stop('Couldn’t work out the video’s speed. Film one jump with the phone still, and make the whole clip slow in Photos.')
      setRead({ video: v, clip, still, marks, slow })
      setStep('mark')
    } catch (e) {
      if (gone.current) return
      dropVideo()
      setErr(e instanceof Stop ? e.message : 'This video couldn’t be opened. Try filming it again.')
      if (queue.current.length) setErr((m) => `${m} The other videos weren’t read.`)
      queue.current = []
      setLeft(0)
      setStep('home')
    }
  }
  const pick = (files: File[], inApp = false) => {
    live.current = inApp
    queue.current = files.slice(0, 3)
    next()
  }
  const finish = (marks: Marks) => {
    if (!read) return
    const j = readJump(read.still, marks, read.slow)
    setJumps((a) => [...a, { ...j, id: nextId.current++ }])
    setRead(null)
    dropVideo()
    next()
  }

  let body: React.ReactNode
  if (step === 'reading')
    body = (
      <div className="min-h-full flex flex-col bg-[#0b1020] text-white">
        <Top title="Reading Video" dark onClose={close} />
        <div className="flex-1 flex flex-col items-center justify-center px-8 pb-20 text-center">
          <div role="progressbar" aria-label="Reading video" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} className="w-full max-w-md h-2 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-white transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <div className="mt-3 text-sm font-extrabold">Finding takeoff and landing</div>
          <div className="mt-1 text-xs font-bold text-slate-400">Keep this screen open{left ? ` · ${left} more after this` : ''}</div>
        </div>
      </div>
    )
  else if (step === 'camera') body = <JumpCamera title={`Jump ${jumps.length + 1}`} onVideo={(f) => pick([f], true)} onClose={close} />
  else if (step === 'mark' && read) body = <MarkJump read={read} top={<Top title={`Jump ${jumps.length + 1}`} dark onClose={close} />} onDone={finish} />
  else
    body = (
      <div className="min-h-full flex flex-col bg-[#f2f2f7] text-black">
        <Top title="Jump Test" sub={athleteName} onClose={close} />
        <div className="w-full max-w-xl mx-auto flex-1 flex flex-col">
          {err && <div role="alert" className="mx-4 mb-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-semibold text-red-800">{err}</div>}
          {jumps.length > 0 ? (
            <Results jumps={jumps} best={best} goes={goes} guest={guest} inBox={inBox} onRemove={(id) => setJumps((a) => a.filter((j) => j.id !== id))} onSaved={(v) => (setSavedAt(v), notifySaved('Jump Test'))} />
          ) : (
            <>
              <Group label="Film It">
                <Row n={1} title="Bright light" sub="Dark gyms blur his feet" />
                <Row n={2} title="Phone upright, knee high, 10 ft in front" sub="Lean it on something so it stays still" />
                <Row n={3} title="Head to feet in view" sub="Floor under his feet, room above his hands" />
              </Group>
              <Group label="Jump">
                <Row title="Stand still, dip, jump" sub="Both feet, arm swing, no step" />
                <Row title="Land tall" sub="Legs straight at touchdown, then bend. Tucking adds fake height" />
                <Row title="3 jumps, one at a time" sub="Best one counts" />
              </Group>
              <Foot>Height comes from time in the air, so it can differ from a jump-and-touch test. Use one way for the whole team.</Foot>
            </>
          )}
          <div className="sticky bottom-0 z-20 bg-[#f2f2f7] mt-auto px-4 pt-3 space-y-2" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
            <button type="button" onClick={() => (setErr(null), setStep('camera'))} className={`w-full h-[50px] rounded-[14px] text-[17px] font-semibold flex items-center justify-center gap-2 cursor-pointer ${jumps.length >= 3 ? 'bg-white text-[#1746b8]' : 'bg-[#1746b8] text-white'}`}>
              <Video className="w-5 h-5" /> {jumps.length ? 'Film Another Jump' : 'Film a Jump'}
            </button>
            <label className="w-full h-11 rounded-[14px] text-[15px] font-semibold text-[#1746b8] flex items-center justify-center cursor-pointer focus-within:ring-4 ring-blue-300">
              Use a Slo-Mo Video Instead
              <input
                type="file"
                accept="video/*"
                multiple
                className="sr-only"
                onChange={(e) => {
                  const fs = Array.from(e.target.files || [])
                  e.target.value = ''
                  if (fs.length) pick(fs)
                }}
              />
            </label>
            <div className="flex items-center justify-center gap-1.5 text-[13px] text-[#6e6e73]">
              <Lock className="w-3.5 h-3.5" /> Filmed here, videos are never saved
            </div>
          </div>
        </div>
      </div>
    )

  return createPortal(
    <div ref={page} role="dialog" aria-modal="true" aria-label="Jump Test" className="gen-page fixed inset-0 z-[80] overflow-y-auto overscroll-contain bg-[#f2f2f7]">
      {body}
      {leaving && (
        <div className="fixed inset-0 z-[95] bg-black/50 flex items-center justify-center p-8" role="alertdialog" aria-modal="true" aria-labelledby="jump-x-title">
          <div className="w-full max-w-[290px] bg-white rounded-[14px] text-center text-black overflow-hidden">
            <div className="px-4 pt-5 pb-4">
              <div id="jump-x-title" className="text-[17px] font-semibold">Are You Sure?</div>
              <p className="text-[13px] text-[#3c3c43] mt-1">Leaving now loses these jumps.</p>
            </div>
            <div className="grid grid-cols-2 border-t border-[#d1d1d6]">
              <button type="button" onClick={() => setLeaving(false)} className="h-11 text-[17px] text-[#1746b8] font-semibold border-r border-[#d1d1d6] cursor-pointer">Stay</button>
              <button type="button" onClick={onClose} className="h-11 text-[17px] text-[#d70015] cursor-pointer">Leave</button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}

function Top({ title, sub, dark, onClose }: { title: string; sub?: string; dark?: boolean; onClose: () => void }) {
  return (
    <div className={`sticky top-0 z-30 flex items-center gap-2 px-4 pb-3 ${dark ? 'bg-[#0b1020]' : 'bg-[#f2f2f7]'}`} style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
      <div className="flex-1 min-w-0">
        <h2 className="text-2xl font-black tracking-tight">{title}</h2>
        {sub && <div className="text-[13px] font-semibold text-[#6e6e73] truncate">{sub}</div>}
      </div>
      <CloseX onClick={onClose} tone={dark ? 'dark' : 'light'} />
    </div>
  )
}

function Results({ jumps, best, goes, guest, inBox, onRemove, onSaved }: { jumps: Done[]; best: number | null; goes: JumpLog | null; guest: boolean; inBox: number; onRemove: (id: number) => void; onSaved: (v: number) => void }) {
  const [busy, setBusy] = useState(false)
  const [bad, setBad] = useState(false)
  const kept = best != null && inBox >= best
  return (
    <div className="px-4 space-y-3">
      <section className="rounded-3xl bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-5 text-center">
        <div className="text-[13px] font-extrabold text-blue-200">Best Jump</div>
        <div className="text-6xl font-black tabular-nums leading-tight">
          {best ?? '–'}
          {best != null && <span className="text-2xl font-extrabold"> in</span>}
        </div>
        {jumps.length < 3 && <div className="text-xs font-bold text-blue-100">{jumps.length} of 3 jumps</div>}
      </section>
      <ul className="rounded-3xl bg-white divide-y divide-slate-100 px-4">
        {jumps.map((j, k) => (
          <li key={j.id} className="py-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-extrabold">Jump {k + 1}</div>
              <div className={`text-[12px] font-semibold ${j.flags.length ? 'text-red-700' : 'text-slate-600'}`}>{j.flags.length ? `Doesn’t count. ${WHY[j.flags[0]]}` : `${j.air.toFixed(2)} s in the air · ${j.fps} fps`}</div>
            </div>
            <span className={`text-xl font-black tabular-nums whitespace-nowrap ${j.flags.length ? 'text-slate-400 line-through' : ''}`}>{j.inches} in</span>
            <button type="button" aria-label={`Remove jump ${k + 1}`} onClick={() => onRemove(j.id)} className="gen-hit w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </li>
        ))}
      </ul>
      {goes && best != null ? (
        goes.locked ? (
          <p className="px-1 text-sm font-semibold text-slate-700">A coach already entered a vertical for {prettyDay(goes.day)}. Ask him to change it.</p>
        ) : kept ? (
          <p className="px-1 text-sm font-bold text-emerald-800 flex items-center gap-1.5"><Check className="w-4 h-4 shrink-0" /> {goes.name} has {inBox} in for {prettyDay(goes.day)}</p>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              const e = await goes.save(best).catch(() => 'failed')
              setBusy(false)
              setBad(!!e)
              if (!e) onSaved(best)
            }}
            className="w-full h-[50px] rounded-[14px] bg-emerald-700 text-white text-[17px] font-semibold cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Saving…' : `Log ${best} in to ${goes.name}`}
          </button>
        )
      ) : guest ? (
        <GuestNote />
      ) : (
        !goes && <p className="px-1 text-sm font-semibold text-slate-600">Not saved. When a combine is open, you can log it from here.</p>
      )}
      {bad && <p role="alert" className="px-1 text-sm font-bold text-red-700">Not saved. Check your signal and try again.</p>}
    </div>
  )
}

/** A video filmed in the app can open without knowing its own length until it's jumped to the end */
async function settleLength(v: HTMLVideoElement) {
  if (isFinite(v.duration)) return true
  await new Promise<void>((done) => {
    const ok = () => isFinite(v.duration) && done()
    v.addEventListener('durationchange', ok)
    setTimeout(done, 4000)
    v.currentTime = 1e7
  })
  v.currentTime = 0
  return isFinite(v.duration)
}

/** Two frames to confirm: feet leave the ground, feet touch down */
function MarkJump({ read, top, onDone }: { read: Reading; top: React.ReactNode; onDone: (m: Marks) => void }) {
  const { clip, still, video } = read
  const F = clip.frames
  const [marks, setMarks] = useState(read.marks)
  const [on, setOn] = useState<'up' | 'down'>('up')
  const frame = marks[on]
  const W = clip.width
  const H = clip.height
  // close on his feet. The window stays put while stepping, so the feet move and the floor doesn't.
  const f0 = F[read.marks[on]]
  const w = Math.min(W, H / 0.75, tall(F) * 0.62)
  const h = w * 0.75
  const cx = (f0.p[ki(31)].x + f0.p[ki(32)].x) / 2
  const base = { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: Math.max(0, Math.min(H - h, foot(f0) - h * 0.7)), w, h }
  const pic = usePicView(base, W, H, () => false, () => {})
  const box = pic.box

  const cv = useRef<HTMLCanvasElement>(null)
  const full = useRef<HTMLCanvasElement | null>(null)
  const draw = useRef(() => {})
  useLayoutEffect(() => {
    draw.current = () => {
      const c = cv.current
      const s = full.current
      if (!c || !s) return
      const k = s.width / W
      c.getContext('2d')?.drawImage(s, box.x * k, box.y * k, box.w * k, box.h * k, 0, 0, c.width, c.height)
    }
    draw.current()
  }, [box.x, box.y, box.w, box.h, W])
  useEffect(() => {
    let off = false
    const c = document.createElement('canvas')
    const k = Math.min(1, 1280 / Math.max(W, H))
    c.width = Math.round(W * k)
    c.height = Math.round(H * k)
    paintMoment(F[frame], video, clip.way, c, () => off).then(() => {
      if (off) return
      full.current = c
      draw.current()
    })
    return () => {
      off = true
    }
  }, [frame, F, video, clip.way, W, H])

  const set = (n: number) => {
    const lo = on === 'up' ? 1 : marks.up + 2
    const hi = on === 'up' ? marks.down - 2 : F.length - 1
    setMarks({ ...marks, [on]: Math.max(lo, Math.min(hi, n)) })
  }
  const now = readJump(still, marks, read.slow)
  const span = Math.max(12, Math.round((read.marks.down - read.marks.up) * 0.15))
  const mid = read.marks[on]
  const button = 'w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center cursor-pointer'
  return (
    <div className="min-h-full flex flex-col bg-[#0b1020] text-white">
      {top}
      <div className="grid grid-cols-2 gap-1.5 px-3.5 w-full max-w-xl mx-auto">
        {(['up', 'down'] as const).map((k) => (
          <button key={k} type="button" onClick={() => setOn(k)} aria-current={k === on ? 'step' : undefined} className={`rounded-xl py-2.5 text-sm font-black cursor-pointer ${k === on ? 'bg-[#ffd447] text-[#1a1a1a]' : 'bg-white/10 text-slate-200'}`}>
            {k === 'up' ? 'Takeoff' : 'Landing'}
          </button>
        ))}
      </div>
      <p className="mt-3 px-4 text-center text-[15px] font-extrabold">{on === 'up' ? 'First frame both feet are off the ground' : 'First frame a foot touches down'}</p>
      <div {...pic.on} className="relative mx-auto mt-3 rounded-2xl overflow-hidden bg-black touch-none select-none" style={{ aspectRatio: '4 / 3', width: 'min(100% - 28px, 56vh)' }}>
        <canvas ref={cv} width={960} height={720} className="absolute inset-0 w-full h-full" role="img" aria-label={on === 'up' ? 'His feet at takeoff' : 'His feet at landing'} />
        <ZoomNote moved={pic.moved} onReset={pic.reset} />
      </div>
      <div className="flex items-center gap-3 mt-4 px-4 w-full max-w-xl mx-auto">
        <button type="button" aria-label="Back one frame" onClick={() => set(frame - 1)} className={button}><ChevronLeft className="w-6 h-6" /></button>
        <input type="range" aria-label="Frame" min={mid - span} max={mid + span} value={frame} onChange={(e) => set(Number(e.target.value))} className="flex-1 min-w-0 h-11 accent-[#ffd447] cursor-pointer" />
        <button type="button" aria-label="Forward one frame" onClick={() => set(frame + 1)} className={button}><ChevronRight className="w-6 h-6" /></button>
      </div>
      <p className="mt-2 text-center text-xs font-bold text-slate-300 tabular-nums">{now.inches} in with these marks</p>
      <div className="mt-auto p-3.5 w-full max-w-xl mx-auto" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
        <button type="button" onClick={() => (on === 'up' ? setOn('down') : onDone(marks))} className="w-full h-12 rounded-2xl bg-[#1746b8] text-[15px] font-extrabold cursor-pointer">
          {on === 'up' ? 'Takeoff Looks Right' : 'Landing Looks Right'}
        </button>
      </div>
    </div>
  )
}
