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
        {header(isSide ? 'PHONE LOCATION #1 OF 2' : 'PHONE LOCATION #2 OF 2', isSide ? 'Chest Side' : 'Behind')}
        {dots(2)}
        {isSide ? <SideGuide throws={throws} /> : <BackGuide throws={throws} />}
        {err && <div className="mx-3.5 mt-3 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-bold text-red-800">{err}</div>}
        <div className="mt-auto p-3.5 space-y-2" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
          {!isSide && (
            <button type="button" onClick={() => setStep('side')} className="w-full text-sm font-extrabold text-slate-500 py-1 cursor-pointer">
              ‹ Back to Phone Location #1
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
                  <span className="flex-1 text-[15px] font-black">{k === 'side' ? 'Phone Location #1 · Chest Side' : 'Phone Location #2 · Behind'}</span>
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
    <svg viewBox="0 0 340 300" className="w-full block" role="img" aria-label="Top view drawn to scale. Righty shown with home plate at the bottom. Phone Location 1, Chest Side, is on the third base side about 10 feet from the landing spot, square to it. Phone Location 2 is about 5 feet behind the rubber, a step to the open side. For a lefty, flip to the first base side.">
<rect width="340" height="300" fill="#4f9b4c" />
<g stroke="#5aa957" strokeWidth="18"><line x1="0" y1="9" x2="340" y2="9" /><line x1="0" y1="45" x2="340" y2="45" /><line x1="0" y1="81" x2="340" y2="81" /><line x1="0" y1="117" x2="340" y2="117" /><line x1="0" y1="153" x2="340" y2="153" /><line x1="0" y1="189" x2="340" y2="189" /><line x1="0" y1="225" x2="340" y2="225" /><line x1="0" y1="261" x2="340" y2="261" /><line x1="0" y1="297" x2="340" y2="297" /></g>
<circle cx="170" cy="83.5" r="81" fill="#a8572f" />
<rect x="158" y="68" width="24" height="4" fill="#fff" />
<text x="186" y="74" fontSize="10" fontWeight="800" fill="#fff">Rubber</text>
<line x1="170" y1="74" x2="170" y2="292" stroke="#fff" strokeWidth="1.5" strokeDasharray="4 4" />
<path d="M164 282 L170 292 L176 282" stroke="#fff" strokeWidth="2" fill="none" />
<text x="178" y="290" fontSize="11" fontWeight="800" fill="#fff">Home · 60.5 ft</text>
<circle cx="170" cy="119.5" r="4" fill="#ffd447" stroke="#0b1c4d" strokeWidth="1.5" />
<text x="177" y="123.5" fontSize="10" fontWeight="800" fill="#ffd447">Landing</text>
<path d="M74 119.5 L182 59.5 L182 179.5 Z" fill="#ffd447" fillOpacity="0.16" />
<path d="M161 25 L121 159.5 L201 159.5 Z" fill="#5fd38d" fillOpacity="0.16" />
<line x1="82" y1="119.5" x2="164" y2="119.5" stroke="#ffd447" strokeWidth="1.5" />
<text x="122.0" y="114.5" textAnchor="middle" fontSize="11" fontWeight="900" fill="#ffd447">~10 ft</text>
<rect x="66" y="107.5" width="16" height="24" rx="4" fill="#ffd447" stroke="#0b1c4d" strokeWidth="1.5" />
<text x="74" y="147.5" textAnchor="middle" fontSize="11" fontWeight="900" fill="#ffd447">Phone Location #1</text>
<text x="74" y="160.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff">Chest Side</text>
<line x1="161" y1="35" x2="161" y2="67" stroke="#5fd38d" strokeWidth="1.5" />
<text x="155" y="57.5" textAnchor="end" fontSize="11" fontWeight="900" fill="#5fd38d">~5 ft</text>
<rect x="149" y="17" width="24" height="16" rx="4" fill="#5fd38d" stroke="#0b1c4d" strokeWidth="1.5" />
<text x="145" y="29" textAnchor="end" fontSize="11" fontWeight="900" fill="#5fd38d">Phone Location #2</text><text x="145" y="42" textAnchor="end" fontSize="10" fontWeight="800" fill="#fff">Behind</text>
<text x="8" y="16" fontSize="10" fontWeight="900" fill="#fff">3B Side</text>
<text x="332" y="16" textAnchor="end" fontSize="10" fontWeight="900" fill="#fff">1B Side</text>
<line x1="250" y1="250" x2="295" y2="250" stroke="#fff" strokeWidth="3" />
<text x="272.5" y="244" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff">5 ft</text>
</svg>
  )
}

