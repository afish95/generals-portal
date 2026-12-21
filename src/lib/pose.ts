// On-device pose detection for Mechanics Check (Google MediaPipe Pose, loaded from a CDN; free, runs on the phone).
import { KEEP, type Clip, type Frame } from '@/lib/mechanics'

const VER = '0.10.14'
const BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/vision_bundle.mjs`
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task'

type Lm = { x: number; y: number; z: number; visibility?: number }
type Landmarker = { detectForVideo: (v: HTMLVideoElement | HTMLCanvasElement, ts: number) => { landmarks: Lm[][]; worldLandmarks: Lm[][] }; close: () => void }
type VisionMod = {
  FilesetResolver: { forVisionTasks: (p: string) => Promise<unknown> }
  PoseLandmarker: { createFromOptions: (f: unknown, o: unknown) => Promise<Landmarker> }
}

let loading: Promise<Landmarker> | null = null
// Import from a URL at run time, out of the bundler's reach
const importUrl = new Function('u', 'return import(u)') as (u: string) => Promise<VisionMod>

export function loadPose(): Promise<Landmarker> {
  if (!loading) {
    loading = (async () => {
      const mod = await importUrl(BUNDLE)
      const files = await mod.FilesetResolver.forVisionTasks(WASM)
      const make = (delegate: 'GPU' | 'CPU') =>
        mod.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 4 })
      try {
        return await make('GPU')
      } catch {
        return await make('CPU')
      }
    })()
    loading.catch(() => (loading = null))
  }
  return loading
}

type VFC = (now: number, meta: { mediaTime: number; presentedFrames: number }) => void
type VideoWithVFC = HTMLVideoElement & { requestVideoFrameCallback?: (cb: VFC) => number }

export function videoFromFile(file: File): Promise<HTMLVideoElement> {
  return new Promise((res, rej) => {
    const v = document.createElement('video')
    // iPhone Safari only loads (and plays) a video that's muted, inline and on the page
    v.muted = true
    v.defaultMuted = true
    v.playsInline = true
    v.setAttribute('muted', '')
    v.setAttribute('playsinline', '')
    v.setAttribute('webkit-playsinline', '')
    v.preload = 'auto'
    v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1'
    document.body.appendChild(v)
    let done = false
    const ok = () => {
      if (done || !v.videoWidth) return
      done = true
      res(v)
    }
    const fail = (msg: string) => {
      if (done) return
      done = true
      v.remove()
      rej(new Error(msg))
    }
    v.addEventListener('loadedmetadata', ok)
    v.addEventListener('loadeddata', ok)
    v.addEventListener('canplay', ok)
    v.onerror = () => fail('This video could not be opened. Try exporting it from Photos as Most Compatible.')
    setTimeout(() => (v.videoWidth ? ok() : fail('This video took too long to open. Trim it to one pitch in Photos and try again.')), 15000)
    v.src = URL.createObjectURL(file)
    v.load()
  })
}

/** Frames per second stored in the file (from the gap between decoded frames). */
export async function probeFps(v: VideoWithVFC): Promise<number> {
  if (!v.requestVideoFrameCallback) return 0
  const times: number[] = []
  v.currentTime = 0
  v.playbackRate = 0.25
  await new Promise<void>((done) => {
    const step: VFC = (_n, m) => {
      times.push(m.mediaTime)
      if (times.length < 40 && !v.ended) v.requestVideoFrameCallback!(step)
      else done()
    }
    v.requestVideoFrameCallback!(step)
    v.play().catch(() => done())
    setTimeout(done, 4000)
  })
  v.pause()
  const d = times.slice(1).map((t, i) => t - times[i]).filter((x) => x > 0.0005).sort((a, b) => a - b)
  if (!d.length) return 0
  return Math.round(1 / d[Math.floor(d.length * 0.25)])
}

export type Diagnosis = { ok: boolean; code: 'ok' | 'tracker' | 'decode' | 'short' | 'long' | 'nobody' | 'small' | 'cutoff'; title: string; fix: string; stats?: string }
export type Analyzed = { clip: Clip; diag: Diagnosis }

const DIAG: Record<Exclude<Diagnosis['code'], 'ok'>, { title: string; fix: string }> = {
  tracker: { title: 'The pose tracker didn’t download', fix: 'Check your signal or Wi-Fi, then tap Try Again. It only downloads once.' },
  decode: { title: 'This phone couldn’t read the video’s frames', fix: 'Re-film with the Camera app, or turn on Settings › Camera › Formats › Most Compatible and film again.' },
  short: { title: 'The clip is too short', fix: 'Start filming before the first move and stop after the follow-through.' },
  long: { title: 'The clip is too long', fix: 'Trim it to one pitch in Photos (Edit, drag the ends), then upload again.' },
  nobody: { title: 'The pitcher wasn’t found in most frames', fix: 'Make sure he’s the only person in frame, lit from the front or side, and fills about half the screen.' },
  small: { title: 'The pitcher is too small on screen', fix: 'Move closer or zoom in so he fills about half the screen height.' },
  cutoff: { title: 'Part of his body leaves the frame', fix: 'Back up, or switch to 0.5×, so head, feet and hands stay in frame through the whole delivery.' },
}
const diag = (code: Diagnosis['code'], stats?: string): Diagnosis => (code === 'ok' ? { ok: true, code, title: 'Looks good', fix: '', stats } : { ok: false, code, ...DIAG[code], stats })

/**
 * Steps through the clip frame by frame (seek → draw → detect). Works on iPhone without playing the video.
 * timeScale turns clip seconds into real seconds (1 for true Slo-Mo files; e.g. 30/240 for a clip already slowed 8×).
 */
export async function analyzeClip(v: HTMLVideoElement, opts: { timeScale: number; fps: number; world: boolean; onProgress?: (p: number) => void }): Promise<Analyzed> {
  const W = v.videoWidth
  const H = v.videoHeight
  const empty: Clip = { frames: [], width: W, height: H, fps: 0 }
  let lm: Landmarker
  try {
    lm = await loadPose()
  } catch {
    return { clip: empty, diag: diag('tracker') }
  }
  const D = v.duration
  if (!isFinite(D) || D <= 0) return { clip: empty, diag: diag('decode') }
  if (D * opts.timeScale < 0.8) return { clip: empty, diag: diag('short', `${(D * opts.timeScale).toFixed(1)} s`) }
  if (D * opts.timeScale > 15) return { clip: empty, diag: diag('long', `${(D * opts.timeScale).toFixed(0)} s`) }
  // iPhone shows real frames after seeking only once the video has started playing
  try {
    await v.play()
    v.pause()
  } catch {
    /* fine: seeking still works on most phones */
  }
  const scale = Math.min(1, 720 / Math.max(W, H))
  const cv = document.createElement('canvas')
  cv.width = Math.round(W * scale)
  cv.height = Math.round(H * scale)
  const g = cv.getContext('2d', { willReadFrequently: true })
  if (!g) return { clip: empty, diag: diag('decode') }
  const fileFps = opts.fps > 0 ? opts.fps : 240
  const step = Math.max(1 / fileFps, D / 320)
  const frames: Frame[] = []
  let tried = 0
  let black = 0
  let prevHip: { x: number; y: number } | null = null
  let ts = 1
  for (let t = 0; t < D; t += step) {
    await seek(v, t)
    g.drawImage(v, 0, 0, cv.width, cv.height)
    tried++
    // all-black frame = the phone didn't decode it
    const px = g.getImageData(cv.width >> 1, cv.height >> 1, 8, 8).data
    let sum = 0
    for (let k = 0; k < px.length; k += 4) sum += px[k] + px[k + 1] + px[k + 2]
    if (sum < 8 * 8 * 3 * 4) black++
    try {
      const out = lm.detectForVideo(cv, (ts += Math.max(1, Math.round(step * 1000))))
      // Teammates can be in the shot: start with the biggest person, then follow whoever is closest to him
      const all = out.landmarks || []
      let pick = -1
      let best = Infinity
      all.forEach((c, j) => {
        const hx = (c[23].x + c[24].x) / 2
        const hy = (c[23].y + c[24].y) / 2
        const ys = c.map((q) => q.y)
        const tall = Math.max(...ys) - Math.min(...ys)
        const score = prevHip ? Math.hypot(hx - prevHip.x, hy - prevHip.y) : -tall
        if (score < best) {
          best = score
          pick = j
        }
      })
      const L = pick >= 0 ? all[pick] : undefined
      if (L) {
        prevHip = { x: (L[23].x + L[24].x) / 2, y: (L[23].y + L[24].y) / 2 }
        const Wl = out.worldLandmarks?.[pick]
        frames.push({
          t: v.currentTime * opts.timeScale,
          ct: v.currentTime,
          p: KEEP.map((i) => ({ x: L[i].x * W, y: L[i].y * H, v: L[i].visibility })),
          w: opts.world && Wl ? KEEP.map((i) => ({ x: Wl[i].x, y: Wl[i].y, z: Wl[i].z })) : undefined,
        })
      }
    } catch {
      /* skip a bad frame */
    }
    opts.onProgress?.(Math.min(1, t / D))
  }
  const clip: Clip = { frames, width: W, height: H, fps: fileFps }
  if (tried && black / tried > 0.6) return { clip, diag: diag('decode', `${black} of ${tried} frames came back black`) }
  const found = frames.length / (tried || 1)
  if (frames.length < 10 || found < 0.3) return { clip, diag: diag('nobody', `found in ${Math.round(found * 100)}% of frames`) }
  const heights = frames.map((f) => (Math.max(...f.p.map((p) => p.y)) - Math.min(...f.p.map((p) => p.y))) / H).sort((a, b) => a - b)
  const med = heights[heights.length >> 1]
  if (med < 0.18) return { clip, diag: diag('small', `${Math.round(med * 100)}% of screen height`) }
  const off = frames.filter((f) => f.p.some((p) => p.x < 0 || p.x > W || p.y < 0 || p.y > H)).length / frames.length
  if (off > 0.4) return { clip, diag: diag('cutoff', `out of frame in ${Math.round(off * 100)}% of frames`) }
  return { clip, diag: diag('ok', `${frames.length} frames read`) }
}

/** Draw a frame of the clip at a given time (for the marking screen) */
export function seek(v: HTMLVideoElement, t: number) {
  return new Promise<void>((res) => {
    const done = () => {
      v.removeEventListener('seeked', done)
      res()
    }
    v.addEventListener('seeked', done)
    v.currentTime = Math.max(0, Math.min(v.duration || t, t))
    setTimeout(done, 800)
  })
}
