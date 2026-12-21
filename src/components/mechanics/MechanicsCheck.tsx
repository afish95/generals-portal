'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Lock, Upload } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { createClient } from '@/lib/supabase'
import { notifySaved } from '@/lib/feedback'
import { analyzeClip, loadPose, probeFps, seek, videoFromFile } from '@/lib/pose'
import {
  findEvents,
  frontMetrics,
  offFrame,
  ki,
  packClip,
  pickDrills,
  planWhy,
  sideMetrics,
  sides,
  summarize,
  treadDrills,
  type Clip,
  type Events,
  type MechResult,
  type Metrics,
} from '@/lib/mechanics'
import MechReport, { libraryFor } from './MechReport'
import MechReplay from './MechReplay'

type Step = 'setup' | 'side' | 'front' | 'analyzing' | 'mark' | 'report' | 'replay'
type Loaded = { file: File; url: string; video: HTMLVideoElement; fps: number; timeScale: number }
const MARKS: { view: 'side' | 'front'; ev: keyof Events; label: string }[] = [
  { view: 'side', ev: 'pkh', label: 'PKH' },
  { view: 'side', ev: 'fp', label: 'FP' },
  { view: 'side', ev: 'br', label: 'BR' },
  { view: 'front', ev: 'fp', label: 'Back FP' },
]
const today = () => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const ok = (v: number | undefined, lo: number, hi: number) => (v != null && isFinite(v) && v >= lo && v <= hi ? v : undefined)

