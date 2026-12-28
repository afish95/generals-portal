/**
 * When every picture in an iPhone video (.mov / .mp4) shows, in seconds, straight from the file's own index.
 * Phones don't always film at a steady rate (the 0.5× lens in Slo-Mo averages about 171 fps, not 240), so evenly spaced
 * guesses read some pictures twice and skip others. Returns null when the file has no index we can read.
 */
export async function frameTimes(file: Blob): Promise<number[] | null> {
  try {
    let at = 0
    /** a video recorded inside the app keeps its times in pieces after the index */
    let track: Track | null = null
    const pieces: number[] = []
    while (at + 8 <= file.size) {
      const h = new DataView(await file.slice(at, at + 16).arrayBuffer())
      let size = h.getUint32(0)
      const name = tag(h, 4)
      if (size === 1 && h.byteLength >= 16) size = h.getUint32(8) * 2 ** 32 + h.getUint32(12)
      else if (size === 0) size = file.size - at
      if (size < 8) return null
      if (name === 'moov') {
        if (size > 50e6) return null
        const moov = new DataView(await file.slice(at, at + size).arrayBuffer())
        const whole = fromMoov(moov)
        if (whole) return whole
        track = videoTrack(moov)
        if (!track) return null
      } else if (name === 'moof' && track && size < 5e6) addPiece(new DataView(await file.slice(at, at + size).arrayBuffer()), track, pieces)
      at += size
    }
    if (pieces.length >= 10) return pieces.sort((a, b) => a - b)
  } catch {
    /* not a file we can read: the app times the frames by playing it instead */
  }
  return null
}

type Box = { at: number; end: number }
const tag = (v: DataView, at: number) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3))
/** The boxes with this name directly inside b (at = start of the contents) */
function inside(v: DataView, b: Box, name: string): Box[] {
  const out: Box[] = []
  let at = b.at
  while (at + 8 <= b.end) {
    const size = v.getUint32(at)
    if (size < 8 || at + size > b.end) break
    if (tag(v, at + 4) === name) out.push({ at: at + 8, end: at + size })
    at += size
  }
  return out
}
function find(v: DataView, b: Box, ...path: string[]): Box | undefined {
  let cur: Box | undefined = b
  for (const p of path) cur = cur && inside(v, cur, p)[0]
  return cur
}

function fromMoov(v: DataView): number[] | null {
  for (const trak of inside(v, { at: 8, end: v.byteLength }, 'trak')) {
    const hdlr = find(v, trak, 'mdia', 'hdlr')
    const mdhd = find(v, trak, 'mdia', 'mdhd')
    const stbl = find(v, trak, 'mdia', 'minf', 'stbl')
    const stts = stbl && find(v, stbl, 'stts')
    if (!hdlr || !mdhd || !stbl || !stts || tag(v, hdlr.at + 8) !== 'vide') continue
    const scale = v.getUint32(mdhd.at + (v.getUint8(mdhd.at) === 1 ? 20 : 12))
    if (!scale) return null
    const t: number[] = []
    let now = 0
    for (let k = 0, n = v.getUint32(stts.at + 4); k < n; k++) {
      const count = v.getUint32(stts.at + 8 + k * 8)
      const gap = v.getUint32(stts.at + 12 + k * 8)
      if (t.length + count > 200000) return null
      for (let j = 0; j < count; j++) {
        t.push(now)
        now += gap
      }
    }
    // pictures can be stored out of order: shift each to when it shows
    const ctts = find(v, stbl, 'ctts')
    if (ctts) {
      let i = 0
      for (let k = 0, n = v.getUint32(ctts.at + 4); k < n; k++) {
        const count = v.getUint32(ctts.at + 8 + k * 8)
        const off = v.getInt32(ctts.at + 12 + k * 8)
        for (let j = 0; j < count && i < t.length; j++) t[i++] += off
      }
    }
    // the first part of the file can be trimmed off
    let start = 0
    const elst = find(v, trak, 'edts', 'elst')
    if (elst) {
      const long = v.getUint8(elst.at) === 1
      const step = long ? 20 : 12
      const n = v.getUint32(elst.at + 4)
      const used: number[] = []
      for (let k = 0; k < n; k++) {
        const e = elst.at + 8 + k * step
        const m = long ? v.getInt32(e + 8) * 2 ** 32 + v.getUint32(e + 12) : v.getInt32(e + 4)
        if (m >= 0) used.push(m)
      }
      // several pieces (a Slo-Mo ramp still in the file) play at different speeds: too tangled to map here
      if (used.length > 1) return null
      start = used[0] ?? 0
    }
    const out = t.map((x) => (x - start) / scale).filter((x) => x > -1e-4).sort((a, b) => a - b)
    return out.length >= 10 ? out : null
  }
  return null
}
type Track = { id: number; scale: number; gap: number }
/** The video track of a file stored in pieces, and its usual time between pictures */
function videoTrack(v: DataView): Track | null {
  const all = { at: 8, end: v.byteLength }
  for (const trak of inside(v, all, 'trak')) {
    const hdlr = find(v, trak, 'mdia', 'hdlr')
    const mdhd = find(v, trak, 'mdia', 'mdhd')
    const tkhd = find(v, trak, 'tkhd')
    if (!hdlr || !mdhd || !tkhd || tag(v, hdlr.at + 8) !== 'vide') continue
    const id = v.getUint32(tkhd.at + (v.getUint8(tkhd.at) === 1 ? 20 : 12))
    const scale = v.getUint32(mdhd.at + (v.getUint8(mdhd.at) === 1 ? 20 : 12))
    const mvex = find(v, all, 'mvex')
    const trex = mvex && inside(v, mvex, 'trex').find((b) => v.getUint32(b.at + 4) === id)
    return scale ? { id, scale, gap: trex ? v.getUint32(trex.at + 12) : 0 } : null
  }
  return null
}
/** Add the times of the pictures in one piece */
function addPiece(v: DataView, track: Track, out: number[]) {
  for (const traf of inside(v, { at: 8, end: v.byteLength }, 'traf')) {
    const tfhd = find(v, traf, 'tfhd')
    if (!tfhd || v.getUint32(tfhd.at + 4) !== track.id) continue
    const f = v.getUint32(tfhd.at) & 0xffffff
    const usual = f & 8 ? v.getUint32(tfhd.at + 8 + (f & 1 ? 8 : 0) + (f & 2 ? 4 : 0)) : track.gap
    const tfdt = find(v, traf, 'tfdt')
    let now = !tfdt ? 0 : v.getUint8(tfdt.at) === 1 ? v.getUint32(tfdt.at + 4) * 2 ** 32 + v.getUint32(tfdt.at + 8) : v.getUint32(tfdt.at + 4)
    for (const trun of inside(v, traf, 'trun')) {
      const g = v.getUint32(trun.at) & 0xffffff
      let p = trun.at + 8 + (g & 1 ? 4 : 0) + (g & 4 ? 4 : 0)
      for (let k = 0, n = v.getUint32(trun.at + 4); k < n; k++) {
        const gap = g & 0x100 ? v.getUint32(p) : usual
        p += (g & 0x100 ? 4 : 0) + (g & 0x200 ? 4 : 0) + (g & 0x400 ? 4 : 0)
        out.push((now + (g & 0x800 ? v.getInt32(p) : 0)) / track.scale)
        p += g & 0x800 ? 4 : 0
        now += gap
      }
    }
  }
}
/** Typical pictures per second */
export const fpsOf = (t: number[]) => Math.round((t.length - 1) / (t[t.length - 1] - t[0]))
