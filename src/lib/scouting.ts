// Scouting data: GameChanger pitch-by-pitch CSVs (scraped from the Plays page) for games vs Grant.
// Files are SLIM: PA- and game-level fields appear only on the first row of each PA, so they are
// carried down. Multi-part files (…-part1.csv, …-part2.csv) are concatenated in name order first.
import { parseCsv } from '@/lib/gcImport'
import type { Opponent } from '@/lib/opponents'

export type ScoutGame = {
  id: string
  gc_game_id: string | null
  game_date: string
  venue: string | null
  away_team: string | null
  home_team: string | null
  opponent_id: number | null
  opponent_team: string | null
  notes?: string | null
  home_away?: 'Home' | 'Away' | null
  our_runs?: number | null
  opp_runs?: number | null
  pa_count?: number
  pitch_count?: number
  /** true = Grant played; false = an opponent's game vs someone else (scouting their other games) */
  grant_game?: boolean
  /** the non-scouted side: Grant in our games, the other team in opponent games (its PAs are we_batting) */
  our_side_team?: string | null
}
export type ScoutPa = {
  game_id: string
  pa_number: number
  inning: number | null
  half: string | null
  batting_team: string | null
  fielding_team: string | null
  we_batting: boolean
  batter: string | null
  batter_jersey: string | null
  pitcher: string | null
  pitcher_jersey: string | null
  outs_before: number | null
  score_batting_before: number | null
  score_fielding_before: number | null
  runners_before: string | null
  runners_after: string | null
  pa_result: string | null
  narrative: string | null
  sequence: string | null
  sequence_status: string | null
  trajectory: string | null
  field: string | null
  fielder: string | null
  hard: boolean
  runs: number | null
  outs_made: number | null
  events: string | null
  notes: string | null
}
export type ScoutPitch = {
  game_id: string
  pa_number: number
  pitch_number: number
  balls: number | null
  strikes: number | null
  result: string | null
  raw: string | null
  balls_after: number | null
  strikes_after: number | null
}
export type ParsedGame = { game: ScoutGame; pas: ScoutPa[]; pitches: ScoutPitch[]; warnings: string[]; files: string[] }

const GAME_COLS = ['game_id', 'gamechanger_game_id', 'game_date', 'venue', 'away_team', 'home_team']
const PA_COLS = [
  'inning', 'half', 'batting_team', 'fielding_team', 'batter', 'batter_jersey', 'batter_jersey_source', 'pitcher', 'pitcher_jersey', 'pitcher_source',
  'outs_before', 'score_batting_before', 'score_fielding_before', 'runners_before', 'runners_after', 'pa_result', 'pa_narrative', 'sequence_verbatim',
  'sequence_status', 'batted_ball_trajectory', 'batted_ball_field', 'batted_ball_fielder', 'runs_scored_on_pa', 'outs_made_on_pa', 'events_during_pa', 'notes',
]

export const isGrant = (team: string | null | undefined) => /grant/i.test(team || '')
const int = (v: string | undefined) => (v == null || v.trim() === '' || !/^-?\d+$/.test(v.trim()) ? null : Number(v.trim()))
const str = (v: string | undefined) => (v == null || v.trim() === '' ? null : v.trim())

/** Is this CSV a pitch-by-pitch scouting file? */
export const isPitchByPitch = (text: string) => /^﻿?game_id,.*pitch_number_in_pa/.test(text.slice(0, 600))

/** Best opponent match for a GameChanger team name ("Roosevelt Varsity Riders" → Roosevelt; "-ca" games prefer "(CA)" teams). */
export function matchOpponent(team: string, gameId: string, opponents: Opponent[]): number | null {
  const t = team.toLowerCase()
  const suffix = gameId.match(/-(ca|az|co|nv|tx)$/i)?.[1]?.toUpperCase()
  let best: { id: number; score: number } | null = null
  for (const o of opponents) {
    const base = o.name.replace(/\s*\(.*\)\s*$/, '').toLowerCase()
    const state = o.name.match(/\((\w+)\)/)?.[1]?.toUpperCase()
    const alias = o.name === 'Wells' ? 'ida b' : null
    if (!t.includes(base) && !(alias && t.includes(alias))) continue
    const score = base.length + (state && state === suffix ? 100 : 0) - (state && state !== suffix ? 50 : 0)
    if (!best || score > best.score) best = { id: o.id, score }
  }
  return best?.id ?? null
}

