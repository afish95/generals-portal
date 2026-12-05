'use client'

// Compare: a second video (YouTube, Google Drive or a video file) shown beside the breakdown video.
// One small interface over both a <video> element and the YouTube player so the breakdown can keep them in sync.

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

export type CompareSrc = { kind: 'youtube'; id: string; label: string } | { kind: 'video'; src: string; label: string }
export type CompareHandle = {
  time: () => number
  duration: () => number
  seek: (t: number) => void
  play: (rate: number) => void
  pause: () => void
  paused: () => boolean
  /** How far it may drift before we re-seek (YouTube seeks are slow) */
  tolerance: number
  /** Loaded (YouTube: primed, so it shows frames). Don't drive it before this. */
  ready: () => boolean
  /** Where the video picture sits inside the W×H compare pane (unzoomed), in pane pixels */
  picture: (W: number, H: number) => { x: number; y: number; w: number; h: number }
}
/** YouTube's iframe is this much taller than the pane at top and bottom (cropped) to hide its bars */
export const YT_CROP = 70
const fit = (a: number, W: number, H: number, top = 0) => {
  const w = W / H > a ? H * a : W,
    h = W / H > a ? H : W / a
  return { x: (W - w) / 2, y: top + (H - h) / 2, w, h }
}
const ytAspects = new Map<string, Promise<number>>()

/** Read a pasted link: YouTube, Google Drive, or a direct video file */
export function parseCompareLink(raw: string): { kind: 'youtube'; id: string } | { kind: 'drive'; id: string } | { kind: 'file'; url: string } | null {
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    return null
  }
  const host = u.hostname.replace(/^www\.|^m\./, '')
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    let id = u.searchParams.get('v') || ''
    if (!id && host === 'youtu.be') id = u.pathname.slice(1)
    if (!id) id = u.pathname.match(/\/(shorts|embed|live)\/([\w-]{6,})/)?.[2] || ''
    return id ? { kind: 'youtube', id } : null
  }
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    const id = u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] || u.searchParams.get('id')
    return id ? { kind: 'drive', id } : null
  }
  if (/\.(mp4|m4v|mov|webm)(\?|$)/i.test(u.pathname + u.search)) return { kind: 'file', url: u.toString() }
  return null
}

/* eslint-disable @typescript-eslint/no-explicit-any */
let ytApi: Promise<any> | null = null
function loadYouTube(): Promise<any> {
  const w = window as any
  if (w.YT?.Player) return Promise.resolve(w.YT)
  if (!ytApi)
    ytApi = new Promise((resolve) => {
      const prev = w.onYouTubeIframeAPIReady
      w.onYouTubeIframeAPIReady = () => {
        prev?.()
        resolve(w.YT)
      }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      document.head.appendChild(s)
    })
  return ytApi
}

