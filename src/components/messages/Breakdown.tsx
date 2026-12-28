'use client'

// Video Breakdown: a coach draws on a player's chat video, steps frame by frame, records a voice-over and sends it back.
// Nothing is re-encoded. A breakdown is the coach's voice (a small audio file) plus a timeline of what they did
// (play, pause, seek, speed, drawings), replayed on top of the original video. A few KB of data + ~0.5 MB a minute of voice.

import { useBackClose } from '@/lib/backNav'
import { CloseX } from '@/components/ui'
import { useCallback, useEffect, useRef, useState } from 'react'
import { callApi } from '@/lib/api'
import CompareVideo, { parseCompareLink, usePaneZoom, PANE_NO_ZOOM, type CompareHandle, type CompareSrc } from './CompareVideo'
import { Check, ChevronLeft, ChevronRight, Circle, Columns2, FlipHorizontal2, Hand, Minus, Plus, Link2, Link2Off, Mic, Rows2, MoveUpRight, Pause, Pencil, Play, RotateCcw, Send, Slash, Square, Timer, Trash2, Undo2, Volume2, VolumeX, X } from 'lucide-react'

export type Pt = [number, number]
/** On the Compare video: w 2 = points in 0–1 of the video picture (any screen); w 1 = older, 0–1 of the compare pane. Otherwise the main video. */
export type Shape = { k: 'pen' | 'line' | 'arrow' | 'circle' | 'angle'; c: string; p: Pt[]; w?: 1 | 2 }
export type StopTimer = { a: number | null; b: number | null }
/** Zoom: scale and the video point (0–1) at the center of the screen */
export type View = [number, number, number]
/** Compare video: source, sync offset (compare time − main time) when linked, its own time when not, and layout */
export type Cmp = { src: CompareSrc; o: number; l: boolean; c: number; lay: 'side' | 'stack'; z?: View; zp?: 1; /** mirrored left-right */ fx?: 1 }
type PicRect = { x: number; y: number; w: number; h: number }
/** Compare zoom: pane-relative center ↔ picture-relative center (zp), so it frames the same spot on any screen */
const zToPicture = (z: View, W: number, H: number, r: PicRect): View => [z[0], (z[1] * W - r.x) / r.w, (z[2] * H - r.y) / r.h]
const zToPane = (z: View, W: number, H: number, r: PicRect): View => [z[0], (r.x + z[1] * r.w) / W, (r.y + z[2] * r.h) / H]
export type Ev = { t: number; e: 'seek' | 'play' | 'pause' | 'rate' | 'shape' | 'undo' | 'clear' | 'timer' | 'view' | 'cmp' | 'flip'; v?: number; r?: number; s?: Shape; a?: number | null; b?: number | null; z?: View; k?: Cmp | null }
export type StartSnap = { v: number; r: number; shapes: Shape[]; timer: StopTimer; z?: View; cmp?: Cmp | null; /** main video mirrored */ f?: 1 }
export type BreakdownData = {
  type: 'breakdown'
  video_path: string
  audio_path?: string
  mime?: string
  duration?: number
  start?: StartSnap
  events?: Ev[]
  still?: number
  shapes?: Shape[]
  timer?: StopTimer
  view?: View
  cmp?: Cmp | null
  /** still frame: main video mirrored */
  flip?: 1
  expired?: boolean
}

const COLORS = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#ffffff']
const FRAME = 1 / 30
const SPEEDS = [1, 0.5, 0.25]
const MAX_REC_MS = 5 * 60 * 1000
type Tool = Shape['k'] | null

// ----- geometry -----
type Rect = { x: number; y: number; w: number; h: number }
function contentRect(video: HTMLVideoElement | null, box: HTMLElement | null): Rect {
  const bw = box?.clientWidth || 1,
    bh = box?.clientHeight || 1
  const vw = video?.videoWidth || 9,
    vh = video?.videoHeight || 16
  const s = Math.min(bw / vw, bh / vh)
  const w = vw * s,
    h = vh * s
  return { x: (bw - w) / 2, y: (bh - h) / 2, w, h }
}
const toPx = (r: Rect, p: Pt): Pt => [r.x + p[0] * r.w, r.y + p[1] * r.h]
export const NO_ZOOM: View = [1, 0.5, 0.5]
const MAX_ZOOM = 6
/** The video's on-screen rectangle at a zoom, plus the CSS translate for the <video> element */
function zoomed(r: Rect, W: number, H: number, z: View) {
  const [s, cx, cy] = z
  const tx = W / 2 - (r.x + cx * r.w) * s
  const ty = H / 2 - (r.y + cy * r.h) * s
  return { R: { x: tx + r.x * s, y: ty + r.y * s, w: r.w * s, h: r.h * s }, tx, ty }
}
/** Keep the zoomed video covering the screen (no panning off into black) */
function clampView(z: View, r: Rect, W: number, H: number): View {
  const s = Math.max(1, Math.min(MAX_ZOOM, z[0]))
  const hw = W / (2 * s * r.w),
    hh = H / (2 * s * r.h)
  const cx = hw >= 0.5 ? 0.5 : Math.max(hw, Math.min(1 - hw, z[1]))
  const cy = hh >= 0.5 ? 0.5 : Math.max(hh, Math.min(1 - hh, z[2]))
  return [s, cx, cy]
}
function applyVideoZoom(video: HTMLVideoElement | null, r: Rect, W: number, H: number, z: View, flip = false) {
  if (!video) return
  const { tx, ty } = zoomed(r, W, H, z)
  // flip: mirror the picture left-right inside the zoom (x → W − x), so zoom and drawings keep lining up
  const t = (z[0] === 1 ? '' : `translate(${tx}px, ${ty}px) scale(${z[0]})`) + (flip ? ` translate(${W}px, 0px) scale(-1, 1)` : '')
  if (video.style.transform !== t) {
    video.style.transformOrigin = '0 0'
    video.style.transform = t
  }
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const fmtFine = (s: number) => `${s.toFixed(2)}s`

function drawShapes(ctx: CanvasRenderingContext2D, r: Rect, all: Shape[], timer: StopTimer | null, base?: Rect, pane: 0 | 1 | 2 = 0) {
  const shapes = all.filter((s) => (s.w ?? 0) === pane)
  const lw = Math.max(3, (base ?? r).w * 0.008)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const s of shapes) {
    const pts = s.p.map((p) => toPx(r, p))
    ctx.strokeStyle = s.c
    ctx.fillStyle = s.c
    ctx.lineWidth = lw
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = 3
    ctx.beginPath()
    if (s.k === 'pen') {
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.stroke()
    } else if (s.k === 'line' || s.k === 'arrow') {
      const [[x1, y1], [x2, y2]] = [pts[0], pts[1] ?? pts[0]]
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
      if (s.k === 'arrow') {
        const ang = Math.atan2(y2 - y1, x2 - x1),
          L = lw * 5
        ctx.beginPath()
        ctx.moveTo(x2, y2)
        ctx.lineTo(x2 - L * Math.cos(ang - 0.45), y2 - L * Math.sin(ang - 0.45))
        ctx.lineTo(x2 - L * Math.cos(ang + 0.45), y2 - L * Math.sin(ang + 0.45))
        ctx.closePath()
        ctx.fill()
      }
    } else if (s.k === 'circle') {
      const [[cx, cy], [ex, ey]] = [pts[0], pts[1] ?? pts[0]]
      ctx.arc(cx, cy, Math.hypot(ex - cx, ey - cy), 0, Math.PI * 2)
      ctx.stroke()
    } else if (s.k === 'angle') {
      const [v, a, b] = pts
      ctx.moveTo(a[0], a[1])
      ctx.lineTo(v[0], v[1])
      if (b) ctx.lineTo(b[0], b[1])
      ctx.stroke()
      if (b) {
        const a1 = Math.atan2(a[1] - v[1], a[0] - v[0]),
          a2 = Math.atan2(b[1] - v[1], b[0] - v[0])
        let d = a2 - a1
        while (d > Math.PI) d -= 2 * Math.PI
        while (d < -Math.PI) d += 2 * Math.PI
        const rad = Math.max(18, lw * 6)
        ctx.beginPath()
        ctx.lineWidth = lw * 0.6
        ctx.arc(v[0], v[1], rad, a1, a1 + d, d < 0)
        ctx.stroke()
        const deg = Math.round((Math.abs(d) * 180) / Math.PI)
        const mid = a1 + d / 2
        const tx = v[0] + Math.cos(mid) * (rad + 22),
          ty = v[1] + Math.sin(mid) * (rad + 22)
        label(ctx, `${deg}°`, tx, ty, s.c)
      }
    }
    ctx.shadowBlur = 0
  }
  if (timer && timer.a != null) {
    const t = timer.b != null ? `⏱ ${fmtFine(Math.abs(timer.b - timer.a))}` : `⏱ Start ${fmtFine(timer.a)}`
    const b = base ?? r
    label(ctx, t, b.x + b.w / 2, Math.max(b.y, 0) + 26, '#facc15')
  }
}
function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.font = '800 15px -apple-system, system-ui, sans-serif'
  const w = ctx.measureText(text).width + 14
  ctx.fillStyle = 'rgba(15,23,42,0.85)'
  ctx.beginPath()
  ctx.roundRect?.(x - w / 2, y - 13, w, 26, 13)
  if (!ctx.roundRect) ctx.rect(x - w / 2, y - 13, w, 26)
  ctx.fill()
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y + 1)
}