/** Parse one or more pitch-by-pitch files (parts of the same game are merged by game_id). */
export function parsePitchByPitch(files: { name: string; text: string }[], opponents: Opponent[]): ParsedGame[] {
  // Concatenate data rows per file in name order, keeping one header per file.
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  const games = new Map<string, ParsedGame>()
  const carried: Record<string, string> = {}
  let lastPa: string | null = null
  for (const f of sorted) {
    const grid = parseCsv(f.text.replace(/^﻿/, '')).filter((r) => r.some((c) => c !== ''))
    if (!grid.length) continue
    const head = grid[0].map((h) => h.trim())
    const ix = (k: string) => head.indexOf(k)
    if (ix('pa_number') < 0 || ix('pitch_number_in_pa') < 0) continue
    for (const r of grid.slice(1)) {
      const get = (k: string) => (ix(k) >= 0 ? r[ix(k)] : undefined)
      // Game-level fields carry down across rows (and across part files of one game).
      for (const k of GAME_COLS) if (str(get(k))) carried[k] = get(k)!.trim()
      const gid = carried.game_id
      if (!gid) continue
      const paNo = int(get('pa_number'))
      if (paNo == null) continue
      const paKey = `${gid}:${paNo}`
      if (paKey !== lastPa) {
        // New PA: take every PA-level field from this row (blank means blank).
        for (const k of PA_COLS) carried[k] = get(k) ?? ''
        lastPa = paKey
      }
      let g = games.get(gid)
      if (!g) {
        const away = carried.away_team || null
        const home = carried.home_team || null
        const grantGame = isGrant(away) || isGrant(home)
        // Opponent's game vs someone else: scout the team named first in the game id ("2026-05-15-lincoln-vs-cleveland"), else the away team
        const first = gid.replace(/^\d{4}-\d{2}-\d{2}-/, '').split(/-(?:vs|at)-/)[0]?.replace(/-/g, ' ').toLowerCase() || ''
        const pickFirst = (t: string | null) => !!t && !!first && t.toLowerCase().startsWith(first.split(' ')[0])
        const oppTeam = grantGame ? (isGrant(away) ? home : away) : pickFirst(home) && !pickFirst(away) ? home : away
        g = {
          game: {
            id: gid,
            gc_game_id: carried.gamechanger_game_id || null,
            game_date: carried.game_date,
            venue: carried.venue || null,
            away_team: away,
            home_team: home,
            opponent_team: oppTeam,
            opponent_id: oppTeam ? matchOpponent(oppTeam, gid, opponents) : null,
            home_away: isGrant(home) ? 'Home' : isGrant(away) ? 'Away' : null,
            grant_game: grantGame,
            our_side_team: grantGame ? (isGrant(home) ? home : away) : oppTeam === home ? away : home,
          },
          pas: [],
          pitches: [],
          warnings: [],
          files: [],
        }
        games.set(gid, g)
      }
      if (!g.files.includes(f.name)) g.files.push(f.name)
      if (!g.pas.some((p) => p.pa_number === paNo)) {
        const narrative = str(carried.pa_narrative)
        g.pas.push({
          game_id: gid,
          pa_number: paNo,
          inning: int(carried.inning),
          half: str(carried.half),
          batting_team: str(carried.batting_team),
          fielding_team: str(carried.fielding_team),
          we_batting: isGrant(carried.batting_team),
          batter: str(carried.batter),
          batter_jersey: str(carried.batter_jersey),
          pitcher: str(carried.pitcher),
          pitcher_jersey: str(carried.pitcher_jersey),
          outs_before: int(carried.outs_before),
          score_batting_before: int(carried.score_batting_before),
          score_fielding_before: int(carried.score_fielding_before),
          runners_before: str(carried.runners_before),
          runners_after: str(carried.runners_after),
          pa_result: str(carried.pa_result),
          narrative,
          sequence: str(carried.sequence_verbatim),
          sequence_status: str(carried.sequence_status),
          trajectory: str(carried.batted_ball_trajectory),
          field: str(carried.batted_ball_field),
          fielder: str(carried.batted_ball_fielder),
          hard: /\bhard\b/i.test(narrative || ''),
          runs: int(carried.runs_scored_on_pa),
          outs_made: int(carried.outs_made_on_pa),
          events: str(carried.events_during_pa),
          notes: str(carried.notes),
        })
      }
      const pn = int(get('pitch_number_in_pa'))
      if (pn != null) {
        if (g.pitches.some((p) => p.pa_number === paNo && p.pitch_number === pn)) {
          g.warnings.push(`PA ${paNo} pitch ${pn} appears twice; kept the first.`)
          continue
        }
        g.pitches.push({
          game_id: gid,
          pa_number: paNo,
          pitch_number: pn,
          balls: int(get('count_before_balls')),
          strikes: int(get('count_before_strikes')),
          result: str(get('pitch_result')),
          raw: str(get('pitch_result_raw')),
          balls_after: int(get('count_after_balls')),
          strikes_after: int(get('count_after_strikes')),
        })
      }
    }
  }
  for (const g of games.values()) {
    g.pas.sort((a, b) => a.pa_number - b.pa_number)
    const nums = g.pas.map((p) => p.pa_number)
    for (let i = 1; i <= (nums[nums.length - 1] ?? 0); i++) if (!nums.includes(i)) g.warnings.push(`PA ${i} is missing (a part file may not be selected).`)
    // No-sequence PAs (GameChanger showed no pitches) have a blank pitch_number_in_pa, so they add no scout_pitches
    // rows — but each still counts as 1 pitch in the game's pitch count, same as the loaded Supabase data.
    const withPitches = new Set(g.pitches.map((p) => p.pa_number))
    const placeholders = g.pas.filter((p) => p.sequence_status === 'no_sequence_shown' && !withPitches.has(p.pa_number)).length
    g.game.pitch_count = g.pitches.length + placeholders
    Object.assign(g, assignSides(g, g.game.opponent_team, opponents))
    if (!g.game.opponent_id) g.warnings.push('Pick the opponent.')
  }
  return [...games.values()].sort((a, b) => a.game.game_date.localeCompare(b.game.game_date))
}

