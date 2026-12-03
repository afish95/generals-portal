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
}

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
  const [ready, setReady] = useState(false)

  useImperativeHandle(
    ref,
    () =>
      src.kind === 'youtube'
        ? {
            tolerance: 0.35,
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
        <div ref={host} className="absolute inset-0 pointer-events-none [&_iframe]:w-full [&_iframe]:h-full" />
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
