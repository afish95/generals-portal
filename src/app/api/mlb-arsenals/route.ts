// MLB pitch shapes from Baseball Savant (pitch movement + arm angle leaderboards), cached for a day.
// Returns a compact list the Arsenal report uses to find MLB comps.
export const runtime = 'nodejs'
export const revalidate = 86400

const TYPES = ['FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'KC', 'CH', 'FS']
const UA = { 'User-Agent': 'Mozilla/5.0 (GeneralsBaseball app)', Accept: 'text/csv,*/*' }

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
  const head = rows.shift() || []
  return rows.filter((r) => r.length > 3).map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])))
}

async function csv(url: string) {
  const r = await fetch(url, { headers: UA, next: { revalidate: 86400 } })
  if (!r.ok) throw new Error(`Savant ${r.status}`)
  return parseCsv(await r.text())
}

async function season(year: number) {
  const move = await Promise.all(
    TYPES.map((pt) =>
      csv(`https://baseballsavant.mlb.com/leaderboard/pitch-movement?year=${year}&team=&min=50&pitch_type=${pt}&hand=&x=pitcher_break_x_hand&z=pitcher_break_z_induced&csv=true`).catch(() => [] as Record<string, string>[])
    )
  )
  const arms = await csv(
    `https://baseballsavant.mlb.com/leaderboard/pitcher-arm-angles?batSide=&dateStart=&dateEnd=&gameType=R&groupBy=&min=q&perspective=back&pitchHand=&pitchType=&season=${year}&size=small&sort=ascending&team=&csv=true`
  ).catch(() => [] as Record<string, string>[])
  return { move, arms }
}

export async function GET() {
  const now = new Date()
  let year = now.getUTCMonth() < 4 ? now.getUTCFullYear() - 1 : now.getUTCFullYear()
  let { move, arms } = await season(year)
  if ((move[0]?.length ?? 0) < 50) {
    year -= 1
    ;({ move, arms } = await season(year))
  }
  const arm = new Map(arms.map((a) => [a.pitcher, Number(a.ball_angle)]))
  // Horizontal break: make arm side positive for both hands (sign taken from each hand's 4-seams)
  const ff = move[0] || []
  const med = (h: string) => {
    const v = ff.filter((r) => r.pitch_hand === h).map((r) => Number(r.pitcher_break_x)).filter(Number.isFinite).sort((a, b) => a - b)
    return v.length ? (v[Math.floor(v.length / 2)] >= 0 ? 1 : -1) : 1
  }
  const sign: Record<string, number> = { R: med('R'), L: med('L') }
  const pitches = move.flatMap((rows, i) =>
    rows
      .map((r) => ({
        id: Number(r.pitcher_id),
        name: (r['last_name, first_name'] || `${r.last_name}, ${r.first_name}`).split(',').map((s) => s.trim()).reverse().join(' ').trim(),
        team: r.team_name_abbrev || r.team_name || '',
        hand: r.pitch_hand,
        pt: TYPES[i],
        velo: Number(r.avg_speed),
        ivb: Number(r.pitcher_break_z_induced),
        hb: Number(r.pitcher_break_x) * (sign[r.pitch_hand] ?? 1),
        n: Number(r.pitches_thrown),
        arm: arm.get(r.pitcher_id) ?? null,
      }))
      .filter((p) => p.id && Number.isFinite(p.velo) && Number.isFinite(p.ivb) && Number.isFinite(p.hb))
  )
  return Response.json(
    { year, count: pitches.length, pitches },
    { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400' } }
  )
}
