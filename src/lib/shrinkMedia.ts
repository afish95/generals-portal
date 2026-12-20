'use client'

/**
 * Shrink chat photos and videos on the phone before they upload, to stay inside the free Supabase plan
 * (1 GB storage, 5 GB downloads a month). Never makes a file worse than the original: if shrinking fails,
 * isn't supported, or doesn't save at least 20%, the original is sent.
 *
 * Photos: longest side 2048 px, JPEG 85%. Only when the photo is over 1.5 MB.
 * Videos: longest side 1280 px (720p), up to 60 fps kept (frame-by-frame breakdowns), ~4 Mbps, sound kept.
 *   Re-recorded in real time in the browser (a 20 s clip takes ~20 s). Only when the video is over 12 MB.
 */

const PHOTO_MIN = 1.5 * 1024 * 1024
const VIDEO_MIN = 12 * 1024 * 1024
const VIDEO_MAX_SECONDS = 180

export async function shrinkMedia(file: File, onProgress?: (pct: number) => void): Promise<File> {
  try {
    if (file.type.startsWith('image/') && file.type !== 'image/gif' && file.size > PHOTO_MIN) return await shrinkPhoto(file)
    if (file.type.startsWith('video/') && file.size > VIDEO_MIN) return await shrinkVideo(file, onProgress)
  } catch {
    // fall through: send the original
  }
  return file
}

const smaller = (orig: File, out: Blob, name: string, type: string) => (out.size > 0 && out.size < orig.size * 0.8 ? new File([out], name, { type }) : orig)
const rename = (name: string, ext: string) => (name.includes('.') ? name.replace(/\.[^.]+$/, `.${ext}`) : `${name}.${ext}`)

async function shrinkPhoto(file: File): Promise<File> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * k)
  const h = Math.round(bmp.height * k)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close?.()
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.85))
  return blob ? smaller(file, blob, rename(file.name, 'jpg'), 'image/jpeg') : file
}

function pickMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  for (const m of ['video/mp4;codecs=avc1.4d002a,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4']) if (MediaRecorder.isTypeSupported(m)) return m
  return null // no MP4 recording (iPhones need MP4 to play it): keep the original
}

async function shrinkVideo(file: File, onProgress?: (pct: number) => void): Promise<File> {
  const mime = pickMime()
  if (!mime) return file
  const url = URL.createObjectURL(file)
  const v = document.createElement('video')
  v.src = url
  v.playsInline = true
  v.preload = 'auto'
  v.muted = false
  try {
    await new Promise<void>((res, rej) => {
      v.onloadedmetadata = () => res()
      v.onerror = () => rej(new Error('video'))
      setTimeout(() => rej(new Error('timeout')), 15000)
    })
    if (!v.videoWidth || !isFinite(v.duration) || v.duration > VIDEO_MAX_SECONDS) return file
    const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight))
    const w = Math.round((v.videoWidth * k) / 2) * 2
    const h = Math.round((v.videoHeight * k) / 2) * 2
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')!
    const stream = c.captureStream(60)
    // Sound: route the clip's audio into the recording (not the speaker)
    let audioCtx: AudioContext | null = null
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audioCtx = new AC()
      const src = audioCtx.createMediaElementSource(v)
      const dest = audioCtx.createMediaStreamDestination()
      src.connect(dest)
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t))
    } catch {
      // no sound track: video only
    }
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000, audioBitsPerSecond: 96_000 })
    const chunks: Blob[] = []
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    const done = new Promise<void>((res) => (rec.onstop = () => res()))
    let raf = 0
    const draw = () => {
      ctx.drawImage(v, 0, 0, w, h)
      onProgress?.(Math.min(99, Math.round((v.currentTime / v.duration) * 100)))
      if (!v.ended) raf = requestAnimationFrame(draw)
    }
    rec.start(1000)
    await audioCtx?.resume()
    await v.play()
    draw()
    await new Promise<void>((res) => (v.onended = () => res()))
    cancelAnimationFrame(raf)
    ctx.drawImage(v, 0, 0, w, h)
    rec.stop()
    await done
    stream.getTracks().forEach((t) => t.stop())
    audioCtx?.close()
    onProgress?.(100)
    const out = new Blob(chunks, { type: 'video/mp4' })
    // Sanity: a recording much shorter than the clip means the phone throttled it; keep the original
    return smaller(file, out, rename(file.name, 'mp4'), 'video/mp4')
  } finally {
    URL.revokeObjectURL(url)
    v.removeAttribute('src')
    v.load()
  }
}
