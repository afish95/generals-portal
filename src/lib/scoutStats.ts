// Scouting stats from pitch-by-pitch data (scout_games / scout_pas / scout_pitches): opponents' hitters vs Grant.
'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'

export type SGame = { id: string; game_date: string; opponent_id: number | null; home_away: string | null; our_runs: number | null; opp_runs: number | null }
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
}
export type SPitch = { game_id: string; pa_number: number; pitch_number: number; balls: number | null; strikes: number | null; result: string | null }
export type OppPlayer = { name: string; jersey: string | null; bats: string | null; throws: string | null; position: string | null }
export type ScoutData = { games: SGame[]; pas: SPa[]; pitches: Map<string, SPitch[]>; players: Map<string, OppPlayer>; date: Map<string, string> }
export type GamesFilter = 'all' | 5 | 10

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

/** All pitch-by-pitch data for one opponent (their hitters and their pitchers), limited to the last N games. */
export function useScoutData(opponentId: number | null, games: GamesFilter) {
  const [data, setData] = useState<ScoutData | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!opponentId) return setData(null)
    let cancelled = false
    setLoading(true)
    const sb = createClient()
    ;(async () => {
      const { data: g } = await sb.from('scout_games').select('id, game_date, opponent_id, home_away, our_runs, opp_runs').eq('opponent_id', opponentId).order('game_date', { ascending: false })
      let list = (g as SGame[]) || []
      if (games !== 'all') list = list.slice(0, games)
      const ids = list.map((x) => x.id)
      const [pas, pitches, pl] = await Promise.all([
        ids.length
          ? pageAll<SPa>((a, b) =>
              sb.from('scout_pas').select('game_id, pa_number, inning, we_batting, batter, batter_jersey, pitcher, outs_before, runners_before, pa_result, trajectory, field, hard, sequence_status').in('game_id', ids).order('game_id').order('pa_number').range(a, b)
            )
          : Promise.resolve([] as SPa[]),
        ids.length ? pageAll<SPitch>((a, b) => sb.from('scout_pitches').select('game_id, pa_number, pitch_number, balls, strikes, result').in('game_id', ids).order('game_id').order('pa_number').order('pitch_number').range(a, b)) : Promise.resolve([] as SPitch[]),
        sb.from('opp_players').select('name, jersey, bats, throws, position').eq('opponent_id', opponentId),
      ])
      if (cancelled) return
      const canon = canonicalNames(pas.filter((p) => !p.we_batting).map((p) => ({ name: p.batter, jersey: p.batter_jersey })))
      for (const p of pas) if (!p.we_batting && p.batter && canon.has(p.batter)) p.batter = canon.get(p.batter)!
      const pm = new Map<string, SPitch[]>()
      for (const p of pitches) (pm.get(`${p.game_id}:${p.pa_number}`) || pm.set(`${p.game_id}:${p.pa_number}`, []).get(`${p.game_id}:${p.pa_number}`)!).push(p)
      const players = new Map(((pl.data as OppPlayer[]) || []).map((p) => [p.name, p]))
      setData({ games: list, pas, pitches: pm, players, date: new Map(list.map((x) => [x.id, x.game_date])) })
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [opponentId, games])
  return { data, loading }
}

// ---------------------------------------------------------------- hitting math
const HIT: Record<string, number> = { Single: 1, Double: 2, Triple: 3, 'Home Run': 4 }
const NOT_AB = new Set(['Walk', 'Intentional Walk', 'Hit By Pitch', 'Sacrifice Bunt', 'Sacrifice Fly', "Catcher's Interference"])
export const isPa = (p: SPa) => p.pa_result !== 'Runner Out'
const SWING = new Set(['Swinging Strike', 'Foul', 'In Play'])
export const TRAJ = ['GB', 'LD', 'FB', 'PF', 'B'] as const
export const TRAJ_NAME: Record<string, string> = { GB: 'Ground Ball', LD: 'Line Drive', FB: 'Fly Ball', PF: 'Pop Fly', B: 'Bunt' }
export const TRAJ_COLOR: Record<string, string> = { GB: '#b45309', LD: '#dc2626', FB: '#2563eb', PF: '#7c3aed', B: '#64748b' }
export const FIELDS = ['LF', 'CF', 'RF', '3B', 'SS', '2B', '1B', 'P', 'C'] as const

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
    last: [], risp: { pa: 0, ab: 0, h: 0 }, sb: 0, pPerPa: null,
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
