'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Lock, Upload } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { createClient } from '@/lib/supabase'
import { notifySaved } from '@/lib/feedback'
import { analyzeClip, loadPose, probeFps, seek, videoFromFile, type Analyzed, type Diagnosis } from '@/lib/pose'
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

type Step = 'setup' | 'side' | 'front' | 'analyzing' | 'fix' | 'mark' | 'report' | 'replay'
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
  const [diags, setDiags] = useState<{ side?: Diagnosis; front?: Diagnosis }>({})
  const done = useRef(new Map<string, Analyzed>())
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
      if (view === 'side') {
        setSide(l)
        front ? runAnalysis(l, front) : setStep('front')
      } else {
        setFront(l)
        runAnalysis(side, l)
      }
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
      front ? runAnalysis(l, front) : setStep('front')
    } else {
      setFront(l)
      runAnalysis(side, l)
    }
  }

  async function runAnalysis(s: Loaded | null, f: Loaded | null) {
    if (!s || !f) return
    setStep('analyzing')
    setErr(null)
    setProgress({ label: 'Loading pose tracker', p: 0 })
    const read = async (l: Loaded, world: boolean, label: string, base: number) => {
      const hit = done.current.get(l.url)
      if (hit) return hit
      const r = await analyzeClip(l.video, { timeScale: l.timeScale, fps: l.fps, world, onProgress: (p) => setProgress({ label, p: base + p / 2 }) })
      if (r.diag.ok) done.current.set(l.url, r)
      return r
    }
    const sa = await read(s, true, 'Reading side video', 0)
    const fa = sa.diag.code === 'tracker' ? sa : await read(f, false, 'Reading back video', 0.5)
    setDiags({ side: sa.diag, front: fa.diag })
    if (!sa.diag.ok || !fa.diag.ok) {
      setStep('fix')
      return
    }
    const sd = sides(throws)
    setClips({ side: sa.clip, front: fa.clip })
    setEv({ side: findEvents(sa.clip, sd, 'side'), front: findEvents(fa.clip, sd, 'front') })
    setMark(0)
    setStep('mark')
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
  else if (step === 'fix')
    body = (
      <div className="min-h-full flex flex-col bg-slate-100 text-slate-900">
        {header('MECHANICS CHECK', 'Fix a Video')}
        <div className="px-3.5 space-y-2.5">
          {(['side', 'front'] as const).map((k) => {
            const d = diags[k]
            if (!d) return null
            return (
              <div key={k} className={`rounded-2xl bg-white p-3.5 border-2 ${d.ok ? 'border-emerald-200' : 'border-red-300'}`}>
                <div className="flex items-center gap-2">
                  <span className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-black text-white ${d.ok ? 'bg-emerald-500' : 'bg-red-500'}`}>{d.ok ? '✓' : '!'}</span>
                  <span className="flex-1 text-[15px] font-black">{k === 'side' ? 'Camera 1 · Side' : 'Camera 2 · Behind'}</span>
                  {d.stats && <span className="text-[11px] font-bold text-slate-500">{d.stats}</span>}
                </div>
                <div className={`mt-2 text-sm font-extrabold ${d.ok ? 'text-emerald-800' : 'text-red-800'}`}>{d.title}</div>
                {!d.ok && <div className="mt-1 text-sm font-semibold text-slate-700">{d.fix}</div>}
                {!d.ok && d.code !== 'tracker' && (
                  <button type="button" onClick={() => setStep(k)} className="mt-3 w-full h-11 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">
                    Re-Upload {k === 'side' ? 'Side' : 'Behind'} Video
                  </button>
                )}
              </div>
            )
          })}
          {(diags.side?.code === 'tracker' || diags.front?.code === 'tracker') && (
            <button type="button" onClick={() => runAnalysis(side, front)} className="w-full h-12 rounded-2xl bg-[#1746b8] text-white text-[15px] font-extrabold cursor-pointer">
              Try Again
            </button>
          )}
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
    <svg viewBox="0 0 350 290" className="w-full block" role="img" aria-label="Top view drawn to scale, one grid square is 5 feet. Right-hander shown. Camera 1 is 15 feet to the first-base side, square to the middle of the stride. Camera 2 is 5 feet straight behind the rubber on the line to home. Home plate is 60.5 feet away to the right.">
      <g stroke="#1e3a8a" strokeWidth="1"><line x1="10" y1="0" x2="10" y2="290" /><line x1="55" y1="0" x2="55" y2="290" /><line x1="100" y1="0" x2="100" y2="290" /><line x1="145" y1="0" x2="145" y2="290" /><line x1="190" y1="0" x2="190" y2="290" /><line x1="235" y1="0" x2="235" y2="290" /><line x1="280" y1="0" x2="280" y2="290" /><line x1="325" y1="0" x2="325" y2="290" /><line x1="0" y1="10" x2="350" y2="10" /><line x1="0" y1="55" x2="350" y2="55" /><line x1="0" y1="100" x2="350" y2="100" /><line x1="0" y1="145" x2="350" y2="145" /><line x1="0" y1="190" x2="350" y2="190" /><line x1="0" y1="235" x2="350" y2="235" /><line x1="0" y1="280" x2="350" y2="280" /></g>
      <circle cx="113.5" cy="175" r="81" fill="#4a3b2d" />
      <path d="M121.6 40.0 L206.6 163.6 L36.6 163.6 Z" fill="#ffd447" fillOpacity="0.12" />
      <path d="M55.0 175.0 L149.6 101.1 L149.6 248.9 Z" fill="#5fd38d" fillOpacity="0.12" />
      <line x1="100" y1="175" x2="342" y2="175" stroke="#fff" strokeWidth="1.5" strokeDasharray="4 4" />
      <path d="M332 169 L342 175 L332 181" stroke="#fff" strokeWidth="2" fill="none" />
      <text x="342" y="195" textAnchor="end" fill="#c7d4f5" fontSize="11" fontWeight="800">Home · 60.5 ft</text>
      <rect x="97.8" y="166" width="4.5" height="18" fill="#fff" />
      <text x="106" y="196" fill="#fff" fontSize="10" fontWeight="800">Rubber</text>
      <circle cx="143.2" cy="175" r="4" fill="#ffd447" />
      <text x="149.2" y="167" fill="#ffd447" fontSize="10" fontWeight="800">Landing</text>
      <rect x="109.6" y="32.0" width="24" height="16" rx="4" fill="#ffd447" />
      <text x="137.6" y="44.0" fill="#ffd447" fontSize="12" fontWeight="900">1 · Side</text>
      <line x1="99.6" y1="40.0" x2="99.6" y2="175" stroke="#ffd447" strokeWidth="1.5" />
      <text x="105.6" y="111.5" textAnchor="start" fill="#ffd447" fontSize="12" fontWeight="900">15 ft</text>
      <rect x="47.0" y="163" width="16" height="24" rx="4" fill="#5fd38d" />
      <text x="55.0" y="207" textAnchor="middle" fill="#5fd38d" fontSize="12" fontWeight="900">2 · Behind</text>
      <line x1="55.0" y1="153" x2="100" y2="153" stroke="#5fd38d" strokeWidth="1.5" />
      <text x="77.5" y="148" textAnchor="middle" fill="#5fd38d" fontSize="12" fontWeight="900">5 ft</text>
      <text x="8" y="282" fill="#94a3b8" fontSize="10" fontWeight="700">Righty shown · lefty: camera 1 on the 3B side · grid = 5 ft</text>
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
        <svg viewBox="0 0 358 201" className="w-full block rounded-[18px]" role="img" aria-label="Drawn to scale: what the side camera sees at 1.0 times from 15 feet, phone sideways at hip height. A right-hander strides to the left toward home. Rubber at the right mark, landing spot at the left mark, the whole delivery inside the box.">
            <rect width="358" height="201" fill="#b9d7ef" />
            <rect y="157.0" width="358" height="44.0" fill="#5a4634" />
            <rect x="220.2" y="154.0" width="9" height="4" rx="1" fill="#fff" />
            <rect x="204.4" y="153.0" width="2" height="8" fill="#ffd447" /><rect x="185.5" y="153.0" width="2" height="8" fill="#ffd447" /><rect x="166.7" y="153.0" width="2" height="8" fill="#ffd447" /><rect x="147.9" y="153.0" width="2" height="8" fill="#ffd447" /><rect x="129.0" y="153.0" width="2" height="8" fill="#ffd447" /><rect x="110.2" y="153.0" width="2" height="8" fill="#ffd447" />
            <rect x="88.2" y="32.7" width="164.3" height="130.4" rx="8" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="7 5" />
            <line x1="0" y1="100.5" x2="358" y2="100.5" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 4" />
            <g stroke="#0f172a" strokeOpacity="0.85" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d="M159.9 82.1 L160.5 114.7 M160.5 114.7 L135.4 126.4 L125.9 152.5 L118.0 154.8 M160.5 114.7 L184.4 128.6 L210.7 137.8 L224.2 153.6 M172.4 82.1 L147.5 82.1 M172.4 82.1 L187.0 81.0 L189.3 66.3 M147.5 82.1 L128.3 84.4 L114.7 79.8" /></g>
            <circle cx="158.2" cy="69.7" r="7" fill="#0f172a" fillOpacity="0.85" />
            <path d="M24 186 L10 186 M16 180 L10 186 L16 192" stroke="#0b1c4d" strokeWidth="2.5" fill="none" />
            <text x="28" y="190" fontSize="11" fontWeight="900" fill="#fff">Home</text>
            <circle cx="224.2" cy="178" r="10" fill="#ffd447" /><text x="220.7" y="182" fontSize="11" fontWeight="900" fill="#0b1c4d">1</text>
            <circle cx="125.9" cy="178" r="10" fill="#ffd447" /><text x="122.4" y="182" fontSize="11" fontWeight="900" fill="#0b1c4d">2</text>
            <circle cx="250.5" cy="34.7" r="10" fill="#ffd447" /><text x="247.0" y="38.7" fontSize="11" fontWeight="900" fill="#0b1c4d">3</text>
            <circle cx="340" cy="100.5" r="10" fill="#5fd38d" /><text x="336.5" y="104.5" fontSize="11" fontWeight="900" fill="#0b1c4d">4</text>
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
      <div className="mx-3.5 mt-3 rounded-xl bg-blue-50 px-3.5 py-2.5 text-[13px] font-bold text-[#0b1c4d]">Phone sideways at hip height, 1.0× · square to the middle of the stride · Righty: 1B side, lefty: 3B side</div>
    </>
  )
}
function BackGuide() {
  return (
    <>
      <div className="mx-3.5 flex gap-3 items-center">
        <div className="shrink-0 p-[7px] rounded-[28px] bg-slate-900">
          <svg viewBox="0 0 170 302" className="w-[170px] block rounded-[22px]" role="img" aria-label="Drawn to scale: what the camera sees at 0.5 times from 5 feet behind the rubber, phone upright at hip height. The pitcher's back is centered, head to feet inside the box at leg lift, the rubber near the bottom and home plate small on the center line.">
            <rect width="170" height="302" fill="#b9d7ef" />
            <rect y="151.0" width="170" height="151.0" fill="#6a523c" />
            <path d="M85 151.0 L15.3 302 L154.7 302 Z" fill="#7c6046" />
            <rect x="83" y="155.0" width="4" height="2" fill="#fff" />
            <text x="104" y="159.0" fontSize="9" fontWeight="900" fill="#fff">‹ Home</text>
            <rect x="63.2" y="213.3" width="43.6" height="5" rx="1" fill="#fff" />
            <line x1="85" y1="0" x2="85" y2="302" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 4" />
            <rect x="40" y="13.3" width="90" height="211.0" rx="10" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="7 5" />
            <path d="M69.0 113.0 L101.0 113.0 L93.6 151.0 L76.4 151.0 Z" fill="#0f172a" fillOpacity="0.85" />
            <g stroke="#0f172a" strokeOpacity="0.85" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d="M79.9 150.0 L75.8 139.7 L78.8 166.4 M90.1 150.0 L91.6 179.8 L92.2 209.6" strokeWidth="9.2" /><path d="M70.2 115.0 L67.5 126.3 L81.9 127.4 M99.8 115.0 L102.5 126.3 L88.1 127.4" strokeWidth="6.2" /></g>
            <circle cx="85.0" cy="98.6" r="7.8" fill="#0f172a" fillOpacity="0.85" />
            <circle cx="30" cy="21.3" r="10" fill="#ffd447" /><text x="26.5" y="25.3" fontSize="11" fontWeight="900" fill="#0b1c4d">1</text>
            <circle cx="120.8" cy="216.3" r="10" fill="#ffd447" /><text x="117.3" y="220.3" fontSize="11" fontWeight="900" fill="#0b1c4d">2</text>
            <circle cx="85" cy="14" r="10" fill="#5fd38d" /><text x="81.5" y="18" fontSize="11" fontWeight="900" fill="#0b1c4d">3</text>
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
          <div className="p-2.5 rounded-xl bg-white text-[13px] font-extrabold">0.5× · Upright · Hip High</div>
        </div>
      </div>
      <div className="mx-3.5 mt-3 rounded-xl bg-blue-50 px-3.5 py-2.5 text-[13px] font-bold text-[#0b1c4d]">5 ft straight behind the rubber → 0.5× · 9+ ft back → 1.0× · Drawn to scale: he fills about half the screen at the start</div>
    </>
  )
}
