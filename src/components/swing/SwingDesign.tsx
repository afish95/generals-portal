'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, Lock, Upload } from 'lucide-react'
import AngleCheck from '@/components/mechanics/AngleCheck'
import { Foot, Group, Row } from '@/components/mechanics/SetupGuides'
import { CloseX } from '@/components/ui'
import { useBackClose } from '@/lib/backNav'
import { isGuest } from '@/lib/guest'
import { cleanAndFilterClip, sides, stretchClock, type Clip } from '@/lib/mechanics'
import { fpsOf, frameTimes } from '@/lib/mp4Times'
import { analyzeClip, loadPose, probeFps, videoFromFile } from '@/lib/pose'
import { averageOf, clockOff, contactBehind, findSwing, sideNumbers, swingAt, swingNumbers, wrongView, type Level, type SwingEv, type SwingRead, type Who } from '@/lib/swing'
import { usePageLock } from '@/lib/usePageLock'
import { PlateMap, SwingBehindPhoto, SwingSidePhoto } from './SwingGuides'
import SwingMark, { blastNumbers, marksFor, noBlast, type MarkKey, type Marks } from './SwingMark'
import SwingReplay, { swingScene } from './SwingReplay'
import SwingReport, { LevelPick } from './SwingReport'

type Step = 'setup' | 'side' | 'behind' | 'more' | 'reading' | 'fix' | 'mark' | 'report'
type Loaded = { video: HTMLVideoElement; url: string; fps: number; cuts: number[] | null; at: number }
type View = 'side' | 'front'
type Problem = { title: string; fix: string; /** he may use it anyway */ ok?: 'other' }

/**
 * Mechanics Check: Swing Design. The phones measure his body; Blast numbers are optional. Swing 1 is filmed from both phones
 * (3D replay and a First Look). Swings 2 and 3 need Phone #1; Phone #2 is a bonus. Then scores and the full fix list open. Nothing is saved yet, and videos never leave the phone.
 */
