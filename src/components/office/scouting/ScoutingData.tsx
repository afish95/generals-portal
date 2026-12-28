'use client'

import { useScreen } from '@/lib/backNav'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FileUp, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useOpponents } from '@/lib/opponents'
import { parseGameChangerFull, type GcRow } from '@/lib/gcImport'
import { assignSides, isPitchByPitch, parsePitchByPitch, type ParsedGame, type ScoutGame } from '@/lib/scouting'
import { prettyDate } from '@/lib/training'
import { canonicalNames } from '@/lib/scoutStats'
import { inputSm } from '@/components/ui'

const card = 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const btn = 'px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50'
type Section = 'games' | 'rosters' | 'season'

/** Coach Office → Scouting → Data: pitch-by-pitch games, opponent rosters (B/T) and opponent season stats. */
export default function ScoutingData() {
  const [section, setSection] = useScreen<Section>('office.scoutdata', 'games')
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-white border border-slate-200 lg:max-w-md">
        {(
          [
            ['games', 'Games'],
            ['rosters', 'Rosters'],
            ['season', 'Season Stats'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setSection(k)} className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${section === k ? 'bg-[#1746b8] text-white' : 'text-slate-600'}`}>
            {l}
          </button>
        ))}
      </div>
      {section === 'games' && <Games />}
      {section === 'rosters' && <Rosters />}
      {section === 'season' && <SeasonStats />}
    </div>
  )
}

function useOppList() {
  const map = useOpponents()
  return useMemo(() => [...map.values()].sort((a, b) => a.name.localeCompare(b.name)), [map])
}

// ---------------------------------------------------------------- Games
function Games() {
  const opponents = useOppList()
  const [games, setGames] = useState<ScoutGame[] | null>(null)
  const [parsed, setParsed] = useState<ParsedGame[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [key, setKey] = useState(0)
  const [show, setShow] = useState<'all' | 'grant' | 'other'>('all')
  const [team, setTeam] = useState<number | ''>('')

  useEffect(() => {
    createClient()
      .from('scout_games')
      .select('id, gc_game_id, game_date, venue, away_team, home_team, opponent_id, opponent_team, pa_count, pitch_count, home_away, our_runs, opp_runs, grant_game, our_side_team')
      .order('game_date', { ascending: false })
      .then(({ data }) => setGames((data as ScoutGame[]) || []))
  }, [key])

  const onFiles = async (list: FileList | null) => {
    if (!list?.length) return
    setMsg(null)
    const files = await Promise.all([...list].map(async (f) => ({ name: f.name, text: await f.text() })))
    const good = files.filter((f) => isPitchByPitch(f.text))
    const skipped = files.length - good.length
    const out = parsePitchByPitch(good, opponents)
    setParsed(out)
    setMsg(`${out.length} game${out.length === 1 ? '' : 's'} found${skipped ? ` · ${skipped} file${skipped === 1 ? '' : 's'} skipped (notes or not pitch-by-pitch)` : ''}.`)
  }

  const importAll = async () => {
    setBusy(true)
    const sb = createClient()
    let ok = 0
    const errs: string[] = []
    for (const g of parsed) {
      const { error } = await sb.rpc('import_scout_game', { p_game: g.game, p_pas: g.pas, p_pitches: g.pitches })
      if (error) errs.push(`${g.game.id}: ${error.message}`)
      else ok++
    }
    setBusy(false)
    setParsed([])
    setMsg(`Imported ${ok} game${ok === 1 ? '' : 's'}.${errs.length ? ` ${errs.join(' · ')}` : ''}`)
    setKey((k) => k + 1)
  }

  const remove = async (g: ScoutGame) => {
    if (!window.confirm(`Delete ${prettyDate(g.game_date)} · ${titleOf(g)}? Its ${g.pa_count} plate appearances are removed from scouting.`)) return
    await createClient().from('scout_games').delete().eq('id', g.id)
    setKey((k) => k + 1)
  }

  const oppName = (id: number | null) => opponents.find((o) => o.id === id)?.name ?? 'No opponent'
  const shortTeam = (t: string | null | undefined) => (t || '').replace(/\s+(Varsity|JV|Junior Varsity).*$/i, '')
  const isGrantGame = (g: ScoutGame) => g.grant_game !== false
  /** Grant games: "@ Lincoln" / "Lincoln". Opponent games (scouted team first): "Lincoln @ McDaniel" / "Lincoln vs Jefferson". */
  const titleOf = (g: ScoutGame) =>
    isGrantGame(g) ? `${g.home_away === 'Away' ? '@ ' : ''}${oppName(g.opponent_id)}` : `${oppName(g.opponent_id)} ${g.home_away === 'Home' ? '@' : 'vs'} ${shortTeam(g.our_side_team)}`
  const shown = (games || []).filter((g) => (show === 'all' || (show === 'grant') === isGrantGame(g)) && (team === '' || g.opponent_id === team))
  const nGrant = (games || []).filter(isGrantGame).length
  const nOther = (games || []).length - nGrant
  const teamsLoaded = [...new Set((games || []).map((g) => g.opponent_id).filter((x): x is number => x != null))].sort((a, b) => oppName(a).localeCompare(oppName(b)))
  const pas = shown.reduce((s, g) => s + (g.pa_count || 0), 0)
  const pitches = shown.reduce((s, g) => s + (g.pitch_count || 0), 0)

  return (
    <>
      <section className={card}>
        <div className={h}>Import Pitch-by-Pitch</div>
        <p className="text-xs text-slate-500">Pick every CSV for the games at once (part 1 and part 2 files merge). Notes files are skipped. Re-importing a game replaces it. Works for our games and for an opponent&apos;s games vs other teams (pick which team you&apos;re scouting).</p>
        <label className={`${btn} inline-flex items-center gap-1.5 bg-[#1746b8] text-white`}>
          <FileUp className="w-4 h-4" /> Choose CSV Files
          <input type="file" multiple accept=".csv,text/csv" className="hidden" onChange={(e) => onFiles(e.target.files)} />
        </label>
        {msg && <p className="text-xs font-bold text-slate-600">{msg}</p>}
        {parsed.length > 0 && (
          <>
            <ul className="divide-y divide-slate-100">
              {parsed.map((g, i) => (
                <li key={g.game.id} className="py-2 space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 truncate flex items-center gap-1.5">
                        <GameTag grant={g.game.grant_game !== false} />
                        {prettyDate(g.game.game_date)} · {g.game.grant_game !== false ? g.game.opponent_team : `${g.game.away_team} @ ${g.game.home_team}`}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500">
                        {g.pas.length} PA · {g.game.pitch_count ?? g.pitches.length} pitches · {g.files.length} file{g.files.length === 1 ? '' : 's'}
                      </div>
                    </div>
                    <select
                      value={g.game.opponent_id ?? ''}
                      onChange={(e) => setParsed((p) => p.map((x, j) => (j === i ? { ...x, game: { ...x.game, opponent_id: e.target.value ? Number(e.target.value) : null }, warnings: x.warnings.filter((w) => w !== 'Pick the opponent.') } : x)))}
                      className={`${inputSm} !w-40`}
                    >
                      <option value="">Opponent…</option>
                      {opponents.map((o) => (
                        <option key={o.id} value={o.id}>{o.name}</option>
                      ))}
                    </select>
                  </div>
                  {g.game.grant_game === false && (
                    <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                      Scouting
                      <select
                        value={g.game.opponent_team ?? ''}
                        onChange={(e) => setParsed((p) => p.map((x, j) => (j === i ? { ...assignSides(x, e.target.value, opponents), warnings: x.warnings } : x)))}
                        className={`${inputSm} !w-auto`}
                      >
                        {[g.game.away_team, g.game.home_team].filter(Boolean).map((t) => (
                          <option key={t!} value={t!}>{t}</option>
                        ))}
                      </select>
                      <span className="text-slate-400">their hitters and pitchers</span>
                    </label>
                  )}
                  {g.warnings.length > 0 && <p className="text-[11px] font-bold text-amber-700">{g.warnings.slice(0, 3).join(' · ')}{g.warnings.length > 3 ? ` · +${g.warnings.length - 3} more` : ''}</p>}
                </li>
              ))}
            </ul>
            <button type="button" disabled={busy || parsed.some((g) => !g.game.opponent_id)} onClick={importAll} className={`${btn} w-full py-3 bg-[#1746b8] text-white`}>
              {busy ? 'Importing…' : `Import ${parsed.length} Game${parsed.length === 1 ? '' : 's'}`}
            </button>
          </>
        )}
      </section>

      <section className={card}>
        <div className="flex items-center">
          <div className={`${h} flex-1`}>Games Loaded</div>
          {games && <span className="text-[11px] font-bold text-slate-400">{shown.length} games · {pas} PA · {pitches} pitches</span>}
        </div>
        {games && games.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ['all', `All (${games.length})`],
                ['grant', `Grant Games (${nGrant})`],
                ['other', `Opponent Games (${nOther})`],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setShow(k)} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${show === k ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                {l}
              </button>
            ))}
            <select value={team} onChange={(e) => setTeam(e.target.value ? Number(e.target.value) : '')} className={`${inputSm} !w-auto ml-auto`}>
              <option value="">All Teams</option>
              {teamsLoaded.map((id) => (
                <option key={id} value={id}>{oppName(id)}</option>
              ))}
            </select>
          </div>
        )}
        {games === null ? (
          <div className="h-16 rounded-xl bg-slate-50 animate-pulse" />
        ) : games.length === 0 ? (
          <p className="text-xs text-slate-500">No games yet. Import the pitch-by-pitch CSVs above.</p>
        ) : (
          <ul className="divide-y divide-slate-100 gen-cols2 lg:border lg:border-slate-200 lg:rounded-2xl lg:overflow-hidden">
            {shown.map((g) => (
              <li key={g.id} className="py-2 lg:px-3 flex items-center gap-2">
                <GameTag grant={isGrantGame(g)} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 truncate">{titleOf(g)}</div>
                  <div className="text-[11px] font-semibold text-slate-500">{prettyDate(g.game_date, { month: 'short', day: 'numeric', year: 'numeric' })} · {g.pa_count} PA · {g.pitch_count} pitches</div>
                </div>
                {g.our_runs != null && g.opp_runs != null && (isGrantGame(g) ? (
                  <span className={`text-sm font-black tabular-nums ${g.our_runs > g.opp_runs ? 'text-emerald-600' : g.our_runs < g.opp_runs ? 'text-red-600' : 'text-slate-500'}`}>
                    {g.our_runs > g.opp_runs ? 'W' : g.our_runs < g.opp_runs ? 'L' : 'T'} {g.our_runs}-{g.opp_runs}
                  </span>
                ) : (
                  <span className="text-sm font-black tabular-nums text-slate-500 text-right leading-tight">
                    {g.opp_runs > g.our_runs ? 'W' : g.opp_runs < g.our_runs ? 'L' : 'T'} {g.opp_runs}-{g.our_runs}
                    <span className="block text-[10px] font-bold text-slate-400">{oppName(g.opponent_id)}</span>
                  </span>
                ))}
                <button type="button" onClick={() => remove(g)} aria-label="Delete game" className="gen-hit w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** Blue GRANT chip for our games, amber OTHER chip for an opponent's games vs other teams. */
function GameTag({ grant }: { grant: boolean }) {
  return <span className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase ${grant ? 'bg-blue-100 text-[#1746b8]' : 'bg-amber-100 text-amber-800'}`}>{grant ? 'Grant' : 'Other'}</span>
}

// ---------------------------------------------------------------- Rosters
type OppPlayer = { id?: number; opponent_id: number; name: string; jersey: string | null; bats: string | null; throws: string | null; position: string | null; seen?: string }

function OpponentPicker({ value, onChange, withData }: { value: number | null; onChange: (id: number | null) => void; withData?: Set<number> }) {
  const opponents = useOppList()
  const sorted = withData ? [...opponents].sort((a, b) => Number(withData.has(b.id)) - Number(withData.has(a.id)) || a.name.localeCompare(b.name)) : opponents
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={inputSm}>
      <option value="">Choose a team…</option>
      {sorted.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
          {withData?.has(o.id) ? ' ●' : ''}
        </option>
      ))}
    </select>
  )
}

function useTeamsWithData() {
  const [ids, setIds] = useState<Set<number>>(new Set())
  useEffect(() => {
    const sb = createClient()
    Promise.all([sb.from('scout_games').select('opponent_id'), sb.from('opp_season_stats').select('opponent_id')]).then(([a, b]) =>
      setIds(new Set([...((a.data as { opponent_id: number | null }[]) || []), ...((b.data as { opponent_id: number }[]) || [])].map((x) => x.opponent_id).filter((x): x is number => x != null)))
    )
  }, [])
  return ids
}

function Rosters() {
  const withData = useTeamsWithData()
  const [opp, setOpp] = useState<number | null>(null)
  const [rows, setRows] = useState<OppPlayer[] | null>(null)
  const [dirty, setDirty] = useState<Set<string>>(new Set())
  const [msg, setMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!opp) return setRows(null)
    const sb = createClient()
    const [pl, games, ss] = await Promise.all([
      sb.from('opp_players').select('id, opponent_id, name, jersey, bats, throws, position').eq('opponent_id', opp),
      sb.from('scout_games').select('id').eq('opponent_id', opp),
      sb.from('opp_season_stats').select('player_name, stat_type, stats').eq('opponent_id', opp),
    ])
    const gids = ((games.data as { id: string }[]) || []).map((g) => g.id)
    const { data: pas } = gids.length ? await sb.from('scout_pas').select('we_batting, batter, batter_jersey, pitcher, pitcher_jersey').in('game_id', gids) : { data: [] }
    const map = new Map<string, OppPlayer>()
    for (const p of (pl.data as OppPlayer[]) || []) map.set(p.name.toLowerCase(), p)
    const seen = new Map<string, Set<string>>()
    const add = (name: string | null, jersey: string | null, role: string) => {
      if (!name) return
      const k = name.toLowerCase()
      if (!map.has(k)) map.set(k, { opponent_id: opp, name, jersey, bats: null, throws: null, position: null })
      else if (!map.get(k)!.jersey && jersey) map.get(k)!.jersey = jersey
      ;(seen.get(k) || seen.set(k, new Set()).get(k)!).add(role)
    }
    type R = { we_batting: boolean; batter: string | null; batter_jersey: string | null; pitcher: string | null; pitcher_jersey: string | null }
    const rows = (pas as R[]) || []
    const canonH = canonicalNames(rows.filter((p) => !p.we_batting).map((p) => ({ name: p.batter, jersey: p.batter_jersey })))
    const canonP = canonicalNames(rows.filter((p) => p.we_batting).map((p) => ({ name: p.pitcher, jersey: p.pitcher_jersey })))
    for (const p of rows) {
      if (p.we_batting) add(p.pitcher && (canonP.get(p.pitcher) ?? p.pitcher), p.pitcher_jersey, 'P')
      else add(p.batter && (canonH.get(p.batter) ?? p.batter), p.batter_jersey, 'H')
    }
    for (const s of (ss.data as { player_name: string; stat_type: string; stats: Record<string, unknown> }[]) || []) add(s.player_name, s.stats?.number != null ? String(s.stats.number) : null, s.stat_type === 'pitching' ? 'P' : 'H')
    const list = [...map.values()].map((p) => ({ ...p, seen: [...(seen.get(p.name.toLowerCase()) || [])].sort().join('/') }))
    list.sort((a, b) => (Number(a.jersey) || 999) - (Number(b.jersey) || 999) || a.name.localeCompare(b.name))
    setRows(list)
    setDirty(new Set())
  }, [opp])
  useEffect(() => {
    load()
  }, [load])

  const set = (name: string, patch: Partial<OppPlayer>) => {
    setRows((r) => r && r.map((p) => (p.name === name ? { ...p, ...patch } : p)))
    setDirty((d) => new Set(d).add(name))
  }
  const save = async () => {
    if (!rows) return
    const changed = rows.filter((r) => dirty.has(r.name)).map((r) => ({ opponent_id: r.opponent_id, name: r.name, jersey: r.jersey || null, bats: r.bats || null, throws: r.throws || null, position: r.position || null, updated_at: new Date().toISOString() }))
    const { error } = await createClient().from('opp_players').upsert(changed, { onConflict: 'opponent_id,name' })
    setMsg(error ? error.message : `Saved ${changed.length} player${changed.length === 1 ? '' : 's'}.`)
    if (!error) load()
  }
  const hand = (v: string | null, opts: string[], onPick: (x: string | null) => void) => (
    <div className="flex gap-0.5">
      {opts.map((o) => (
        <button key={o} type="button" onClick={() => onPick(v === o ? null : o)} className={`w-6 h-6 rounded-md text-[11px] font-extrabold cursor-pointer ${v === o ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-500'}`}>
          {o}
        </button>
      ))}
    </div>
  )

  return (
    <section className={card}>
      <div className={h}>Opponent Roster</div>
      <OpponentPicker value={opp} onChange={setOpp} withData={withData} />
      <p className="text-xs text-slate-500">Players come from imported games and season stats. Set Bats / Throws once and every report uses it. ● = team has data.</p>
      {opp && rows === null && <div className="h-16 rounded-xl bg-slate-50 animate-pulse" />}
      {rows && rows.length === 0 && <p className="text-xs text-slate-500">No players yet for this team. Import games or season stats first.</p>}
      {rows && rows.length > 0 && (
        <>
          <div className="overflow-x-auto -mx-4 px-4">
            <table className="w-full text-xs whitespace-nowrap">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-slate-400 text-left">
                  <th className="py-1 font-extrabold">#</th>
                  <th className="px-2 font-extrabold">Player</th>
                  <th className="px-2 font-extrabold">Bats</th>
                  <th className="px-2 font-extrabold">Throws</th>
                  <th className="px-2 font-extrabold">Pos</th>
                  <th className="pl-2 font-extrabold">Seen</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.name} className={`border-t border-slate-100 ${dirty.has(p.name) ? 'bg-amber-50/50' : ''}`}>
                    <td className="py-1.5">
                      <input value={p.jersey ?? ''} onChange={(e) => set(p.name, { jersey: e.target.value.slice(0, 3) })} className="w-9 h-7 px-1 rounded-md border border-slate-200 text-center font-bold" />
                    </td>
                    <td className="px-2 font-extrabold text-slate-900">{p.name}</td>
                    <td className="px-2">{hand(p.bats, ['R', 'L', 'S'], (x) => set(p.name, { bats: x }))}</td>
                    <td className="px-2">{hand(p.throws, ['R', 'L'], (x) => set(p.name, { throws: x }))}</td>
                    <td className="px-2">
                      <input value={p.position ?? ''} onChange={(e) => set(p.name, { position: e.target.value.toUpperCase().slice(0, 6) })} placeholder="SS" className="w-14 h-7 px-1 rounded-md border border-slate-200 text-center font-bold" />
                    </td>
                    <td className="pl-2 text-slate-400 font-bold">{p.seen || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" disabled={!dirty.size} onClick={save} className={`${btn} w-full py-3 bg-[#1746b8] text-white`}>
            {dirty.size ? `Save ${dirty.size} Change${dirty.size === 1 ? '' : 's'}` : 'Saved'}
          </button>
        </>
      )}
      {msg && <p className="text-xs font-bold text-slate-600">{msg}</p>}
    </section>
  )
}

// ---------------------------------------------------------------- Season stats
function SeasonStats() {
  const withData = useTeamsWithData()
  const [opp, setOpp] = useState<number | null>(null)
  const [year, setYear] = useState(new Date().getFullYear())
  const [rows, setRows] = useState<GcRow[] | null>(null)
  const [warn, setWarn] = useState<string[]>([])
  const [msg, setMsg] = useState<string | null>(null)
  const [have, setHave] = useState<{ season_year: number; n: number }[]>([])
  const [busy, setBusy] = useState(false)

  const loadHave = useCallback(() => {
    if (!opp) return setHave([])
    createClient()
      .from('opp_season_stats')
      .select('season_year, player_name')
      .eq('opponent_id', opp)
      .then(({ data }) => {
        const m = new Map<number, Set<string>>()
        for (const r of (data as { season_year: number; player_name: string }[]) || []) (m.get(r.season_year) || m.set(r.season_year, new Set()).get(r.season_year)!).add(r.player_name)
        setHave([...m.entries()].map(([season_year, s]) => ({ season_year, n: s.size })).sort((a, b) => b.season_year - a.season_year))
      })
  }, [opp])
  useEffect(loadHave, [loadHave])

  const onFile = async (f: File | undefined) => {
    if (!f) return
    const res = parseGameChangerFull(await f.text())
    setRows(res.rows)
    setWarn(res.warnings)
    setMsg(null)
  }
  const save = async () => {
    if (!opp || !rows) return
    setBusy(true)
    const sb = createClient()
    await sb.from('opp_season_stats').delete().eq('opponent_id', opp).eq('season_year', year)
    const { error } = await sb.from('opp_season_stats').insert(rows.map((r) => ({ opponent_id: opp, season_year: year, player_name: r.player_name, stat_type: r.stat_type, stats: r.stats })))
    setBusy(false)
    setMsg(error ? error.message : `Saved ${new Set(rows.map((r) => r.player_name)).size} players for ${year}.`)
    if (!error) {
      setRows(null)
      loadHave()
    }
  }
  const players = rows ? new Set(rows.map((r) => r.player_name)).size : 0

  return (
    <section className={card}>
      <div className={h}>Opponent Season Stats</div>
      <p className="text-xs text-slate-500">GameChanger → the opponent’s team → Stats → Export. Same file format as our own season stats. Saving replaces that team’s year.</p>
      <div className="grid grid-cols-[1fr_90px] gap-2">
        <OpponentPicker value={opp} onChange={setOpp} withData={withData} />
        <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || year)} className={inputSm} />
      </div>
      {have.length > 0 && <p className="text-[11px] font-bold text-slate-500">Loaded: {have.map((x) => `${x.season_year} (${x.n} players)`).join(' · ')}</p>}
      <label className={`${btn} inline-flex items-center gap-1.5 ${opp ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-400 pointer-events-none'}`}>
        <FileUp className="w-4 h-4" /> Choose Stats CSV
        <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {warn.length > 0 && <p className="text-[11px] font-bold text-amber-700">{warn.slice(0, 4).join(' · ')}</p>}
      {rows && rows.length > 0 && (
        <button type="button" disabled={busy} onClick={save} className={`${btn} w-full py-3 bg-[#1746b8] text-white`}>
          {busy ? 'Saving…' : `Save ${players} Players · ${rows.filter((r) => r.stat_type === 'batting').length} Hitting · ${rows.filter((r) => r.stat_type === 'pitching').length} Pitching`}
        </button>
      )}
      {msg && <p className="text-xs font-bold text-slate-600">{msg}</p>}
    </section>
  )
}
