// Turn a drill's video link into something that plays inside the app when the host allows it.

export type VideoInfo =
  | { kind: 'iframe'; src: string; host: string }
  | { kind: 'file'; src: string }
  | { kind: 'link'; href: string; host: string }

/** Which hand holds the ball in a grip video, kept on the end of its link (#lefty or #righty) so it follows the drill everywhere. */
const HAND = /#(lefty|righty)$/i
export const filmedHand = (raw: string | null | undefined): 'L' | 'R' | null => {
  const m = raw?.trim().match(HAND)
  return m ? (m[1].toLowerCase() === 'lefty' ? 'L' : 'R') : null
}
export const withHand = (raw: string, hand: 'L' | 'R' | null) => {
  const url = raw.trim().replace(HAND, '')
  return url && hand ? `${url}#${hand === 'L' ? 'lefty' : 'righty'}` : url
}
/** Only videos we play ourselves can be mirrored; YouTube and Vimeo come in their own player */
export const canMirror = (raw: string | null | undefined) => {
  const v = parseVideo(raw)
  return v?.kind === 'file' || (v?.kind === 'iframe' && v.host === 'Google Drive')
}

export function parseVideo(link: string | null | undefined): VideoInfo | null {
  const raw = link?.trim().replace(HAND, '')
  if (!raw) return null
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  const host = u.hostname.replace(/^www\.|^m\./, '')
  // YouTube: watch?v=, youtu.be/, shorts/, embed/
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    let id = u.searchParams.get('v') || ''
    if (!id && host === 'youtu.be') id = u.pathname.slice(1)
    if (!id) id = u.pathname.match(/\/(shorts|embed|live)\/([\w-]{6,})/)?.[2] || ''
    const t = u.searchParams.get('t') || u.searchParams.get('start')
    const start = t ? `&start=${parseInt(t, 10) || 0}` : ''
    if (id) return { kind: 'iframe', host: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1${start}` }
  }
  // Vimeo: vimeo.com/123 or vimeo.com/123/hash (private link)
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = u.pathname.match(/(?:video\/)?(\d{5,})(?:\/([0-9a-f]{6,}))?/)
    if (m) {
      const h = m[2] || u.searchParams.get('h')
      return { kind: 'iframe', host: 'Vimeo', src: `https://player.vimeo.com/video/${m[1]}?${h ? `h=${h}&` : ''}title=0&byline=0&portrait=0&playsinline=1` }
    }
  }
  // Google Drive file
  if (host === 'drive.google.com') {
    const id = u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] || u.searchParams.get('id')
    if (id) return { kind: 'iframe', host: 'Google Drive', src: `https://drive.google.com/file/d/${id}/preview` }
  }
  // A video file (our own uploads, or any direct .mp4/.mov/.webm link)
  if (/\.(mp4|m4v|mov|webm)$/i.test(u.pathname)) return { kind: 'file', src: u.toString() }
  const label = host.includes('instagram') ? 'Instagram' : host.includes('tiktok') ? 'TikTok' : host.includes('hudl') ? 'Hudl' : host
  return { kind: 'link', href: u.toString(), host: label }
}

/** A still image for a drill's video: YouTube and Vimeo thumbnails, Google Drive's preview image. Null for video files (show the first frame instead) and other hosts. */
export function videoThumb(raw: string | null | undefined): { img?: string; file?: string } | null {
  const v = parseVideo(raw)
  if (!v) return null
  if (v.kind === 'file') return { file: v.src }
  if (v.kind !== 'iframe') return null
  const yt = v.src.match(/youtube-nocookie\.com\/embed\/([\w-]+)/)?.[1]
  if (yt) return { img: `https://i.ytimg.com/vi/${yt}/mqdefault.jpg` }
  const vm = v.src.match(/player\.vimeo\.com\/video\/(\d+)/)?.[1]
  if (vm) return { img: `https://vumbnail.com/${vm}.jpg` }
  const gd = v.src.match(/drive\.google\.com\/file\/d\/([\w-]+)/)?.[1]
  if (gd) return { img: `https://drive.google.com/thumbnail?id=${gd}&sz=w320` }
  return null
}