/** Canvas sized to its box (retina-sharp), redrawn every frame by `paint`. */
function useOverlay(paint: (ctx: CanvasRenderingContext2D, r: Rect, W: number, H: number) => void, video: React.RefObject<HTMLVideoElement | null>, box: React.RefObject<HTMLDivElement | null>) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const paintRef = useRef(paint)
  paintRef.current = paint
  useEffect(() => {
    let raf = 0
    const loop = () => {
      const c = canvas.current,
        b = box.current
      if (c && b) {
        const dpr = window.devicePixelRatio || 1
        const W = b.clientWidth,
          H = b.clientHeight
        if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
          c.width = Math.round(W * dpr)
          c.height = Math.round(H * dpr)
        }
        const ctx = c.getContext('2d')
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.clearRect(0, 0, W, H)
          paintRef.current(ctx, contentRect(video.current, b), W, H)
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [video, box])
  return canvas
}

const btn = 'w-11 h-11 rounded-xl bg-slate-800/85 text-white flex items-center justify-center cursor-pointer active:scale-95 transition disabled:opacity-40'

// =====================================================================
// Studio (coaches): draw, step, record, send
// =====================================================================
export function BreakdownStudio({
  videoSrc,
  videoPath,
  onClose,
  onSend,
}: {
  videoSrc: string
  videoPath: string
  onClose: () => void
  /** Upload the voice (if any) and post the breakdown message. Resolves to an error message or null. */
  onSend: (data: Omit<BreakdownData, 'audio_path'>, audio: Blob | null) => Promise<string | null>
}) {
  const video = useRef<HTMLVideoElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState(COLORS[0])
  const [shapes, setShapes] = useState<Shape[]>([])
  const draft = useRef<Shape | null>(null)
  const [pendingAngle, setPendingAngle] = useState<Shape | null>(null)
  const [timer, setTimer] = useState<StopTimer>({ a: null, b: null })
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [muted, setMuted] = useState(true)
  const [time, setTime] = useState(0)
  const [dur, setDur] = useState(0)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [framesOut, setFramesOut] = useState(0)
  const [framesSent, setFramesSent] = useState(0)
  const [sentFlash, setSentFlash] = useState(0)
  useEffect(() => {
    if (!sentFlash) return
    const id = setTimeout(() => setSentFlash(0), 2200)
    return () => clearTimeout(id)
  }, [sentFlash])
  // Recording
  const [rec, setRec] = useState<'idle' | 'rec' | 'done'>('idle')
  const [recMs, setRecMs] = useState(0)
  const recorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const t0 = useRef(0)
  const events = useRef<Ev[]>([])
  const startSnap = useRef<StartSnap | null>(null)
  const take = useRef<{ blob: Blob; mime: string; ms: number; start: StartSnap; events: Ev[] } | null>(null)
  const lastSeek = useRef(0)
  // Pinch to zoom: drawings live in video coordinates, so they stay on the player at any zoom
  const view = useRef<View>(NO_ZOOM)
  const [flip, setFlip] = useState(false)
  const flipRef = useRef(false)
  const [zoomLabel, setZoomLabel] = useState(1)
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<null | { kind: 'pinch'; s0: number; d0: number; p: Pt } | { kind: 'pan'; x: number; y: number } | { kind: 'wait' }>(null)
  const lastView = useRef(0)
  // Compare: a second video side by side, synced by an offset
  const [cmp, setCmpState] = useState<Cmp | null>(null)
  const cmpRef = useRef<CompareHandle>(null)
  const cmpLive = useRef<Cmp | null>(null)
  const [cmpTime, setCmpTime] = useState(0)
  const [cmpDur, setCmpDur] = useState(0)
  const [cmpPlaying, setCmpPlaying] = useState(false)
  const cmpPlayingRef = useRef(false)
  const [linkOpen, setLinkOpen] = useState(false)
  // Mid-recording the X is off, so a swipe back does nothing either
  useBackClose(() => !recording && onClose())
  useBackClose(() => setLinkOpen(false), linkOpen)
  const [linkText, setLinkText] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const lastCmpSeek = useRef(0)
  const playingRef = useRef(false)
  const rateRef = useRef(1)
  const lastCmpZoom = useRef(0)
  const cz = usePaneZoom((z) => {
    const k = cmpLive.current
    if (!k) return
    const b = cz.box.current,
      cv = cmpRef.current
    cmpLive.current = b && cv ? { ...k, z: zToPicture(z, b.clientWidth, b.clientHeight, cv.picture(b.clientWidth, b.clientHeight)), zp: 1 } : { ...k, z }
    const n = performance.now()
    if (n - lastCmpZoom.current > 120) {
      lastCmpZoom.current = n
      log({ e: 'cmp', k: cmpLive.current })
    }
  })
  const [preview, setPreview] = useState<string | null>(null)
  // Drawing on the Compare video: shapes marked w: 1, in 0–1 of the compare pane (they zoom with it)
  const noVideo = useRef<HTMLVideoElement>(null)
  const cmpCanvas = useOverlay(
    (ctx, _r, W, H) => {
      const list = [...shapes, ...(pendingAngle ? [pendingAngle] : []), ...(draft.current ? [draft.current] : [])]
      const pane = { x: 0, y: 0, w: W, h: H }
      drawShapes(ctx, pane, list, null, undefined, 1)
      const cv = cmpRef.current
      if (cv) drawShapes(ctx, cv.picture(W, H), list, null, pane, 2)
    },
    noVideo,
    cz.box
  )
  const cmode = useRef<null | 'draw' | 'zoom'>(null)
  const cptrs = useRef(new Map<number, { clientX: number; clientY: number }>())

  const log = useCallback((ev: Omit<Ev, 't'>) => {
    if (recorder.current?.state === 'recording') events.current.push({ t: Math.round(performance.now() - t0.current), ...ev })
  }, [])

  // Keep time display current
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const v = video.current
      if (v) setTime(v.currentTime)
      const k = cmpLive.current,
        cv = cmpRef.current
      if (k && cv && cv.ready()) {
        setCmpTime(cv.time())
        const pl = !cv.paused()
        if (pl !== cmpPlayingRef.current) {
          cmpPlayingRef.current = pl
          setCmpPlaying(pl)
        }
        if (k.l && v && playingRef.current && !v.paused) {
          const want = v.currentTime + k.o
          if (Math.abs(cv.time() - want) > cv.tolerance) cv.seek(want)
          if (cv.paused()) cv.play(rateRef.current)
        }
      }
      if (recorder.current?.state === 'recording') {
        const ms = performance.now() - t0.current
        setRecMs(ms)
        if (ms > MAX_REC_MS) stopRec()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const canvas = useOverlay(
    (ctx, r, W, H) => {
      const z = clampView(view.current, r, W, H)
      view.current = z
      applyVideoZoom(video.current, r, W, H, z, flipRef.current)
      const list = [...shapes, ...(pendingAngle ? [pendingAngle] : []), ...(draft.current ? [draft.current] : [])]
      drawShapes(ctx, zoomed(r, W, H, z).R, list, timer, r)
    },
    video,
    box
  )

  // ----- playback controls (logged while recording) -----
  const play = () => {
    const v = video.current
    if (!v) return
    if (v.ended || v.currentTime >= (v.duration || 0) - 0.05) v.currentTime = 0
    v.playbackRate = rate
    v.play().catch(() => {})
    setPlaying(true)
    playingRef.current = true
    log({ e: 'play', v: v.currentTime, r: rate })
    const k = cmpLive.current
    if (k?.l && cmpRef.current) {
      cmpRef.current.seek(v.currentTime + k.o)
      cmpRef.current.play(rate)
    }
  }
  const pause = () => {
    const v = video.current
    if (!v) return
    v.pause()
    setPlaying(false)
    playingRef.current = false
    log({ e: 'pause', v: v.currentTime })
    const k = cmpLive.current
    if (k?.l && cmpRef.current) {
      cmpRef.current.pause()
      cmpRef.current.seek(v.currentTime + k.o)
    }
  }
  const seek = (t: number, force = false) => {
    const v = video.current
    if (!v) return
    const to = Math.max(0, Math.min(v.duration || 0, t))
    v.currentTime = to
    setTime(to)
    const k = cmpLive.current
    if (k?.l && cmpRef.current) {
      const n = performance.now()
      if (force || cmpRef.current.tolerance < 0.2 || n - lastCmpSeek.current > 150) {
        lastCmpSeek.current = n
        cmpRef.current.seek(to + k.o)
      }
    }
    const now = performance.now()
    if (force || now - lastSeek.current > 60) {
      lastSeek.current = now
      log({ e: 'seek', v: to })
    }
  }
  const step = (dir: number) => {
    if (playing) pause()
    seek((video.current?.currentTime || 0) + dir * FRAME, true)
  }
  const cycleRate = () => {
    const r = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length]
    setRate(r)
    rateRef.current = r
    if (video.current) video.current.playbackRate = r
    if (cmpLive.current?.l && playingRef.current) cmpRef.current?.play(r)
    log({ e: 'rate', r, v: video.current?.currentTime })
  }
  // ----- flip (mirror left-right) -----
  const toggleFlip = () => {
    const f = !flipRef.current
    flipRef.current = f
    setFlip(f)
    log({ e: 'flip', v: f ? 1 : 0 })
  }
  const toggleCmpFlip = () => {
    const k = cmpLive.current
    if (!k) return
    setCmp({ ...k, fx: k.fx ? undefined : 1 })
  }
  // ----- compare -----
  const setCmp = (k: Cmp | null) => {
    cmpLive.current = k
    setCmpState(k)
    log({ e: 'cmp', k })
  }
  const addCompare = async () => {
    const parsed = parseCompareLink(linkText)
    if (!parsed) return setError('Paste a YouTube, Google Drive or MLB clip link.')
    setLinkBusy(true)
    let src: CompareSrc
    if (parsed.kind === 'youtube') src = { kind: 'youtube', id: parsed.id, label: 'YouTube' }
    else if (parsed.kind === 'file') src = { kind: 'video', src: parsed.url, label: /(^|\.)mlb\.com$/.test(new URL(parsed.url).hostname) ? 'MLB' : 'Video' }
    else {
      const res = await callApi<{ src: string }>('/api/compare-sign', { body: { id: parsed.id } })
      if (!res.ok) {
        setLinkBusy(false)
        return setError(res.error)
      }
      src = { kind: 'video', src: res.data.src, label: 'Google Drive' }
    }
    setLinkBusy(false)
    setLinkOpen(false)
    setLinkText('')
    setError(null)
    const v = video.current
    const portrait = v ? v.videoHeight >= v.videoWidth : true
    cz.show(PANE_NO_ZOOM)
    setCmp({ src, o: 0, l: false, c: 0, lay: portrait ? 'side' : 'stack' })
  }
  const cmpSeek = (t: number, force = false) => {
    const k = cmpLive.current,
      cv = cmpRef.current
    if (!k || !cv) return
    const to = Math.max(0, Math.min(cmpDur || t, t))
    const n = performance.now()
    if (force || cv.tolerance < 0.2 || n - lastCmpSeek.current > 150) {
      lastCmpSeek.current = n
      cv.seek(to)
    }
    setCmpTime(to)
    // Synced: moving the compare video on its own re-lines them up at the new spot
    const o = k.l ? to - (video.current?.currentTime ?? 0) : k.o
    cmpLive.current = { ...k, c: to, o }
    if (k.l) setCmpState(cmpLive.current)
    if (n - lastSeek.current > 60 || force) {
      lastSeek.current = n
      log({ e: 'cmp', k: cmpLive.current })
    }
  }
  const cmpStep = (dir: number) => {
    if (playing) pause()
    cmpRef.current?.pause()
    cmpSeek((cmpRef.current?.time() || 0) + dir * FRAME, true)
  }
  const toggleCmpPlay = () => {
    const k = cmpLive.current,
      cv = cmpRef.current
    if (!k || !cv) return
    if (k.l) return playing ? pause() : play()
    if (cv.paused()) {
      if (cv.time() >= (cmpDur || 0) - 0.05) cv.seek(0)
      cv.play(rate)
    } else {
      cv.pause()
      cmpSeek(cv.time(), true)
    }
  }
  const toggleLink = () => {
    const k = cmpLive.current
    if (!k) return
    if (k.l) setCmp({ ...k, l: false, c: cmpRef.current?.time() ?? k.c })
    else {
      if (playing) pause()
      cmpRef.current?.pause()
      // Lock the two videos at the moments on screen now (e.g. both at foot strike)
      setCmp({ ...k, l: true, o: (cmpRef.current?.time() ?? 0) - (video.current?.currentTime ?? 0) })
    }
  }
  const markTimer = () => {
    const now = video.current?.currentTime || 0
    const next: StopTimer = timer.a == null || timer.b != null ? { a: now, b: null } : { a: timer.a, b: now }
    setTimer(next)
    log({ e: 'timer', a: next.a, b: next.b })
  }
  const clearTimer = () => {
    setTimer({ a: null, b: null })
    log({ e: 'timer', a: null, b: null })
  }

  // ----- drawing -----
  const geom = () => {
    const bx = box.current!
    const W = bx.clientWidth,
      H = bx.clientHeight
    const r = contentRect(video.current, bx)
    return { W, H, r, R: zoomed(r, W, H, view.current).R, rect: bx.getBoundingClientRect() }
  }
  const local = (e: { clientX: number; clientY: number }) => {
    const b = box.current!.getBoundingClientRect()
    return { x: e.clientX - b.left, y: e.clientY - b.top }
  }
  const toNorm = (x: number, y: number): Pt => {
    const { R } = geom()
    return [(x - R.x) / R.w, (y - R.y) / R.h]
  }
  const ptFromEvent = (e: React.PointerEvent): Pt => {
    const l = local(e)
    return toNorm(l.x, l.y)
  }
  /** Zoom so that video point p sits under screen point (mx, my) */
  const setViewAt = (s: number, p: Pt, mx: number, my: number, record = false) => {
    const { W, H, r } = geom()
    const sc = Math.max(1, Math.min(MAX_ZOOM, s))
    const tx = mx - (r.x + p[0] * r.w) * sc
    const ty = my - (r.y + p[1] * r.h) * sc
    const cx = ((W / 2 - tx) / sc - r.x) / r.w
    const cy = ((H / 2 - ty) / sc - r.y) / r.h
    view.current = clampView([sc, cx, cy], r, W, H)
    setZoomLabel(Math.round(view.current[0] * 10) / 10)
    const now = performance.now()
    if (record || now - lastView.current > 120) {
      lastView.current = now
      log({ e: 'view', z: view.current.map((n) => Math.round(n * 1000) / 1000) as View })
    }
  }
  const resetZoom = () => {
    view.current = NO_ZOOM
    setZoomLabel(1)
    log({ e: 'view', z: NO_ZOOM })
  }
  const commit = (s: Shape) => {
    setShapes((l) => [...l, s])
    log({ e: 'shape', s })
  }
  const startPinch = () => {
    const [a, b] = [...touches.current.values()]
    const mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2
    gesture.current = { kind: 'pinch', s0: view.current[0], d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), p: toNorm(mx, my) }
  }
  const onDown = (e: React.PointerEvent) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {}
    touches.current.set(e.pointerId, local(e))
    if (touches.current.size === 2) {
      // Second finger: this is a pinch, not a drawing
      draft.current = null
      startPinch()
      return
    }
    if (touches.current.size > 2 || gesture.current) return
    if (!tool) {
      if (view.current[0] > 1) gesture.current = { kind: 'pan', ...local(e) }
      return
    }
    const p = ptFromEvent(e)
    if (pendingAngle?.w) setPendingAngle(null)
    if (tool === 'angle' && pendingAngle && !pendingAngle.w) {
      draft.current = { ...pendingAngle, p: [...pendingAngle.p.slice(0, 2), p] }
      setPendingAngle(null)
      return
    }
    draft.current = { k: tool, c: color, p: tool === 'pen' ? [p] : [p, p] }
  }
  const onMove = (e: React.PointerEvent) => {
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, local(e))
    const g = gesture.current
    if (g?.kind === 'pinch' && touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      setViewAt((g.s0 * d) / g.d0, g.p, (a.x + b.x) / 2, (a.y + b.y) / 2)
      return
    }
    if (g?.kind === 'pan') {
      const l = local(e)
      const { r } = geom()
      const [s0, cx, cy] = view.current
      const { W, H } = geom()
      view.current = clampView([s0, cx - (l.x - g.x) / (s0 * r.w), cy - (l.y - g.y) / (s0 * r.h)], r, W, H)
      gesture.current = { kind: 'pan', ...l }
      const now = performance.now()
      if (now - lastView.current > 120) {
        lastView.current = now
        log({ e: 'view', z: view.current })
      }
      return
    }
    if (g) return
    const dr = draft.current
    if (!dr) return
    const p = ptFromEvent(e)
    if (dr.k === 'pen') dr.p.push(p)
    else dr.p[dr.p.length - 1] = p
  }
  const onUp = (e: React.PointerEvent) => {
    touches.current.delete(e.pointerId)
    const g = gesture.current
    if (g) {
      if (g.kind === 'pinch' || g.kind === 'pan') log({ e: 'view', z: view.current })
      // After a pinch, wait for every finger to lift before drawing again
      gesture.current = touches.current.size ? { kind: 'wait' } : null
      return
    }
    const d = draft.current
    draft.current = null
    if (d) finishDraft(d)
  }
  const finishDraft = (d: Shape) => {
    const [a, b] = [d.p[0], d.p[d.p.length - 1]]
    const tiny = Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01
    if (d.k === 'pen') {
      if (d.p.length > 1) commit({ ...d, p: thin(d.p) })
      return
    }
    if (d.k === 'angle' && d.p.length === 2) {
      if (!tiny) setPendingAngle(d) // first ray drawn: next drag sets the second ray
      return
    }
    if (!tiny || d.k === 'angle') commit(d)
  }
  // ----- drawing on the Compare video (one finger draws when a tool is on; two fingers zoom) -----
  const fake = (id: number, pt: { clientX: number; clientY: number }, e: React.PointerEvent) => ({ pointerId: id, clientX: pt.clientX, clientY: pt.clientY, currentTarget: e.currentTarget }) as unknown as React.PointerEvent
  /** Compare pane point (0–1) → 0–1 of the compare video picture */
  const toPic = (p: Pt): Pt => {
    const b = cz.box.current,
      cv = cmpRef.current
    if (!b || !cv) return p
    const W = b.clientWidth,
      H = b.clientHeight
    const r = cv.picture(W, H)
    return [(p[0] * W - r.x) / r.w, (p[1] * H - r.y) / r.h]
  }
  const onCDown = (e: React.PointerEvent) => {
    cptrs.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY })
    if (!tool || cmode.current === 'zoom') {
      cmode.current = 'zoom'
      return cz.handlers.onPointerDown(e)
    }
    if (cptrs.current.size === 2) {
      // second finger: pinch the compare video instead of drawing
      draft.current = null
      cmode.current = 'zoom'
      const [id0, p0] = [...cptrs.current.entries()].find(([id]) => id !== e.pointerId)!
      cz.handlers.onPointerDown(fake(id0, p0, e))
      return cz.handlers.onPointerDown(e)
    }
    if (cptrs.current.size > 2) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {}
    cmode.current = 'draw'
    const p = toPic(cz.toPane(e.clientX, e.clientY))
    if (pendingAngle && !pendingAngle.w) setPendingAngle(null)
    if (tool === 'angle' && pendingAngle?.w) {
      draft.current = { ...pendingAngle, p: [...pendingAngle.p.slice(0, 2), p] }
      setPendingAngle(null)
      return
    }
    draft.current = { k: tool, c: color, p: tool === 'pen' ? [p] : [p, p], w: 2 }
  }
  const onCMove = (e: React.PointerEvent) => {
    if (cptrs.current.has(e.pointerId)) cptrs.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY })
    if (cmode.current === 'zoom') return cz.handlers.onPointerMove(e)
    const dr = draft.current
    if (cmode.current !== 'draw' || !dr || !dr.w) return
    const p = toPic(cz.toPane(e.clientX, e.clientY))
    if (dr.k === 'pen') dr.p.push(p)
    else dr.p[dr.p.length - 1] = p
  }
  const onCUp = (e: React.PointerEvent) => {
    cptrs.current.delete(e.pointerId)
    if (cmode.current === 'zoom') {
      cz.handlers.onPointerUp(e)
      if (!cptrs.current.size) cmode.current = null
      return
    }
    cmode.current = cptrs.current.size ? cmode.current : null
    const d = draft.current
    draft.current = null
    if (d?.w) finishDraft(d)
  }
  /** Trackpad pinch / ctrl+scroll on a computer */
  const onWheel = (e: React.WheelEvent) => {
    const l = local(e)
    setViewAt(view.current[0] * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), toNorm(l.x, l.y), l.x, l.y)
  }
  const zoomMainBy = (f: number) => {
    const b = box.current
    if (!b) return
    const x = b.clientWidth / 2,
      y = b.clientHeight / 2
    setViewAt(view.current[0] * f, toNorm(x, y), x, y, true)
  }
  const undo = () => {
    if (pendingAngle) return setPendingAngle(null)
    if (!shapes.length) return
    setShapes((l) => l.slice(0, -1))
    log({ e: 'undo' })
  }
  const clearAll = () => {
    setShapes([])
    setPendingAngle(null)
    setTimer({ a: null, b: null })
    log({ e: 'clear' })
  }

  // ----- recording -----
  const startRec = async () => {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || ''
      const r = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined)
      chunks.current = []
      r.ondataavailable = (ev) => ev.data.size && chunks.current.push(ev.data)
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const type = r.mimeType || mime || 'audio/mp4'
        take.current = { blob: new Blob(chunks.current, { type }), mime: type, ms: Math.round(performance.now() - t0.current), start: startSnap.current!, events: events.current }
        setRec('done')
      }
      const v = video.current
      startSnap.current = { v: v?.currentTime || 0, r: rate, shapes: [...shapes], timer: { ...timer }, z: view.current, cmp: cmpLive.current ? { ...cmpLive.current, c: cmpRef.current?.time() ?? cmpLive.current.c } : null, ...(flipRef.current ? { f: 1 as const } : {}) }
      events.current = []
      if (v && !v.paused) events.current.push({ t: 0, e: 'play', v: v.currentTime, r: rate })
      recorder.current = r
      t0.current = performance.now()
      r.start(1000)
      setRec('rec')
    } catch {
      setError('Allow microphone access to record a voice-over.')
    }
  }
  const stopRec = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
    video.current?.pause()
    setPlaying(false)
  }
  const discard = () => {
    take.current = null
    setRec('idle')
    setRecMs(0)
  }

  const send = async () => {
    setError(null)
    const t = take.current
    if (rec === 'done' && t) {
      setSending(true)
      const err = await onSend({ type: 'breakdown', video_path: videoPath, mime: t.mime, duration: t.ms, start: t.start, events: t.events }, t.blob)
      setSending(false)
      if (err) setError(err)
      return
    }
    // Still frame: snapshot it now and send in the background, so the coach keeps editing
    const frame: Omit<BreakdownData, 'audio_path'> = { type: 'breakdown', video_path: videoPath, still: Math.round((video.current?.currentTime || 0) * 1000) / 1000, shapes: [...shapes], timer: { ...timer }, view: view.current, cmp: cmpLive.current ? { ...cmpLive.current, c: cmpRef.current?.time() ?? cmpLive.current.c } : null, ...(flipRef.current ? { flip: 1 as const } : {}) }
    setFramesOut((n) => n + 1)
    const err = await onSend(frame, null)
    setFramesOut((n) => n - 1)
    if (err) return setError(`Frame didn’t send: ${err}`)
    setFramesSent((n) => n + 1)
    setSentFlash(Date.now())
  }

  const recording = rec === 'rec'
  const TOOLS: { k: Tool; icon: React.ReactNode; label: string }[] = [
    { k: null, icon: <Hand className="w-5 h-5" />, label: 'Move' },
    { k: 'pen', icon: <Pencil className="w-5 h-5" />, label: 'Draw' },
    { k: 'line', icon: <Slash className="w-5 h-5" />, label: 'Line' },
    { k: 'arrow', icon: <MoveUpRight className="w-5 h-5" />, label: 'Arrow' },
    { k: 'circle', icon: <Circle className="w-5 h-5" />, label: 'Circle' },
    { k: 'angle', icon: <span className="text-lg font-black leading-none">∠</span>, label: 'Angle' },
  ]

  return (
    <div className="fixed inset-0 z-[90] bg-black flex flex-col select-none" role="dialog" aria-modal aria-label="Video Breakdown">
      <div className="relative flex-1 min-h-0 overflow-hidden">
       <div className={`absolute inset-0 flex ${cmp?.lay === 'stack' ? 'flex-col' : 'flex-row'}`}>
       <div ref={box} className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
        <video
          ref={video}
          src={videoSrc}
          playsInline
          muted={muted}
          preload="auto"
          className="absolute inset-0 w-full h-full object-contain"
          onLoadedMetadata={(e) => {
            setDur(e.currentTarget.duration || 0)
            setReady(true)
          }}
          onEnded={() => {
            setPlaying(false)
            log({ e: 'pause', v: video.current?.currentTime || 0 })
          }}
          onError={() => setError('This video can’t be played on this device.')}
        />
        <canvas
          ref={canvas}
          className={`absolute inset-0 w-full h-full touch-none ${tool ? 'cursor-crosshair' : ''}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onWheel={onWheel}
        />
        <div className="absolute right-2 bottom-2 flex gap-1.5">
          <button type="button" onClick={toggleFlip} aria-label="Flip Video" aria-pressed={flip} className={`gen-hit h-8 px-2 rounded-lg text-[10px] font-extrabold flex items-center gap-1 cursor-pointer ${flip ? 'bg-[#1746b8] text-white' : 'bg-slate-900/80 text-white'}`}>
            <FlipHorizontal2 className="w-4 h-4" /> Flip
          </button>
          <button type="button" onClick={() => zoomMainBy(1 / 1.4)} aria-label="Zoom Out" className="gen-hit w-8 h-8 rounded-lg bg-slate-900/80 text-white flex items-center justify-center cursor-pointer"><Minus className="w-4 h-4" /></button>
          <button type="button" onClick={() => zoomMainBy(1.4)} aria-label="Zoom In" className="gen-hit w-8 h-8 rounded-lg bg-slate-900/80 text-white flex items-center justify-center cursor-pointer"><Plus className="w-4 h-4" /></button>
        </div>
       </div>
       {cmp && (
         <div ref={cz.box} className={`relative flex-1 min-w-0 min-h-0 overflow-hidden ${cmp.lay === 'stack' ? 'border-t' : 'border-l'} border-white/25`}>
           <div ref={cz.inner} className="absolute inset-0">
             <div className="absolute inset-0" style={cmp.fx ? { scale: '-1 1' } : undefined}>
               <CompareVideo ref={cmpRef} src={cmp.src} onReady={(d) => setCmpDur(d)} onError={(m) => setError(m)} />
             </div>
             <canvas ref={cmpCanvas} className="absolute inset-0 w-full h-full pointer-events-none" />
           </div>
           {/* a drawing tool draws here; no tool = drag to move; two fingers / wheel zoom */}
           <div
             className={`absolute inset-0 touch-none ${tool ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
             onPointerDown={onCDown}
             onPointerMove={onCMove}
             onPointerUp={onCUp}
             onPointerCancel={onCUp}
             onWheel={cz.handlers.onWheel}
           />
           <span className="absolute left-2 bottom-2 px-2 py-1 rounded-lg bg-slate-900/80 text-white text-[10px] font-extrabold pointer-events-none">{cmp.src.label} · {fmtFine(cmpTime)}{cz.label > 1.01 ? ` · ${cz.label.toFixed(1)}x` : ''}</span>
           <div className="absolute right-2 bottom-2 flex gap-1.5">
             <button type="button" onClick={toggleCmpFlip} aria-label="Flip Compare Video" aria-pressed={!!cmp.fx} className={`gen-hit h-8 px-2 rounded-lg text-[10px] font-extrabold flex items-center gap-1 cursor-pointer ${cmp.fx ? 'bg-[#1746b8] text-white' : 'bg-slate-900/80 text-white'}`}>
               <FlipHorizontal2 className="w-4 h-4" /> Flip
             </button>
             {cz.label > 1.01 && <button type="button" onClick={cz.reset} className="h-8 px-2 rounded-lg bg-slate-900/80 text-white text-[10px] font-extrabold cursor-pointer">Reset</button>}
             <button type="button" onClick={() => cz.zoomBy(1 / 1.4)} aria-label="Zoom Out Compare" className="gen-hit w-8 h-8 rounded-lg bg-slate-900/80 text-white flex items-center justify-center cursor-pointer"><Minus className="w-4 h-4" /></button>
             <button type="button" onClick={() => cz.zoomBy(1.4)} aria-label="Zoom In Compare" className="gen-hit w-8 h-8 rounded-lg bg-slate-900/80 text-white flex items-center justify-center cursor-pointer"><Plus className="w-4 h-4" /></button>
           </div>
           {!recording && (
             <button type="button" onClick={() => setCmp(null)} aria-label="Remove Compare Video" className="absolute left-2 top-2 w-8 h-8 rounded-lg bg-slate-900/80 text-white flex items-center justify-center cursor-pointer">
               <X className="w-4 h-4" />
             </button>
           )}
         </div>
       )}
       </div>
        {zoomLabel > 1.01 && (
          <button type="button" onClick={resetZoom} className="absolute left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-xs font-extrabold cursor-pointer" style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}>
            {zoomLabel.toFixed(1)}x · Reset
          </button>
        )}

        {/* top left: close + record */}
        <div className="gen-brk-l absolute left-3 flex gap-2" style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}>
          <button type="button" onClick={() => (recording ? undefined : onClose())} disabled={recording} aria-label="Close" className={btn}>
            <X className="w-5 h-5" />
          </button>
          {!cmp && !recording && (
            <button type="button" onClick={() => setLinkOpen(true)} aria-label="Compare With Another Video" className={`${btn} w-auto px-3 gap-1.5`}>
              <Columns2 className="w-5 h-5" />
              <span className="text-xs font-extrabold">Compare</span>
            </button>
          )}
          {rec !== 'done' && (
            <button type="button" onClick={recording ? stopRec : startRec} disabled={!ready} aria-label={recording ? 'Stop Recording' : 'Record Voice-Over'} className={`${btn} ${recording ? '!bg-red-600 w-auto px-3 gap-1.5' : 'text-red-500'}`}>
              {recording ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span className="text-xs font-extrabold tabular-nums">{fmt(recMs / 1000)}</span>
                </>
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </button>
          )}
        </div>

        {/* right: tools */}
        <div className="gen-brk-tools absolute right-3 flex flex-col gap-0 rounded-2xl bg-slate-800/85 overflow-hidden" style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}>
          {TOOLS.map((t) => (
            <button key={t.label} type="button" onClick={() => { setTool(t.k === null || tool === t.k ? null : t.k); setPendingAngle(null) }} aria-label={t.label} aria-pressed={tool === t.k} className={`w-11 h-11 flex items-center justify-center cursor-pointer border-b border-white/10 ${tool === t.k ? 'bg-white/20' : ''}`} style={{ color: tool === t.k ? color : '#e2e8f0' }}>
              {t.icon}
            </button>
          ))}
          <button type="button" onClick={undo} aria-label="Undo" className="w-11 h-11 flex items-center justify-center text-slate-200 cursor-pointer border-b border-white/10">
            <Undo2 className="w-5 h-5" />
          </button>
          <button type="button" onClick={clearAll} aria-label="Clear All" className="w-11 h-11 flex items-center justify-center text-red-400 cursor-pointer">
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
        {/* colors */}
        <div className="gen-brk-l absolute left-3 flex flex-col gap-1.5 p-1.5 rounded-2xl bg-slate-800/85" style={{ top: 'calc(max(0.75rem, env(safe-area-inset-top)) + 3.5rem)' }}>
          {COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Color ${c}`} className={`gen-hit w-8 h-8 rounded-full cursor-pointer border-2 ${color === c ? 'border-white scale-110' : 'border-transparent'}`} style={{ background: c }} />
          ))}
        </div>

        {pendingAngle && <div className="absolute left-1/2 -translate-x-1/2 bottom-3 px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-xs font-bold">Now drag from the corner to set the second side</div>}
        {error && <div className="absolute left-1/2 -translate-x-1/2 top-20 px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-bold max-w-[80%] text-center">{error}</div>}
      </div>

      {/* bottom controls */}
      <div className="gen-brk-bar bg-black px-3 pt-2 space-y-2" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Turn Video Sound On' : 'Mute Video'} className={btn}>
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
          <button type="button" onClick={cycleRate} aria-label="Playback Speed" className={`${btn} text-sm font-extrabold`}>
            {rate === 1 ? '1x' : rate === 0.5 ? '½x' : '¼x'}
          </button>
          <button type="button" onClick={() => step(-1)} aria-label="Back One Frame" className={btn}>
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button type="button" onClick={() => step(1)} aria-label="Forward One Frame" className={btn}>
            <ChevronRight className="w-5 h-5" />
          </button>
          <button type="button" onClick={markTimer} onDoubleClick={clearTimer} aria-label="Stopwatch: Mark Start, Then End" className={`${btn} ${timer.a != null && timer.b == null ? 'text-yellow-300' : ''}`}>
            <Timer className="w-5 h-5" />
          </button>
          {timer.a != null && (
            <button type="button" onClick={clearTimer} aria-label="Clear Stopwatch" className="text-[11px] font-bold text-slate-400 cursor-pointer">
              Clear
            </button>
          )}
          <div className="flex-1" />
          <span className="text-[11px] font-bold text-slate-400 tabular-nums">
            {fmtFine(time)} / {fmt(dur)}
          </span>
        </div>
        {cmp && (
          <div className="space-y-1.5">
            {/* Optional sync, layout, remove */}
            <div className="flex items-center gap-2">
              <button type="button" onClick={toggleLink} className={`h-9 px-3 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 ${cmp.l ? 'bg-emerald-500 text-white' : 'bg-white text-slate-900'}`}>
                {cmp.l ? <Link2 className="w-4 h-4" /> : <Link2Off className="w-4 h-4" />}
                {cmp.l ? 'Synced' : 'Sync'}
              </button>
              <span className="flex-1 min-w-0 text-[11px] font-semibold text-slate-400 leading-tight">
                {cmp.l ? `Moving together (${cmp.o >= 0 ? '+' : ''}${cmp.o.toFixed(2)}s). Tap Synced to unlink.` : 'Optional: line both up on the same moment, then Sync to move them together.'}
              </span>
              <button type="button" onClick={() => { const k = cmpLive.current ?? cmp; setCmp({ ...k, lay: k.lay === 'side' ? 'stack' : 'side' }); requestAnimationFrame(() => cz.zoomBy(1)) }} aria-label="Switch Layout" className="gen-hit w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center cursor-pointer shrink-0">
                {cmp.lay === 'side' ? <Rows2 className="w-4 h-4" /> : <Columns2 className="w-4 h-4" />}
              </button>
              {!recording && (
                <button type="button" onClick={() => setCmp(null)} aria-label="Remove Compare Video" className="gen-hit w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center cursor-pointer shrink-0">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
        <div className="gen-brk-scrub flex items-center gap-3 rounded-2xl bg-slate-800/85 px-3 py-2">
          {cmp && <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-400 shrink-0 w-[3.25rem]">Your Video</span>}
          <button type="button" onClick={playing ? pause : play} disabled={!ready} aria-label={playing ? 'Pause' : 'Play'} className="w-10 h-10 rounded-full bg-white/90 text-slate-900 flex items-center justify-center cursor-pointer shrink-0">
            {playing ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>
          <Scrubber value={time} max={dur} onChange={(t) => { if (playing) pause(); seek(t) }} />
        </div>
        {rec === 'done' ? (
          <div className="flex gap-2">
            <button type="button" onClick={discard} className="flex-1 h-11 rounded-2xl bg-slate-800 text-white text-sm font-extrabold cursor-pointer flex items-center justify-center gap-1.5">
              <RotateCcw className="w-4 h-4" /> Re-Record
            </button>
            <button type="button" onClick={() => take.current && setPreview(URL.createObjectURL(take.current.blob))} className="flex-1 h-11 rounded-2xl bg-slate-800 text-white text-sm font-extrabold cursor-pointer flex items-center justify-center gap-1.5">
              <Play className="w-4 h-4" /> Preview
            </button>
            <button type="button" onClick={send} disabled={sending} className="flex-1 h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60">
              <Send className="w-4 h-4" /> {sending ? 'Sending…' : 'Send'}
            </button>
          </div>
        ) : (
          !recording && (
            <div className="flex gap-2 items-center">
              <p className="gen-brk-tip flex-1 text-[11px] font-semibold text-slate-400">Tap the mic to record a voice-over while you play, pause and draw. Or send this frame as is.</p>
              <button type="button" onClick={send} disabled={!ready} className={`h-10 px-4 rounded-2xl text-white text-xs font-extrabold cursor-pointer flex items-center gap-1.5 disabled:opacity-50 transition-colors ${sentFlash ? 'bg-emerald-600' : 'bg-white/15'}`}>
                {sentFlash ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />} {framesOut ? 'Sending…' : sentFlash ? `Sent${framesSent > 1 ? ` · ${framesSent}` : ''}` : 'Send Frame'}
              </button>
            </div>
          )
        )}
        {cmp && (
          <>
            {/* Compare video's own track: play, frame by frame, scrub */}
            <div className="flex items-center gap-2 rounded-2xl bg-slate-900 border border-white/10 px-2 py-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-400 shrink-0 w-[3.25rem]">Compare</span>
              <button type="button" onClick={toggleCmpPlay} aria-label={cmpPlaying ? 'Pause Compare Video' : 'Play Compare Video'} className="gen-hit w-9 h-9 rounded-full bg-white/90 text-slate-900 flex items-center justify-center cursor-pointer shrink-0">
                {cmpPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </button>
              <button type="button" onClick={() => cmpStep(-1)} aria-label="Compare Back One Frame" className="gen-hit w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center cursor-pointer shrink-0">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => cmpStep(1)} aria-label="Compare Forward One Frame" className="gen-hit w-9 h-9 rounded-xl bg-slate-800 text-white flex items-center justify-center cursor-pointer shrink-0">
                <ChevronRight className="w-4 h-4" />
              </button>
              <input type="range" min={0} max={cmpDur || 0} step={0.001} value={cmpTime} onChange={(e) => { if (playing) pause(); cmpRef.current?.pause(); cmpSeek(Number(e.target.value)) }} aria-label="Scrub Compare Video" className="flex-1 min-w-0 accent-white" />
              <span className="text-[10px] font-bold text-slate-400 tabular-nums shrink-0">{fmtFine(cmpTime)}</span>
            </div>
          </>
        )}
      </div>

      {linkOpen && (
        <div className="fixed inset-0 z-[96] bg-black/60 flex items-end sm:items-center justify-center" onClick={() => setLinkOpen(false)}>
          <div className="gen-wipe-up w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
            <div className="flex items-center gap-2">
              <div className="flex-1 text-base font-black text-slate-900">Compare With Another Video</div>
              <CloseX onClick={() => setLinkOpen(false)} />
            </div>
            <p className="text-xs font-semibold text-slate-500">Paste a YouTube, Google Drive or MLB clip link (Copy Link on an Arsenal Report comp). Drive videos must be shared “Anyone with the link”.</p>
            <input autoFocus value={linkText} onChange={(e) => setLinkText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCompare()} placeholder="https://youtu.be/… or drive.google.com/…" className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm font-semibold outline-none focus:border-[#1746b8]" />
            {error && <p className="text-xs font-bold text-red-600">{error}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={addCompare} disabled={linkBusy || !linkText.trim()} className="flex-1 h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50">{linkBusy ? 'Loading…' : 'Add Video'}</button>
            </div>
          </div>
        </div>
      )}
      {preview && take.current && (
        <BreakdownPlayer
          videoSrc={videoSrc}
          audioSrc={preview}
          data={{ type: 'breakdown', video_path: videoPath, duration: take.current.ms, start: take.current.start, events: take.current.events }}
          title="Preview"
          onClose={() => {
            URL.revokeObjectURL(preview)
            setPreview(null)
          }}
        />
      )}
    </div>
  )
}

/** Fewer points in a freehand line (keeps the saved data small) */
function thin(p: Pt[]): Pt[] {
  const out: Pt[] = [p[0]]
  for (const q of p.slice(1)) {
    const l = out[out.length - 1]
    if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.004) out.push([Math.round(q[0] * 1000) / 1000, Math.round(q[1] * 1000) / 1000])
  }
  if (out.length === 1) out.push(p[p.length - 1])
  return out
}

function Scrubber({ value, max, onChange }: { value: number; max: number; onChange: (t: number) => void }) {
  const ticks = 24
  return (
    <div className="relative flex-1 h-10">
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-between pointer-events-none">
        {Array.from({ length: ticks + 1 }, (_, i) => (
          <span key={i} className={`w-px bg-white/50 ${i % 4 === 0 ? 'h-5' : 'h-2.5'}`} />
        ))}
      </div>
      <div className="absolute top-1/2 -translate-y-1/2 w-1 h-8 rounded-full bg-white pointer-events-none" style={{ left: `calc(${max ? (value / max) * 100 : 0}% - 2px)` }} />
      <input type="range" min={0} max={max || 0} step={0.001} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Scrub Video" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
    </div>
  )
}

// =====================================================================
// Player (everyone): replays the coach's voice-over and moves on the original video
// =====================================================================
export function BreakdownPlayer({ videoSrc, audioSrc, data, title, onClose }: { videoSrc: string | null; audioSrc?: string | null; data: BreakdownData; title?: string; onClose: () => void }) {
  useBackClose(onClose)
  const video = useRef<HTMLVideoElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const still = data.still != null || !data.events
  const shapes = useRef<Shape[]>(data.shapes || data.start?.shapes || [])
  const timer = useRef<StopTimer | null>(data.timer || data.start?.timer || null)
  const view = useRef<View>(data.view || data.start?.z || NO_ZOOM)
  const flipP = useRef<boolean>(!!(data.flip ?? data.start?.f))
  // Compare video follows the main video (offset) or holds its own time
  const startCmp = data.cmp ?? data.start?.cmp ?? null
  const cmpK = useRef<Cmp | null>(startCmp)
  const [cmpShown, setCmpShown] = useState<Cmp | null>(startCmp)
  const cmpRef = useRef<CompareHandle>(null)
  const cmpApplied = useRef('')
  const pz = usePaneZoom()
  const noVideo = useRef<HTMLVideoElement>(null)
  const cmpCanvas = useOverlay(
    (ctx, _r, W, H) => {
      const pane = { x: 0, y: 0, w: W, h: H }
      drawShapes(ctx, pane, shapes.current, null, undefined, 1)
      const cv = cmpRef.current
      if (cv) drawShapes(ctx, cv.picture(W, H), shapes.current, null, pane, 2)
    },
    noVideo,
    pz.box
  )
  /** The recorded compare zoom on this screen (picture-relative zoom → this pane) */
  const paneZ = (k: Cmp | null | undefined): View | undefined => {
    if (!k?.z || !k.zp) return k?.z
    const b = pz.box.current,
      cv = cmpRef.current
    if (!b || !cv) return k.z
    return zToPane(k.z, b.clientWidth, b.clientHeight, cv.picture(b.clientWidth, b.clientHeight))
  }
  const showCmp = (k: Cmp | null) => {
    cmpK.current = k
    setCmpShown((cur) => (JSON.stringify(cur?.src) === JSON.stringify(k?.src) && cur?.lay === k?.lay ? cur : k))
  }
  const ctrl = useRef({ idx: 0, lastT: -1, playing: false, v0: data.start?.v ?? data.still ?? 0, t0: 0, rate: data.start?.r ?? 1, applied: -1 })
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const totalMs = data.duration || 0

  const reset = useCallback(() => {
    shapes.current = [...(data.start?.shapes || [])]
    timer.current = data.start?.timer || null
    view.current = data.start?.z || NO_ZOOM
    flipP.current = !!data.start?.f
    showCmp(data.start?.cmp ?? null)
    cmpApplied.current = ''
    ctrl.current = { idx: 0, lastT: -1, playing: false, v0: data.start?.v ?? 0, t0: 0, rate: data.start?.r ?? 1, applied: -1 }
    const v = video.current
    if (v) {
      v.pause()
      v.playbackRate = data.start?.r ?? 1
      v.currentTime = data.start?.v ?? 0
    }
  }, [data])

  // Show the starting (or still) frame once the video loads
  const onMeta = () => {
    const v = video.current
    if (!v) return
    v.currentTime = still ? data.still ?? 0 : data.start?.v ?? 0
  }

  // Still frame with a compare video: park it at the matching moment
  const parkStill = () => {
    const k = cmpK.current
    if (!still || !k) return
    cmpRef.current?.seek(k.l ? (data.still ?? 0) + k.o : k.c)
  }

  // Sync loop: apply timeline events up to the voice-over's current time
  useEffect(() => {
    if (still) return
    let raf = 0
    const loop = () => {
      const a = audio.current,
        v = video.current
      if (a && v) {
        const t = a.currentTime * 1000
        setPos(t)
        if (t < ctrl.current.lastT - 50) reset() // scrubbed back: rebuild from the start
        const c = ctrl.current
        const evs = data.events || []
        while (c.idx < evs.length && evs[c.idx].t <= t) {
          const ev = evs[c.idx++]
          if (ev.e === 'play') Object.assign(c, { playing: true, v0: ev.v ?? v.currentTime, t0: ev.t, rate: ev.r ?? c.rate, applied: -1 })
          else if (ev.e === 'pause') Object.assign(c, { playing: false, v0: ev.v ?? v.currentTime, t0: ev.t, applied: -1 })
          else if (ev.e === 'seek') Object.assign(c, { v0: ev.v ?? 0, t0: ev.t, applied: -1 })
          else if (ev.e === 'rate') {
            const cur = c.playing ? c.v0 + ((ev.t - c.t0) / 1000) * c.rate : c.v0
            Object.assign(c, { v0: cur, t0: ev.t, rate: ev.r ?? 1 })
            v.playbackRate = c.rate
          } else if (ev.e === 'shape' && ev.s) shapes.current = [...shapes.current, ev.s]
          else if (ev.e === 'undo') shapes.current = shapes.current.slice(0, -1)
          else if (ev.e === 'clear') {
            shapes.current = []
            timer.current = null
          } else if (ev.e === 'timer') timer.current = ev.a == null ? null : { a: ev.a ?? null, b: ev.b ?? null }
          else if (ev.e === 'view' && ev.z) view.current = ev.z
          else if (ev.e === 'flip') flipP.current = !!ev.v
          else if (ev.e === 'cmp') showCmp(ev.k ?? null)
        }
        c.lastT = t
        const audioOn = !a.paused && !a.ended
        if (c.playing && audioOn) {
          const want = c.v0 + ((t - c.t0) / 1000) * c.rate
          if (Math.abs(v.currentTime - want) > 0.25) v.currentTime = Math.min(want, (v.duration || want) - 0.01)
          if (v.playbackRate !== c.rate) v.playbackRate = c.rate
          if (v.paused && !v.ended) v.play().catch(() => {})
        } else {
          if (!v.paused) v.pause()
          if (c.applied !== c.t0 + c.v0) {
            c.applied = c.t0 + c.v0
            if (Math.abs(v.currentTime - c.v0) > 0.01) v.currentTime = c.v0
          }
        }
      }
      const k = cmpK.current,
        cv = cmpRef.current
      pz.show(paneZ(k))
      // Wait until the compare video is ready: YouTube must finish its muted warm-up play,
      // or it stays black (pausing it mid warm-up is what blanked YouTube compares for players)
      if (k && cv && v && cv.ready()) {
        const moving = ctrl.current.playing && !!a && !a.paused && !a.ended
        if (k.l && moving) {
          const want = v.currentTime + k.o
          if (Math.abs(cv.time() - want) > cv.tolerance) cv.seek(want)
          if (cv.paused()) cv.play(ctrl.current.rate)
          cmpApplied.current = ''
        } else {
          const want = k.l ? v.currentTime + k.o : k.c
          const key = `${k.l}:${want.toFixed(3)}`
          if (cmpApplied.current !== key) {
            cmpApplied.current = key
            if (!cv.paused()) cv.pause()
            cv.seek(want)
          }
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [data, still, reset])

  const canvas = useOverlay(
    (ctx, r, W, H) => {
      const z = clampView(view.current, r, W, H)
      applyVideoZoom(video.current, r, W, H, z, flipP.current)
      drawShapes(ctx, zoomed(r, W, H, z).R, shapes.current, timer.current, r)
    },
    video,
    box
  )

  const toggle = () => {
    const a = audio.current
    if (!a) return
    if (a.paused) {
      if (a.ended || a.currentTime * 1000 >= totalMs - 50) {
        a.currentTime = 0
        reset()
      }
      a.play().then(() => setPlaying(true)).catch(() => {})
    } else {
      a.pause()
      setPlaying(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[95] bg-black flex flex-col" role="dialog" aria-modal aria-label="Video Breakdown">
      <div className="relative flex-1 min-h-0 overflow-hidden">
       <div className={`absolute inset-0 flex ${cmpShown?.lay === 'stack' ? 'flex-col' : 'flex-row'}`}>
       <div ref={box} className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
        {videoSrc ? (
          <video ref={video} src={videoSrc} playsInline muted preload="auto" onLoadedMetadata={onMeta} className="absolute inset-0 w-full h-full object-contain" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-center text-slate-400 text-sm font-bold px-8">
            {data.expired ? 'This video expired (chat videos are kept 30 days). The voice-over still plays.' : 'Loading video…'}
          </div>
        )}
        <canvas ref={canvas} className="absolute inset-0 w-full h-full pointer-events-none" />
       </div>
       {cmpShown && (
         <div ref={pz.box} className={`relative flex-1 min-w-0 min-h-0 overflow-hidden ${cmpShown.lay === 'stack' ? 'border-t' : 'border-l'} border-white/25`}>
           <div ref={pz.inner} className="absolute inset-0">
             <div className="absolute inset-0" style={cmpShown.fx ? { scale: '-1 1' } : undefined}>
               <CompareVideo ref={cmpRef} src={cmpShown.src} onReady={() => { cmpApplied.current = ''; parkStill(); pz.show(paneZ(cmpK.current)) }} />
             </div>
             <canvas ref={cmpCanvas} className="absolute inset-0 w-full h-full pointer-events-none" />
           </div>
           <span className="absolute left-2 bottom-2 px-2 py-1 rounded-lg bg-slate-900/80 text-white text-[10px] font-extrabold">{cmpShown.src.label}</span>
         </div>
       )}
       </div>
        <div className="absolute left-3 right-3 flex items-center gap-2" style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}>
          <button type="button" onClick={onClose} aria-label="Close" className={btn}>
            <X className="w-5 h-5" />
          </button>
          <span className="px-3 py-1.5 rounded-full bg-slate-900/80 text-white text-xs font-extrabold">{title || (still ? 'Annotated Frame' : 'Video Breakdown')}</span>
        </div>
      </div>
      {!still && (
        <div className="bg-black px-3 pt-2" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          {audioSrc && <audio ref={audio} src={audioSrc} preload="auto" onEnded={() => setPlaying(false)} />}
          <div className="flex items-center gap-3 rounded-2xl bg-slate-800/85 px-3 py-2">
            <button type="button" onClick={toggle} disabled={!audioSrc} aria-label={playing ? 'Pause' : 'Play'} className="w-11 h-11 rounded-full bg-white/90 text-slate-900 flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50">
              {playing ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={totalMs || 1}
              value={pos}
              onChange={(e) => {
                if (audio.current) audio.current.currentTime = Number(e.target.value) / 1000
              }}
              aria-label="Breakdown Progress"
              className="flex-1 accent-white"
            />
            <span className="text-[11px] font-bold text-slate-400 tabular-nums w-20 text-right">
              {fmt(pos / 1000)} / {fmt(totalMs / 1000)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