/** Training Tools → Mechanics Check: two Slo-Mo uploads → auto dots → Driveline-graded report card. */
export default function MechanicsCheck({ athleteId, athleteName, onClose, onSaved }: { athleteId: string; athleteName: string; onClose: () => void; onSaved?: () => void }) {
  const [step, setStep] = useState<Step>('setup')
  const [ft, setFt] = useState(6)
  const [inch, setInch] = useState(0)
  const [throws, setThrows] = useState<'R' | 'L'>('R')
  const [side, setSide] = useState<Loaded | null>(null)
  const [front, setFront] = useState<Loaded | null>(null)
  const [ask, setAsk] = useState<{ view: 'side' | 'front'; l: Loaded } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)
  const [progress, setProgress] = useState({ label: '', p: 0 })
  const [clips, setClips] = useState<{ side: Clip; front: Clip } | null>(null)
  const [ev, setEv] = useState<{ side: Events; front: Events } | null>(null)
  const [mark, setMark] = useState(0)
  const [result, setResult] = useState<MechResult | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const key = `generals.mech.${athleteId}`
  const heightIn = ft * 12 + inch

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key) || 'null')
      if (v) {
        setFt(v.ft)
        setInch(v.inch)
        setThrows(v.throws)
      }
    } catch {}
    loadPose().catch(() => {})
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [key])
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify({ ft, inch, throws }))
    } catch {}
  }, [key, ft, inch, throws])
  const live = useRef<Loaded[]>([])
  useEffect(() => {
    live.current = [side, front].filter(Boolean) as Loaded[]
  }, [side, front])
  useEffect(
    () => () => {
      live.current.forEach((l) => {
        l.video.remove()
        URL.revokeObjectURL(l.url)
      })
    },
    [],
  )

  async function pick(view: 'side' | 'front', file: File) {
    setErr(null)
    setOpening(true)
    try {
      const video = await videoFromFile(file)
      const fps = await probeFps(video)
      const l: Loaded = { file, url: video.src, video, fps, timeScale: 1 }
      if (fps && fps < 90) {
        setAsk({ view, l })
        return
      }
      if (video.duration > 8) setErr('Long clip: trim it to one pitch in Photos for a faster, better read.')
      view === 'side' ? setSide(l) : setFront(l)
      view === 'side' ? setStep('front') : runAnalysis(side, l)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'This video could not be opened.')
    } finally {
      setOpening(false)
    }
  }
  function slowed(rate: number | null) {
    if (!ask) return
    if (rate == null) {
      setErr('This clip isn’t Slo-Mo. Re-film it with the Camera app in Slo-Mo.')
      setAsk(null)
      return
    }
    const l = { ...ask.l, timeScale: ask.l.fps / rate }
    const view = ask.view
    setAsk(null)
    if (view === 'side') {
      setSide(l)
      setStep('front')
    } else {
      setFront(l)
      runAnalysis(side, l)
    }
  }

  async function runAnalysis(s: Loaded | null, f: Loaded | null) {
    if (!s || !f) return
    setStep('analyzing')
    setErr(null)
    try {
      setProgress({ label: 'Loading pose tracker', p: 0 })
      await loadPose()
      const sc = await analyzeClip(s.video, { timeScale: s.timeScale, world: true, onProgress: (p) => setProgress({ label: 'Reading side video', p: p / 2 }) })
      const fc = await analyzeClip(f.video, { timeScale: f.timeScale, world: false, onProgress: (p) => setProgress({ label: 'Reading back video', p: 0.5 + p / 2 }) })
      if (sc.frames.length < 10 || fc.frames.length < 10) throw new Error('Couldn’t find the pitcher in one of the videos. Check the camera guide and try again.')
      const sd = sides(throws)
      setClips({ side: sc, front: fc })
      setEv({ side: findEvents(sc, sd, 'side'), front: findEvents(fc, sd, 'front') })
      setMark(0)
      setStep('mark')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Analysis failed. Check your connection and try again.')
      setStep('front')
    }
  }

  function finish(c: { side: Clip; front: Clip }, e: { side: Events; front: Events }) {
    const sd = sides(throws)
    const so = sideMetrics(c.side, e.side, sd, heightIn)
    const fo = frontMetrics(c.front, e.front, sd, heightIn, throws, 'back')
    const metrics: Metrics = {
      torso_tilt_fp: ok(so.torso_tilt_fp, -40, 60),
      stride: ok(so.stride, 30, 130),
      knee_ext: ok(so.knee_ext, -40, 60),
      cog_velo: ok(so.cog_velo, 0.5, 5),
      side_bend_fp: ok(fo.side_bend_fp, -40, 50),
      torso_rot_fp: ok(fo.torso_rot_fp, -70, 90),
      counter_rot: ok(fo.counter_rot, -90, 0),
      shoulder_abd_fp: ok(fo.shoulder_abd_fp, 30, 150),
    }
    const r: MechResult = {
      height_in: heightIn,
      throws,
      metrics,
      extras: {
        pkh_br: ok(so.pkh_br, 0.2, 3),
        pkh_fp: ok(so.pkh_fp, 0.1, 2.5),
        fp_br: ok(so.fp_br, 0.05, 0.6),
        hip_drift: ok(so.hip_drift, -20, 40),
        hip_drop: ok(so.hip_drop, -30, 30),
        stride_dir: ok(fo.stride_dir, -30, 30),
        pelvis_tilt: ok(fo.pelvis_tilt, -45, 45),
        forearm: ok(fo.forearm, 0, 180),
        hand_above: fo.hand_above,
        foot_flat: fo.foot_flat,
        tilt_pkh: so.tilt_pkh,
        tilt_br: so.tilt_br,
        knee_fp: so.knee_fp,
      },
      drills: pickDrills(metrics),
      skeleton: { side: packClip(c.side, e.side, true), front: packClip(c.front, e.front, false) },
    }
    setResult(r)
    setStep('report')
  }

  async function save() {
    if (!result) return
    setSaving(true)
    setErr(null)
    try {
      const { bucket, ceiling, buckets } = summarize(result)
      const tread = result.drills.length ? [] : treadDrills(result, bucket?.name)
      const lib = await libraryFor(result.drills.map((d) => d.name), tread)
      const plan_drills = [...result.drills.map((d) => d.name as string), ...tread].map((n) => lib.get(n)).filter(Boolean).map((l) => ({ kind: 'exercise', id: l!.id, name: l!.name }))
      const { error } = await createClient().rpc('save_mechanics_check', {
        p_athlete: athleteId,
        p: {
          height_in: result.height_in,
          throws: result.throws,
          bucket: bucket?.name || '',
          ceiling_mph: ceiling,
          scores: Object.fromEntries(buckets.filter((b) => b.measured).map((b) => [b.name, { score: b.score, mph: b.mph }])),
          metrics: result.metrics,
          extras: result.extras,
          drills: result.drills,
          skeleton: result.skeleton,
          why: planWhy(result, today()),
          plan_drills,
        },
      })
      if (error) throw error
      setSaved(true)
      notifySaved('Mechanics Check')
      onSaved?.()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Couldn’t save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const dots = (n: number) => (
    <div className="flex gap-1.5 px-4 pb-3.5">
      {[0, 1, 2, 3].map((k) => (
        <div key={k} className={`flex-1 h-[5px] rounded-full ${k < n ? 'bg-[#1746b8]' : 'bg-slate-300'}`} />
      ))}
    </div>
  )
  const header = (eyebrow: string, title: string, dark = false) => (
    <div className="flex items-center px-4 pb-2" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      <div className="flex-1">
        {eyebrow && <div className={`text-[11px] font-extrabold tracking-wider ${dark ? 'text-blue-300' : 'text-[#1746b8]'}`}>{eyebrow}</div>}
        <div className="text-2xl font-black tracking-tight">{title}</div>
      </div>
      <CloseX onClick={onClose} tone={dark ? 'dark' : 'light'} />
    </div>
  )

  let body: React.ReactNode = null
  if (step === 'setup')
    body = (
      <div className="min-h-full flex flex-col bg-slate-100 text-slate-900">
        {header('MECHANICS CHECK', 'Set Up')}
        {dots(1)}
        <div className="mx-3.5 rounded-3xl bg-[#0b1c4d] p-2.5">
          <MoundMap />
        </div>
        <div className="mx-3.5 mt-3 grid grid-cols-4 gap-2">
          {[
            ['Slo-Mo', '240 fps'],
            ['Hip Height', 'Phone still'],
            ['Tape · 1 ft', 'From rubber'],
            ['3×', 'Each spot'],
          ].map(([a, b]) => (
            <div key={a} className="rounded-2xl bg-white px-1 py-3 text-center">
              <div className="text-sm font-black text-[#1746b8]">{a}</div>
              <div className="text-[11px] font-bold text-slate-500 mt-0.5">{b}</div>
            </div>
          ))}
        </div>
        <div className="mx-3.5 mt-3 rounded-2xl bg-white px-3.5 py-3 flex items-center gap-2">
          <span className="flex-1 text-[15px] font-extrabold">Height</span>
          <select aria-label="Feet" value={ft} onChange={(e) => setFt(Number(e.target.value))} className="h-11 rounded-xl border border-slate-300 px-2 font-extrabold">
            {[4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}′
              </option>
            ))}
          </select>
          <select aria-label="Inches" value={inch} onChange={(e) => setInch(Number(e.target.value))} className="h-11 rounded-xl border border-slate-300 px-2 font-extrabold">
            {Array.from({ length: 12 }, (_, n) => (
              <option key={n} value={n}>
                {n}″
              </option>
            ))}
          </select>
        </div>
        <div className="mx-3.5 mt-3 rounded-2xl bg-white px-3.5 py-3 flex items-center gap-2">
          <span className="flex-1 text-[15px] font-extrabold">Throws</span>
          {(['R', 'L'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setThrows(t)} className={`w-14 h-11 rounded-xl font-black cursor-pointer ${throws === t ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
              {t === 'R' ? 'Right' : 'Left'}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-600">
          <Lock className="w-3.5 h-3.5" /> Video stays on your phone
        </div>
        <div className="mt-auto p-3.5" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
          <button type="button" onClick={() => setStep('side')} className="w-full h-12 rounded-2xl bg-[#1746b8] text-white text-[15px] font-extrabold cursor-pointer">
            Next
          </button>
        </div>
      </div>
    )
  else if (step === 'side' || step === 'front') {
    const isSide = step === 'side'
    body = (
      <div className="min-h-full flex flex-col bg-slate-100 text-slate-900">
        {header(isSide ? 'CAMERA 1 OF 2' : 'CAMERA 2 OF 2', isSide ? 'Side · 15 ft' : 'Behind · 5 ft')}
        {dots(2)}
        {isSide ? <SideGuide /> : <BackGuide />}
        {err && <div className="mx-3.5 mt-3 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-bold text-red-800">{err}</div>}
        <div className="mt-auto p-3.5 space-y-2" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
          {!isSide && (
            <button type="button" onClick={() => setStep('side')} className="w-full text-sm font-extrabold text-slate-500 py-1 cursor-pointer">
              ‹ Back to Camera 1
            </button>
          )}
          <label className={`w-full h-12 rounded-2xl text-white text-[15px] font-extrabold flex items-center justify-center gap-2 ${opening ? 'bg-slate-400' : 'bg-[#1746b8] cursor-pointer'}`}>
            <Upload className="w-5 h-5" /> {opening ? 'Opening Video…' : 'Upload Slo-Mo Video'}
            <input
              type="file"
              accept="video/*"
              disabled={opening}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) pick(step, f)
              }}
            />
          </label>
        </div>
      </div>
    )
  } else if (step === 'analyzing')
    body = (
      <div className="min-h-full flex flex-col bg-[#0b1020] text-white">
        {header('MECHANICS CHECK', 'Reading Video', true)}
        <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
          <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-white transition-[width]" style={{ width: `${Math.round(progress.p * 100)}%` }} />
          </div>
          <div className="mt-3 text-sm font-extrabold">{progress.label}</div>
          <div className="mt-1 text-xs font-bold text-slate-400">Keep this screen open</div>
        </div>
      </div>
    )
  else if (step === 'mark' && clips && ev && side && front)
    body = (
      <MarkStep
        clips={clips}
        ev={ev}
        mark={mark}
        loaded={{ side, front }}
        throws={throws}
        header={header('', 'Mark Video', true)}
        onChange={(c, e) => {
          setClips(c)
          setEv(e)
        }}
        onNext={() => (mark < MARKS.length - 1 ? setMark(mark + 1) : finish(clips, ev))}
        onBack={() => setMark(Math.max(0, mark - 1))}
      />
    )
  else if ((step === 'report' || step === 'replay') && result)
    body = (
      <div className="min-h-full bg-slate-100 text-slate-900">
        <div className="bg-[#1746b8] text-white flex items-center px-4" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
          <div className="flex-1" />
          <CloseX onClick={onClose} tone="dark" />
        </div>
        {err && <div className="mx-3.5 mt-3 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-bold text-red-800">{err}</div>}
        <MechReport result={result} name={athleteName} date={today()} onReplay={() => setStep('replay')} onSave={save} saving={saving} saved={saved} />
        {step === 'replay' && clips && ev && (
          <MechReplay
            clip={clips.side}
            ev={ev.side}
            throws={throws}
            heightIn={heightIn}
            tilts={{ pkh: result.extras.tilt_pkh, fp: result.metrics.torso_tilt_fp, br: result.extras.tilt_br }}
            videoUrl={side?.url}
            onClose={() => setStep('report')}
          />
        )}
      </div>
    )

  return createPortal(
    <div className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-100">
      {body}
      {ask && (
        <div className="fixed inset-0 z-[90] bg-black/60 flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 text-slate-900">
            <div className="text-lg font-black">Was This Filmed in Slo-Mo?</div>
            <p className="text-sm font-semibold text-slate-600 mt-1">This file plays at {ask.l.fps} fps. Pick the Slo-Mo speed it was filmed at so timing comes out right.</p>
            <div className="grid grid-cols-3 gap-2 mt-4">
              <button type="button" onClick={() => slowed(240)} className="h-12 rounded-xl bg-[#1746b8] text-white font-black cursor-pointer">
                240
              </button>
              <button type="button" onClick={() => slowed(120)} className="h-12 rounded-xl bg-[#1746b8] text-white font-black cursor-pointer">
                120
              </button>
              <button type="button" onClick={() => slowed(null)} className="h-12 rounded-xl bg-slate-100 font-black cursor-pointer">
                Not Slo-Mo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}

/** Confirm the auto dots and key frames; drag any dot, or step the frame with ‹ › */
function MarkStep({
  clips,
  ev,
  mark,
  loaded,
  throws,
  header,
  onChange,
  onNext,
  onBack,
}: {
  clips: { side: Clip; front: Clip }
  ev: { side: Events; front: Events }
  mark: number
  loaded: { side: Loaded; front: Loaded }
  throws: 'R' | 'L'
  header: React.ReactNode
  onChange: (c: { side: Clip; front: Clip }, e: { side: Events; front: Events }) => void
  onNext: () => void
  onBack: () => void
}) {
  const m = MARKS[mark]
  const clip = clips[m.view]
  const idx = ev[m.view][m.ev]
  const f = clip.frames[idx]
  const vref = useRef<HTMLVideoElement | null>(null)
  const svg = useRef<SVGSVGElement | null>(null)
  const dragK = useRef<number | null>(null)
  const s = sides(throws)

  useEffect(() => {
    const v = vref.current
    if (v && f?.ct != null) seek(v, f.ct)
  }, [f?.ct, m.view])

  const setIdx = (n: number) => {
    const k = Math.max(0, Math.min(clip.frames.length - 1, n))
    onChange(clips, { ...ev, [m.view]: { ...ev[m.view], [m.ev]: k } })
  }
  const toSvg = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * clip.width, y: ((e.clientY - r.top) / r.height) * clip.height }
  }
  const move = (e: React.PointerEvent) => {
    if (dragK.current == null) return
    const q = toSvg(e)
    const frames = clip.frames.slice()
    const p = frames[idx].p.slice()
    p[dragK.current] = { ...p[dragK.current], x: q.x, y: q.y }
    frames[idx] = { ...frames[idx], p }
    onChange({ ...clips, [m.view]: { ...clip, frames } }, ev)
  }
  const joints = [s.lead.hip, s.lead.kn, s.lead.an, s.back.kn, s.back.an, ki(11), ki(12), ki(23), ki(24), s.arm.el, s.arm.wr, ki(0)]
  const P = (k: number) => f.p[k]
  const segs: [number, number, string][] = [
    [ki(11), ki(12), '#fbbf24'],
    [ki(23), ki(24), '#fbbf24'],
    [s.lead.hip, s.lead.kn, '#f97316'],
    [s.lead.kn, s.lead.an, '#f97316'],
    [s.back.hip, s.back.kn, '#cbd5e1'],
    [s.back.kn, s.back.an, '#cbd5e1'],
    [s.arm.sh, s.arm.el, '#38bdf8'],
    [s.arm.el, s.arm.wr, '#38bdf8'],
  ]
  const r = Math.max(6, clip.width / 90)
  const done = (k: number) => k < mark

  return (
    <div className="min-h-full flex flex-col bg-[#0b1020] text-white">
      {header}
      <div className="grid grid-cols-4 gap-2 px-3.5">
        {MARKS.map((x, k) => (
          <div key={x.label} className={`rounded-xl py-2 text-center text-[11px] font-extrabold ${k === mark ? 'bg-[#ffd447] text-[#1a1a1a]' : done(k) ? 'bg-emerald-500/20 text-slate-200' : 'bg-white/10 text-slate-400'}`}>
            <div className="text-sm font-black">{done(k) ? '✓' : k === mark ? '●' : '○'}</div>
            {x.label}
          </div>
        ))}
      </div>
      <div className="relative mx-3.5 mt-3 rounded-2xl overflow-hidden bg-black" style={{ aspectRatio: `${clip.width} / ${clip.height}`, maxHeight: '58vh' }}>
        <video ref={vref} src={loaded[m.view].url} muted playsInline preload="auto" className="absolute inset-0 w-full h-full object-fill" />
        <svg ref={svg} viewBox={`0 0 ${clip.width} ${clip.height}`} className="absolute inset-0 w-full h-full touch-none" onPointerMove={move} onPointerUp={() => (dragK.current = null)} onPointerCancel={() => (dragK.current = null)}>
          {segs.map(([a, b, c], k) => (
            <line key={k} x1={P(a).x} y1={P(a).y} x2={P(b).x} y2={P(b).y} stroke={c} strokeWidth={r * 0.8} strokeLinecap="round" />
          ))}
          {joints.map((k) => (
            <circle
              key={k}
              cx={P(k).x}
              cy={P(k).y}
              r={r * 1.5}
              fill="#fff"
              fillOpacity={0.9}
              stroke="#0ea5e9"
              strokeWidth={r * 0.4}
              onPointerDown={(e) => {
                ;(e.target as Element).setPointerCapture?.(e.pointerId)
                dragK.current = k
              }}
            />
          ))}
        </svg>
        <div className="absolute left-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-xs font-black">{m.label}</div>
        <div className="absolute right-3 top-3 px-2.5 py-1 rounded-full bg-emerald-500 text-[11px] font-black">AUTO · DRAG TO FIX</div>
      </div>
      {offFrame(clip, idx) && (
        <div className="mx-3.5 mt-2.5 rounded-xl bg-red-500/20 border border-red-400/40 px-3 py-2 text-xs font-extrabold text-red-100">
          Part of the body is out of frame here. Numbers may be off. Re-film {m.view === 'side' ? 'farther back' : 'from farther back, or at 0.5×'}.
        </div>
      )}
      <div className="flex items-center justify-center gap-3 mt-3">
        <button type="button" aria-label="Back one frame" onClick={() => setIdx(idx - 1)} className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-xs font-extrabold text-slate-300 w-28 text-center">Not the right frame? Step it.</span>
        <button type="button" aria-label="Forward one frame" onClick={() => setIdx(idx + 1)} className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
      <div className="mt-auto p-3.5 flex gap-2" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
        {mark > 0 && (
          <button type="button" onClick={onBack} className="h-12 px-4 rounded-2xl bg-white/10 font-extrabold cursor-pointer">
            ‹
          </button>
        )}
        <button type="button" onClick={onNext} className="flex-1 h-12 rounded-2xl bg-[#1746b8] text-[15px] font-extrabold cursor-pointer">
          Looks Right ✓
        </button>
      </div>
    </div>
  )
}

function MoundMap() {
  return (
    <svg viewBox="0 0 350 250" className="w-full block" role="img" aria-label="Top view of the mound: camera 1 to the side 15 feet away, camera 2 about 5 feet straight behind the rubber">
      <ellipse cx="150" cy="120" rx="96" ry="72" fill="#4a3b2d" />
      <rect x="96" y="104" width="8" height="30" rx="2" fill="#fff" />
      <g fill="#ffd447">
        {[128, 148, 168, 188, 208].map((x) => (
          <rect key={x} x={x} y="114" width="3" height="9" />
        ))}
      </g>
      <path d="M100 108 L210 108" stroke="#fff" strokeWidth="2" strokeDasharray="4 4" />
      <path d="M204 102 L214 108 L204 114" stroke="#fff" strokeWidth="2" fill="none" />
      <path d="M318 108 L334 118 L318 128 L308 128 L308 108 Z" fill="#fff" />
      <text x="300" y="146" fill="#c7d4f5" fontSize="11" fontWeight="700">Home</text>
      <rect x="62" y="104" width="22" height="30" rx="5" fill="#5fd38d" />
      <path d="M86 119 L96 119" stroke="#5fd38d" strokeWidth="2" />
      <text x="20" y="96" fill="#5fd38d" fontSize="13" fontWeight="900">2 · 5 ft behind</text>
      <rect x="146" y="212" width="30" height="22" rx="5" fill="#ffd447" />
      <path d="M161 210 L161 134" stroke="#ffd447" strokeWidth="2" strokeDasharray="3 4" />
      <text x="184" y="228" fill="#ffd447" fontSize="13" fontWeight="900">1 · 15 ft to the side</text>
      <text x="82" y="152" fill="#c7d4f5" fontSize="11" fontWeight="700">Rubber</text>
    </svg>
  )
}

const Badge = ({ n, green = false }: { n: number; green?: boolean }) => (
  <span className={`w-[22px] h-[22px] shrink-0 rounded-full text-[11px] font-black flex items-center justify-center text-[#0b1c4d] ${green ? 'bg-[#5fd38d]' : 'bg-[#ffd447]'}`}>{n}</span>
)
function SideGuide() {
  return (
    <>
      <div className="mx-3.5 p-2 rounded-[26px] bg-slate-900">
        <svg viewBox="0 0 358 196" className="w-full block rounded-[18px]" role="img" aria-label="Side camera guide: phone sideways, rubber at the left mark, landing spot at the right mark, whole body in the box, level line">
          <rect width="358" height="196" fill="#b9d7ef" />
          <path d="M0 128 Q179 108 358 128 L358 196 L0 196 Z" fill="#5a4634" />
          <rect x="38" y="122" width="9" height="5" rx="1" fill="#fff" />
          {[80, 104, 128, 152, 176, 200, 224].map((x) => (
            <rect key={x} x={x} y="121" width="2" height="8" fill="#ffd447" />
          ))}
          <rect x="30" y="14" width="226" height="118" rx="10" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="7 5" />
          <line x1="0" y1="98" x2="358" y2="98" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 4" />
          <circle cx="42" cy="146" r="11" fill="#ffd447" />
          <circle cx="170" cy="146" r="11" fill="#ffd447" />
          <circle cx="272" cy="26" r="11" fill="#ffd447" />
          <circle cx="330" cy="98" r="11" fill="#5fd38d" />
          {[
            [38, 151, '1'],
            [166, 151, '2'],
            [268, 31, '3'],
            [326, 103, '4'],
          ].map(([x, y, t]) => (
            <text key={t as string} x={x as number} y={y as number} fontSize="12" fontWeight="900" fill="#0b1c4d">
              {t}
            </text>
          ))}
        </svg>
      </div>
      <div className="mx-3.5 mt-3 grid grid-cols-2 gap-2">
        {[
          [1, 'Rubber'],
          [2, 'Landing Spot'],
          [3, 'Body in Box'],
          [4, 'Level'],
        ].map(([n, t]) => (
          <div key={t} className="flex items-center gap-2 p-2.5 rounded-xl bg-white">
            <Badge n={n as number} green={n === 4} />
            <span className="text-[13px] font-extrabold">{t}</span>
          </div>
        ))}
      </div>
      <div className="mx-3.5 mt-3 rounded-xl bg-blue-50 px-3.5 py-2.5 text-[13px] font-bold text-[#0b1c4d]">Phone sideways · straight across from the middle of the stride</div>
    </>
  )
}
function BackGuide() {
  return (
    <>
      <div className="mx-3.5 flex gap-3 items-center">
        <div className="shrink-0 p-[7px] rounded-[28px] bg-slate-900">
          <svg viewBox="0 0 170 300" className="w-[170px] block rounded-[22px]" role="img" aria-label="What the screen should show from behind: the pitcher's back centered, head to feet inside the box at leg lift, home plate small in the distance on the center line">
            <rect width="170" height="300" fill="#b9d7ef" />
            <path d="M0 170 L170 170 L170 300 L0 300 Z" fill="#6a523c" />
            <path d="M0 170 Q85 160 170 170" fill="#7c6046" />
            <path d="M78 168 L92 168 L94 172 L85 176 L76 172 Z" fill="#fff" />
            <line x1="85" y1="0" x2="85" y2="300" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 4" />
            <rect x="28" y="22" width="114" height="262" rx="10" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="7 5" />
            <g fill="#0f172a" fillOpacity="0.85">
              <circle cx="85" cy="58" r="15" />
              <path d="M58 82 Q85 72 112 82 L108 160 Q85 166 62 160 Z" />
              <path d="M58 86 L40 120 L46 124 L64 96 Z" />
              <path d="M112 86 L126 66 L132 70 L116 98 Z" />
              <path d="M66 158 L60 270 L74 270 L82 166 Z" />
              <path d="M104 158 L118 206 L106 214 L92 166 Z" />
            </g>
            <rect x="72" y="270" width="26" height="6" rx="1" fill="#fff" />
            <circle cx="16" cy="34" r="11" fill="#ffd447" />
            <circle cx="152" cy="272" r="11" fill="#ffd447" />
            <circle cx="85" cy="12" r="10" fill="#5fd38d" />
            <text x="12" y="39" fontSize="12" fontWeight="900" fill="#0b1c4d">1</text>
            <text x="148" y="277" fontSize="12" fontWeight="900" fill="#0b1c4d">2</text>
            <text x="81" y="16" fontSize="11" fontWeight="900" fill="#0b1c4d">3</text>
          </svg>
        </div>
        <div className="flex-1 flex flex-col gap-2">
          {[
            [1, 'Head to Feet at Leg Lift'],
            [2, 'Rubber at Bottom'],
            [3, 'Home Plate on Center Line'],
          ].map(([n, t]) => (
            <div key={t} className="flex items-center gap-2 p-2.5 rounded-xl bg-white">
              <Badge n={n as number} green={n === 3} />
              <span className="text-[13px] font-extrabold leading-tight">{t}</span>
            </div>
          ))}
          <div className="p-2.5 rounded-xl bg-white text-[13px] font-extrabold">1.0× · Upright · Chest High</div>
        </div>
      </div>
      <div className="mx-3.5 mt-3 rounded-xl bg-blue-50 px-3.5 py-2.5 text-[13px] font-bold text-[#0b1c4d]">About 5 ft straight behind the rubber, back up if you can · Doesn’t fit at 1.0×? Use 0.5×</div>
    </>
  )
}
