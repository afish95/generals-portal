// Scouting stats from pitch-by-pitch data (scout_games / scout_pas / scout_pitches): opponents' hitters vs Grant.
'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import type { GcLine, GcStats, SeasonType } from '@/lib/gcStats'

export type SGame = { id: string; game_date: string; opponent_id: number | null; home_away: string | null; our_runs: number | null; opp_runs: number | null; grant_game?: boolean | null; our_side_team?: string | null }
/** Which games feed a report: all, only games vs Grant, or only the opponent's other games. */
export type GameSource = 'all' | 'grant' | 'other'
export type GameOpts = { source?: GameSource; exclude?: string[] }
export type SPa = {
  game_id: string
  pa_number: number
  inning: number | null
  we_batting: boolean
  batter: string | null
  batter_jersey: string | null
  pitcher: string | null
  outs_before: number | null
  runners_before: string | null
  pa_result: string | null
  trajectory: string | null
  field: string | null
  hard: boolean
  sequence_status: string | null
  events?: string | null
  /** count when the ball was put in play (last pitch), null when GameChanger showed no sequence */
  cb?: number | null
  cs?: number | null
  /** strikeout looking (last pitch a called strike) */
  kl?: boolean
}
export type SPitch = { game_id: string; pa_number: number; pitch_number: number; balls: number | null; strikes: number | null; result: string | null }
export type OppPlayer = { name: string; jersey: string | null; bats: string | null; throws: string | null; position: string | null }
export type Running = { sb: number; cs: number }
export type ScoutData = { allGames: SGame[]; games: SGame[]; pas: SPa[]; pitches: Map<string, SPitch[]>; players: Map<string, OppPlayer>; date: Map<string, string>; running: Map<string, Running> }
export type GamesFilter = 'all' | 5 | 10

