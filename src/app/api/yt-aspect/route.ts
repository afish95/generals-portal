// A YouTube video's picture shape (width ÷ height), so drawings on a Compare video can be stored
// relative to the picture itself. Shorts: the original-aspect thumbnail is vertical; otherwise oEmbed.
const UA = { 'User-Agent': 'Mozilla/5.0 (GeneralsBaseball app)' }

function jpegSize(b: Uint8Array): { w: number; h: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null
    const m = b[i + 1]
    const len = (b[i + 2] << 8) | b[i + 3]
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] }
    i += 2 + len
  }
  return null
}

export async function GET(req: Request) {
  const id = (new URL(req.url).searchParams.get('id') || '').replace(/[^\w-]/g, '').slice(0, 20)
  if (!id) return Response.json({ aspect: null }, { status: 400 })
  let aspect: number | null = null
  try {
    const t = await fetch(`https://i.ytimg.com/vi/${id}/oardefault.jpg`, { headers: UA, cache: 'no-store' })
    if (t.ok) {
      const s = jpegSize(new Uint8Array(await t.arrayBuffer()))
      if (s && s.w && s.h) aspect = s.w / s.h
    }
  } catch {}
  if (aspect == null || aspect > 1.2) {
    // oardefault exists mostly for Shorts; regular videos: trust oEmbed (16:9 etc.)
    try {
      const o = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`, { headers: UA, cache: 'no-store' })
      if (o.ok) {
        const j = (await o.json()) as { width?: number; height?: number }
        if (j.width && j.height && aspect == null) aspect = j.width / j.height
      }
    } catch {}
  }
  return Response.json({ aspect: aspect ?? 16 / 9 }, { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=2592000' } })
}
