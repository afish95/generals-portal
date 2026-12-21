// On-device pose detection for Mechanics Check (Google MediaPipe Pose, loaded from a CDN; free, runs on the phone).
import { KEEP, type Clip, type Frame } from '@/lib/mechanics'

const VER = '0.10.14'
const BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/vision_bundle.mjs`
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task'

type Lm = { x: number; y: number; z: number; visibility?: number }
type Landmarker = { detectForVideo: (v: HTMLVideoElement, ts: number) => { landmarks: Lm[][]; worldLandmarks: Lm[][] }; close: () => void }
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
        mod.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1 })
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

/**
 * Plays the clip slowly and runs pose detection on each decoded frame.
 * timeScale turns clip seconds into real seconds (1 for true Slo-Mo files; e.g. 30/240 for a clip already slowed 8×).
 */
export async function analyzeClip(v: VideoWithVFC, opts: { timeScale: number; world: boolean; onProgress?: (p: number) => void }): Promise<Clip> {
  const lm = await loadPose()
  const frames: Frame[] = []
  const W = v.videoWidth
  const H = v.videoHeight
  let ts = 1
  v.currentTime = 0
  await new Promise((r) => setTimeout(r, 150))
  v.playbackRate = 0.25
  await new Promise<void>((done) => {
    let lastT = -1
    const grab = (mediaTime: number) => {
      if (mediaTime <= lastT) return
      lastT = mediaTime
      try {
        const out = lm.detectForVideo(v, (ts += 34))
        const L = out.landmarks?.[0]
        if (L) {
          const Wl = out.worldLandmarks?.[0]
          frames.push({
            t: mediaTime * opts.timeScale,
            ct: mediaTime,
            p: KEEP.map((i) => ({ x: L[i].x * W, y: L[i].y * H, v: L[i].visibility })),
            w: opts.world && Wl ? KEEP.map((i) => ({ x: Wl[i].x, y: Wl[i].y, z: Wl[i].z })) : undefined,
          })
        }
      } catch {
        /* skip a bad frame */
      }
      opts.onProgress?.(v.duration ? Math.min(1, mediaTime / v.duration) : 0)
    }
    if (v.requestVideoFrameCallback) {
      const step: VFC = (_n, m) => {
        grab(m.mediaTime)
        if (!v.ended) v.requestVideoFrameCallback!(step)
      }
      v.requestVideoFrameCallback(step)
    } else {
      const tick = () => {
        grab(v.currentTime)
        if (!v.ended) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }
    v.onended = () => done()
    v.play().catch(() => done())
  })
  v.pause()
  return { frames, width: W, height: H, fps: 0 }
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