/** Steals and caught stealing by runner, from the PA event notes ("stolen_base: X steals 2nd", "caught_stealing: X caught stealing 2nd"). */
export function runningOf(pas: SPa[]) {
  const names = [...new Set(pas.map((p) => p.batter).filter((x): x is string => !!x))]
  const jersey = new Map<string, string>()
  for (const p of pas) if (p.batter && p.batter_jersey) jersey.set(p.batter_jersey, p.batter)
  const who = (raw: string) => {
    const r = raw.trim()
    if (names.includes(r)) return r
    const num = r.match(/^#(\d+)/)?.[1]
    if (num && jersey.has(num)) return jersey.get(num)!
    const last = r.split(' ').slice(-1)[0].toLowerCase()
    const hits = names.filter((n) => n.split(' ').slice(-1)[0].toLowerCase() === last)
    return hits.length === 1 ? hits[0] : null
  }
  const out = new Map<string, Running>()
  const bump = (raw: string, k: keyof Running) => {
    const n = who(raw)
    if (!n) return
    const r = out.get(n) || out.set(n, { sb: 0, cs: 0 }).get(n)!
    r[k]++
  }
  for (const p of pas) {
    for (const part of (p.events || '').split(';')) {
      const m1 = part.match(/(?:stolen_base:\s*)?([^:;]+?) steals (?:2nd|3rd|home)/i)
      if (m1) bump(m1[1], 'sb')
      const m2 = part.match(/([^:;]+?) scores on steal of home/i)
      if (m2) bump(m2[1], 'sb')
      const m3 = part.match(/caught_stealing:\s*([^,;]+?) caught stealing/i)
      if (m3) bump(m3[1], 'cs')
    }
  }
  return out
}

/**
 * GameChanger names the same opponent hitter differently across games ("#17 (LF)" one day, "F Cunningham" the next).
 * Merge by jersey number: the real name with the most PAs wins, else the "#17 (LF)" label.
 */
export function canonicalNames(rows: { name: string | null; jersey: string | null }[]) {
  const byJersey = new Map<string, Map<string, number>>()
  for (const r of rows) {
    if (!r.name || !r.jersey) continue
    const m = byJersey.get(r.jersey) || byJersey.set(r.jersey, new Map()).get(r.jersey)!
    m.set(r.name, (m.get(r.name) || 0) + 1)
  }
  const out = new Map<string, string>()
  for (const m of byJersey.values()) {
    const names = [...m.entries()].sort((a, b) => Number(a[0].startsWith('#')) - Number(b[0].startsWith('#')) || b[1] - a[1])
    const best = names[0][0]
    // Only merge "#n (POS)" labels into a real name; two different real names on one number stay separate.
    for (const [n] of names) if (n === best || n.startsWith('#')) out.set(n, best)
  }
  return out
}

const pageAll = async <T,>(q: (from: number, to: number) => PromiseLike<{ data: unknown }>) => {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data } = await q(from, from + 999)
    const rows = (data as T[]) || []
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

/** Team id for our own team (Grant) in the scouting team picker: every Grant game, Grant hitters and pitchers as the scouted side. */
export const GRANT_TEAM = -1

/** All pitch-by-pitch data for one opponent (their hitters and their pitchers), limited to the last N games. */
export function useScoutData(opponentId: number | null, games: GamesFilter, opts: GameOpts = {}) {
  const source = opts.source || 'all'
  const excludeKey = (opts.exclude || []).join('|')
  const [data, setData] = useState<ScoutData | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!opponentId) return setData(null)
    let cancelled = false
    setLoading(true)
    const sb = createClient()
    ;(async () => {
      const own = opponentId === GRANT_TEAM
      const cols = 'id, game_date, opponent_id, home_away, our_runs, opp_runs, grant_game, our_side_team, opponent_team'
      const q = own ? sb.from('scout_games').select(cols).eq('grant_game', true) : sb.from('scout_games').select(cols).eq('opponent_id', opponentId)
      const { data: g } = await q.order('game_date', { ascending: false })
      type G = SGame & { opponent_team?: string | null }
      // Our own team: flip every game so Grant is the scouted side and the opponent is the other side
      const allGames: SGame[] = ((g as G[]) || []).map((x) =>
        own ? { ...x, grant_game: true, our_side_team: x.opponent_team ?? null, our_runs: x.opp_runs, opp_runs: x.our_runs, home_away: x.home_away === 'Home' ? 'Away' : x.home_away === 'Away' ? 'Home' : x.home_away } : x
      )
      const skip = new Set(excludeKey ? excludeKey.split('|') : [])
      let list = allGames.filter((x) => (source === 'grant' ? x.grant_game !== false : source === 'other' ? x.grant_game === false : true) && !skip.has(x.id))
      if (games !== 'all') list = list.slice(0, games)
      const ids = list.map((x) => x.id)
      const [pas, pitches, pl] = await Promise.all([
        ids.length
          ? pageAll<SPa>((a, b) =>
              sb.from('scout_pas').select('game_id, pa_number, inning, we_batting, batter, batter_jersey, pitcher, outs_before, runners_before, pa_result, trajectory, field, hard, sequence_status, events').in('game_id', ids).order('game_id').order('pa_number').range(a, b)
            )
          : Promise.resolve([] as SPa[]),
        ids.length ? pageAll<SPitch>((a, b) => sb.from('scout_pitches').select('game_id, pa_number, pitch_number, balls, strikes, result').in('game_id', ids).order('game_id').order('pa_number').order('pitch_number').range(a, b)) : Promise.resolve([] as SPitch[]),
        own ? Promise.resolve({ data: [] as OppPlayer[] }) : sb.from('opp_players').select('name, jersey, bats, throws, position').eq('opponent_id', opponentId),
      ])
      if (cancelled) return
      if (own) for (const p of pas) p.we_batting = !p.we_batting
      const canon = canonicalNames(pas.filter((p) => !p.we_batting).map((p) => ({ name: p.batter, jersey: p.batter_jersey })))
      for (const p of pas) if (!p.we_batting && p.batter && canon.has(p.batter)) p.batter = canon.get(p.batter)!
      const pm = new Map<string, SPitch[]>()
      for (const p of pitches) (pm.get(`${p.game_id}:${p.pa_number}`) || pm.set(`${p.game_id}:${p.pa_number}`, []).get(`${p.game_id}:${p.pa_number}`)!).push(p)
      for (const p of pas) {
        const ps = pm.get(`${p.game_id}:${p.pa_number}`)
        const last = ps?.[ps.length - 1]
        p.cb = last ? last.balls : null
        p.cs = last ? last.strikes : null
        p.kl = p.pa_result === 'Strikeout' && last?.result === 'Called Strike'
      }
      const players = new Map(((pl.data as OppPlayer[]) || []).map((p) => [p.name, p]))
      setData({ allGames, games: list, pas, pitches: pm, players, date: new Map(list.map((x) => [x.id, x.game_date])), running: runningOf(pas.filter((p) => !p.we_batting)) })
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [opponentId, games, source, excludeKey])
  return { data, loading }
}

// ---------------------------------------------------------------- hitting math
const HIT: Record<string, number> = { Single: 1, Double: 2, Triple: 3, 'Home Run': 4 }
const NOT_AB = new Set(['Walk', 'Intentional Walk', 'Hit By Pitch', 'Sacrifice Bunt', 'Sacrifice Fly', "Catcher's Interference"])
export const isPa = (p: SPa) => p.pa_result !== 'Runner Out'
const SWING = new Set(['Swinging Strike', 'Foul', 'In Play'])
export const TRAJ = ['GB', 'LD', 'FB', 'PF', 'B'] as const
export const TRAJ_COLOR: Record<string, string> = { GB: '#b45309', LD: '#dc2626', FB: '#2563eb', PF: '#7c3aed', B: '#64748b' }

export type HitterLine = {
  name: string
  jersey: string | null
  bats: string | null
  throws: string | null
  pa: number
  ab: number
  h: number
  xbh: number
  hr: number
  bb: number
  hbp: number
  k: number
  kLooking: number
  kSwinging: number
  avg: number | null
  obp: number | null
  slg: number | null
  ops: number | null
  iso: number | null
  kPct: number | null
  bbPct: number | null
  bip: number
  traj: Record<string, number>
  fields: Record<string, { n: number; traj: Record<string, number> }>
  gbPct: number | null
  hard: number
  pitches: number
  swings: number
  whiffs: number
  contacts: number
  swingPct: number | null
  contactPct: number | null
  whiffPct: number | null
  firstPitchSwing: number | null
  counts: Record<string, { n: number; swings: number; whiffs: number }>
  twoK: { pa: number; h: number; ab: number; k: number; fouls: number; bip: number }
  ahead: { pitches: number; swings: number; whiffs: number } // pitcher ahead (more strikes than balls)
  last: SPa[] // newest first
  risp: { pa: number; ab: number; h: number }
  sb: number
  cs: number
  bunts: { att: number; hits: number; sac: number }
  pPerPa: number | null
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null)

export function hitterLine(name: string, pas: SPa[], data: ScoutData): HitterLine {
  const mine = pas.filter((p) => p.batter === name && isPa(p))
  const pl = data.players.get(name)
  const L: HitterLine = {
    name,
    jersey: pl?.jersey ?? mine.find((p) => p.batter_jersey)?.batter_jersey ?? null,
    bats: pl?.bats ?? null,
    throws: pl?.throws ?? null,
    pa: mine.length,
    ab: 0, h: 0, xbh: 0, hr: 0, bb: 0, hbp: 0, k: 0, kLooking: 0, kSwinging: 0,
    avg: null, obp: null, slg: null, ops: null, iso: null, kPct: null, bbPct: null,
    bip: 0, traj: {}, fields: {}, gbPct: null, hard: 0,
    pitches: 0, swings: 0, whiffs: 0, contacts: 0, swingPct: null, contactPct: null, whiffPct: null, firstPitchSwing: null,
    counts: {}, twoK: { pa: 0, h: 0, ab: 0, k: 0, fouls: 0, bip: 0 }, ahead: { pitches: 0, swings: 0, whiffs: 0 },
    last: [], risp: { pa: 0, ab: 0, h: 0 }, sb: data.running.get(name)?.sb ?? 0, cs: data.running.get(name)?.cs ?? 0, bunts: { att: 0, hits: 0, sac: 0 }, pPerPa: null,
  }
  let tb = 0
  let sf = 0
  let fpN = 0
  let fpS = 0
  let seqPa = 0
  for (const p of mine) {
    const r = p.pa_result || ''
    const isAb = !NOT_AB.has(r)
    const hit = HIT[r] || 0
    if (isAb) L.ab++
    if (hit) {
      L.h++
      tb += hit
      if (hit > 1) L.xbh++
      if (hit === 4) L.hr++
    }
    if (r === 'Walk' || r === 'Intentional Walk') L.bb++
    if (r === 'Hit By Pitch') L.hbp++
    if (r === 'Sacrifice Fly') sf++
    const ps = data.pitches.get(`${p.game_id}:${p.pa_number}`) || []
    if (r === 'Strikeout') {
      L.k++
      const lastP = ps[ps.length - 1]
      if (lastP?.result === 'Called Strike') L.kLooking++
      else if (lastP) L.kSwinging++
    }
    if (p.trajectory) {
      L.bip++
      L.traj[p.trajectory] = (L.traj[p.trajectory] || 0) + 1
      const f = p.field || '?'
      const fo = (L.fields[f] ||= { n: 0, traj: {} })
      fo.n++
      fo.traj[p.trajectory] = (fo.traj[p.trajectory] || 0) + 1
    }
    if (p.hard) L.hard++
    if (p.trajectory === 'B' || r === 'Sacrifice Bunt') {
      L.bunts.att++
      if (hit) L.bunts.hits++
      if (r === 'Sacrifice Bunt') L.bunts.sac++
    }
    if (/2B|3B/.test(p.runners_before || '')) {
      L.risp.pa++
      if (isAb) L.risp.ab++
      if (hit) L.risp.h++
    }
    if (ps.length) {
      seqPa++
      fpN++
      if (SWING.has(ps[0].result || '')) fpS++
    }
    let reached2 = false
    let fouls2 = 0
    for (const q of ps) {
      const sw = SWING.has(q.result || '')
      L.pitches++
      if (sw) L.swings++
      if (q.result === 'Swinging Strike') L.whiffs++
      if (q.result === 'Foul' || q.result === 'In Play') L.contacts++
      const k = `${q.balls ?? 0}-${q.strikes ?? 0}`
      const c = (L.counts[k] ||= { n: 0, swings: 0, whiffs: 0 })
      c.n++
      if (sw) c.swings++
      if (q.result === 'Swinging Strike') c.whiffs++
      if ((q.strikes ?? 0) > (q.balls ?? 0)) {
        L.ahead.pitches++
        if (sw) L.ahead.swings++
        if (q.result === 'Swinging Strike') L.ahead.whiffs++
      }
      if (q.strikes === 2) {
        reached2 = true
        if (q.result === 'Foul') fouls2++
      }
    }
    if (reached2) {
      L.twoK.pa++
      if (isAb) L.twoK.ab++
      if (hit) L.twoK.h++
      if (r === 'Strikeout') L.twoK.k++
      if (p.trajectory) L.twoK.bip++
      L.twoK.fouls += fouls2
    }
  }
  L.avg = ratio(L.h, L.ab)
  L.obp = ratio(L.h + L.bb + L.hbp, L.ab + L.bb + L.hbp + sf)
  L.slg = ratio(tb, L.ab)
  L.ops = L.obp != null && L.slg != null ? L.obp + L.slg : null
  L.iso = L.slg != null && L.avg != null ? L.slg - L.avg : null
  L.kPct = ratio(L.k, L.pa)
  L.bbPct = ratio(L.bb, L.pa)
  L.gbPct = ratio(L.traj.GB || 0, L.bip)
  L.swingPct = ratio(L.swings, L.pitches)
  L.contactPct = ratio(L.contacts, L.swings)
  L.whiffPct = ratio(L.whiffs, L.swings)
  L.firstPitchSwing = ratio(fpS, fpN)
  L.pPerPa = ratio(L.pitches, seqPa)
  L.last = [...mine].sort((a, b) => (data.date.get(b.game_id) || '').localeCompare(data.date.get(a.game_id) || '') || b.pa_number - a.pa_number)
  return L
}

/** Opponent hitters (they batted vs us), most PAs first. */
export function hittersOf(data: ScoutData | null) {
  if (!data) return []
  const n = new Map<string, number>()
  for (const p of data.pas) if (!p.we_batting && p.batter && isPa(p)) n.set(p.batter, (n.get(p.batter) || 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([name, pa]) => ({ name, pa }))
}

export const oppPas = (data: ScoutData | null) => (data ? data.pas.filter((p) => !p.we_batting) : [])

/** Team line: every opponent hitter combined. */
export function teamLine(data: ScoutData) {
  const pas = oppPas(data)
  const fake = '__team__'
  return hitterLine(fake, pas.map((p) => ({ ...p, batter: fake })), data)
}

// ---------------------------------------------------------------- tags
export const RESULT_SHORT: Record<string, string> = {
  Single: '1B', Double: '2B', Triple: '3B', 'Home Run': 'HR', Walk: 'BB', 'Intentional Walk': 'IBB', 'Hit By Pitch': 'HBP', Strikeout: 'K',
  'Ground Out': 'GO', 'Fly Out': 'FO', 'Line Out': 'LO', 'Pop Out': 'PO', 'Double Play': 'DP', "Fielder's Choice": 'FC', 'Reached on Error': 'ROE',
  'Sacrifice Bunt': 'SAC', 'Sacrifice Fly': 'SF', 'Infield Fly': 'IF', 'Batter Out': 'OUT', "Catcher's Interference": 'CI', 'Reached on Dropped 3rd Strike': 'K-D3',
}
export const resultTone = (r: string | null): 'hit' | 'onbase' | 'k' | 'out' =>
  r && HIT[r] ? 'hit' : r && ['Walk', 'Intentional Walk', 'Hit By Pitch', "Catcher's Interference", 'Reached on Error'].includes(r) ? 'onbase' : r === 'Strikeout' ? 'k' : 'out'

/** Rolling form over the last 10 PAs: on-base share with extra credit for extra-base hits. */
export function form(L: HitterLine) {
  const last = L.last.slice(0, 10)
  if (last.length < 5) return { tag: null as null | 'hot' | 'cold', score: null as number | null, n: last.length }
  let s = 0
  for (const p of last) {
    const r = p.pa_result || ''
    if (HIT[r]) s += HIT[r] > 1 ? 1.5 : 1
    else if (resultTone(r) === 'onbase') s += 0.6
    else if (r === 'Strikeout') s -= 0.25
  }
  const score = s / last.length
  return { tag: score >= 0.45 ? 'hot' : score <= 0.12 ? 'cold' : null, score, n: last.length } as const
}

export function contactTag(L: HitterLine): 'High' | 'Avg' | 'Low' | null {
  if (L.swings < 10 || L.contactPct == null) return null
  return L.contactPct >= 0.82 ? 'High' : L.contactPct < 0.7 ? 'Low' : 'Avg'
}

/** Short approach read from swing rates and outcomes. */
export function approach(L: HitterLine): string[] {
  const t: string[] = []
  if (L.pa < 5) return t
  if (L.firstPitchSwing != null && L.firstPitchSwing >= 0.4) t.push('Swings Early')
  if (L.firstPitchSwing != null && L.firstPitchSwing <= 0.15) t.push('Takes 1st Pitch')
  const c = contactTag(L)
  if (c === 'Low') t.push('Swing & Miss')
  if (c === 'High') t.push('Puts It in Play')
  if (L.ahead.pitches >= 8 && L.ahead.swings / L.ahead.pitches >= 0.6) t.push('Expands When Behind')
  if (L.k >= 3 && L.kLooking / L.k >= 0.5) t.push('Freezes (K Looking)')
  if (L.bbPct != null && L.bbPct >= 0.15) t.push('Takes Walks')
  if (L.gbPct != null && L.bip >= 5 && L.gbPct >= 0.6) t.push('Ground Ball Hitter')
  if (L.traj.FB && L.bip >= 5 && (L.traj.FB + (L.traj.PF || 0)) / L.bip >= 0.45) t.push('Elevates')
  if (L.twoK.pa >= 4 && L.twoK.k / L.twoK.pa <= 0.25) t.push('Tough With 2K')
  return t
}

export const pct = (v: number | null | undefined, d = 0) => (v == null ? '–' : `${(v * 100).toFixed(d)}%`)
export const avg3 = (v: number | null | undefined) => (v == null ? '–' : v.toFixed(3).replace(/^0/, ''))

// ---------------------------------------------------------------- sprays by scenario (defensive positioning)
export type SprayData = { bip: number; traj: Record<string, number>; fields: Record<string, { n: number; traj: Record<string, number>; res?: string[] }> }
export function sprayOf(pas: SPa[]): SprayData {
  const d: SprayData = { bip: 0, traj: {}, fields: {} }
  for (const p of pas) {
    if (!p.trajectory) continue
    d.bip++
    d.traj[p.trajectory] = (d.traj[p.trajectory] || 0) + 1
    const f = (d.fields[p.field || '?'] ||= { n: 0, traj: {}, res: [] })
    f.n++
    f.traj[p.trajectory] = (f.traj[p.trajectory] || 0) + 1
    f.res!.push(p.pa_result || '')
  }
  return d
}
export const SCENARIOS = [
  { key: 'all', label: 'All Batted Balls', short: 'O' },
  { key: 'c00', label: '0-0 Count', short: '0-0' },
  { key: 'k2', label: '2 Strikes', short: '2K' },
  { key: 'hits', label: 'Hits', short: 'H' },
  { key: 'outs', label: 'Outs', short: 'OUT' },
  { key: 'risp', label: 'With RISP', short: 'RISP' },
  { key: 'xbh', label: 'Extra-Base Hits', short: 'XBH' },
] as const
export type ScenarioKey = (typeof SCENARIOS)[number]['key']
const OUTS = new Set(['Ground Out', 'Fly Out', 'Line Out', 'Pop Out', 'Double Play', 'Infield Fly', "Fielder's Choice", 'Sacrifice Bunt', 'Sacrifice Fly', 'Batter Out'])
export function inScenario(p: SPa, k: ScenarioKey) {
  const r = p.pa_result || ''
  switch (k) {
    case 'all': return true
    case 'c00': return p.cb === 0 && p.cs === 0
    case 'k2': return p.cs === 2
    case 'hits': return !!HIT[r]
    case 'outs': return OUTS.has(r)
    case 'risp': return /2B|3B/.test(p.runners_before || '')
    case 'xbh': return (HIT[r] || 0) > 1
  }
}

/**
 * Where to play a hitter, per position, from where his balls in play went.
 * Infield: pull / straight / oppo from 3B+SS vs 2B+1B grounders and liners. Outfield: same with LF vs RF, plus
 * + (play deep: lots of extra-base hits to the OF) or − (play in: OF hits are mostly bloops/grounders through).
 * Without his batting side we can only say which side (3B/1B, LF/RF).
 */
export type PosCall = { code: string; tone: 'pull' | 'oppo' | 'str' | 'none'; n: number }
export function positionCalls(pas: SPa[], bats: string | null): Record<string, PosCall> {
  const left = bats === 'L' ? 'oppo' : bats === 'R' ? 'pull' : 'left'
  const IF = pas.filter((p) => p.trajectory && ['3B', 'SS', '2B', '1B'].includes(p.field || ''))
  const OF = pas.filter((p) => p.trajectory && ['LF', 'CF', 'RF'].includes(p.field || ''))
  const side = (lCount: number, rCount: number, total: number, ofMode: boolean): PosCall => {
    if (total < 3) return { code: '–', tone: 'none', n: total }
    const l = lCount / total
    const r = rCount / total
    const leans = ofMode ? (l >= 0.45 && l - r >= 0.2 ? 'L' : r >= 0.45 && r - l >= 0.2 ? 'R' : null) : l >= 0.65 ? 'L' : r >= 0.65 ? 'R' : null
    if (!leans) return { code: 'STR', tone: 'str', n: total }
    const isPull = (leans === 'L' && left === 'pull') || (leans === 'R' && left === 'oppo')
    if (left === 'left') return { code: leans === 'L' ? (ofMode ? 'LF' : '3B SIDE') : ofMode ? 'RF' : '1B SIDE', tone: leans === 'L' ? 'pull' : 'oppo', n: total }
    return { code: isPull ? 'PULL' : 'OPPO', tone: isPull ? 'pull' : 'oppo', n: total }
  }
  const ifc = side(IF.filter((p) => p.field === '3B' || p.field === 'SS').length, IF.filter((p) => p.field === '2B' || p.field === '1B').length, IF.length, false)
  const ofc = side(OF.filter((p) => p.field === 'LF').length, OF.filter((p) => p.field === 'RF').length, OF.length, true)
  let depth = ''
  if (OF.length >= 3) {
    const xbh = OF.filter((p) => (HIT[p.pa_result || ''] || 0) > 1).length / OF.length
    const soft = OF.filter((p) => p.pa_result === 'Single' && (p.trajectory === 'PF' || p.trajectory === 'GB')).length / OF.length
    depth = xbh >= 0.3 ? '+' : soft >= 0.4 ? '−' : ''
  }
  const bunts = pas.filter((p) => p.trajectory === 'B').length
  const corner = (c: PosCall): PosCall => (bunts >= 2 ? { ...c, code: c.code === '–' ? 'IN' : `${c.code} IN`, tone: c.tone === 'none' ? 'str' : c.tone } : c)
  const of = { ...ofc, code: ofc.code === '–' ? '–' : ofc.code + depth }
  return { '1B': corner(ifc), '2B': ifc, SS: ifc, '3B': corner(ifc), LF: of, CF: of, RF: of }
}

// ---------------------------------------------------------------- pocket cards (per-position alignment in steps)
/**
 * Where one fielder should stand for a hitter, in steps (about 3 ft) from that fielder's normal spot ("0").
 * r = steps to the fielder's right as he faces home (+ = toward the 3B / LF side), d = steps back (+) or in (−).
 * Lateral: average direction of the balls that matter to that position (grounders and infield liners for
 * infielders, balls in the air to the outfield for outfielders), pulled toward 0 when there are few balls.
 * Depth: infielders back for liners/hard contact, corners in for bunters; outfielders back for extra-base hits,
 * in for bloops and grounders through. Hitter's count and 2K are full spots too (not moves from Base); they
 * lean from Base only as far as that situation's own balls support.
 */
export const POCKET_POS = ['SS', '2B', '3B', '1B', 'LF', 'CF', 'RF'] as const
export type PocketPos = (typeof POCKET_POS)[number]
export type PocketSpot = { r: number; d: number; bunt: boolean; n: number }
export type PocketMoves = { base: PocketSpot; hc: PocketSpot; k2: PocketSpot; n: number }
/** Normal spot for each position: angle off the CF line (+ toward 1B) and feet from home. */
export const POCKET_ZERO: Record<PocketPos, { deg: number; ft: number; label: string }> = {
  SS: { deg: -13, ft: 148, label: 'midway 2B–3B' },
  '2B': { deg: 13, ft: 150, label: 'midway 1B–2B' },
  '3B': { deg: -37, ft: 115, label: 'even with bag' },
  '1B': { deg: 37, ft: 110, label: 'behind bag' },
  LF: { deg: -28, ft: 290, label: 'straight up' },
  CF: { deg: 0, ft: 315, label: 'straight up' },
  RF: { deg: 28, ft: 290, label: 'straight up' },
}
const IF_ANG: Record<string, number> = { '3B': -38, SS: -15, P: 0, C: 0, '2B': 15, '1B': 38, LF: -26, CF: 0, RF: 26 }
const OF_ANG: Record<string, number> = { LF: -30, CF: 0, RF: 30 }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
type Raw = { r: number; d: number; bunts: number; n: number }
function pocketRaw(pas: SPa[], pos: PocketPos): Raw {
  const outfield = pos === 'LF' || pos === 'CF' || pos === 'RF'
  const bunts = pas.filter((p) => p.trajectory === 'B').length
  if (outfield) {
    const balls = pas.filter((p) => p.trajectory && p.trajectory !== 'B' && p.trajectory !== 'GB' && OF_ANG[p.field || ''] != null)
    const n = balls.length
    if (!n) return { r: 0, d: 0, bunts, n: 0 }
    const m = balls.reduce((s, p) => s + OF_ANG[p.field!], 0) / n
    const xbh = balls.filter((p) => (HIT[p.pa_result || ''] || 0) > 1).length / n
    const ofAll = pas.filter((p) => OF_ANG[p.field || ''] != null && p.trajectory)
    const soft = ofAll.length ? ofAll.filter((p) => p.pa_result === 'Single' && (p.trajectory === 'GB' || p.trajectory === 'PF')).length / ofAll.length : 0
    return { r: -m * 0.18, d: (xbh - 0.15) * 14 - (soft - 0.2) * 8, bunts, n }
  }
  const balls = pas.filter((p) => (p.trajectory === 'GB' || (p.trajectory === 'LD' && ['3B', 'SS', '2B', '1B', 'P'].includes(p.field || ''))) && IF_ANG[p.field || ''] != null)
  const n = balls.length
  if (!n) return { r: 0, d: 0, bunts, n: 0 }
  const m = balls.reduce((s, p) => s + IF_ANG[p.field!], 0) / n
  const corner = pos === '1B' || pos === '3B'
  const bip = pas.filter((p) => p.trajectory && p.trajectory !== 'B')
  const ld = bip.length ? bip.filter((p) => p.trajectory === 'LD').length / bip.length : 0
  const hard = bip.length ? bip.filter((p) => p.hard).length / bip.length : 0
  return { r: -m * (corner ? 0.12 : 0.25), d: (ld - 0.25) * 6 + hard * 6, bunts, n }
}
export function pocketMoves(pas: SPa[], pos: PocketPos): PocketMoves {
  const corner = pos === '1B' || pos === '3B'
  const outfield = pos === 'LF' || pos === 'CF' || pos === 'RF'
  const latMax = outfield ? 6 : corner ? 3 : 5
  const shrink = (n: number) => n / (n + 4)
  const all = pocketRaw(pas, pos)
  const baseR = all.r * shrink(all.n)
  const baseD = all.d * shrink(all.n)
  const spot = (r: number, d: number, bunts: number, n: number): PocketSpot => {
    let dd = clamp(Math.round(d), outfield ? -4 : -2, outfield ? 5 : 3)
    if (corner && bunts >= 2) dd = Math.min(dd, -2)
    return { r: clamp(Math.round(r), -latMax, latMax), d: dd, bunt: corner && bunts >= 1, n }
  }
  const lean = (sub: SPa[]): PocketSpot => {
    const s = pocketRaw(sub, pos)
    const k = s.n / (s.n + 5)
    return spot(baseR + (s.r - all.r) * k, baseD + (s.d - all.d) * k, all.bunts, s.n)
  }
  return {
    base: spot(baseR, baseD, all.bunts, all.n),
    hc: lean(pas.filter((p) => p.cb != null && p.cs != null && p.cb > p.cs)),
    k2: lean(pas.filter((p) => p.cs === 2)),
    n: all.n,
  }
}
/** "←2 +1", "→3", "0" (arrows from the fielder's view facing home; + back, − in). */
export function pocketText(s: PocketSpot) {
  const parts: string[] = []
  if (s.r) parts.push(`${s.r > 0 ? '→' : '←'}${Math.abs(s.r)}`)
  if (s.d) parts.push(`${s.d > 0 ? '+' : '−'}${Math.abs(s.d)}`)
  return parts.join(' ') || '0'
}


/**
 * Merge pitch-by-pitch approach stats into Grant batting lines (Stats pages).
 * Coverage is Grant Varsity games with scraped PBP only (~last season): lines outside
 * that context, or under 50 PBP pitches, keep Swing%/Whiff%/Contact% unset (shown as –).
 * Contact% = contact (Foul + In Play) / swings. HH% overridden with exact hard / BBE
 * (BBE = trajectory PAs except sac bunts; uncaught fouls never reach a PA result).
 */
export function useGrantPbpHitting(lines: GcLine[] | null, type: SeasonType, period: number | number[]) {
  const years = Array.isArray(period) ? period : [period]
  const enabled = type === 'Spring' && years.length > 0
  const { data } = useScoutData(enabled ? GRANT_TEAM : null, 'all')
  const [out, setOut] = useState<GcLine[] | null>(null)
  const yearsKey = years.join('-')
  useEffect(() => {
    if (!lines) return setOut(null)
    if (!enabled || !data) return setOut(lines)
    const yrs = new Set(yearsKey.split('-').map(Number))
    const gameYear = new Map(data.games.filter((g) => yrs.has(Number(g.game_date.slice(0, 4)))).map((g) => [g.id, Number(g.game_date.slice(0, 4))]))
    type Agg = { pitches: number; swings: number; whiffs: number; contacts: number; bbe: number; hard: number }
    const byName = new Map<string, Agg>()
    const agg = (name: string) => byName.get(name.toLowerCase()) || byName.set(name.toLowerCase(), { pitches: 0, swings: 0, whiffs: 0, contacts: 0, bbe: 0, hard: 0 }).get(name.toLowerCase())!
    for (const pa of data.pas) {
      // useScoutData(GRANT_TEAM) flips we_batting: Grant hitters are !we_batting
      if (pa.we_batting || !pa.batter || !gameYear.has(pa.game_id) || !isPa(pa)) continue
      const a = agg(pa.batter)
      for (const q of data.pitches.get(`${pa.game_id}:${pa.pa_number}`) || []) {
        a.pitches++
        if (SWING.has(q.result || '')) a.swings++
        if (q.result === 'Swinging Strike') a.whiffs++
        if (q.result === 'Foul' || q.result === 'In Play') a.contacts++
      }
      if (pa.trajectory && pa.pa_result !== 'Sacrifice Bunt') {
        a.bbe++
        if (pa.hard) a.hard++
      }
    }
    const pct = (a: number, b: number) => (b > 0 ? Math.round((1000 * a) / b) / 10 : null)
    setOut(lines.map((l) => {
      if (l.stat_type !== 'batting') return l
      const a = byName.get(l.player_name.toLowerCase())
      if (!a) return l
      const stats: GcStats = { ...l.stats, _pbpPitches: a.pitches }
      if (a.pitches >= 50) {
        stats['Swing%'] = pct(a.swings, a.pitches)
        stats['Whiff%'] = pct(a.whiffs, a.swings)
        stats['Contact%'] = pct(a.contacts, a.swings)
        if (a.bbe >= 20) stats['HH%'] = pct(a.hard, a.bbe)
      }
      return { ...l, stats }
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, data, enabled, yearsKey])
  return out
}
