'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ExternalLink, PlayCircle } from 'lucide-react'
import { filmedHand, videoThumb, parseVideo } from '@/lib/video'
import GripVideo from './GripVideo'

/** Plays a drill video inside the app (YouTube, Vimeo, Drive, uploaded files); other sites get an Open button. */
export default function VideoEmbed({ url, title }: { url: string | null | undefined; title?: string }) {
  const v = parseVideo(url)
  if (!v) return null
  if (v.kind === 'link')
    return (
      <a href={v.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 text-[#1746b8] text-xs font-extrabold">
        Open video on {v.host} <ExternalLink className="w-3.5 h-3.5" />
      </a>
    )
  // Google Drive: play the file in the phone's own player (Drive's embedded player covers small frames with its controls).
  // If Drive won't stream it, fall back to Drive's player.
  if (v.kind === 'iframe' && v.host === 'Google Drive') return <DriveVideo id={v.src.match(/\/d\/([\w-]+)/)?.[1] || ''} url={url || ''} title={title} />
  const hand = filmedHand(url)
  if (v.kind === 'file' && hand) return <GripVideo key={v.src} src={`${v.src}#t=0.1`} filmed={hand} title={title} />
  if (v.kind === 'iframe' && v.host === 'Vimeo') return <VimeoVideo key={v.src} src={v.src} url={url || ''} title={title} />
  return (
    <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black">
      {v.kind === 'file' ? (
        <video src={v.src} controls playsInline preload="metadata" className="w-full h-full" aria-label={title} />
      ) : (
        <iframe
          src={v.src}
          title={title || 'Drill Video'}
          className="w-full h-full"
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          loading="lazy"
        />
      )}
    </div>
  )
}

/** Some Vimeo owners only let a video play on their own page. The player tells us, so show a button that opens it there. */
function VimeoVideo({ src, url, title }: { src: string; url: string; title?: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    let ready = false
    const hear = (e: MessageEvent) => {
      if (e.origin !== 'https://player.vimeo.com' || !frame.current || e.source !== frame.current.contentWindow) return
      let d = e.data
      try {
        if (typeof d === 'string') d = JSON.parse(d)
      } catch {
        return
      }
      if (d?.event === 'ready') ready = true
      // An error after it has loaded is a playback hiccup, not a locked video
      if (d?.event === 'error' && !ready) setBlocked(true)
    }
    window.addEventListener('message', hear)
    return () => window.removeEventListener('message', hear)
  }, [])
  const img = videoThumb(url)?.img
  if (blocked)
    return (
      <a href={url.trim()} target="_blank" rel="noreferrer" aria-label={`Watch ${title || 'this video'} on Vimeo`} className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#0b1c4d] flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img && <img src={img} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} className="absolute inset-0 w-full h-full object-cover opacity-50" />}
        <span className="relative min-h-11 px-4 rounded-xl bg-white text-[#1746b8] text-sm font-extrabold inline-flex items-center gap-1.5">
          Watch on Vimeo <ExternalLink className="w-4 h-4" />
        </span>
      </a>
    )
  return (
    <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black">
      <iframe ref={frame} src={src} title={title || 'Drill Video'} className="w-full h-full" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen loading="lazy" />
    </div>
  )
}

function DriveVideo({ id, url, title }: { id: string; url: string; title?: string }) {
  const [failed, setFailed] = useState(false)
  const hand = filmedHand(url)
  if (hand && !failed) return <GripVideo key={id} src={`/api/drive-video?id=${id}`} poster={`https://drive.google.com/thumbnail?id=${id}&sz=w800`} filmed={hand} title={title} onFail={() => setFailed(true)} />
  return (
    <div className="space-y-1">
      <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black">
        {failed ? (
          <iframe src={`https://drive.google.com/file/d/${id}/preview`} title={title || 'Drill Video'} className="w-full h-full" allow="autoplay; fullscreen; encrypted-media" allowFullScreen loading="lazy" />
        ) : (
          <video
            src={`/api/drive-video?id=${id}`}
            poster={`https://drive.google.com/thumbnail?id=${id}&sz=w800`}
            controls
            playsInline
            preload="metadata"
            className="w-full h-full object-contain"
            aria-label={title}
            onError={() => setFailed(true)}
          />
        )}
      </div>
      <a href={url.trim()} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1 text-[11px] font-extrabold text-[#1746b8]">
        Open in Google Drive <ExternalLink className="w-3 h-3" />
      </a>
    </div>
  )
}

/** A drill name that expands to show its video and how-to right where it is. */
export function DrillReveal({
  name,
  videoUrl,
  notes,
  meta,
  className = '',
  compact = false,
}: {
  name: string
  videoUrl?: string | null
  notes?: string | null
  meta?: string | null
  className?: string
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const has = !!(videoUrl || notes)
  return (
    <div className={className}>
      <button type="button" onClick={() => has && setOpen((o) => !o)} className={`${compact ? 'w-full' : ''} flex ${open ? 'items-start' : 'items-center'} gap-1.5 text-left ${has ? 'cursor-pointer' : 'cursor-default'}`}>
        <span className={`${compact ? `text-[13px] ${open ? 'break-words' : 'truncate'}` : 'text-sm'} min-w-0 font-extrabold text-slate-900`}>{name}</span>
        {videoUrl && <PlayCircle className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#1746b8] shrink-0`} aria-label="Has video" />}
        {has && !compact && <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition ${open ? 'rotate-180' : ''}`} />}
        {compact && meta && <span className="ml-auto pl-2 shrink-0 text-[11px] font-semibold text-slate-500">{meta}</span>}
      </button>
      {meta && !compact && <div className="text-xs font-semibold text-slate-500">{meta}</div>}
      {open && (
        <div className="mt-2 space-y-2">
          <VideoEmbed url={videoUrl} title={name} />
          {notes && <p className="text-xs font-medium text-slate-600 whitespace-pre-line">{notes.replace(/; (?=\d\)|Heat Zone|\*\*)/g, '\n')}</p>}
        </div>
      )}
    </div>
  )
}

/** "Watch How-To" toggle under a drill in a workout: expands the video and instructions in place. */
export function DrillHowTo({ url, notes, name }: { url?: string | null; notes?: string | null; name: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-1">
      <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 text-xs font-bold text-[#1746b8] cursor-pointer">
        <PlayCircle className="w-3.5 h-3.5" /> {open ? 'Hide How-To' : url ? 'Watch How-To' : 'How-to'}
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <VideoEmbed url={url} title={name} />
          {notes && <p className="text-xs font-medium text-slate-600 whitespace-pre-line">{notes.replace(/; (?=\d\)|Heat Zone|\*\*)/g, '\n')}</p>}
        </div>
      )}
    </div>
  )
}

/** Small video thumbnail for drill rows (falls back to a play icon when there's no image). */
export function VideoThumb({ url, className = 'w-16 h-10' }: { url?: string | null; className?: string }) {
  const t = videoThumb(url)
  const [bad, setBad] = useState(false)
  return (
    <span className={`relative shrink-0 rounded-md overflow-hidden bg-slate-200 flex items-center justify-center ${className}`} aria-hidden="true">
      {t?.img && !bad ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={t.img} alt="" loading="lazy" onError={() => setBad(true)} className="w-full h-full object-cover" />
      ) : t?.file ? (
        <video src={`${t.file}#t=0.5`} preload="metadata" muted playsInline className="w-full h-full object-cover" />
      ) : null}
      {url ? <PlayCircle className="absolute w-4 h-4 text-white drop-shadow" /> : <span className="text-[9px] font-bold text-slate-400">No video</span>}
    </span>
  )
}
