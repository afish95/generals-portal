'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useRef, useState } from 'react'
import { usePageLock } from '@/lib/usePageLock'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Lock, Undo2, Upload, X } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { createClient } from '@/lib/supabase'
import GuestNote from '@/components/GuestNote'
import { isGuest, isTest } from '@/lib/guest'
import { notifySaved } from '@/lib/feedback'
import { fitRubber } from '@/lib/rubber'
import LaybackStep, { type LaybackMark } from './LaybackStep'
import { keepSpot, takeProof } from './proof'
import RubberStep, { nudgeFor, type RubberMark } from './RubberStep'
import { fpsOf, frameTimes } from '@/lib/mp4Times'
import { analyzeClip, loadPose, paintMoment, probeFps, videoFromFile, type Analyzed, type Diagnosis } from '@/lib/pose'
import {
  clipHeightPx,
  MECH_SINCE,
  autoClockFix,
  clockFix,
  FP_BR_MIN,
  PKH_BR_MIN,
  nearestFrame,
  prepareClips,
  shiftEvents,
  stretchClock,
  torsoLean,
  footAndNose,
  laybackAt,
  stillClip,
  lookAt,
  mixUp,
  frontMetrics,
  offFrame,
  ki,
  packClip,
  sideMetrics,
  strideOnMound,
  PITCH_TYPES,
  type PitchType,
  sides,
  bucketResults,
  type Clip,
  type Events,
  type MechResult,
  type Proof,
  type Metrics,
  gradeCheck,
} from '@/lib/mechanics'
import MechReport, { libraryFor } from './MechReport'
import { DRILL_CARDS, buildPlan, focusOf, planDrills, planWhy } from '@/lib/mechPlan'
import MechReplay from './MechReplay'
import AngleCheck from './AngleCheck'
import FixVideo, { type FixCard } from './FixVideo'
import { picSize } from './usePicView'
import { callApi } from '@/lib/api'
import { BehindPhoto, ChestSidePhoto, Foot, Group, MoundMap, Row } from './SetupGuides'

type Step = 'setup' | 'side' | 'front' | 'analyzing' | 'fix' | 'mark' | 'report' | 'replay'
type Loaded = { file: File; url: string; video: HTMLVideoElement; fps: number; /** when each picture shows, from the file */ cuts?: number[] | null; timeScale: number; /** speed not known yet: worked out from the delivery */ auto?: boolean; /** pick order, so the previews stay put when the angles are swapped */ at?: number }
const MARKS: { view: 'side' | 'front'; ev: keyof Events; label: string; full: string; cam: string }[] = [
  { view: 'side', ev: 'pkh', label: 'PKH', full: 'Peak Knee Height', cam: 'Phone Location #1' },
  { view: 'side', ev: 'fp', label: 'FP', full: 'Foot Plant', cam: 'Phone Location #1' },
  { view: 'side', ev: 'br', label: 'BR', full: 'Ball Release', cam: 'Phone Location #1' },
  { view: 'front', ev: 'fp', label: 'FP', full: 'Foot Plant · Behind', cam: 'Phone Location #2' },
]
/** The step after the key moments: the rubber's corners */
const RUBBER_MARK = MARKS.length
/** Last: his arm at full layback */
const LAY_MARK = RUBBER_MARK + 1
type Warn = { text: string; mark: number }
const today = () => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const ok = (v: number | undefined, lo: number, hi: number) => (v != null && isFinite(v) && v >= lo && v <= hi ? v : undefined)

