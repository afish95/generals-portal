// Finds a playable MLB clip of one pitcher throwing one pitch type:
// Savant pitch search (CSV) → MLB game feed (playId) → Savant video page (mp4 on sporty-clips.mlb.com).
const UA = { 'User-Agent': 'Mozilla/5.0 (GeneralsBaseball app)' }

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = [],
    cell = '',
    q = false
  const t = text.replace(/^﻿/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) {
      if (c === '"' && t[i + 1] === '"') (cell += '"'), i++
      else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === ',') row.push(cell), (cell = '')
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      row.push(cell), rows.push(row), (row = []), (cell = '')
    } else cell += c
  }
  if (cell || row.length) row.push(cell), rows.push(row)
  const head = (rows.shift() || []).map((h) => h.trim())
  return rows.filter((r) => r.length > 3).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])))
}

const GOOD = ['swinging_strike', 'swinging_strike_blocked', 'called_strike', 'foul_tip']

export async function GET(req: Request) {
  const u = new URL(req.url)
  const id = Number(u.searchParams.get('id'))
  const pt = (u.searchParams.get('pt') || '').replace(/[^A-Z]/g, '')
  const year = Number(u.searchParams.get('year')) || new Date().getUTCFullYear()
  const debug = u.searchParams.get('debug') === '1'
  const want = Math.max(0, Math.min(25, Number(u.searchParams.get('n')) || 0))
  const page = (playId: string) => `https://baseballsavant.mlb.com/sporty-videos?playId=${playId}`
  const search = `https://baseballsavant.mlb.com/statcast_search?hfPT=${pt}%7C&hfSea=${year}%7C&player_type=pitcher&pitchers_lookup%5B%5D=${id}&type=details&min_pitches=0&min_results=0#results`
  const log: unknown[] = []
  if (!id || !pt) return Response.json({ error: 'id and pt required' }, { status: 400 })
  try {
    const r = await fetch(
      `https://baseballsavant.mlb.com/statcast_search/csv?all=true&hfPT=${pt}%7C&hfSea=${year}%7C&hfGT=R%7C&player_type=pitcher&pitchers_lookup%5B%5D=${id}&type=details&min_pitches=0&min_results=0`,
      { headers: UA, cache: 'no-store' }
    )
    const text = await r.text()
    const rows = parseCsv(text)
    if (debug) log.push({ csvStatus: r.status, rows: rows.length, cols: Object.keys(rows[0] || {}), head: text.slice(0, 200) })
    // Prefer recent strikes/whiffs (the pitch at its best), then anything recent
    const sorted = [...rows].sort((a, b) => (b.game_date || '').localeCompare(a.game_date || ''))
    const seen = new Set<string>()
    const picks = [...sorted.filter((x) => GOOD.includes(x.description)), ...sorted].filter((x) => {
      const k = `${x.game_pk}-${x.at_bat_number}-${x.pitch_number}`
      return seen.has(k) ? false : (seen.add(k), true)
    })
    let found = 0,
      tries = 0
    const feeds = new Map<string, unknown>()
    for (const x of picks) {
      if (++tries > want + 8) break
      let playId = x.play_id || x.sv_id_play || ''
      if (!playId) {
        const gp = x.game_pk
        if (!feeds.has(gp)) {
          const f = await fetch(`https://statsapi.mlb.com/api/v1.1/game/${gp}/feed/live?fields=liveData,plays,allPlays,atBatIndex,about,playEvents,playId,pitchNumber,isPitch`, { headers: UA, cache: 'no-store' })
          feeds.set(gp, f.ok ? await f.json() : null)
        }
        const feed = feeds.get(gp) as { liveData?: { plays?: { allPlays?: { atBatIndex: number; playEvents?: { playId?: string; pitchNumber?: number; isPitch?: boolean }[] }[] } } } | null
        const ab = feed?.liveData?.plays?.allPlays?.find((p) => p.atBatIndex === Number(x.at_bat_number) - 1)
        playId = ab?.playEvents?.find((e) => e.isPitch && e.pitchNumber === Number(x.pitch_number))?.playId || ''
      }
      if (debug) log.push({ game: x.game_pk, ab: x.at_bat_number, pitch: x.pitch_number, desc: x.description, playId })
      if (!playId) continue
      const v = await fetch(page(playId), { headers: UA, cache: 'no-store' })
      const html = v.ok ? await v.text() : ''
      const mp4 = html.match(/https:\/\/sporty-clips\.mlb\.com\/[^"'\s<>]+?\.mp4/)?.[0]
      if (debug) log.push({ videoStatus: v.status, mp4: mp4 || null, len: html.length })
      if (mp4 && found++ < want) continue
      if (mp4)
        return Response.json(
          { mp4, page: page(playId), search, date: x.game_date, desc: x.description?.replace(/_/g, ' '), velo: Number(x.release_speed) || null, n: want, more: picks.length > tries, log: debug ? log : undefined },
          { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400' } }
        )
    }
    return Response.json({ mp4: null, page: null, search, log: debug ? log : undefined })
  } catch (e) {
    return Response.json({ mp4: null, page: null, search, error: String(e), log: debug ? log : undefined })
  }
}