const CompareVideo = forwardRef<CompareHandle, { src: CompareSrc; onReady?: (duration: number) => void; onError?: (msg: string) => void }>(function CompareVideo({ src, onReady, onError }, ref) {
  const video = useRef<HTMLVideoElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const yt = useRef<any>(null)
  const [ready, setReadyState] = useState(false)
  const readyRef = useRef(false)
  const aspect = useRef(16 / 9)
  const setReady = (v: boolean) => {
    readyRef.current = v
    setReadyState(v)
  }

  useImperativeHandle(
    ref,
    () =>
      src.kind === 'youtube'
        ? {
            tolerance: 0.35,
            ready: () => readyRef.current,
            picture: (W, H) => fit(aspect.current, W, H + 2 * YT_CROP, -YT_CROP),
            time: () => yt.current?.getCurrentTime?.() ?? 0,
            duration: () => yt.current?.getDuration?.() ?? 0,
            seek: (t) => yt.current?.seekTo?.(Math.max(0, t), true),
            play: (rate) => {
              yt.current?.setPlaybackRate?.(rate)
              yt.current?.playVideo?.()
            },
            pause: () => yt.current?.pauseVideo?.(),
            paused: () => (yt.current?.getPlayerState?.() ?? 2) !== 1,
          }
        : {
            tolerance: 0.12,
            ready: () => readyRef.current,
            picture: (W, H) => fit(video.current?.videoWidth && video.current.videoHeight ? video.current.videoWidth / video.current.videoHeight : 16 / 9, W, H),
            time: () => video.current?.currentTime ?? 0,
            duration: () => video.current?.duration || 0,
            seek: (t) => {
              if (video.current) video.current.currentTime = Math.max(0, Math.min(t, (video.current.duration || t) - 0.01))
            },
            play: (rate) => {
              const v = video.current
              if (!v) return
              v.playbackRate = rate
              v.play().catch(() => {})
            },
            pause: () => video.current?.pause(),
            paused: () => video.current?.paused ?? true,
          },
    [src]
  )

  useEffect(() => {
    if (src.kind !== 'youtube') return
    if (!ytAspects.has(src.id))
      ytAspects.set(
        src.id,
        fetch(`/api/yt-aspect?id=${src.id}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => (j?.aspect > 0 ? j.aspect : 16 / 9))
          .catch(() => 16 / 9)
      )
    ytAspects.get(src.id)!.then((a) => (aspect.current = a))
    let dead = false
    let primed = false
    let primeTimer = 0
    const finish = () => {
      if (primed || dead) return
      primed = true
      window.clearTimeout(primeTimer)
      setReady(true)
      onReady?.(yt.current?.getDuration?.() || 0)
    }
    const el = document.createElement('div')
    host.current?.appendChild(el)
    loadYouTube().then((YT) => {
      if (dead) return
      yt.current = new YT.Player(el, {
        videoId: src.id,
        width: '100%',
        height: '100%',
        host: 'https://www.youtube-nocookie.com',
        playerVars: { playsinline: 1, controls: 0, rel: 0, modestbranding: 1, disablekb: 1, fs: 0, iv_load_policy: 3, mute: 1 },
        events: {
          onReady: (e: any) => {
            // YouTube shows a black frame until a video has actually started playing once,
            // so start it muted, and pause on the first frame as soon as it's running
            e.target.mute()
            e.target.playVideo()
            primeTimer = window.setTimeout(finish, 5000)
          },
          onStateChange: (e: any) => {
            if (!primed && e.data === 1) {
              e.target.pauseVideo()
              e.target.seekTo(0, true)
              finish()
            }
          },
          onError: () => onError?.('YouTube won’t play this video here (it may be private or block embedding).'),
        },
      })
    })
    return () => {
      dead = true
      window.clearTimeout(primeTimer)
      try {
        yt.current?.destroy?.()
      } catch {}
      yt.current = null
      el.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src])

  if (src.kind === 'youtube')
    return (
      <div className="absolute inset-0 bg-black">
        {/* Taller than the pane and cropped, so YouTube's title bar (top) and control bar (bottom) sit off-screen */}
        <div ref={host} className="absolute inset-x-0 -top-[70px] -bottom-[70px] pointer-events-none [&_iframe]:w-full [&_iframe]:h-full" />
        {!ready && <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-400">Loading YouTube…</div>}
      </div>
    )
  return (
    <video
      ref={video}
      src={src.src}
      playsInline
      muted
      preload="auto"
      className="absolute inset-0 w-full h-full object-contain bg-black"
      onLoadedMetadata={(e) => {
        setReady(true)
        onReady?.(e.currentTarget.duration || 0)
      }}
      onError={() => onError?.('That video won’t play. Google Drive files must be shared “Anyone with the link”.')}
    />
  )
})

export default CompareVideo

// ---------------------------------------------------------------------------
// Pinch / wheel / drag zoom for a pane (used for the Compare video)
// view = [scale, centerX, centerY], center in 0–1 of the pane
// ---------------------------------------------------------------------------
export type PaneView = [number, number, number]
export const PANE_NO_ZOOM: PaneView = [1, 0.5, 0.5]
const clampPane = (z: PaneView): PaneView => {
  const s = Math.max(1, Math.min(6, z[0]))
  const h = 1 / (2 * s)
  return [s, Math.max(h, Math.min(1 - h, z[1])), Math.max(h, Math.min(1 - h, z[2]))]
}
export function usePaneZoom(onChange?: (z: PaneView) => void) {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const view = useRef<PaneView>(PANE_NO_ZOOM)
  const [label, setLabel] = useState(1)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const g = useRef<null | { kind: 'pinch'; s0: number; d0: number; ux: number; uy: number } | { kind: 'pan'; x: number; y: number }>(null)
  const changed = useRef(onChange)
  changed.current = onChange

  const apply = () => {
    const b = box.current,
      i = inner.current
    if (!b || !i) return
    const W = b.clientWidth,
      H = b.clientHeight
    const [s, cx, cy] = view.current
    i.style.transformOrigin = '0 0'
    i.style.transform = s === 1 ? '' : `translate(${W / 2 - cx * W * s}px, ${H / 2 - cy * H * s}px) scale(${s})`
    setLabel(Math.round(s * 10) / 10)
  }
  const set = (z: PaneView, notify = true) => {
    view.current = clampPane(z)
    apply()
    if (notify) changed.current?.(view.current)
  }
  /** The pane point (0–1 of the unzoomed content) under screen point (px, py) */
  const under = (px: number, py: number) => {
    const b = box.current!
    const W = b.clientWidth,
      H = b.clientHeight
    const [s, cx, cy] = view.current
    return { ux: (px - (W / 2 - cx * W * s)) / (W * s), uy: (py - (H / 2 - cy * H * s)) / (H * s) }
  }
  const zoomAt = (s: number, px: number, py: number, ux?: number, uy?: number) => {
    const b = box.current
    if (!b) return
    const W = b.clientWidth,
      H = b.clientHeight
    const u = ux != null && uy != null ? { ux, uy } : under(px, py)
    const s1 = Math.max(1, Math.min(6, s))
    set([s1, u.ux + (W / 2 - px) / (W * s1), u.uy + (H / 2 - py) / (H * s1)])
  }
  const local = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {}
      pts.current.set(e.pointerId, local(e))
      if (pts.current.size === 2) {
        const [a, b] = [...pts.current.values()]
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        g.current = { kind: 'pinch', s0: view.current[0], d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), ...under(m.x, m.y) }
      } else if (pts.current.size === 1) g.current = { kind: 'pan', ...local(e) }
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!pts.current.has(e.pointerId)) return
      pts.current.set(e.pointerId, local(e))
      const gg = g.current
      if (gg?.kind === 'pinch' && pts.current.size >= 2) {
        const [a, b] = [...pts.current.values()]
        zoomAt((gg.s0 * Math.hypot(a.x - b.x, a.y - b.y)) / gg.d0, (a.x + b.x) / 2, (a.y + b.y) / 2, gg.ux, gg.uy)
      } else if (gg?.kind === 'pan' && view.current[0] > 1) {
        const l = local(e)
        const bx = box.current!
        const [s, cx, cy] = view.current
        set([s, cx - (l.x - gg.x) / (bx.clientWidth * s), cy - (l.y - gg.y) / (bx.clientHeight * s)])
        g.current = { kind: 'pan', ...l }
      }
    },
    onPointerUp: (e: React.PointerEvent) => {
      pts.current.delete(e.pointerId)
      g.current = pts.current.size === 1 ? { kind: 'pan', ...[...pts.current.values()][0] } : null
    },
    onPointerCancel: (e: React.PointerEvent) => {
      pts.current.delete(e.pointerId)
      g.current = null
    },
    onWheel: (e: React.WheelEvent) => {
      const l = local(e)
      zoomAt(view.current[0] * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), l.x, l.y)
    },
  }
  useEffect(() => {
    const onResize = () => apply()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return {
    box,
    inner,
    label,
    handlers,
    zoomBy: (f: number) => {
      const b = box.current
      if (b) zoomAt(view.current[0] * f, b.clientWidth / 2, b.clientHeight / 2)
    },
    reset: () => set(PANE_NO_ZOOM),
    /** Screen point → 0–1 of the unzoomed compare pane (where drawings are stored) */
    toPane: (clientX: number, clientY: number): [number, number] => {
      const b = box.current
      if (!b) return [0.5, 0.5]
      const r = b.getBoundingClientRect()
      const u = under(clientX - r.left, clientY - r.top)
      return [u.ux, u.uy]
    },
    /** Apply a recorded view (no change event) */
    show: (z: PaneView | undefined | null) => {
      const next = clampPane(z || PANE_NO_ZOOM)
      if (next.join() !== view.current.join()) {
        view.current = next
        apply()
      }
    },
  }
}
