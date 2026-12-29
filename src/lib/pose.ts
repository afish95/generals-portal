// On-device pose detection for Mechanics Check (Google MediaPipe Pose, loaded from a CDN; free, runs on the phone).
import { steadycam } from '@/lib/steadycam'
import { KEEP, findEvents, lookAt, sides, type Clip, type Frame } from '@/lib/mechanics'

const VER = '0.10.14'
const BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/vision_bundle.mjs`
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task'

type Lm = { x: number; y: number; z: number; visibility?: number }
// The tracker is shared across every video in the session and only accepts timestamps that keep going up.
// Each clip used to restart at 1, so the second video read got rejected frame after frame ("found in 0%").
let clock = 0
const tick = (ms: number) => (clock += Math.max(1, Math.round(ms)))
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

export type Diagnosis = { ok: boolean; code: 'ok' | 'tracker' | 'decode' | 'short' | 'long' | 'nobody' | 'small' | 'cutoff' | 'angle' | 'hand'; title: string; fix: string; stats?: string; /** which kept picture shows the problem */ at?: number }
export type Analyzed = { clip: Clip; diag: Diagnosis }

const DIAG: Record<Exclude<Diagnosis['code'], 'ok' | 'angle' | 'hand'>, { title: string; fix: string }> = {
  tracker: { title: 'The pose tracker didn’t download', fix: 'Check your signal or Wi-Fi, then tap Try Again. It only downloads once.' },
  decode: { title: 'This phone couldn’t read the video’s frames', fix: 'Re-film with the Camera app, or turn on Settings › Camera › Formats › Most Compatible and film again.' },
  short: { title: 'The clip is too short', fix: 'Start filming before the first move and stop after the follow-through.' },
  long: { title: 'The clip is too long', fix: 'Trim it to one pitch in Photos (Edit, drag the ends), then upload again.' },
  nobody: { title: 'The pitcher wasn’t found in most frames', fix: 'Make sure he’s the only person in frame, lit from the front or side, and fills about half the screen.' },
  small: { title: 'The pitcher is too small on screen', fix: 'Move closer or zoom in so he fills about half the screen height.' },
  cutoff: { title: 'Part of his body leaves the frame', fix: 'Back up, or switch to 0.5×, so head, feet and hands stay in frame through the whole delivery.' },
}
const diag = (code: Exclude<Diagnosis['code'], 'angle' | 'hand'>, stats?: string): Diagnosis => (code === 'ok' ? { ok: true, code, title: 'Looks good', fix: '', stats } : { ok: false, code, ...DIAG[code], stats })

/**
 * Steps through the clip frame by frame (seek → draw → detect). Works on iPhone without playing the video.
 * timeScale turns clip seconds into real seconds (1 for true Slo-Mo files; e.g. 30/240 for a clip already slowed 8×).
 */
export async function analyzeClip(v: HTMLVideoElement, opts: { timeScale: number; /** timeScale is a guess, to be settled after reading */ auto?: boolean; /** when each picture shows, from the file */ cuts?: number[] | null; fps: number; world: boolean; throws?: 'R' | 'L'; /** something other than a pitch: how many quick looks at a long clip, and which seconds of it to read frame by frame */ find?: { looks: number; window: (look: Frame[]) => [number, number] | null }; /** longest side of the kept pictures, px */ size?: number; onProgress?: (p: number) => void }): Promise<Analyzed> {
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
  const scale = Math.min(1, (opts.size ?? 720) / Math.max(W, H))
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
  tick(5000) // fresh start for this clip, well past the last one
  // Upright (portrait) iPhone videos: some iPhones hand the canvas the frame sideways or stretched,
  // so the tracker sees nobody. Try each way of drawing on a few frames and keep the one that finds him.
  // A "swap" way means the phone reported the size sideways, so the picture is turned and the size flipped.
  type Way = { name: string; out: HTMLCanvasElement; swap: boolean; draw: () => void }
  const mk = (w: number, h: number) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  }
  const turned = (out: HTMLCanvasElement, right: boolean): (() => void) => {
    const og = out === cv ? g : out.getContext('2d', { willReadFrequently: true })
    return () => {
      if (og) drawTurned(og, v, out, right)
    }
  }
  const flipped = mk(cv.height, cv.width)
  const ways: Way[] = [
    { name: 'as-is', out: cv, swap: false, draw: () => g.drawImage(v, 0, 0, cv.width, cv.height) },
    { name: 'turn-right', out: cv, swap: false, draw: turned(cv, true) },
    { name: 'turn-left', out: cv, swap: false, draw: turned(cv, false) },
    { name: 'swap-right', out: flipped, swap: true, draw: turned(flipped, true) },
    { name: 'swap-left', out: flipped, swap: true, draw: turned(flipped, false) },
  ]
  let way = ways[0]
  if (W !== H) {
    let best = -1
    for (const w of ways) {
      let hit = 0
      for (const f of [0.2, 0.4, 0.6, 0.8]) {
        await seek(v, D * f)
        w.draw()
        try {
          if (lm.detectForVideo(w.out, tick(200)).landmarks?.length) hit++
        } catch {
          /* skip */
        }
      }
      if (hit > best) {
        best = hit
        way = w
      }
      if (best >= 3) break
    }
    tick(5000)
  }
  const OW = way.swap ? H : W
  const OH = way.swap ? W : H
  const og = way.out === cv ? g : way.out.getContext('2d', { willReadFrequently: true }) || g
  let checked = 0
  /** Read one moment of the video; returns the pitcher's frame, if he was found */
  const shots: Promise<void>[] = []
  const steady = steadycam()
  let slide = { x: 0, y: 0 }
  const readAt = async (t: number, gap: number, keep = true): Promise<Frame | null> => {
    await seek(v, t)
    way.draw()
    tried++
    if (keep) {
      slide = steady(og, way.out.width, way.out.height)
    }
    // all-black frame = the phone didn't decode it. Reading pixels back is slow, so only spot-check.
    if (tried <= 4 || tried % 30 === 0) {
      checked++
      const px = og.getImageData(way.out.width >> 1, way.out.height >> 1, 8, 8).data
      let sum = 0
      for (let k = 0; k < px.length; k += 4) sum += px[k] + px[k + 1] + px[k + 2]
      if (sum < 8 * 8 * 3 * 4) black++
    }
    try {
      const out = lm.detectForVideo(way.out, tick(gap * 1000))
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
      if (!L) return null
      prevHip = { x: (L[23].x + L[24].x) / 2, y: (L[23].y + L[24].y) / 2 }
      const Wl = out.worldLandmarks?.[pick]
      const fr: Frame = {
        t: v.currentTime * opts.timeScale,
        ct: v.currentTime,
        slid: keep ? { x: (slide.x * OW) / way.out.width, y: (slide.y * OH) / way.out.height } : undefined,
        p: KEEP.map((i) => ({ x: L[i].x * OW, y: L[i].y * OH, v: L[i].visibility })),
        w: opts.world && Wl ? KEEP.map((i) => ({ x: Wl[i].x, y: Wl[i].y, z: Wl[i].z })) : undefined,
      }
      if (keep) {
        // Keep this exact picture for marking and replay, so the dots and the picture always match
        shots.push(
          new Promise<void>((done) =>
            way.out.toBlob(
              (b) => {
                if (b) fr.shot = b
                done()
              },
              'image/jpeg',
              0.8,
            ),
          ),
        )
        if (shots.length % 4 === 0) await Promise.all(shots.slice(-4))
      }
      return fr
    } catch {
      return null // skip a bad frame
    }
  }
  // Long clips can't have every frame read. First a quick look (40 frames) to find the delivery, then every frame
  // inside it and a light sampling of the rest.
  let times: number[] = []
  let from = 0
  if (D * fileFps > 320) {
    const look: Frame[] = []
    const looks = opts.find?.looks ?? 40
    for (let k = 0; k < looks; k++) {
      const f = await readAt((D * (k + 0.5)) / looks, D / looks, false)
      if (f) look.push(f)
      opts.onProgress?.(0.15 * ((k + 1) / looks))
    }
    from = 0.15
    prevHip = null
    /** every frame from a to b, and a light sampling of the rest */
    const focus = (a: number, b: number) => {
      const fine = Math.max(1 / fileFps, (b - a) / 280)
      const rest = Math.max(fine, (D - (b - a)) / 40)
      for (let t = 0; t < a; t += rest) times.push(t)
      for (let t = a; t < b; t += fine) times.push(t)
      for (let t = b; t < D; t += rest) times.push(t)
    }
    if (opts.find) {
      const w = opts.find.window(look)
      if (w) focus(Math.max(0, w[0]), Math.min(D, w[1]))
    } else if (look.length >= 20) {
      const quick: Clip = { frames: look, width: OW, height: OH, fps: 0 }
      // the hand he really throws with, so a wrong Throws setting can't point this at the wrong part of the clip
      const e = findEvents(quick, sides(lookAt(quick).hand || opts.throws || 'R'), 'side')
      const pk = look[e.pkh].ct!
      const br = look[e.br].ct!
      const s = opts.timeScale
      // generous on both ends (and enough for a clip that plays only half as slow as answered)
      const a = Math.max(0, pk - 0.5 / s)
      const b = Math.min(D, Math.max(br + 0.25 / s, pk + (opts.auto ? 2 : 1.1) / s))
      if (br > pk && b - a < D * 0.85) focus(a, b)
    }
    tick(5000)
  }
  if (!times.length) for (let t = 0; t < D; t += step) times.push(t)
  // Aim at the middle of each frame. A time right on the edge between two frames rounds down to the one before,
  // which read about a third of frames twice and skipped as many.
  const cuts = opts.cuts
  if (cuts?.length) {
    const pick = new Set<number>()
    let c = 0
    for (const t of times) {
      while (c < cuts.length - 1 && cuts[c + 1] <= t + 1e-4) c++
      pick.add(c)
    }
    times = [...pick].map((k) => (cuts[k] + (cuts[k + 1] ?? cuts[k] + 1 / fileFps)) / 2).filter((t) => t < D)
  } else times = [...new Set(times.map((t) => Math.floor(t * fileFps + 1e-3)))].map((k) => (k + 0.5) / fileFps).filter((t) => t < D)
  tried = 0
  black = 0
  checked = 0
  for (let k = 0; k < times.length; k++) {
    const f = await readAt(times[k], k ? times[k] - times[k - 1] : step)
    // a phone can hand back the same moment twice: keep times moving forward
    if (f && (!frames.length || f.ct! > frames[frames.length - 1].ct!)) frames.push(f)
    opts.onProgress?.(Math.min(1, from + (1 - from) * ((k + 1) / times.length)))
  }
  await Promise.all(shots)
  const clip: Clip = { frames, width: OW, height: OH, fps: fileFps, way: way.name }
  if (checked && black / checked > 0.6) return { clip, diag: diag('decode', `${black} of ${checked} frames checked came back black`) }
  const found = frames.length / (tried || 1)
  if (frames.length < 10 || found < 0.3) return { clip, diag: diag('nobody', `found in ${Math.round(found * 100)}% of frames${W !== H ? ' · tried 5 ways' : ''}`) }
  const heights = frames.map((f) => (Math.max(...f.p.map((p) => p.y)) - Math.min(...f.p.map((p) => p.y))) / OH).sort((a, b) => a - b)
  const med = heights[heights.length >> 1]
  if (med < 0.18) return { clip, diag: diag('small', `${Math.round(med * 100)}% of screen height`) }
  // a little past the edge is fine (a hand or elbow at the side of the shot)
  const mx = OW * 0.04
  const my = OH * 0.04
  const outAt = (f: Frame) => ({ top: f.p.some((p) => p.y < -my), feet: f.p.some((p) => p.y > OH + my), side: f.p.some((p) => p.x < -mx || p.x > OW + mx) })
  const outs = frames.map(outAt)
  const off = outs.filter((o) => o.top || o.feet || o.side).length / frames.length
  if (off > 0.4) {
    const n = (k: 'top' | 'feet' | 'side') => outs.filter((o) => o[k]).length
    const worst = (['feet', 'top', 'side'] as const).reduce((q, k) => (n(k) > n(q) ? k : q))
    const say = {
      feet: ['His feet are cut off', 'Tilt the phone down or back up, so there’s ground under his feet the whole pitch.'],
      top: ['The top of him is cut off', 'Tilt the phone up or back up, so there’s space over his head and hand the whole pitch.'],
      side: ['He goes off the side of the picture', 'Back up, or switch to 0.5×, so he stays in the picture from start to finish.'],
    }[worst]
    const hits = outs.map((o, i) => (o[worst] ? i : -1)).filter((i) => i >= 0)
    return { clip, diag: { ...diag('cutoff', `${Math.round(off * 100)}% of frames`), title: say[0], fix: say[1], at: hits[hits.length >> 1] } }
  }
  return { clip, diag: diag('ok', `${frames.length} frames read`) }
}

/** Draw the video turned a quarter turn, straight onto the canvas (no copy in between: cheaper on iPhone) */
function drawTurned(g: CanvasRenderingContext2D, v: HTMLVideoElement, out: HTMLCanvasElement, right: boolean) {
  g.save()
  if (right) {
    g.translate(out.width, 0)
    g.rotate(Math.PI / 2)
  } else {
    g.translate(0, out.height)
    g.rotate(-Math.PI / 2)
  }
  g.drawImage(v, 0, 0, out.height, out.width)
  g.restore()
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

/**
 * Show one tracked frame in a canvas: the kept picture when there is one, else jump the video there.
 * (iPhones can hand back an old picture after a jump, which left the replay frozen behind a moving skeleton.)
 */
export async function paintMoment(f: { ct?: number; shot?: Blob }, v: HTMLVideoElement, way: string | undefined, out: HTMLCanvasElement, stale: () => boolean) {
  if (f.shot) {
    try {
      const pic = await createImageBitmap(f.shot)
      if (!stale()) out.getContext('2d')?.drawImage(pic, 0, 0, out.width, out.height)
      pic.close()
      return
    } catch {
      /* fall through to the video */
    }
  }
  if (f.ct == null) return
  await seek(v, f.ct)
  if (!stale()) paintFrame(v, way, out)
}

/** Paint the video's current frame into a canvas the same way the tracker read it (so dots line up on iPhone) */
export function paintFrame(v: HTMLVideoElement, way: string | undefined, out: HTMLCanvasElement) {
  const g = out.getContext('2d')
  if (!g) return
  if (!way || way === 'as-is') {
    g.drawImage(v, 0, 0, out.width, out.height)
    return
  }
  drawTurned(g, v, out, way.endsWith('right'))
}