export default function SwingDesign({ athleteId, athleteName, onClose }: { athleteId: string; athleteName: string; onClose: () => void }) {
  const guest = isGuest(athleteId)
  const page = useRef<HTMLDivElement | null>(null)
  usePageLock(page)
  const [step, setStep] = useState<Step>('setup')
  const [ft, setFt] = useState(5)
  const [inch, setInch] = useState(10)
  const [bats, setBats] = useState<'R' | 'L'>('R')
  const [level, setLevel] = useState<Level>('hs')
  const [weight, setWeight] = useState('')
  const [vert, setVert] = useState('')
  const [ev, setEv] = useState('')
  const [side, setSide] = useState<Loaded | null>(null)
  const [front, setFront] = useState<Loaded | null>(null)
  const [opening, setOpening] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [progress, setProgress] = useState({ label: '', p: 0 })
  /** marked swings: the first keeps its video for the pictures and replay, later ones only until the next is added */
  const [swings, setSwings] = useState<Marks[]>([])
  const [mark, setMark] = useState<MarkKey>('load')
  const [reads, setReads] = useState<SwingRead[]>([])
  const [replay, setReplay] = useState(false)
  const [leave, setLeave] = useState(false)
  const files = useRef<Set<Loaded>>(new Set())
  const alive = useRef(true)
  /** the last swing whose video was let go: its marks can't be reopened */
  const [gone, setGone] = useState(-1)
  const now = swings.length - 1

  useEffect(() => {
    if (page.current) page.current.scrollTop = 0
  }, [step, mark])
  const key = `generals.swing.${athleteId}`
  useEffect(() => {
    alive.current = true
    try {
      const v = guest ? null : JSON.parse(localStorage.getItem(key) || localStorage.getItem(`generals.mech.${athleteId}`) || 'null')
      if (v) {
        setFt(v.ft ?? 5)
        setInch(v.inch ?? 10)
        if (v.bats) setBats(v.bats)
        if (v.level) setLevel(v.level)
        setWeight(v.weight ?? '')
        setVert(v.vert ?? '')
      }
    } catch {}
    loadPose().catch(() => {})
    const all = files.current
    return () => {
      alive.current = false
      all.forEach((l) => {
        l.video.remove()
        URL.revokeObjectURL(l.url)
      })
      all.clear()
    }
  }, [key, guest, athleteId])
  const remember = () => {
    try {
      if (!guest) localStorage.setItem(key, JSON.stringify({ ft, inch, bats, level, weight, vert }))
    } catch {}
  }
  const heightIn = ft * 12 + inch
  const num = (s: string, lo: number, hi: number) => (Number(s) >= lo && Number(s) <= hi ? Number(s) : undefined)
  const who: Who = { heightIn, weight: num(weight, 80, 330), vert: num(vert, 6, 50), ev: num(ev, 30, 125) }

  const close = () => (step === 'setup' ? onClose() : setLeave(true))
  useBackClose(close)
  useBackClose(() => setLeave(false), leave)

  /** Let go of a video right away: iPhones run out of video players if old ones pile up */
  const drop = (l: Loaded | null | undefined) => {
    if (!l) return
    files.current.delete(l)
    l.video.remove()
    URL.revokeObjectURL(l.url)
  }
  const openFile = async (file: File, at: number): Promise<Loaded> => {
    const video = await videoFromFile(file)
    const cuts = await frameTimes(file)
    const l = { video, url: video.src, cuts, fps: cuts ? fpsOf(cuts) : await probeFps(video), at }
    files.current.add(l)
    return l
  }
  /** Sideways clip = Phone #1, upright clip = Phone #2 */
  async function pick(list: File[]) {
    setErr(null)
    setOpening(true)
    try {
      const ls: Loaded[] = []
      for (const f of list.slice(0, 2)) ls.push(await openFile(f, ls.length + (side || front ? 1 : 0)))
      const wide = (l: Loaded) => l.video.videoWidth > l.video.videoHeight
      if (ls.length === 2) {
        drop(side)
        drop(front)
        const [a, b] = wide(ls[1]) && !wide(ls[0]) ? [ls[1], ls[0]] : ls
        setSide(a)
        setFront(b)
      } else if ((side && !front) || (!side && !front && !wide(ls[0]))) setFront(ls[0])
      else {
        if (side && front) {
          drop(front)
          setFront(null)
        }
        drop(side)
        setSide(ls[0])
      }
      if (list.length > 2) setErr(`You picked ${list.length} videos. Only the first two are here.`)
    } catch (e) {
      setErr(e instanceof Error ? e.message.replace('one pitch', 'one swing') : 'This video could not be opened.')
    } finally {
      setOpening(false)
    }
  }

  /** Read one video: a quick look finds the swing, then every frame around it */
  async function readOne(l: Loaded, view: View, label: string, base: number, share: number): Promise<{ clip: Clip; ev: SwingEv } | Problem> {
    const slow = l.fps < 90
    // 90 fps or more plays in real time. A slower file is a Slo-Mo export: guess how slow, then foot plant to contact settles it
    let ts = slow ? (l.video.duration > 9 ? 0.125 : 0.25) : 1
    for (let go = 0; ; go++) {
      const r = await analyzeClip(l.video, {
        timeScale: ts,
        cuts: l.cuts,
        fps: l.fps,
        world: true,
        throws: bats,
        find: {
          looks: Math.round(Math.max(24, Math.min(90, (l.video.duration * ts) / 0.06))),
          window: (look) => {
            const at = swingAt(look)
            return at == null ? null : [at - 0.98 / ts, at + 0.18 / ts]
          },
        },
        onProgress: (p) => alive.current && setProgress({ label, p: base + p * share }),
      })
      if (!r.diag.ok) return SAY[r.diag.code] ?? { title: r.diag.title, fix: r.diag.fix }
      const clip = cleanAndFilterClip(r.clip)
      const e = findSwing(clip, sides(bats), bats)
      if (slow && view === 'side') {
        const k = clockOff(clip, e)
        if (k !== 1 && go < 2) {
          ts *= k
          // the swing may have been read at the wrong spacing: read it again on the right clock
          if (l.video.duration * l.fps > 320 && l.fps / ts > 100) continue
          const c2 = stretchClock(clip, k)
          if (l.fps / ts < 100) return SLOW
          return { clip: c2, ev: findSwing(c2, sides(bats), bats) }
        }
        if (l.fps / ts < 100) return SLOW
      }
      return { clip, ev: e }
    }
  }

  async function run(skip?: 'other') {
    if (!side) return
    setStep('reading')
    setErr(null)
    setProblem(null)
    setProgress({ label: 'Loading pose tracker', p: 0 })
    const share = front ? 0.5 : 1
    const a = await readOne(side, 'side', front ? 'Reading Phone #1' : `Reading Swing ${swings.length + 1}`, 0, share)
    if (!alive.current) return
    const stop = (p: Problem) => (setProblem(p), setStep('fix'))
    if (!('clip' in a)) return stop({ ...a, title: `Phone #1: ${a.title}` })
    const bad = skip ? null : wrongView(a.clip, a.ev, bats)
    if (bad === 'away') return stop({ title: 'His back is to Phone #1', fix: `Film from the ${bats === 'R' ? '1B' : '3B'} side, so his chest faces the phone. If he bats ${bats === 'R' ? 'left' : 'right'}, change Bats in Set Up.`, ok: 'other' })
    if (bad === 'other') return stop({ title: `He looks like a ${bats === 'R' ? 'lefty' : 'righty'}`, fix: 'Change Bats in Set Up, or check that this is the Phone #1 video.', ok: 'other' })
    let behind: Marks['behind']
    if (front) {
      const b = await readOne(front, 'front', 'Reading Phone #2', 0.5, 0.5)
      if (!alive.current) return
      if (!('clip' in b)) return stop({ ...b, title: `Phone #2: ${b.title}` })
      behind = { clip: b.clip, video: front.video, ct: contactBehind(b.clip) }
    }
    setSwings([...swings, { clip: a.clip, video: side.video, ev: a.ev, behind, blast: noBlast() }])
    setMark('load')
    setStep('mark')
  }

  const readOf = (m: Marks): SwingRead => ({
    ...sideNumbers(m.clip, m.ev, bats, heightIn),
    ...(m.behind && swingNumbers(m.clip, m.ev, m.behind, swingScene(m.clip, m.ev, m.behind, bats, heightIn), bats)),
    ...blastNumbers(m.blast),
  })
  const finish = () => {
    setReads([...reads.slice(0, now), readOf(swings[now])])
    setStep('report')
  }
  /** Next swing: keep the first one (pictures, replay), let the middle one's video go */
  const another = () => {
    if (now > 0) {
      ;[swings[now].video, swings[now].behind?.video].forEach((v) => drop([...files.current].find((l) => l.video === v)))
      setGone(now)
      // its numbers are read: let the kept pictures go too
      const bare = (c: Clip): Clip => ({ ...c, frames: c.frames.map((f) => ({ ...f, shot: undefined })) })
      setSwings(swings.map((m, k) => (k === now ? { ...m, clip: bare(m.clip), behind: m.behind && { ...m.behind, clip: bare(m.behind.clip) } } : m)))
    }
    setSide(null)
    setFront(null)
    setErr(null)
    setStep('more')
  }
  const back = () => {
    setErr(null)
    if (step === 'side') setStep('setup')
    else if (step === 'behind') setStep('side')
    else if (step === 'more') setStep('report')
    else if (step === 'fix') setStep(swings.length ? 'more' : 'behind')
    else if (step === 'mark') {
      const list = marksFor(swings[now])
      const k = list.indexOf(mark)
      if (k > 0) setMark(list[k - 1])
      else {
        setSwings(swings.slice(0, -1))
        setStep(now > 0 ? 'more' : 'behind')
      }
    } else if (step === 'report') setStep('mark')
  }

  const avg = useMemo(() => averageOf(reads), [reads])
  const chest = bats === 'R' ? '1B' : '3B'
  const canBack = step !== 'setup' && step !== 'reading' && !(step === 'report' && gone === now)
  const backBtn = (dark = false) =>
    canBack && (
      <button type="button" onClick={back} className={`-ml-2 mr-1 h-9 pl-1 pr-2.5 rounded-full flex items-center gap-0.5 text-[15px] font-semibold cursor-pointer ${dark ? 'text-white' : 'text-[#1746b8]'}`}>
        <ChevronLeft className="w-5 h-5" strokeWidth={2.5} /> Back
      </button>
    )
  const top = (eyebrow: string, title: string, sub: string) => (
    <>
      <div className="sticky top-0 z-30 bg-[#f2f2f7] flex items-center justify-between px-4 pb-1" style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
        <span className="flex items-center">
          {backBtn()}
          <span className="text-[13px] font-semibold text-[#6d6d72]">{eyebrow}</span>
        </span>
        <CloseX onClick={close} />
      </div>
      <h2 className="text-[32px] font-bold tracking-[-.6px] px-4 pt-1.5 leading-tight">{title}</h2>
      <div className="text-[15px] text-[#6d6d72] px-4 pb-3.5">{sub}</div>
    </>
  )
  const dark = (title: string) => (
    <div className="sticky top-0 z-30 flex items-center px-4 pb-2 bg-[#0b1020]" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      {backBtn(true)}
      <div className="flex-1 text-2xl font-black tracking-tight">{title}</div>
      <CloseX onClick={close} tone="dark" />
    </div>
  )
  const main = 'w-full min-h-[50px] rounded-[14px] bg-[#1746b8] text-white text-[17px] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:bg-slate-400'
  const foot = { paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }
  const alert = err && <div role="alert" className="mx-4 mt-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-semibold text-red-800">{err}</div>
  const chooser = (label: string, strong: boolean) => (
    <label className={strong && !opening ? main : `w-full min-h-[50px] rounded-[14px] text-[17px] font-semibold flex items-center justify-center gap-2 ${opening ? 'bg-slate-400 text-white' : 'bg-white text-[#1746b8] cursor-pointer'}`}>
      <Upload className="w-5 h-5" /> {opening ? 'Opening Video…' : label}
      <input
        type="file"
        accept="video/*"
        multiple
        disabled={opening}
        className="sr-only"
        onChange={(e) => {
          const fs = Array.from(e.target.files || [])
          e.target.value = ''
          if (fs.length) pick(fs)
        }}
      />
    </label>
  )
  const field = (id: string, label: string, sub: string, unit: string, v: string, set: (s: string) => void) => (
    <label htmlFor={id} className="flex items-center gap-3 py-2 pr-4 min-h-[46px]">
      <span className="flex-1 text-base">
        {label}
        <span className="block text-[13px] text-[#6d6d72]">{sub}</span>
      </span>
      <input id={id} type="number" inputMode="decimal" placeholder={unit} value={v} onChange={(e) => set(e.target.value)} className="w-24 h-10 rounded-lg bg-[#f2f2f7] text-[17px] font-semibold text-center" />
    </label>
  )

  const check = (
    <AngleCheck
      clips={([['side', side], ['front', front]] as const).flatMap(([view, l]) => (l ? [{ url: l.url, view, wide: l.video.videoWidth > l.video.videoHeight, seconds: l.video.duration, at: l.at }] : [])).sort((a, b) => a.at - b.at)}
      onPick={() => (setSide(front), setFront(side))}
    />
  )

  let body: React.ReactNode = null
  if (step === 'setup')
    body = (
      <div className="min-h-full flex flex-col bg-[#f2f2f7] text-black">
        {top('Mechanics Check · Hitters', 'Swing Design', `${athleteName} · Takes about 5 minutes`)}
        <Group>
          <div className="flex items-center gap-2 py-2 pr-4 min-h-[46px]">
            <span className="flex-1 text-base">Bats</span>
            <div role="radiogroup" aria-label="Bats" className="flex w-[150px] p-0.5 rounded-[9px] bg-[#e3e3e8]">
              {(['R', 'L'] as const).map((t) => (
                <button key={t} type="button" role="radio" aria-checked={bats === t} onClick={() => setBats(t)} className={`flex-1 h-9 rounded-[7px] text-[13px] font-semibold cursor-pointer ${bats === t ? 'bg-white shadow-sm' : ''}`}>
                  {t === 'R' ? 'Right' : 'Left'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 py-2 pr-4 min-h-[46px]">
            <span className="flex-1 text-base">Compare to</span>
            <LevelPick value={level} onChange={setLevel} />
          </div>
          <div className="flex items-center gap-2 py-2 pr-4 min-h-[46px]">
            <span className="flex-1 text-base">Height</span>
            <select aria-label="Feet" value={ft} onChange={(e) => setFt(Number(e.target.value))} className="h-10 rounded-lg bg-[#f2f2f7] px-2 text-base text-[#3c3c43]">
              {[4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} ft</option>)}
            </select>
            <select aria-label="Inches" value={inch} onChange={(e) => setInch(Number(e.target.value))} className="h-10 rounded-lg bg-[#f2f2f7] px-2 text-base text-[#3c3c43]">
              {Array.from({ length: 12 }, (_, n) => <option key={n} value={n}>{n} in</option>)}
            </select>
          </div>
          {field('sd-weight', 'Weight', 'For bat speed potential · optional', 'lb', weight, setWeight)}
          {field('sd-vert', 'Vertical jump', 'For power · optional', 'in', vert, setVert)}
        </Group>
        <Group label="Where to Put the Phones">
          <div className="!ml-0"><PlateMap bats={bats} /></div>
        </Group>
        <Foot>Drawn to scale. Both phones go behind a net.</Foot>
        <Group label="How It Works">
          <Row n={1} title="Film swing 1 from both spots" sub="Front toss, Slo-Mo at 240 fps" />
          <Row n={2} title="Film swings 2 and 3 from Phone #1" sub="Phone #2 as well makes the Swing numbers better" />
          <Row n={3} title="Check the moments" sub="Load, foot plant, contact" />
          <Row n={4} title="See what to fix today" />
        </Group>
        <Foot>Have a Blast? Put it on the bat. You can add its numbers for each swing.</Foot>
        <div className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-[#6d6d72]"><Lock className="w-3.5 h-3.5" /> Videos stay on your phone</div>
        <div className="mt-auto p-4" style={foot}>
          <button type="button" onClick={() => (remember(), setStep('side'))} className={main}>Continue</button>
        </div>
      </div>
    )
  else if (step === 'side')
    body = (
      <div className="min-h-full flex flex-col bg-[#f2f2f7] text-black">
        {top('Phone #1 of 2', 'Chest Side', `Across the plate from him · ${bats === 'R' ? 'Righty' : 'Lefty'}: ${chest} side`)}
        <SwingSidePhoto bats={bats} />
        <Group label="Check Before You Film">
          <Row n={1} title="Whole body and full bat in the box" sub="Even at the end of the swing" />
          <Row n={2} title="Ground under his feet and the plate in view" />
          <Row n={3} title="Hip high, level, lens in a gap in the net" />
        </Group>
        <Group label="Phone">
          <Row title="Distance" value="13 ft from the plate" />
          <Row title="Hold" value="Sideways, on a tripod" />
          <Row title="Video" value="Slo-Mo, 240 fps" />
          <Row title="Light" value="The brighter the better" />
          <Row title="Clothes" value="Fitted shirt, tucked in" />
        </Group>
        <Foot>Don’t move this phone between swings. Start filming before his load and stop after his finish.</Foot>
        <div className="mt-auto p-4" style={foot}><button type="button" onClick={() => setStep('behind')} className={main}>Next</button></div>
      </div>
    )
  else if (step === 'behind')
    body = (
      <div className="min-h-full flex flex-col bg-[#f2f2f7] text-black">
        {top('Phone #2 of 2', 'Behind', 'Looking at the pitcher from behind him')}
        <div className="flex gap-3.5 px-4">
          <SwingBehindPhoto bats={bats} />
          <div className="flex-1 self-start bg-white rounded-xl overflow-hidden divide-y divide-[#d1d1d6]/70 [&>*]:ml-3">
            <Row n={1} title="Head to feet, plus the bat" />
            <Row n={2} title="Plate in view" />
          </div>
        </div>
        <Group label="Phone">
          <Row title="Distance" value="12 ft behind him" />
          <Row title="Hold" value="Upright, chest high" />
          <Row title="Video" value="Slo-Mo, 240 fps" />
        </Group>
        <Foot>Same swing as Phone #1. This one checks his posture and makes the 3D replay accurate.</Foot>
        <Group label="Exit Velo">{field('sd-ev', 'Hardest ball today', 'Optional', 'mph', ev, setEv)}</Group>
        {alert}
        <div className="mt-auto p-4 space-y-2" style={foot}>
          {(side || front) && check}
          {side && front && <button type="button" disabled={opening} onClick={() => run()} className={main}>Read Videos</button>}
          {chooser(side && !front ? 'Choose the Phone #2 Video' : front && !side ? 'Choose the Phone #1 Video' : side ? 'Choose Different Videos' : 'Choose Both Videos', !(side && front))}
          {side && !front && !opening && (
            <button type="button" onClick={() => run()} className="w-full min-h-11 text-[15px] font-semibold text-[#1746b8] cursor-pointer">Use Phone #1 Only (no Swing score)</button>
          )}
        </div>
      </div>
    )
  else if (step === 'more')
    body = (
      <div className="min-h-full flex flex-col bg-[#f2f2f7] text-black">
        {top('Phone #1, same spot', `Swing ${swings.length + 1} of 3`, 'One more swing, filmed the same way')}
        <SwingSidePhoto bats={bats} />
        <Foot>Phone #2 is optional here. Add its video too for better posture and front leg numbers.</Foot>
        {alert}
        <div className="mt-auto p-4 space-y-2" style={foot}>
          {(side || front) && check}
          {side && <button type="button" disabled={opening} onClick={() => run()} className={main}>Read Video</button>}
          {chooser(side ? 'Choose Different Videos' : `Choose the Swing ${swings.length + 1} Video`, !side)}
        </div>
      </div>
    )
  else if (step === 'reading')
    body = (
      <div className="min-h-full flex flex-col bg-[#0b1020] text-white">
        {dark('Reading Video')}
        <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
          <div className="w-full max-w-md h-2 rounded-full bg-white/15 overflow-hidden" role="progressbar" aria-valuenow={Math.round(progress.p * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-white transition-[width]" style={{ width: `${Math.round(progress.p * 100)}%` }} />
          </div>
          <div className="mt-3 text-sm font-extrabold">{progress.label}</div>
          <div className="mt-1 text-xs font-bold text-slate-400">Keep this screen open</div>
        </div>
      </div>
    )
  else if (step === 'fix' && problem)
    body = (
      <div className="min-h-full flex flex-col bg-[#f2f2f7] text-black">
        {top('Mechanics Check · Hitters', 'Fix a Video', '')}
        <div className="mx-4 bg-white rounded-xl p-4">
          <div className="text-lg font-bold">{problem.title}</div>
          <p className="text-[15px] text-[#3c3c43] mt-1 leading-snug">{problem.fix}</p>
        </div>
        <div className="mt-auto p-4 space-y-2" style={foot}>
          <button type="button" onClick={() => setStep(swings.length ? 'more' : 'behind')} className={main}>Choose Another Video</button>
          <button type="button" onClick={() => run(problem.ok)} className="w-full min-h-[50px] rounded-[14px] bg-white text-[#1746b8] text-[17px] font-semibold cursor-pointer">{problem.ok ? 'Use It Anyway' : 'Try Again'}</button>
          {problem.ok && !swings.length && <button type="button" onClick={() => setStep('setup')} className="w-full min-h-11 text-[15px] font-semibold text-[#1746b8] cursor-pointer">Go to Set Up</button>}
        </div>
      </div>
    )
  else if (step === 'mark' && swings[now])
    body = <SwingMark key={now} m={swings[now]} step={mark} bats={bats} swing={now + 1} header={dark('Mark Video')} onStep={setMark} onChange={(m) => setSwings((s) => s.map((x, k) => (k === now ? m : x)))} onDone={finish} />
  else if (step === 'report' && reads.length)
    body = (
      <div className="min-h-full bg-slate-100 text-slate-900">
        <div className="sticky top-0 z-30 bg-[#1746b8] text-white flex items-center px-4 pb-1" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
          {backBtn(true)}
          <div className="flex-1" />
          <CloseX onClick={close} tone="dark" />
        </div>
        <SwingReport name={athleteName} date={new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} bats={bats} level={level} onLevel={setLevel} who={who} avg={avg} reads={reads} figures={{ clip: swings[0].clip, ev: swings[0].ev, behind: swings[0].behind }} onReplay={() => setReplay(true)} onAnother={reads.length < 3 ? another : undefined} />
        {replay && <SwingReplay clip={swings[0].clip} ev={swings[0].ev} behind={swings[0].behind} bats={bats} heightIn={heightIn} onClose={() => setReplay(false)} />}
      </div>
    )

  return createPortal(
    <div ref={page} className="gen-page fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-100">
      {body}
      {leave && (
        <div className="fixed inset-0 z-[95] bg-black/50 flex items-center justify-center p-8" role="alertdialog" aria-modal="true" aria-labelledby="swing-x-title">
          <div className="w-full max-w-[290px] bg-white/95 backdrop-blur rounded-[14px] text-center text-black overflow-hidden">
            <div className="px-4 pt-5 pb-4">
              <div id="swing-x-title" className="text-[17px] font-semibold">Are You Sure?</div>
              <p className="text-[13px] text-[#3c3c43] mt-1">{reads.length ? 'This report isn’t saved. Leaving loses it.' : 'Leaving now loses these videos and marks.'}</p>
            </div>
            <div className="grid grid-cols-2 border-t border-[#d1d1d6]">
              <button type="button" onClick={() => setLeave(false)} className="h-11 text-[17px] text-[#1746b8] font-semibold border-r border-[#d1d1d6] cursor-pointer">Stay</button>
              <button type="button" onClick={onClose} className="h-11 text-[17px] text-[#ff3b30] cursor-pointer">Leave</button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}

const SLOW: Problem = { title: 'This isn’t a Slo-Mo video', fix: 'Film in Slo-Mo at 240 fps (Settings › Camera › Record Slo-mo). Normal video doesn’t have enough frames to find foot plant and contact.' }
/** The reader's messages were written for pitchers */
const SAY: Record<string, Problem | undefined> = {
  short: { title: 'The clip is too short', fix: 'Start filming before his load and stop after his finish.' },
  long: { title: 'The clip is too long', fix: 'Trim it to one swing in Photos (Edit, drag the ends), then choose it again.' },
  nobody: { title: 'The hitter wasn’t found', fix: 'Make sure he’s lit well, fills about half the screen, and the net isn’t in focus in front of him.' },
  small: { title: 'He’s too small on screen', fix: 'Move closer or zoom in so he fills about half the screen height.' },
  cutoff: { title: 'Part of him leaves the picture', fix: 'Back up, or switch to 0.5×, so his whole body stays in the picture.' },
}