const Badge = ({ n, green = false }: { n: number; green?: boolean }) => (
  <span className={`w-[22px] h-[22px] shrink-0 rounded-full text-[11px] font-black flex items-center justify-center text-[#0b1c4d] ${green ? 'bg-[#5fd38d]' : 'bg-[#ffd447]'}`}>{n}</span>
)
function SideGuide({ throws }: { throws: 'R' | 'L' }) {
  const open = throws === 'R' ? '3B' : '1B'
  return (
    <>
      <div className="mx-3.5 p-2 rounded-[26px] bg-slate-900">
        <svg viewBox="0 0 960 540" className="w-full block rounded-[18px]" role="img" aria-label="Phone Location 1, Chest Side. Phone sideways about hip high, on the side the pitcher's chest faces at set, about 10 feet from the landing spot. The pitcher faces the phone at set and strides to the right toward home. Rubber, landing spot and the whole delivery inside the box.">
<defs><linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9cc9ee" /><stop offset="1" stopColor="#d7ebf8" /></linearGradient></defs>
<rect width="960" height="540" fill="url(#sky1)" />
<path d="M0 150 Q80 70 170 120 Q250 40 340 110 Q440 50 540 105 Q640 45 740 110 Q840 60 960 120 L960 230 L0 230 Z" fill="#3f7d4a" />
<rect y="215" width="960" height="325" fill="#5fae5a" />
<path d="M0 300 L960 270" stroke="#6fbe68" strokeWidth="26" />
<path d="M30 540 L95 352 Q300 318 560 322 Q760 326 870 370 L960 418 L960 540 Z" fill="#a8572f" />
<path d="M95 352 Q300 318 560 322 Q700 324 790 340" stroke="#c46a3c" strokeWidth="6" fill="none" />
<path d="M700 330 Q820 360 960 440" stroke="#8d4524" strokeWidth="4" fill="none" strokeDasharray="10 8" />
<text x="820" y="400" fontSize="22" fontWeight="800" fill="#fff" fillOpacity="0.85" transform="rotate(20 820 400)">slopes down</text>
<path d="M287 374 L330 374 L298 440 L258 440 Z" fill="#fff" />
<circle cx="628" cy="422" r="11" fill="#ffd447" stroke="#0b1c4d" strokeWidth="3" />
<rect x="200" y="22" width="500" height="440" rx="18" fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="18 12" />
<line x1="0" y1="238" x2="960" y2="238" stroke="#10b981" strokeWidth="4" strokeDasharray="8 10" />
<g opacity="0.7" fill="#ffffff" stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round"><path d="M484 156 L566 160 L556 278 L498 274 Z" strokeWidth="10.0" /><path d="M482 158 L440 166 L402 112" fill="none" strokeWidth="14.0" /><path d="M566 162 L598 198 L622 190" fill="none" strokeWidth="14.0" /><path d="M552 276 L612 330 L628 412 L662 428" fill="none" strokeWidth="21.0" /><path d="M502 272 L430 338 L372 380 L350 396" fill="none" strokeWidth="21.0" /><path d="M522 126 L524 156" fill="none" strokeWidth="15.0" /><circle cx="522" cy="104" r="23" stroke="none" /><circle cx="624" cy="188" r="15" fill="#7a4a22" stroke="none" /></g>
<g opacity="0.94" fill="#0f172a" stroke="#0f172a" strokeLinecap="round" strokeLinejoin="round"><path d="M314 104 L398 104 L388 244 L328 244 Z" strokeWidth="10.0" /><path d="M312 108 L298 165 L336 190" fill="none" strokeWidth="15.0" /><path d="M400 108 L412 165 L346 190" fill="none" strokeWidth="15.0" /><path d="M336 240 L340 310 L343 376 L347 392" fill="none" strokeWidth="22.0" /><path d="M380 240 L380 310 L380 372 L386 390" fill="none" strokeWidth="22.0" /><path d="M352 70 L354 104" fill="none" strokeWidth="16.0" /><circle cx="353" cy="46" r="25" stroke="none" /><circle cx="341" cy="186" r="20" fill="#7a4a22" stroke="none" /></g>
<path d="M860 500 L930 500 M912 484 L930 500 L912 516" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" />
<text x="850" y="510" textAnchor="end" fontSize="28" fontWeight="900" fill="#fff">Home</text>
<circle cx="232" cy="470" r="24" fill="#ffd447" stroke="#0b1c4d" strokeWidth="3" /><text x="232" y="479" textAnchor="middle" fontSize="26" fontWeight="900" fill="#0b1c4d">1</text><circle cx="628" cy="478" r="24" fill="#ffd447" stroke="#0b1c4d" strokeWidth="3" /><text x="628" y="487" textAnchor="middle" fontSize="26" fontWeight="900" fill="#0b1c4d">2</text><circle cx="700" cy="30" r="24" fill="#ffd447" stroke="#0b1c4d" strokeWidth="3" /><text x="700" y="39" textAnchor="middle" fontSize="26" fontWeight="900" fill="#0b1c4d">3</text><circle cx="930" cy="238" r="24" fill="#5fd38d" stroke="#0b1c4d" strokeWidth="3" /><text x="930" y="247" textAnchor="middle" fontSize="26" fontWeight="900" fill="#0b1c4d">4</text>
</svg>
      </div>
      <div className="mx-3.5 mt-3 grid grid-cols-2 gap-2">
        {[
          [1, 'Rubber'],
          [2, 'Landing Spot'],
          [3, 'Whole Body in Box'],
          [4, 'Hip High, Level'],
        ].map(([n, t]) => (
          <div key={t} className="flex items-center gap-2 p-2.5 rounded-xl bg-white">
            <Badge n={n as number} green={n === 4} />
            <span className="text-[13px] font-extrabold">{t}</span>
          </div>
        ))}
      </div>
      <div className="mx-3.5 mt-3 rounded-xl bg-blue-50 px-3.5 py-2.5 text-[13px] font-bold text-[#0b1c4d] leading-snug">
        <div className="font-black">Chest Side = the side his chest faces at set</div>
        <div>{throws === 'R' ? 'Righty' : 'Lefty'}: stand on the {open} side · about 10 ft from the landing spot, square to it · phone sideways · 0.5× if he doesn’t fit</div>
        <div className="mt-1 text-slate-600">Keep teammates out of the frame{throws === 'L' ? ' · drawing shows a righty, flip it for a lefty' : ''}</div>
      </div>
    </>
  )
}
function BackGuide({ throws }: { throws: 'R' | 'L' }) {
  const open = throws === 'R' ? '3B' : '1B'
  return (
    <>
      <div className="mx-3.5 flex gap-3 items-center">
        <div className="shrink-0 p-[7px] rounded-[28px] bg-slate-900">
          <svg viewBox="0 0 540 960" className="w-[170px] block rounded-[22px]" role="img" aria-label="Phone Location 2, Behind. Phone upright about chest high, about 5 feet behind the rubber and a step to the open side. The pitcher is in side profile looking at home, head to feet in frame, home plate visible in the distance.">
<defs><linearGradient id="sky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b8d3ea" /><stop offset="1" stopColor="#e5eef6" /></linearGradient></defs>
<rect width="540" height="960" fill="url(#sky2)" />
<path d="M0 420 Q60 330 150 380 Q230 290 330 360 Q420 280 540 350 L540 470 L0 470 Z" fill="#3f7d4a" />
<rect y="455" width="540" height="505" fill="#5fae5a" />
<path d="M262 455 L298 455 L470 700 L90 700 Z" fill="#c9a77d" />
<rect x="252" y="408" width="56" height="46" fill="#1746b8" />
<path d="M272 466 L288 466 L288 472 L280 477 L272 472 Z" fill="#fff" />
<text x="280" y="510" textAnchor="middle" fontSize="24" fontWeight="900" fill="#fff">Home</text>
<path d="M0 960 L0 690 Q270 650 540 690 L540 960 Z" fill="#a8572f" />
<path d="M0 690 Q270 650 540 690" stroke="#c46a3c" strokeWidth="6" fill="none" />
<path d="M150 870 L385 870 L395 900 L140 900 Z" fill="#fff" />
<line x1="280" y1="0" x2="280" y2="960" stroke="#10b981" strokeWidth="4" strokeDasharray="8 10" />
<rect x="120" y="210" width="250" height="696" rx="22" fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="18 12" />
<g opacity="0.94" fill="#0f172a" stroke="#0f172a" strokeLinecap="round" strokeLinejoin="round"><path d="M143 312 L199 318 L207 545 L147 548 Z" strokeWidth="10.0" /><path d="M175 550 L195 665 L191 805 L245 830" fill="none" strokeWidth="30.0" /><path d="M165 550 L169 668 L161 808 L213 842" fill="none" strokeWidth="30.0" /><path d="M175 335 L165 440 L217 470" fill="none" strokeWidth="20.0" /><path d="M167 292 L169 318" fill="none" strokeWidth="22.0" /><circle cx="167" cy="262" r="31" stroke="none" /><circle cx="227" cy="468" r="30" fill="#7a4a22" stroke="none" /></g>
<circle cx="120" cy="210" r="30" fill="#ffd447" stroke="#0b1c4d" strokeWidth="3" /><text x="120" y="222" textAnchor="middle" fontSize="32" fontWeight="900" fill="#0b1c4d">1</text><circle cx="420" cy="885" r="30" fill="#ffd447" stroke="#0b1c4d" strokeWidth="3" /><text x="420" y="897" textAnchor="middle" fontSize="32" fontWeight="900" fill="#0b1c4d">2</text><circle cx="280" cy="600" r="30" fill="#5fd38d" stroke="#0b1c4d" strokeWidth="3" /><text x="280" y="612" textAnchor="middle" fontSize="32" fontWeight="900" fill="#0b1c4d">3</text>
</svg>
        </div>
        <div className="flex-1 flex flex-col gap-2">
          {[
            [1, 'Head to Feet'],
            [2, 'Rubber at Bottom'],
            [3, 'Home Plate in View'],
          ].map(([n, t]) => (
            <div key={t} className="flex items-center gap-2 p-2.5 rounded-xl bg-white">
              <Badge n={n as number} green={n === 3} />
              <span className="text-[13px] font-extrabold leading-tight">{t}</span>
            </div>
          ))}
          <div className="p-2.5 rounded-xl bg-white text-[13px] font-extrabold">1.0× · Upright · Chest High</div>
        </div>
      </div>
      <div className="mx-3.5 mt-3 rounded-xl bg-blue-50 px-3.5 py-2.5 text-[13px] font-bold text-[#0b1c4d] leading-snug">
        <div className="font-black">You see his side, looking at home</div>
        <div>About 5 ft behind the rubber, a step to the {open} side · a fence in front is OK · 0.5× if his head or feet get cut off</div>
      </div>
    </>
  )
}