/**
 * Which side we're scouting. Grant games: the opponent. Opponent games: the chosen team; the other team is stored
 * as "our side" (its PAs are we_batting), so every report reads the scouted team's hitters and pitchers the same way.
 */
export function assignSides(g: ParsedGame, scouted: string | null, opponents: Opponent[]): ParsedGame {
  const { away_team: away, home_team: home } = g.game
  const grantGame = isGrant(away) || isGrant(home)
  const team = grantGame ? (isGrant(away) ? home : away) : scouted || away
  const other = grantGame ? (isGrant(home) ? home : away) : team === home ? away : home
  const pas = g.pas.map((p) => ({ ...p, we_batting: grantGame ? isGrant(p.batting_team) : p.batting_team === other }))
  let us = 0
  let them = 0
  for (const p of pas) {
    const v = (p.score_batting_before ?? 0) + (p.runs ?? 0)
    if (p.we_batting) us = Math.max(us, v)
    else them = Math.max(them, v)
  }
  const same = team === g.game.opponent_team
  return {
    ...g,
    pas,
    game: {
      ...g.game,
      grant_game: grantGame,
      opponent_team: team,
      opponent_id: same && g.game.opponent_id ? g.game.opponent_id : team ? matchOpponent(team, g.game.id, opponents) : null,
      our_side_team: other,
      home_away: other === home ? 'Home' : other === away ? 'Away' : null,
      our_runs: us,
      opp_runs: them,
    },
  }
}