/** Training Tools → Mechanics Check: two Slo-Mo uploads → auto dots → Driveline-graded report card. */
export default function MechanicsCheck({ athleteId, athleteName, onClose, onSaved }: { athleteId: string; athleteName: string; onClose: () => void; onSaved?: () => void }) {
  const guest = isGuest(athleteId)
  const practice = guest || isTest({ full_name: athleteName })
  const [step, setStep] = useState<Step>('setup')
  // every step opens at the top, not wherever the last one was scrolled to
  const page = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (page.current) page.current.scrollTop = 0
  }, [step])
  const [ft, setFt] = useState(6)
  const [inch, setInch] = useState(0)
  const [throws, setThrows] = useState<'R' | 'L'>('R')
  const [side, setSide] = useState<Loaded | null>(null)
  const [front, setFront] = useState<Loaded | null>(null)
  const [ask, setAsk] = useState<{ view: 'side' | 'front'; l: Loaded } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)
  const [reads, setReads] = useState<{ side?: Clip; front?: Clip }>({})
  const [diags, setDiags] = useState<{ side?: Diagnosis; front?: Diagnosis }>({})
  const done = useRef(new Map<string, Analyzed>())
  /** What the app put right by itself, shown on the next screen. back = the Throws setting to go back to */
  const [note, setNote] = useState<{ text: string; back?: 'R' | 'L' } | null>(null)
  /** The person said to use it as it is: stop checking that for these videos */
  const okd = useRef({ hand: false, angle: false })
  /** The hand on his last check or Movement Screen */
  const [known, setKnown] = useState<'R' | 'L' | null>(null)
  const frontTouched = useRef(false)
  /** seconds from Phone #1's clock to Phone #2's */
  const offset = useRef(0)
  const [progress, setProgress] = useState({ label: '', p: 0 })
  const [clips, setClips] = useState<{ side: Clip; front: Clip } | null>(null)
  const [ev, setEv] = useState<{ side: Events; front: Events } | null>(null)
  const [mark, setMark] = useState(0)
  /** Step 5: null = not looked at yet, 'none' = rubber not in the video */
  const [rubber, setRubber] = useState<RubberMark | 'none' | null>(null)
  /** Step 6: the arm at full layback, set by hand */
  const [lay, setLay] = useState<LaybackMark | null>(null)
  /** The foot plant picture, taken while the report opens and saved with it */
  const proof = useRef<Promise<Proof | undefined>>(Promise.resolve(undefined))
  const [result, setResult] = useState<MechResult | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [confirmX, setConfirmX] = useState(false)
  const [velo, setVelo] = useState('')
  const [pitch, setPitch] = useState<PitchType>('FB')
  // pitches checked today (3 is a solid read: the report trends use the median)
  const [todayN, setTodayN] = useState(0)
  useEffect(() => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    createClient()
      .from('mechanics_checks')
      .select('id', { count: 'exact', head: true })
      .eq('athlete_id', athleteId)
      .gte('created_at', start.toISOString())
      .gte('created_at', MECH_SINCE)
      .then(({ count }) => setTodayN(count || 0))
  }, [athleteId, saved])
  useEffect(() => {
    // the practice player and guests can be anybody
    if (practice) return
    let off = false
    const last = (t: 'mechanics_checks' | 'movement_screens') => createClient().from(t).select('throws').eq('athlete_id', athleteId).order('created_at', { ascending: false }).limit(1)
    Promise.all([last('mechanics_checks'), last('movement_screens')])
      .then((rs) => {
        const hand = rs.map((r) => r.data?.[0]?.throws).find((t) => t === 'R' || t === 'L') as 'R' | 'L' | undefined
        if (off || !hand) return
        setKnown(hand)
        // a phone that has never checked him before starts on the right hand
        if (!localStorage.getItem(`generals.mech.${athleteId}.hand`)) setThrows(hand)
      })
      .catch(() => {})
    return () => {
      off = true
    }
  }, [athleteId, practice])
  /** Let go of a video right away: iPhones run out of video players if old ones pile up */
  const drop = (l: Loaded | null) => {
    if (!l) return
    done.current.delete(l.url)
    l.video.remove()
    URL.revokeObjectURL(l.url)
  }
  /** Same pitcher, next pitch: keep height and throws, start at the upload page */
  const anotherPitch = () => {
    ;[cur.current.side, cur.current.front].forEach(drop)
    setSide(null)
    setFront(null)
    cur.current = { side: null, front: null }
    queue.current = []
    done.current.clear()
    setDiags({})
    setClips(null)
    setEv(null)
    setMark(0)
    setResult(null)
    setSaved(false)
    setVelo('')
    setPitch('FB')
    setErr(null)
    setNote(null)
    okd.current = { hand: false, angle: false }
    setStep('front')
  }
  /** X asks first, unless the report is already saved */
  const requestClose = () => (saved ? onClose() : setConfirmX(true))
  /** Back one step; marks go back one moment at a time */
  const goBack = () => {
    setErr(null)
    if (step === 'side') setStep('setup')
    else if (step === 'front') setStep('side')
    else if (step === 'fix') setStep('front')
    else if (step === 'mark') mark > 0 ? setMark(mark - 1) : setStep('front')
    else if (step === 'report') setStep('mark')
    else if (step === 'replay') setStep('report')
  }
  const key = `generals.mech.${athleteId}`
  const heightIn = ft * 12 + inch
  const rememberHand = () => {
    try {
      if (!guest) localStorage.setItem(`${key}.hand`, '1')
    } catch {}
  }

  useEffect(() => {
    try {
      // a guest is somebody new every time
      const v = guest ? null : JSON.parse(localStorage.getItem(key) || 'null')
      if (v) {
        setFt(v.ft)
        setInch(v.inch)
        setThrows(v.throws)
      }
    } catch {}
    loadPose().catch(() => {})
  }, [key, guest])
  usePageLock(page)
  useBackClose(requestClose)
  useBackClose(() => setConfirmX(false), confirmX)
  useEffect(() => {
    try {
      if (!guest) localStorage.setItem(key, JSON.stringify({ ft, inch, throws }))
    } catch {}
  }, [key, guest, ft, inch, throws])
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

  const cur = useRef<{ side: Loaded | null; front: Loaded | null }>({ side: null, front: null })
  const queue = useRef<{ view: 'side' | 'front'; l: Loaded }[]>([])
  // after picking from the library, wait for Read Videos so the angles can be checked first
  const hold = useRef(false)
  // bring the previews into view once per pick
  const shown = useRef('')
  // real seconds, once the Slo-Mo question is answered: one pitch in Slo-Mo is 10+ s of video but only 1-3 s of real time
  const tooLong = !ask && !opening && [side, front].some((l) => l && l.video.duration * l.timeScale > 8)
  const picked = [side, front].map((l) => l?.url ?? '').sort().join('|')
  const place = (view: 'side' | 'front', l: Loaded) => {
    const old = cur.current[view]
    const other = cur.current[view === 'side' ? 'front' : 'side']
    // (the Slo-Mo answer re-places the same video, so only drop one that's truly replaced)
    if (old && old.video !== l.video && old.video !== other?.video) drop(old)
    cur.current = { ...cur.current, [view]: l }
    if (view === 'side') setSide(l)
    else setFront(l)
  }
  /** After every video is placed and every Slo-Mo question answered, read both */
  const next = () => {
    const q = queue.current.shift()
    if (q) {
      setAsk(q)
      return
    }
    const { side: s, front: f } = cur.current
    if (s && f && !hold.current) runAnalysis(s, f)
  }
  const open = async (file: File): Promise<Loaded> => {
    const video = await videoFromFile(file)
    const cuts = await frameTimes(file)
    const fps = cuts ? fpsOf(cuts) : await probeFps(video)
    // Files of 90 fps or more play in real time. Slower ones can be regular or a Slo-Mo export, and the file doesn't say
    // which: start from a guess by length (one pitch is a few seconds) and let the delivery's timing settle it.
    const auto = fps < 90
    return { file, url: video.src, video, fps, cuts, auto, timeScale: auto && video.duration > 5 ? 0.25 : 1 }
  }
  /** One video for one spot (re-upload from Fix a Video) */
  async function pick(view: 'side' | 'front', file: File) {
    hold.current = false
    okd.current = { ...okd.current, angle: false }
    setErr(null)
    setNote(null)
    setOpening(true)
    try {
      const l = await open(file)
      l.at = cur.current[view]?.at
      place(view, l)
      next()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'This video could not be opened.')
    } finally {
      setOpening(false)
    }
  }
  /** Both videos at once from the library: sideways clip = Phone Location #1, upright clip = #2 (else pick order) */
  async function pickMany(files: File[]) {
    hold.current = true
    okd.current = { hand: false, angle: false }
    setErr(null)
    setNote(null)
    setOpening(true)
    try {
      const ls: Loaded[] = []
      let bad = ''
      const twice = files.length > 1 && files[0].size === files[1].size && files[0].lastModified === files[1].lastModified
      for (const f of files.slice(0, twice ? 1 : 2)) {
        try {
          ls.push(await open(f))
        } catch (e) {
          bad = e instanceof Error ? e.message : 'This video could not be opened.'
        }
      }
      if (!ls.length) throw new Error(bad)
      let s: Loaded | undefined
      let f: Loaded | undefined
      if (ls.length === 2) {
        const wide = (l: Loaded) => l.video.videoWidth > l.video.videoHeight
        ;[s, f] = wide(ls[1]) && !wide(ls[0]) ? [ls[1], ls[0]] : [ls[0], ls[1]]
      } else if (ls.length === 1) {
        const l = ls[0]
        const upright = l.video.videoHeight > l.video.videoWidth
        if (cur.current.side && !cur.current.front) f = l
        else if (cur.current.front && !cur.current.side) s = l
        else if (upright) f = l
        else s = l
      }
      queue.current = []
      if (s) s.at = f ? 0 : (cur.current.front?.at ?? 0) + 1
      if (f) f.at = ((s ?? cur.current.side)?.at ?? 0) + 1
      if (s) place('side', s)
      if (f) place('front', f)
      const { side: cs, front: cf } = cur.current
      const need = !cs ? 'Phone Location #1 (Chest Side)' : !cf ? 'Phone Location #2 (Behind)' : null
      if (bad) setErr(`${need ?? 'One'} video didn’t open. ${bad.replace('This video could not be opened. ', '')}`)
      else if (twice) setErr(`That’s the same video twice.${need ? ` Add the ${need} video.` : ''}`)
      else if (files.length > 2) setErr(`You picked ${files.length} videos. Only the first two are here.`)
      if (cs && cf) next()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'This video could not be opened.')
    } finally {
      setOpening(false)
    }
  }
  function swap() {
    okd.current = { ...okd.current, angle: false }
    const { side: s, front: f } = cur.current
    cur.current = { side: f, front: s }
    setSide(f)
    setFront(s)
  }
  /** Slo-Mo question answer: 240 or 120 = filmed in Slo-Mo; null = regular video, read it at its own speed */
  function slowed(rate: number | null) {
    if (!ask) return
    const apply = (x: Loaded): Loaded => ({ ...x, auto: false, timeScale: rate == null ? 1 : (x.fps || 30) / rate })
    done.current.clear() // read again at the right speed
    place(ask.view, apply(ask.l))
    // same answer for the other video when it plays at the same speed
    queue.current = queue.current.filter((q) => {
      if (q.l.fps !== ask.l.fps) return true
      place(q.view, apply(q.l))
      return false
    })
    setAsk(null)
    const { side: s, front: f } = cur.current
    if (queue.current.length || (s && f)) next()
  }

  /** T = his throwing hand: passed in right after it changes, before the page has caught up */
  async function runAnalysis(s: Loaded | null, f: Loaded | null, T: 'R' | 'L' = throws) {
    if (!s || !f) return
    setStep('analyzing')
    setErr(null)
    setProgress({ label: 'Loading pose tracker', p: 0 })
    const read = async (l: Loaded, label: string, base: number) => {
      const hit = done.current.get(l.url)
      if (hit) return hit
      // both read in full, so swapping the angles never means reading them again
      const r = await analyzeClip(l.video, { timeScale: l.timeScale, auto: l.auto, cuts: l.cuts, fps: l.fps, world: true, throws: T, onProgress: (p) => setProgress({ label, p: base + p / 2 }) })
      if (r.diag.ok) done.current.set(l.url, r)
      return r
    }
    const sa = await read(s, 'Reading side video', 0)
    const fa = sa.diag.code === 'tracker' ? sa : await read(f, 'Reading back video', 0.5)
    setReads({ side: sa.clip, front: fa.clip })
    setDiags({ side: sa.diag, front: fa.diag })
    if (!sa.diag.ok || !fa.diag.ok) {
      setStep('fix')
      return
    }
    // Settle the clock, clean the tracks, find the moments and line up the two phones
    const r = prepareClips({ side: sa.clip, front: fa.clip }, sides(T), { side: s.timeScale, front: f.timeScale }, { side: !!s.auto, front: !!f.auto })
    // Wrong angle, wrong hand or wrong video: fix what the videos make clear, ask only about the rest
    const seen = { side: lookAt(r.clips.side), front: lookAt(r.clips.front) }
    let mix = mixUp(seen.side, seen.front, T)
    if (mix && (mix === 'hand' ? okd.current.hand : okd.current.angle)) mix = null
    const base = T === 'R' ? '3B' : '1B'
    if (mix === 'swapped') {
      cur.current = { side: f, front: s }
      setSide(f)
      setFront(s)
      setNote({ text: 'The two videos were switched. The app switched them back.' })
      return runAnalysis(f, s, T)
    }
    if (mix === 'hand') {
      const hand = seen.side.hand!
      const word = hand === 'R' ? 'righty' : 'lefty'
      if (known === hand || !known) {
        setThrows(hand)
        setNote({ text: `He’s a ${word} in this video, so Throws is now ${hand === 'R' ? 'Right' : 'Left'}.`, back: T })
        return runAnalysis(s, f, hand)
      }
      setDiags({ side: { ok: false, code: 'hand', title: `He’s a ${word} in this video`, fix: `${athleteName} was a ${known === 'R' ? 'righty' : 'lefty'} last time. This may be another pitcher, or a mirrored selfie video.`, at: seen.side.at }, front: fa.diag })
      setStep('fix')
      return
    }
    if (mix) {
      const wrong = (title: string, fix: string, at: number): Diagnosis => ({ ok: false, code: 'angle', title, fix, at })
      setDiags(
        mix === 'both-side'
          ? { side: sa.diag, front: wrong('This one is from the side too', 'Upload the video filmed from behind the rubber.', seen.front.at) }
          : mix === 'both-behind'
            ? { side: wrong('This isn’t the side view', `Upload the video filmed from the ${base} side. It has to run from leg lift through his follow-through.`, seen.side.at), front: fa.diag }
            : { side: wrong('His back is to the phone', `Film from the ${base} side, so his chest faces the phone at set.`, seen.side.at), front: fa.diag },
      )
      setStep('fix')
      return
    }
    if (!r.sure) {
      // the timing doesn't clearly fit one speed: this is the only time we ask
      queue.current = f.auto ? [{ view: 'front', l: f }] : []
      setStep('front')
      setAsk({ view: 'side', l: s })
      return
    }
    frontTouched.current = false
    offset.current = r.offset
    setClips(r.clips)
    setEv(r.ev)
    setMark(0)
    setRubber(null)
    setLay(null)
    setStep('mark')
  }

  /** How slowed-down the side clip still counts as, after any clock fix already applied */
  const slowness = (k: Clip) => (side?.timeScale ?? 1) * (k.clock || 1)
  const fixFor = (S: Clip['frames'], e: Events, k: Clip) => (side?.auto ? autoClockFix(S, e, slowness(k)) : clockFix(S, e, slowness(k)))
  // Leg lift → release and foot plant → release in real seconds (same Slo-Mo fix as finish)
  function timing(c: { side: Clip; front: Clip }, e: { side: Events; front: Events }) {
    const S = c.side.frames
    const pk = S[e.side.pkh]
    const fp = S[e.side.fp]
    const br = S[e.side.br]
    if (!pk || !fp || !br) return null
    const k = fixFor(S, e.side, c.side)
    return { pkh_br: (br.t - pk.t) * k, pkh_fp: (fp.t - pk.t) * k, fp_br: (br.t - fp.t) * k }
  }
  // Instant check before Read Videos: catch impossible readings while the marks can still be fixed
  function quickCheck(c: { side: Clip; front: Clip }, e: { side: Events; front: Events }): Warn[] {
    const w: Warn[] = []
    const t = timing(c, e)
    const S = c.side.frames
    if (S[e.side.pkh] && S[e.side.pkh].t - S[0].t < 0.12) w.push({ text: 'The side video starts at leg lift. Start it while he’s still set, or body speed and stride can be off.', mark: 0 })
    if (e.side.br >= S.length - 2) w.push({ text: 'The side video ends at release. Keep filming through the follow-through.', mark: 2 })
    if (t && t.fp_br < FP_BR_MIN) w.push({ text: `Foot Plant → Ball Release reads ${t.fp_br.toFixed(2)} s. Most pitchers are about 0.15 s. Check the FP and BR marks.`, mark: 2 })
    if (t && t.pkh_br < PKH_BR_MIN) w.push({ text: `Leg lift → release reads ${t.pkh_br.toFixed(2)} s. Normal is 0.67–0.83 s. Check the PKH mark.`, mark: 0 })
    if (t && !w.length && slowness(c.side) < 1 && t.pkh_fp / Math.max(0.01, t.fp_br) < 1.8) w.push({ text: 'Leg lift → foot plant reads too short next to foot plant → release. The slow part of the video probably starts after leg lift. In Photos, tap Edit and drag it to cover the whole pitch.', mark: 0 })
    const el = frontMetrics(c.front, e.front, sides(throws), heightIn, throws, 'back').shoulder_abd_fp
    if (el != null && (el < 20 || el > 170)) w.push({ text: `Elbow at foot plant reads ${Math.round(el)}° from behind, which isn’t possible. Move Foot Plant · Behind to the frame where his front foot lands.`, mark: 3 })
    return w
  }

  function finish(c: { side: Clip; front: Clip }, e: { side: Events; front: Events }, slab = rubber, arm = lay) {
    const sd = sides(throws)
    // The clip can play faster than the Slo-Mo answer says (see clockFix): undo it so speed and timing come out right
    const k = fixFor(c.side.frames, e.side, c.side)
    if (k !== 1) {
      const both = Math.abs((front?.timeScale ?? 1) * (c.front.clock || 1) - slowness(c.side)) < 0.01
      c = { side: stretchClock(c.side, k), front: both ? stretchClock(c.front, k) : c.front }
      offset.current *= k
      setClips(c)
    }
    // iPhone exports a 240 fps Slo-Mo at 4x slow, not 8x (seen on an iPhone 18 Pro), so doubling that clock is
    // expected and doesn't lower the grade. Any other correction still does.
    const clock = c.side.clock || 1
    const usual240 = clock === 2 && Math.abs((side?.timeScale ?? 1) - 0.125) < 0.005
    const slowFixed = clock !== 1 && !usual240 && !side?.auto
    // solved again here, in case a mark moved after the corners were set
    const home = c.side.frames[e.side.fp]
    const solved = slab && slab !== 'none' ? fitRubber({ corners: slab.corners, ...footAndNose(stillClip(c.side, slab.frame), e.side), heightIn, W: c.side.width, H: c.side.height, flip: home.p[sd.lead.an].x < home.p[sd.back.an].x }) : null
    const fit = solved && slab && slab !== 'none' ? { ...solved, nudge: nudgeFor(c.side, slab.frame, e.side.fp, slab.toPlant) } : solved
    const so = sideMetrics(c.side, e.side, sd, heightIn, fit, slab && slab !== 'none' ? slab.frame : undefined)
    const spot = fit && strideOnMound(fit, c.side, e.side, sd, heightIn) != null ? { home: Math.round(fit.phone.x / 0.03048) / 10, away: Math.round(fit.phone.z / 0.03048) / 10, lens: fit.lens } : undefined
    // Only foot plant is marked on Phone #2. Release and layback there come from Phone #1's timing
    // (same delivery, lined up on foot plant), not from guessing the fastest wrist from behind.
    const eFront = (() => {
      const G = c.front.frames
      const S = c.side.frames
      const fp = e.front.fp
      if (!G[fp] || !S[e.side.fp] || !S[e.side.br] || !S[e.side.pkh]) return e.front
      const at = (n: number) => nearestFrame(G, G[fp].t + S[n].t - S[e.side.fp].t)
      return { pkh: at(e.side.pkh), fp, br: at(e.side.br) }
    })()
    // His forward lean at the same moment, from Phone #1 (leaning toward home makes him look shorter from behind)
    const tiltAt = (n: number) => {
      const S = c.side.frames
      const G = c.front.frames
      const g = G[n]
      if (!g || !G[eFront.fp] || !S[e.side.fp]) return 0
      const v = torsoLean(S[nearestFrame(S, S[e.side.fp].t + g.t - G[eFront.fp].t)], so.dirX)
      return isFinite(v) ? v : 0
    }
    const fo = frontMetrics(c.front, eFront, sd, heightIn, throws, 'back', tiltAt)
    // (Behind view only checks itself here; the graded elbow comes from Phone #1.) An impossible elbow at foot plant means the Phone #2 foot plant mark (or the person tracked) is wrong.
    // Everything else timed from that mark is wrong too, so side bend is left out instead of graded.
    // Timing faster than any real delivery squeezes time and doubles every speed: leave speeds out
    const timingBad = (so.fp_br != null && so.fp_br < FP_BR_MIN) || (so.pkh_br != null && so.pkh_br < PKH_BR_MIN)
    const frontBad = fo.shoulder_abd_fp != null && (fo.shoulder_abd_fp < 20 || fo.shoulder_abd_fp > 170)
    const metrics: Metrics = {
      torso_tilt_fp: ok(so.torso_tilt_fp, -40, 60),
      stride: ok(so.stride, 30, 130),
      knee_ext: ok(so.knee_ext, -40, 60),
      cog_velo: timingBad ? undefined : ok(so.cog_velo, 0.4, 4.5),
      side_bend_fp: frontBad ? undefined : ok(fo.side_bend_fp, -40, 50),
      torso_tilt_mer: ok(so.torso_tilt_mer, -20, 70),
      side_bend_mer: frontBad ? undefined : ok(fo.side_bend_mer, -30, 70),
      cog_pkh: timingBad ? undefined : ok(so.cog_pkh, -0.5, 1.2),
      torso_rot_fp: ok(fo.torso_rot_fp, -70, 90),
      counter_rot: ok(fo.counter_rot, -90, 0),
      shoulder_abd_fp: ok(so.shoulder_abd_fp, 20, 170),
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
        hand_above: so.hand_above,
        layback: arm?.touched ? (laybackAt(c.side, e.side, sd, heightIn, arm, fit) ?? undefined) : undefined,
        foot_flat: fo.foot_flat,
        arm_slot: fo.arm_slot,
        hand_speed: timingBad ? undefined : so.hand_speed,
        tilt_pkh: so.tilt_pkh,
        tilt_br: so.tilt_br,
        knee_fp: so.knee_fp,
        velo: Number(velo) >= 30 && Number(velo) <= 105 ? Number(velo) : undefined,
        pitch_type: pitch,
        rubber: spot,
        quality: gradeCheck(metrics, c, { side: e.side, front: eFront }, slowFixed),
        raw: { cog_velo: so.cog_velo ?? null, shoulder_abd_fp: so.shoulder_abd_fp ?? null, stride: so.stride ?? null, knee_ext: so.knee_ext ?? null, torso_tilt_fp: so.torso_tilt_fp ?? null, side_bend_fp: fo.side_bend_fp ?? null, pkh_br: so.pkh_br ?? null },
        missing: {
          ...(metrics.cog_velo == null && {
            CoG: timingBad ? `Timing read too fast for a real delivery (leg lift → release ${so.pkh_br?.toFixed(2) ?? '–'} s, foot plant → release ${so.fp_br?.toFixed(2) ?? '–'} s), so body speed was left out. Check the PKH, FP and BR marks, and in Photos make sure the slow part covers the whole pitch.` : so.cog_velo == null ? 'His body wasn’t tracked from leg lift to foot plant in Phone Location #1.' : `Body speed read ${so.cog_velo.toFixed(1)} m/s, which isn’t possible. ${so.pkh_br != null && so.pkh_br < 0.4 ? 'The timing reads too fast: check the marks.' : 'Check the Peak Knee Height and Foot Plant marks, and that his hips stay in view on Phone Location #1.'}`,
          }),
          ...(metrics.shoulder_abd_fp == null && {
            'Arm Action': so.shoulder_abd_fp == null ? 'His throwing elbow wasn’t found at foot plant in Phone Location #1.' : `Elbow angle read ${Math.round(so.shoulder_abd_fp)}°, which isn’t possible. Check his elbow and shoulder dots at Foot Plant.`,
          }),
          ...(metrics.torso_tilt_fp == null && metrics.torso_tilt_mer == null && { Posture: 'His shoulders and hips weren’t clear at foot plant.' }),
          ...(metrics.stride == null && metrics.knee_ext == null && { Block: 'His front leg wasn’t clear at foot plant and release in Phone Location #1.' }),
        },
      },
      drills: [],
      skeleton: { side: packClip(c.side, e.side, true), front: packClip(c.front, eFront, false) },
    }
    // replay shows the same synced moments the report used
    setEv({ side: e.side, front: eFront })
    r.drills = planDrills(buildPlan(r)).map((k, i) => ({ name: DRILL_CARDS[k].name, score: 10 - i }))
    setResult(r)
    setStep('report')
    const v = side?.video
    const mark = slab && slab !== 'none' ? slab : null
    if (mark && spot) keepSpot(mark.corners, c.side.width, c.side.height)
    proof.current = mark && v ? takeProof(c.side, e.side, sd, v, mark).catch(() => undefined) : Promise.resolve(undefined)
    proof.current.then((p) => p && setResult((x) => (x && x.skeleton === r.skeleton ? { ...x, skeleton: { ...x.skeleton, proof: p } } : x)))
  }

  async function save() {
    if (!result) return
    setSaving(true)
    setErr(null)
    try {
      const { bucket, mph: ceiling } = focusOf(result)
      const buckets = bucketResults(result.metrics)
      const fixes = buildPlan(result)
      const picks = planDrills(fixes)
      const lib = await libraryFor(picks)
      const plan_drills = picks.map((k) => lib.get(k)).filter(Boolean).map((l) => ({ kind: 'exercise', id: l!.id, name: l!.name }))
      const { data: newId, error } = await createClient().rpc('save_mechanics_check', {
        p_athlete: athleteId,
        p: {
          height_in: result.height_in,
          throws: result.throws,
          bucket: bucket || '',
          ceiling_mph: ceiling,
          scores: Object.fromEntries(buckets.filter((b) => b.measured).map((b) => [b.name, { score: b.score, mph: b.mph }])),
          metrics: result.metrics,
          extras: result.extras,
          drills: result.drills,
          // a slow phone never holds up the save
          skeleton: { ...result.skeleton, proof: result.skeleton?.proof ?? (await Promise.race([proof.current, new Promise<undefined>((r) => setTimeout(() => r(undefined), 4000))])) },
          why: planWhy(result, today()),
          plan_drills,
        },
      })
      if (error) throw error
      setSaved(true)
      notifySaved('Mechanics Check')
      // let the coaches know (never blocks the save)
      if (newId) callApi('/api/mech-notify', { body: { id: newId } }).catch(() => {})
      onSaved?.()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Couldn’t save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const canBack = step !== 'setup' && step !== 'analyzing'
  const backBtn = (dark = false) =>
    canBack ? (
      <button type="button" onClick={goBack} className={`-ml-2 mr-1 h-9 pl-1 pr-2.5 rounded-full flex items-center gap-0.5 text-[15px] font-semibold cursor-pointer ${dark ? 'text-white' : 'text-[#1746b8]'}`}>
        <ChevronLeft className="w-5 h-5" strokeWidth={2.5} /> Back
      </button>
    ) : null
  const header = (eyebrow: string, title: string, dark = false) => (
    <div className={`sticky top-0 z-30 flex items-center px-4 pb-2 ${dark ? 'bg-[#0b1020]' : 'bg-slate-100'}`} style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      {backBtn(dark)}
      <div className="flex-1">
        {eyebrow && <div className={`text-[11px] font-extrabold tracking-wider ${dark ? 'text-blue-300' : 'text-[#1746b8]'}`}>{eyebrow}</div>}
        <div className="text-2xl font-black tracking-tight">{title}</div>
      </div>
      <CloseX onClick={requestClose} tone={dark ? 'dark' : 'light'} />
    </div>
  )

  let body: React.ReactNode = null
  const iosTop = (eyebrow: string, title: string, sub: string) => (
    <>
      <div className="sticky top-0 z-30 bg-[#f2f2f7] flex items-center justify-between px-4 pb-1" style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
        <span className="flex items-center">
          {backBtn()}
          <span className="text-[13px] font-semibold text-[#8e8e93]">{eyebrow}</span>
        </span>
        <CloseX onClick={requestClose} tone="light" />
      </div>
      <h2 className="text-[32px] font-bold tracking-[-.6px] px-4 pt-1.5 leading-tight">{title}</h2>
      <div className="text-[15px] text-[#3c3c43]/60 px-4 pb-3.5">{sub}</div>
    </>
  )
  const chestSide = throws === 'R' ? '3B' : '1B'
  if (step === 'setup')
    body = (
      <div className="min-h-full flex flex-col bg-[#f2f2f7] text-black">
        {iosTop('Mechanics Check', 'Set Up', `${athleteName} · Takes about 5 minutes`)}
        <Group>
          <div className="flex items-center gap-2 py-2 pr-4 min-h-[46px]">
            <span className="flex-1 text-base">Height</span>
            <select aria-label="Feet" value={ft} onChange={(e) => setFt(Number(e.target.value))} className="h-9 rounded-lg bg-[#f2f2f7] px-2 text-base text-[#3c3c43]">
              {[4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} ft
                </option>
              ))}
            </select>
            <select aria-label="Inches" value={inch} onChange={(e) => setInch(Number(e.target.value))} className="h-9 rounded-lg bg-[#f2f2f7] px-2 text-base text-[#3c3c43]">
              {Array.from({ length: 12 }, (_, n) => (
                <option key={n} value={n}>
                  {n} in
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 py-2 pr-4 min-h-[46px]">
            <span className="flex-1 text-base">Throws</span>
            <div className="flex w-[150px] p-0.5 rounded-[9px] bg-[#e3e3e8]">
              {(['R', 'L'] as const).map((t) => (
                <button key={t} type="button" onClick={() => (setThrows(t), rememberHand())} className={`flex-1 py-1.5 rounded-[7px] text-[13px] font-semibold cursor-pointer ${throws === t ? 'bg-white shadow-sm' : ''}`}>
                  {t === 'R' ? 'Right' : 'Left'}
                </button>
              ))}
            </div>
          </div>
        </Group>
        <Group label="Where to Put the Phones">
          <div className="!ml-0">
            <MoundMap throws={throws} />
          </div>
        </Group>
        <Foot>Drawn to scale. {throws === 'R' ? 'Righty' : 'Lefty'}: Phone Location #1 goes on the {chestSide} side.</Foot>
        <Group label="How It Works">
          <Row n={1} title="Film one pitch from each spot" sub="Slo-mo if your phone has it" />
          <Row n={2} title="Upload both videos" sub="The app finds the body" />
          <Row n={3} title="Check 4 moments" sub="Leg lift, foot plant, release" />
        </Group>
        <div className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-[#8e8e93]">
          <Lock className="w-3.5 h-3.5" /> Video stays on your phone. One picture is saved
        </div>
        <div className="mt-auto p-4" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
          <button type="button" onClick={() => setStep('side')} className="w-full h-[50px] rounded-[14px] bg-[#1746b8] text-white text-[17px] font-semibold cursor-pointer">
            Continue
          </button>
        </div>
      </div>
    )
  else if (step === 'side' || step === 'front') {
    const isSide = step === 'side'
    body = (
      <div className="min-h-full flex flex-col bg-[#f2f2f7] text-black">
        {isSide
          ? iosTop('Phone Location #1 of 2', 'Chest Side', `The side his chest faces at set · ${throws === 'R' ? 'Righty' : 'Lefty'}: ${chestSide} side`)
          : iosTop('Phone Location #2 of 2', 'Behind', 'You see his side, looking at home')}
        {isSide ? (
          <>
            <ChestSidePhoto />
            <Group label="Check Before You Film">
              <Row n={1} title="Rubber in view" />
              <Row n={2} title="Landing spot in view" />
              <Row n={3} title="Whole body inside the box" sub="Head to feet, start to finish. Leave space under his feet" />
              <Row n={4} title="Phone at hip height, level" />
            </Group>
            <Group label="Phone">
              <Row title="Distance" value="13 ft from the mound’s center line" />
              <Row title="Spot" value="3 ft toward home from the rubber" />
              <Row title="Hold" value="Sideways, hip high (about 3.5 ft)" />
              <Row title="Zoom" value="1× · 0.5× from 8 ft or more if space is tight" />
              <Row title="Light" value="The brighter the better" />
              <Row title="Clothes" value="Fitted shirt, tucked in" />
            </Group>
            <Foot>Keep teammates out of the shot. Use a tripod or lean the phone on something so it doesn't move. Example: set faded over foot plant{throws === 'L' ? ', righty shown' : ''}.</Foot>
          </>
        ) : (
          <>
            <div className="flex gap-3.5 px-4">
              <BehindPhoto />
              <div className="flex-1 self-start bg-white rounded-xl overflow-hidden divide-y divide-[#d1d1d6]/70 [&>*]:ml-3">
                <Row n={1} title="Head to feet" />
                <Row n={2} title="Rubber at the bottom" />
                <Row n={3} title="Landing spot toward home in view" />
              </div>
            </div>
            <Group label="Phone">
              <Row title="Distance" value="5 ft behind the rubber" />
              <Row title="Spot" value={`One step to the ${chestSide} side`} />
              <Row title="Hold" value="Upright, chest high" />
              <Row title="Zoom" value="1× · 0.5× if cut off" />
            </Group>
            <Foot>His front foot should be visible when it lands. If his body hides it, take one more step to the side.</Foot>
            <Foot>Filming through a fence is fine. Example: leg lift{throws === 'L' ? ', righty shown' : ''}.</Foot>
            <Foot>Slo-Mo tip: in Photos, tap Edit and drag the slow part of the timeline to cover the whole pitch, leg lift through release. Sped-up ends throw off the timing.</Foot>
          </>
        )}
        {err && <div className="mx-4 mt-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-semibold text-red-800">{err}</div>}
        <div className="mt-auto p-4 space-y-2" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
          {isSide ? (
            <button type="button" onClick={() => setStep('front')} className="w-full h-[50px] rounded-[14px] bg-[#1746b8] text-white text-[17px] font-semibold cursor-pointer">
              Next
            </button>
          ) : (
            <>
              <label className="flex items-center gap-3 bg-white rounded-xl px-4 py-2 mb-2">
                <span className="flex-1 text-base">
                  Pitch velo
                  <span className="block text-[13px] text-[#8e8e93]">The pitch in these videos · optional</span>
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={30}
                  max={105}
                  step="0.1"
                  placeholder="mph"
                  aria-label="Pitch velo in mph"
                  value={velo}
                  onChange={(e) => setVelo(e.target.value)}
                  className="w-24 h-10 rounded-lg bg-[#f2f2f7] text-[17px] font-semibold text-center"
                />
              </label>
              <div className="flex items-center gap-3 bg-white rounded-xl px-4 py-2 mb-2">
                <span className="flex-1 text-base">Pitch type</span>
                <div role="radiogroup" aria-label="Pitch type" className="flex w-[196px] p-0.5 rounded-[9px] bg-[#e3e3e8]">
                  {PITCH_TYPES.map(([k, name]) => (
                    <button key={k} type="button" role="radio" aria-checked={pitch === k} aria-label={name} onClick={() => setPitch(k)} className={`flex-1 h-9 rounded-[7px] text-[13px] font-semibold cursor-pointer ${pitch === k ? 'bg-white shadow-sm' : ''}`}>
                      {k}
                    </button>
                  ))}
                </div>
              </div>
              {(side || front) && (
                <div ref={(el) => void (el && shown.current !== picked && ((shown.current = picked), el.scrollIntoView({ block: 'start', behavior: 'smooth' })))} className="scroll-mt-4">
                  <AngleCheck
                    clips={([['side', side], ['front', front]] as const)
                      .flatMap(([view, l]) => (l ? [{ url: l.url, view, wide: l.video.videoWidth > l.video.videoHeight, seconds: l.video.duration, at: l.at ?? 0 }] : []))
                      .sort((x, y) => x.at - y.at)}
                    onPick={swap}
                  />
                  {tooLong && <p className="-mt-1 mb-3 px-1 text-[13px] font-medium text-amber-800">Long clip. Trim it to one pitch in Photos for a faster, better read.</p>}
                </div>
              )}
              {side && front && (
                <button type="button" disabled={opening} onClick={() => ((hold.current = false), runAnalysis(side, front))} className="w-full h-[50px] rounded-[14px] bg-[#1746b8] text-white text-[17px] font-semibold cursor-pointer disabled:bg-slate-400">
                  Read Videos
                </button>
              )}
              <label className={`w-full h-[50px] rounded-[14px] text-[17px] font-semibold flex items-center justify-center gap-2 ${side && front ? 'bg-white text-[#1746b8]' : opening ? 'bg-slate-400 text-white' : 'bg-[#1746b8] text-white cursor-pointer'}`}>
                <Upload className="w-5 h-5" /> {opening ? 'Opening Videos…' : side && !front ? 'Choose Phone Location #2 Video' : front && !side ? 'Choose Phone Location #1 Video' : side && front ? 'Choose Different Videos' : 'Choose Both Videos'}
                <input
                  type="file"
                  accept="video/*"
                  multiple
                  disabled={opening}
                  className="sr-only"
                  onChange={(e) => {
                    const fs = Array.from(e.target.files || [])
                    e.target.value = ''
                    if (fs.length) pickMany(fs)
                  }}
                />
              </label>
              <p className="text-[13px] text-[#8e8e93] text-center px-4">Pick both clips in your library. You can check the angles before the app reads them.</p>
            </>
          )}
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
        <FixVideo
          cards={(['side', 'front'] as const).flatMap((view): FixCard[] => {
            const d = diags[view]
            return d ? [{ view, d, clip: reads[view], video: (view === 'side' ? side : front)?.video }] : []
          })}
          throws={throws}
          opening={opening}
          err={err}
          onFile={pick}
          onRetry={() => runAnalysis(side, front)}
          onHand={(t) => {
            okd.current.hand = true
            setThrows(t)
            runAnalysis(side, front, t)
          }}
          onUse={() => {
            okd.current.angle = true
            runAnalysis(side, front)
          }}
        />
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
        heightIn={heightIn}
        header={
          <>
            {header('', 'Mark Video', true)}
            {note && (
              <div role="status" className="mx-3.5 mb-2.5 rounded-xl bg-white/10 pl-3 pr-1 py-1 flex items-center gap-2 text-[13px] font-bold leading-snug">
                <span className="flex-1 py-1">{note.text}</span>
                {note.back && (
                  <button
                    type="button"
                    onClick={() => {
                      const t = note.back!
                      okd.current.hand = true
                      setNote(null)
                      setThrows(t)
                      runAnalysis(side, front, t)
                    }}
                    className="h-9 px-3 rounded-full bg-white text-[#0b1020] text-xs font-black shrink-0 cursor-pointer"
                  >
                    Keep {note.back === 'R' ? 'Right' : 'Left'}
                  </button>
                )}
                <button type="button" aria-label="Hide note" onClick={() => setNote(null)} className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        }
        rubber={rubber}
        onRubber={setRubber}
        lay={lay}
        onLay={setLay}
        warns={mark === LAY_MARK ? quickCheck(clips, ev) : []}
        onChange={(c, e) => {
          let n = e
          if (e.front !== ev.front || c.front !== clips.front) frontTouched.current = true
          else if (!frontTouched.current && e.side !== ev.side) n = { ...e, front: shiftEvents(c.side, c.front, e.side, offset.current) }
          setClips(c)
          setEv(n)
        }}
        onNext={() => (mark < LAY_MARK ? setMark(mark + 1) : finish(clips, ev))}
        onSkip={() => {
          if (mark === LAY_MARK) {
            setLay(null)
            finish(clips, ev, rubber, null)
          } else {
            // layback needs the rubber too
            setRubber('none')
            finish(clips, ev, null, null)
          }
        }}
        onJump={setMark}
      />
    )
  else if ((step === 'report' || step === 'replay') && result)
    body = (
      <div className="min-h-full bg-slate-100 text-slate-900">
        <div className="sticky top-0 z-30 bg-[#1746b8] text-white flex items-center px-4 pb-1" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
          {backBtn(true)}
          <div className="flex-1" />
          <CloseX onClick={requestClose} tone="dark" />
        </div>
        {err && <div className="mx-3.5 mt-3 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-bold text-red-800">{err}</div>}
        {guest && (
          <div className="mx-3.5 mt-3">
            <GuestNote />
          </div>
        )}
        <MechReport result={result} name={athleteName} date={today()} onReplay={() => setStep('replay')} onVelo={saved ? undefined : (mph) => (setVelo(mph ? String(mph) : ''), setResult({ ...result, extras: { ...result.extras, velo: mph } }))} onAnother={anotherPitch} todayN={todayN} onSave={guest ? undefined : save} saving={saving} saved={saved} />
        {step === 'replay' && clips && ev && (
          <MechReplay
            clip={clips.side}
            ev={ev.side}
            throws={throws}
            heightIn={heightIn}
            onMound={result.extras.rubber ? { stride: result.metrics.stride, speed: result.metrics.cog_velo, tilts: { fp: result.metrics.torso_tilt_fp, mer: result.metrics.torso_tilt_mer, br: result.extras.tilt_br } } : undefined}
            tilts={{ pkh: result.extras.tilt_pkh, fp: result.metrics.torso_tilt_fp, br: result.extras.tilt_br }}
            front={{ clip: clips.front, ev: ev.front }}
            videos={{ side: side ? { video: side.video, clip: clips.side, ev: ev.side } : undefined, front: front ? { video: front.video, clip: clips.front, ev: ev.front } : undefined }}
            onClose={() => setStep('report')}
          />
        )}
      </div>
    )

  return createPortal(
    <div ref={page} className="gen-page fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-100">
      {body}
      {confirmX && (
        <div className="fixed inset-0 z-[95] bg-black/50 flex items-center justify-center p-8" role="alertdialog" aria-modal="true" aria-labelledby="mech-x-title">
          <div className="w-full max-w-[290px] bg-white/95 backdrop-blur rounded-[14px] text-center text-black overflow-hidden">
            <div className="px-4 pt-5 pb-4">
              <div id="mech-x-title" className="text-[17px] font-semibold">Are You Sure?</div>
              <p className="text-[13px] text-[#3c3c43] mt-1">Leaving now loses these videos and marks{result ? ' and the unsaved report' : ''}.</p>
            </div>
            <div className="grid grid-cols-2 border-t border-[#d1d1d6]">
              <button type="button" onClick={() => setConfirmX(false)} className="h-11 text-[17px] text-[#1746b8] font-semibold border-r border-[#d1d1d6] cursor-pointer">
                Stay
              </button>
              <button type="button" onClick={onClose} className="h-11 text-[17px] text-[#ff3b30] cursor-pointer">
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
      {ask && (
        <div className="fixed inset-0 z-[90] bg-black/60 flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 text-slate-900">
            <div className="text-lg font-black">Was This Filmed in Slo-Mo?</div>
            <p className="text-sm font-semibold text-slate-600 mt-1">
              {queue.current.some((q) => q.l.fps === ask.l.fps) ? 'Both videos play' : `The ${ask.view === 'side' ? 'Phone Location #1' : 'Phone Location #2'} video plays`} at {ask.l.fps || 30} fps, and the app couldn’t tell from the pitch.
            </p>
            <div className="grid grid-cols-3 gap-2 mt-4">
              <button type="button" onClick={() => slowed(240)} className="h-12 rounded-xl bg-[#1746b8] text-white font-black cursor-pointer">
                Slo-Mo 240
              </button>
              <button type="button" onClick={() => slowed(120)} className="h-12 rounded-xl bg-[#1746b8] text-white font-black cursor-pointer">
                Slo-Mo 120
              </button>
              <button type="button" onClick={() => slowed(null)} className="h-12 rounded-xl bg-slate-100 font-black cursor-pointer">
                Regular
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
  heightIn,
  header,
  warns,
  rubber,
  onRubber,
  lay,
  onLay,
  onChange,
  onNext,
  onSkip,
  onJump,
}: {
  clips: { side: Clip; front: Clip }
  ev: { side: Events; front: Events }
  mark: number
  loaded: { side: Loaded; front: Loaded }
  throws: 'R' | 'L'
  heightIn: number
  header: React.ReactNode
  warns: Warn[]
  rubber: RubberMark | 'none' | null
  onRubber: (r: RubberMark | 'none' | null) => void
  lay: LaybackMark | null
  onLay: (m: LaybackMark) => void
  onChange: (c: { side: Clip; front: Clip }, e: { side: Events; front: Events }) => void
  onNext: () => void
  onSkip: () => void
  onJump: (k: number) => void
}) {
  const onSlab = mark === RUBBER_MARK
  const onLayback = mark === LAY_MARK
  const m = MARKS[onSlab || onLayback ? 1 : mark]
  const clip = clips[m.view]
  const idx = ev[m.view][m.ev]
  const f = clip.frames[idx]
  const cvs = useRef<HTMLCanvasElement | null>(null)
  const svg = useRef<SVGSVGElement | null>(null)
  // Undo: every frame step and every dot drag can be taken back
  const history = useRef<{ clips: { side: Clip; front: Clip }; ev: { side: Events; front: Events } }[]>([])
  const [undoN, setUndoN] = useState(0)
  const remember = () => {
    history.current.push({ clips, ev })
    setUndoN(history.current.length)
  }
  const undo = () => {
    const h = history.current.pop()
    setUndoN(history.current.length)
    if (h) onChange(h.clips, h.ev)
  }
  const dragK = useRef<number | null>(null)
  const mPerPx = useRef(0)
  const s = sides(throws)

  // The real footage, faded behind the dots: painted from the same video the tracker read
  const vid = loaded[m.view].video
  // Marks are locked until "Edit Marks"; pinch (or drag when zoomed) to look closer
  const [editing, setEditing] = useState(false)
  const [z, setZ] = useState({ s: 1, x: 0, y: 0 })
  const box = useRef<HTMLDivElement | null>(null)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d: number; mx: number; my: number; z: { s: number; x: number; y: number } } | null>(null)
  const pan = useRef<{ x: number; y: number; z: { s: number; x: number; y: number } } | null>(null)
  const clampZ = (n: { s: number; x: number; y: number }) => {
    const b = box.current?.getBoundingClientRect()
    if (!b) return n
    const sc = Math.max(1, Math.min(5, n.s))
    return { s: sc, x: Math.min(0, Math.max(b.width * (1 - sc), n.x)), y: Math.min(0, Math.max(b.height * (1 - sc), n.y)) }
  }
  const zDown = (e: React.PointerEvent) => {
    if (dragK.current != null) return
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    const b = box.current!.getBoundingClientRect()
    const ps = [...pts.current.values()]
    if (ps.length === 2) {
      pan.current = null
      pinch.current = { d: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y), mx: (ps[0].x + ps[1].x) / 2 - b.left, my: (ps[0].y + ps[1].y) / 2 - b.top, z }
    } else if (ps.length === 1 && z.s > 1) pan.current = { x: e.clientX, y: e.clientY, z }
  }
  const zMove = (e: React.PointerEvent) => {
    if (dragK.current != null || !pts.current.has(e.pointerId)) return
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const ps = [...pts.current.values()]
    if (pinch.current && ps.length >= 2) {
      const P0 = pinch.current
      const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y)
      const sc = Math.max(1, Math.min(5, (P0.z.s * d) / Math.max(1, P0.d)))
      // keep the spot between the fingers in place
      const cx = (P0.mx - P0.z.x) / P0.z.s
      const cy = (P0.my - P0.z.y) / P0.z.s
      setZ(clampZ({ s: sc, x: P0.mx - cx * sc, y: P0.my - cy * sc }))
    } else if (pan.current) {
      const P0 = pan.current
      setZ(clampZ({ s: P0.z.s, x: P0.z.x + e.clientX - P0.x, y: P0.z.y + e.clientY - P0.y }))
    }
  }
  const zUp = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId)
    if (pts.current.size < 2) pinch.current = null
    if (!pts.current.size) pan.current = null
  }
  useEffect(() => {
    history.current = []
    setUndoN(0)
    setEditing(false)
    // each check starts zoomed out
    setZ({ s: 1, x: 0, y: 0 })
    pts.current.clear()
    pinch.current = pan.current = null
  }, [mark])
  useEffect(() => {
    const v = vid
    const c = cvs.current
    if (!v || !c || f?.ct == null) return
    let off = false
    paintMoment(f, v, clip.way, c, () => off)
    return () => {
      off = true
    }
  }, [f?.ct, vid, clip.way, onSlab, onLayback])

  // Phone #2: show Phone #1's foot plant beside it, so both marks are the same moment
  const refCvs = useRef<HTMLCanvasElement | null>(null)
  const refF = clips.side.frames[ev.side.fp]
  useEffect(() => {
    const v = loaded.side.video
    const c = refCvs.current
    if (m.view !== 'front' || !v || !c || refF?.ct == null) return
    let off = false
    paintMoment(refF, v, clips.side.way, c, () => off)
    return () => {
      off = true
    }
  }, [m.view, refF?.ct, loaded.side.video, clips.side.way])

  const setIdx = (n: number, keep = true) => {
    if (keep) remember()
    const k = Math.max(0, Math.min(clip.frames.length - 1, n))
    onChange(clips, { ...ev, [m.view]: { ...ev[m.view], [m.ev]: k } })
  }
  // Frame ticker: drag across to scrub frame by frame (one undo step per drag)
  const tick = useRef<HTMLDivElement | null>(null)
  const scrubbing = useRef(false)
  const scrubTo = (clientX: number) => {
    const b = tick.current?.getBoundingClientRect()
    if (!b) return
    const n = Math.round(((clientX - b.left) / b.width) * (clip.frames.length - 1))
    if (n !== idx) setIdx(n, false)
  }
  const toSvg = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * clip.width, y: ((e.clientY - r.top) / r.height) * clip.height }
  }
  const move = (e: React.PointerEvent) => {
    if (dragK.current == null) return
    const q = toSvg(e)
    const j = dragK.current
    const frames = clip.frames.slice()
    const dx = q.x - frames[idx].p[j].x
    const dy = q.y - frames[idx].p[j].y
    // Neighboring frames ease along with it, so a fix isn't a one-frame jump. Dots already placed by hand stay put.
    for (let d = -7; d <= 7; d++) {
      const f0 = frames[idx + d]
      if (!f0 || (d && f0.p[j].pinned)) continue
      const wt = Math.exp(-(d * d) / 18)
      const p = f0.p.slice()
      p[j] = { ...p[j], x: p[j].x + dx * wt, y: p[j].y + dy * wt, ...(d === 0 && { pinned: true }) }
      let w = f0.w
      if (w?.[j]) {
        // same move in the 3D figure (its x and y run the same way as the picture)
        w = w.slice()
        w[j] = { ...w[j], x: w[j].x + dx * mPerPx.current * wt, y: w[j].y + dy * mPerPx.current * wt }
      }
      frames[idx + d] = { ...f0, p, w }
    }
    onChange({ ...clips, [m.view]: { ...clip, frames } }, ev)
  }
  const joints = [s.lead.kn, s.lead.an, s.back.kn, s.back.an, ki(11), ki(12), ki(23), ki(24), s.arm.el, s.arm.wr, ki(0)]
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
  // moments he has looked at (jumping around with the tiles counts)
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0]))
  useEffect(() => setSeen((x) => (x.has(mark) ? x : new Set([...x, mark]))), [mark])
  const done = (k: number) => k !== mark && seen.has(k)

  return (
    <div className="min-h-full flex flex-col bg-[#0b1020] text-white">
      {header}
      <div className="grid grid-cols-3 gap-1.5 px-3.5">
        {MARKS.map((x, k) => (
          <button
            key={k}
            type="button"
            onClick={() => onJump(k)}
            aria-current={k === mark ? 'step' : undefined}
            className={`rounded-xl px-1 py-2 text-center cursor-pointer ${k === mark ? 'bg-[#ffd447] text-[#1a1a1a]' : done(k) ? 'bg-emerald-500/20 text-slate-100' : 'bg-white/10 text-slate-300'}`}
          >
            <div className="text-[11px] font-black">{done(k) ? '✓ ' : ''}{x.label}</div>
            <div className="text-[11px] font-bold leading-tight mt-0.5">{x.full}</div>
          </button>
        ))}
        <button
          type="button"
          onClick={() => onJump(RUBBER_MARK)}
          aria-current={onSlab ? 'step' : undefined}
          className={`rounded-xl px-1 py-2 text-center cursor-pointer ${onSlab ? 'bg-[#ffd447] text-[#1a1a1a]' : done(RUBBER_MARK) ? 'bg-emerald-500/20 text-slate-100' : 'bg-white/10 text-slate-300'}`}
        >
          <div className="text-[11px] font-black">{done(RUBBER_MARK) ? '✓ ' : ''}RUB</div>
          <div className="text-[11px] font-bold leading-tight mt-0.5">Rubber Corners</div>
        </button>
        <button
          type="button"
          onClick={() => onJump(LAY_MARK)}
          aria-current={onLayback ? 'step' : undefined}
          className={`rounded-xl px-1 py-2 text-center cursor-pointer ${onLayback ? 'bg-[#ffd447] text-[#1a1a1a]' : done(LAY_MARK) ? 'bg-emerald-500/20 text-slate-100' : 'bg-white/10 text-slate-300'}`}
        >
          <div className="text-[11px] font-black">{done(LAY_MARK) ? '✓ ' : ''}LAY</div>
          <div className="text-[11px] font-bold leading-tight mt-0.5">Layback</div>
        </button>
      </div>
      {onLayback ? (
        <LaybackStep clip={clips.side} ev={ev.side} video={loaded.side.video} throws={throws} heightIn={heightIn} fit={rubber && rubber !== 'none' ? rubber.fit : null} value={lay} onChange={onLay} />
      ) : onSlab ? (
        <RubberStep clip={clips.side} ev={ev.side} video={loaded.side.video} throws={throws} heightIn={heightIn} value={rubber === 'none' ? null : rubber} onChange={onRubber} />
      ) : (
        <>
      <div
        ref={box}
        className="relative mx-auto mt-3 rounded-2xl overflow-hidden bg-black touch-none select-none"
        // never taller than the screen has room for, and never stretched: the dots have to sit on the body
        style={picSize(clip.width / clip.height)}
        onPointerDown={zDown}
        onPointerMove={zMove}
        onPointerUp={zUp}
        onPointerCancel={zUp}
      >
        <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${z.x}px, ${z.y}px) scale(${z.s})` }}>
        <canvas ref={cvs} width={Math.round(clip.width * Math.min(1, 900 / Math.max(clip.width, clip.height)))} height={Math.round(clip.height * Math.min(1, 900 / Math.max(clip.width, clip.height)))} className="absolute inset-0 w-full h-full opacity-60" aria-hidden="true" />
        <svg ref={svg} viewBox={`0 0 ${clip.width} ${clip.height}`} className="absolute inset-0 w-full h-full touch-none" onPointerMove={move} onPointerUp={() => (dragK.current = null)} onPointerCancel={() => (dragK.current = null)}>
          {segs.map(([a, b, c], k) => (
            <line key={k} x1={P(a).x} y1={P(a).y} x2={P(b).x} y2={P(b).y} stroke={c} strokeWidth={(r * 0.8) / Math.sqrt(z.s)} strokeLinecap="round" />
          ))}
          {joints.map((k) => (
            <circle
              key={k}
              cx={P(k).x}
              cy={P(k).y}
              r={(r * 1.5) / Math.sqrt(z.s)}
              fill="#fff"
              fillOpacity={editing ? 0.95 : 0.7}
              stroke={editing ? '#22c55e' : '#0ea5e9'}
              strokeWidth={(r * 0.4) / Math.sqrt(z.s)}
              style={{ pointerEvents: editing ? 'auto' : 'none', cursor: editing ? 'grab' : 'default' }}
              onPointerDown={(e) => {
                if (!editing) return
                e.stopPropagation()
                ;(e.target as Element).setPointerCapture?.(e.pointerId)
                remember()
                mPerPx.current = (heightIn * 0.0254) / clipHeightPx(clip, ev[m.view].pkh)
                dragK.current = k
              }}
            />
          ))}
        </svg>
        </div>
        <div className="absolute left-3 top-3 px-2.5 py-1 rounded-full bg-black/60 text-xs font-black pointer-events-none">
          {m.view === 'front' ? m.full : `${m.full} (${m.label}) · ${m.cam}`}
        </div>
        {m.view === 'front' && (
          <div className="absolute right-2 top-2 w-[34%] rounded-lg overflow-hidden border-2 border-[#ffd447] bg-black pointer-events-none">
            <canvas ref={refCvs} width={Math.round(clips.side.width * Math.min(1, 360 / Math.max(clips.side.width, clips.side.height)))} height={Math.round(clips.side.height * Math.min(1, 360 / Math.max(clips.side.width, clips.side.height)))} className="block w-full h-auto" aria-label="Phone Location #1 at foot plant" />
            <div className="px-1.5 py-0.5 text-[9px] font-black text-[#1a1a1a] bg-[#ffd447]">#1 Foot Plant</div>
          </div>
        )}
        {z.s > 1.01 && (
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setZ({ s: 1, x: 0, y: 0 })} className="absolute left-3 bottom-3 h-9 px-3 rounded-full bg-black/70 text-xs font-black cursor-pointer">
            Reset Zoom
          </button>
        )}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setEditing(!editing)}
          aria-pressed={editing}
          className={`absolute right-3 bottom-3 h-9 px-3.5 rounded-full text-xs font-black cursor-pointer ${editing ? 'bg-emerald-500 text-white' : 'bg-white text-[#0b1020]'}`}
        >
          {editing ? 'Save Marks' : 'Edit Marks'}
        </button>
        {!editing && z.s <= 1.01 && <div className="absolute left-3 bottom-3 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-bold text-slate-300 pointer-events-none">Pinch to zoom</div>}
      </div>
      {offFrame(clip, idx) && (
        <div className="mx-3.5 mt-2.5 rounded-xl bg-red-500/20 border border-red-400/40 px-3 py-2 text-xs font-extrabold text-red-100">
          Part of the body is out of frame here. Numbers may be off. Re-film {m.view === 'side' ? 'farther back' : 'from farther back, or at 0.5×'}.
        </div>
      )}
      <div className="mx-3.5 mt-3 rounded-2xl bg-white/10 px-3 pt-2 pb-2.5">
        <div className="flex justify-between text-[10px] font-extrabold text-slate-400 tabular-nums">
          <span>Frame {idx + 1} of {clip.frames.length}</span>
          <span>{f ? `${(f.t - clip.frames[0].t).toFixed(3)} s` : ''}</span>
        </div>
        <div
          ref={tick}
          role="slider"
          aria-label="Scrub frames"
          aria-valuemin={1}
          aria-valuemax={clip.frames.length}
          aria-valuenow={idx + 1}
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'ArrowLeft' ? setIdx(idx - 1) : e.key === 'ArrowRight' ? setIdx(idx + 1) : null)}
          onPointerDown={(e) => {
            ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
            remember()
            scrubbing.current = true
            scrubTo(e.clientX)
          }}
          onPointerMove={(e) => scrubbing.current && scrubTo(e.clientX)}
          onPointerUp={() => (scrubbing.current = false)}
          onPointerCancel={() => (scrubbing.current = false)}
          className="relative h-12 mt-1 touch-none cursor-ew-resize"
        >
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-between pointer-events-none">
            {Array.from({ length: 41 }, (_, k) => (
              <span key={k} className={`w-px bg-white/45 ${k % 5 === 0 ? 'h-6' : 'h-3'}`} />
            ))}
          </div>
          {(['pkh', 'fp', 'br'] as const).map((k) => {
            const at = ev[m.view][k]
            return (
              <span key={k} className={`absolute top-0 ${k === 'fp' ? '-translate-x-full pr-0.5' : k === 'br' ? 'pl-0.5' : '-translate-x-1/2'} text-[9px] font-black pointer-events-none ${k === m.ev ? 'text-[#ffd447]' : 'text-blue-200'}`} style={{ left: `${(at / Math.max(1, clip.frames.length - 1)) * 100}%` }}>
                {k.toUpperCase()}
              </span>
            )
          })}
          <div className="absolute top-1/2 -translate-y-1/2 w-1.5 h-10 -ml-[3px] rounded-full bg-[#ffd447] shadow pointer-events-none" style={{ left: `${(idx / Math.max(1, clip.frames.length - 1)) * 100}%` }} />
        </div>
      </div>
      <div className="flex items-center justify-center gap-3 mt-3">
        <button type="button" aria-label="Back one frame" onClick={() => setIdx(idx - 1)} className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-xs font-extrabold text-slate-300 w-28 text-center">Drag the ticker or step one frame</span>
        <button type="button" aria-label="Undo" disabled={!undoN} onClick={undo} className="h-12 px-3.5 rounded-xl bg-white/10 flex items-center gap-1.5 text-sm font-extrabold cursor-pointer disabled:opacity-35">
          <Undo2 className="w-[18px] h-[18px]" /> Undo
        </button>
        <button type="button" aria-label="Forward one frame" onClick={() => setIdx(idx + 1)} className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center cursor-pointer">
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
      {m.view === 'front' && (
        <div className="mx-3.5 mt-3 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-slate-200">
          Set for you from Phone Location #1's timing. Only change it if his front foot clearly isn't landing here. Match the small picture.
        </div>
      )}
        </>
      )}
      {warns.length > 0 && (
        <div className="mx-3.5 mt-3 space-y-2">
          {warns.map((w, k) => (
            <button key={k} type="button" onClick={() => onJump(w.mark)} className="w-full text-left rounded-xl bg-amber-400/15 border border-amber-300/50 px-3 py-2 text-xs font-extrabold text-amber-100 cursor-pointer">
              {w.text} <span className="text-[#ffd447]">Go to {MARKS[w.mark].label} ›</span>
            </button>
          ))}
        </div>
      )}
      <div className="mt-auto p-3.5 flex gap-2" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
        <button type="button" onClick={onNext} disabled={onLayback && !!rubber && rubber !== 'none' && !lay?.touched} className={`flex-1 h-12 rounded-2xl text-[15px] font-extrabold cursor-pointer disabled:opacity-40 disabled:cursor-default ${warns.length ? 'bg-white/15' : 'bg-[#1746b8]'}`}>
          {warns.length ? 'Read Videos Anyway' : 'Looks Right ✓'}
        </button>
        {(onSlab || onLayback) && (
          <button type="button" onClick={onSkip} className="h-12 px-4 rounded-2xl bg-white/10 text-[13px] font-extrabold cursor-pointer">
            {onSlab ? 'Rubber Not in View' : 'Arm Too Blurry'}
          </button>
        )}
      </div>
    </div>
  )
}
