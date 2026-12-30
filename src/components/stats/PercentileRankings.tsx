'use client'

import { useBackClose } from '@/lib/backNav'
import LoadRetry from '@/components/LoadRetry'
import { useEffect, useMemo, useState } from 'react'
import { Layers } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { useGcData } from './useGcData'
import { useGrantPbpHitting } from '@/lib/scoutStats'
import PlayerPhoto from '@/components/PlayerPhoto'
import SeasonFilter, { getStatsContext, saveStatsContext, type Period } from './SeasonFilter'
import Segmented from './Segmented'
import { TYPE_LABEL, TYPE_ORDER } from './useGcData'
import {
  HITTER_METRICS,
  applyEarlyAhead,
  careerLines,
  qualifies,
  linesFor,
  withDerived,
  pitcherCalc,
  type SeasonType,
  PITCHER_METRICS,
  SPIDER,
  findMetric,
  formatMetric,
  ipOuts,
  metricPercentile,
  num,
  type EarlyAhead,
  type GcLine,
} from '@/lib/gcStats'

type Kind = 'hitter' | 'pitcher'

/** Baseball Savant-style percentile bars plus a spider chart, ranked against teammates. */
export default function PercentileRankings({
  myId,
  isCoach,
  forPlayer,
  season,
}: {
  myId: string
  isCoach: boolean
  /** Parents: load anonymized data for this player and lock the page to them */
  forPlayer?: string
  /** Controlled season (hides this page's own season filter) */
  season?: { type: SeasonType; period: Period }
}) {
  const { lines: all, ea, error: gcError, retry: gcRetry } = useGcData(false, forPlayer)
  const locked = !!forPlayer
  const [typePick, setTypePick] = useState<SeasonType | null>(getStatsContext().type)
  const [period, setPeriodPick] = useState<Period | null>(getStatsContext().period)
  const setSeasonType = (t: SeasonType | null) => { setTypePick(t); saveStatsContext({ type: t }) }
  const setPeriod = (v: Period | null) => { setPeriodPick(v); saveStatsContext({ period: v }) }
  const [kindPick, setKind] = useState<Kind | null>(null)
  const [who, setWho] = useState<string | null>(null)
  const [compare, setCompare] = useState<string | null>(null)
  // Compare up to 3 of this player's seasons (and All-Time) on the same bars
  const [cmpKeys, setCmpKeys] = useState<string[]>([])
  const [cmpOpen, setCmpOpen] = useState(false)
  useBackClose(() => setCmpOpen(false), cmpOpen)
  const [basis, setBasis] = useState<'season' | 'history'>('season')

  const merged = useMemo(() => (all ? withDerived(applyEarlyAhead(all, ea)) : null), [all, ea])
  // Open on the player's most recent season (newest year; Summer comes after Spring); coaches on the newest Spring Varsity season
  const recent = useMemo(() => {
    if (!merged) return null
    const ORDER: Record<string, number> = { Summer: 0, Spring: 1, JV: 2, JV2: 3 }
    const pool = isCoach ? merged.filter((l) => l.season_type === 'Spring') : merged.filter((l) => l.player_id === myId)
    const top = [...pool].sort((a, b) => b.season_year - a.season_year || ORDER[a.season_type] - ORDER[b.season_type])[0]
    return top ? { type: top.season_type as SeasonType, year: top.season_year } : null
  }, [merged, isCoach, myId])
  const seasonType: SeasonType = season?.type ?? typePick ?? recent?.type ?? 'Spring'
  const latest = useMemo(() => (merged ? Math.max(0, ...merged.filter((l) => l.season_type === seasonType).map((l) => l.season_year)) : 0), [merged, seasonType])
  const p: Period = season?.period ?? period ?? (!typePick && recent ? recent.year : latest)
  const scoped = useMemo(() => (merged ? linesFor(merged, seasonType, p) : null), [merged, seasonType, p])
  const lines = useGrantPbpHitting(scoped, seasonType, p)
  // Players open on their own pitching card if they only pitch
  const mineAll = merged?.filter((l) => l.player_id === myId) ?? []
  const defaultKind: Kind = !isCoach && mineAll.some((l) => l.stat_type === 'pitching') && !mineAll.some((l) => l.stat_type === 'batting') ? 'pitcher' : 'hitter'
  const k: Kind = kindPick ?? defaultKind
  const type = k === 'hitter' ? 'batting' : 'pitching'
  const pool = useMemo(
    () =>
      (lines || [])
        .filter((l) => l.stat_type === type)
        .sort((a, b) => (type === 'batting' ? (num(b.stats.PA) ?? 0) - (num(a.stats.PA) ?? 0) : ipOuts(num(b.stats.IP)) - ipOuts(num(a.stats.IP)))),
    [lines, type]
  )

  const myName = pool.find((l) => l.player_id === myId)?.player_name
  const player = locked ? pool.find((l) => l.player_name === myName) : pool.find((l) => l.player_name === who) ?? pool.find((l) => l.player_name === myName) ?? pool[0]
  const other = pool.find((l) => l.player_name === compare && l.player_name !== player?.player_name)

  // ----- season compare -----
  const sameAs = (l: GcLine) => !!player && l.stat_type === type && (player.player_id && l.player_id ? l.player_id === player.player_id : l.player_name.toLowerCase() === player.player_name.toLowerCase())
  const meName = player?.player_name
  const meId = player?.player_id
  useEffect(() => setCmpKeys([]), [meName, meId, type])
  const seasonsOf = useMemo(() => {
    if (!merged || !player) return []
    const mine = merged.filter(sameAs)
    return TYPE_ORDER.filter((t) => mine.some((l) => l.season_type === t)).map((t) => ({
      team: t,
      seasons: mine.filter((l) => l.season_type === t).sort((a, b) => b.season_year - a.season_year).map((l) => ({ key: `${t}|${l.season_year}`, year: l.season_year, ok: qualifies(type, l.stats), line: l })),
      career: (() => {
        const c = careerLines(merged.filter((l) => l.season_type === t)).find(sameAs)
        return c ? { key: `${t}|all`, ok: qualifies(type, c.stats), line: c } : null
      })(),
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merged, meName, meId, type])
  const entries = useMemo(() => {
    if (!merged || !player) return []
    const COLORS = ['#1746b8', '#f59e0b', '#10b981']
    const sorted = [...cmpKeys].sort((a, b) => {
      const ya = a.split('|')[1], yb = b.split('|')[1]
      return (ya === 'all' ? 9999 : +ya) - (yb === 'all' ? 9999 : +yb) || TYPE_ORDER.indexOf(a.split('|')[0] as SeasonType) - TYPE_ORDER.indexOf(b.split('|')[0] as SeasonType)
    })
    return sorted
      .map((key, i) => {
        const [team, y] = key.split('|') as [SeasonType, string]
        const short = TEAM_SHORT[team]
        if (y === 'all') {
          const careers = careerLines(merged.filter((l) => l.season_type === team))
          const line = careers.find(sameAs)
          return line ? { key, label: `All-Time ${short}`, line, pool: careers, color: COLORS[i] } : null
        }
        const yr = Number(y)
        const line = merged.find((l) => l.season_type === team && l.season_year === yr && sameAs(l))
        // vs That Season: teammates that year · vs Program History: every season of that team since 2009
        const pool = basis === 'season' ? merged.filter((l) => l.season_type === team && l.season_year === yr) : merged.filter((l) => l.season_type === team)
        return line ? { key, label: `’${String(yr).slice(2)} ${short}`, line, pool, color: COLORS[i] } : null
      })
      .filter((e): e is NonNullable<typeof e> => !!e)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merged, cmpKeys, basis, meName, meId, type])
  const comparing = entries.length > 0
  const toggleKey = (key: string) => setCmpKeys((cur) => (cur.includes(key) ? cur.filter((k2) => k2 !== key) : cur.length >= 3 ? cur : [...cur, key]))
  const compareButton = player ? (
    <button
      type="button"
      onClick={() => {
        // start with the season on screen so the picker isn't empty
        if (!cmpKeys.length && !Array.isArray(p)) setCmpKeys([`${seasonType}|${p}`])
        setCmpOpen(true)
      }}
      className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${comparing ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-[#1746b8]'}`}
    >
      <Layers className="w-3.5 h-3.5" /> {comparing ? `${entries.length} Season${entries.length > 1 ? 's' : ''}` : 'Compare Seasons'}
    </button>
  ) : null

  if (gcError) return <LoadRetry what="game stats" onRetry={gcRetry} />
  if (!merged || !lines) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  if (!merged.length) return <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs text-sm text-slate-600">No game stats yet.</section>

  const eaFor = (): EarlyAhead | undefined => undefined
  const groups = k === 'hitter' ? HITTER_METRICS : PITCHER_METRICS
  const kind = k

  return (
    <div className="space-y-4">
      {!season && <SeasonFilter
        lines={merged}
        type={seasonType}
        period={p}
        onType={(t) => {
          setSeasonType(t)
          setPeriod(null)
        }}
        onPeriod={setPeriod}
        extra={compareButton}
      />}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Percentiles side" options={[{ v: 'hitter' as const, label: 'Hitting' }, { v: 'pitcher' as const, label: 'Pitching' }]} value={kind} onPick={setKind} />
        {!locked && <select value={player?.player_name ?? ''} onChange={(e) => setWho(e.target.value)} className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-extrabold text-slate-900">
          {[...pool].sort((x, y) => x.player_name.localeCompare(y.player_name)).map((l) => (
            <option key={l.id} value={l.player_name}>{l.player_name}{l.player_id === myId ? ' (you)' : ''}</option>
          ))}
        </select>}
        {season && compareButton}
      </div>

      {cmpOpen && player && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/40 gen-dim-in" onClick={() => setCmpOpen(false)}>
          <div className="gen-wipe-up w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <div className="text-base font-black text-slate-900">Compare Seasons</div>
                <div className="text-xs font-semibold text-slate-500">{player.player_name} · pick up to 3</div>
              </div>
              <CloseX onClick={() => setCmpOpen(false)} />
            </div>
            {seasonsOf.map((g) => (
              <div key={g.team}>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">{TYPE_LABEL[g.team]}</div>
                <div className="flex flex-wrap gap-1.5">
                  {[...g.seasons.map((x) => ({ key: x.key, label: String(x.year), ok: x.ok })), ...(g.career ? [{ key: g.career.key, label: 'All-Time', ok: g.career.ok }] : [])].map((c) => {
                    const on = cmpKeys.includes(c.key)
                    const full = !on && cmpKeys.length >= 3
                    return (
                      <button
                        key={c.key}
                        type="button"
                        disabled={!c.ok || full}
                        onClick={() => toggleKey(c.key)}
                        aria-pressed={on}
                        className={`px-3 h-9 rounded-xl text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed ${on ? 'bg-[#1746b8] text-white' : !c.ok ? 'bg-slate-50 text-slate-300 line-through' : full ? 'bg-slate-50 text-slate-300' : 'bg-slate-100 text-slate-700'}`}
                        title={!c.ok ? 'Not qualified (not enough PA / IP)' : undefined}
                      >
                        {c.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">Rank Each Season Against</div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                {([['season', 'That Season'], ['history', 'Program History']] as const).map(([v, l]) => (
                  <button key={v} type="button" onClick={() => setBasis(v)} className={`h-9 rounded-lg text-xs font-extrabold cursor-pointer ${basis === v ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>{l}</button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] font-semibold text-slate-500">
                {basis === 'season' ? 'Each season vs his teammates that year.' : 'Each season vs every season on that team since 2009, so seasons sit on one scale.'} All-Time is always vs career totals.
              </p>
            </div>
            {cmpKeys.length > 0 && (
              <button type="button" onClick={() => (setCmpKeys([]), setCmpOpen(false))} className="text-xs font-extrabold text-red-600 cursor-pointer">Stop Comparing</button>
            )}
          </div>
        </div>
      )}

      {!player ? (
        <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs text-sm text-slate-600">{locked ? `No ${kind === 'hitter' ? 'hitting' : 'pitching'} stats for this season.` : `No ${kind}s in this season.`}</section>
      ) : (
        <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-6 lg:items-start">
          <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              {player.player_id ? (
                <PlayerPhoto id={player.player_id} name={player.player_name} size={56} className="rounded-2xl shrink-0" />
              ) : typeof player.stats.photo === 'string' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={player.stats.photo} alt="" className="w-14 h-14 rounded-2xl object-cover bg-slate-100 shrink-0" />
              ) : (
                <PlayerPhoto id={null} name={player.player_name} size={56} className="rounded-2xl shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Percentile Rankings</div>
                <div className="text-lg font-black text-slate-900">{player.player_name}</div>
              </div>
              {comparing ? (
                <div className="text-[10px] font-bold text-slate-400 text-right">{entries.length} season{entries.length > 1 ? 's' : ''}<br />{basis === 'season' ? 'vs That Season' : 'vs Program History'}</div>
              ) : <div className="text-[10px] font-bold text-slate-400 text-right">
                {kind === 'hitter' ? `${player.stats.PA ?? 0} PA` : `${player.stats.IP ?? 0} IP · ${player.stats.BF ?? 0} BF`}
                <br />
                {Array.isArray(p) ? `${Math.min(...p)}–${Math.max(...p)} · ${String(player.stats.seasons)} seasons` : `${p} ${seasonType}`}
              </div>}
            </div>
            {comparing && (
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {entries.map((e) => (
                  <span key={e.key} className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700">
                    <span className="w-3 h-3 rounded-full" style={{ background: e.color }} />
                    {e.label}
                    <span className="font-bold text-slate-400">{kind === 'hitter' ? `${e.line.stats.PA ?? 0} PA` : `${e.line.stats.IP ?? 0} IP`}</span>
                  </span>
                ))}
              </div>
            )}
            <Legend />
            {groups.map((g) => (
              <div key={g.group}>
                <div className="text-xs font-extrabold text-slate-900 border-b-2 border-[#1746b8] pb-1 mb-2">{g.group}</div>
                <div className="space-y-1.5">
                  {g.metrics.map((m) => {
                    const r = metricPercentile(m, lines, player, eaFor)
                    // No Early/Ahead for this player or season: skip the empty E+A% row (WHIP is already in Run Prevention)
                    if (m.key === 'E+A%' && r.value == null && !comparing) return null
                    if (comparing) {
                      const items = entries.map((e) => ({ ...metricPercentile(m, e.pool, e.line, eaFor), color: e.color, label: e.label }))
                      if (items.every((x) => x.value == null)) return null
                      return <MultiBar key={m.key} label={m.label} items={items.map((x) => ({ pctl: x.pctl, value: formatMetric(m, x.value), color: x.color, label: x.label }))} />
                    }
                    return <Bar key={m.key} label={m.label} pctl={r.pctl} value={formatMetric(m, r.value)} />
                  })}
                </div>
              </div>
            ))}
            {kind === 'pitcher' && pitcherCalc.ea(player.stats, eaFor()) == null && (
              <p className="text-[11px] font-semibold text-amber-700">No Early / Ahead counts here, so WHIP stands in for E+A% on the chart. Pitcher Score needs them too. {isCoach ? 'Add them in Coach Office → Game stats.' : 'Your coach adds these.'}</p>
            )}
            <p className="text-[10px] font-semibold text-slate-400">
              {comparing
                ? basis === 'season'
                  ? 'Each season ranked against teammates that season (20+ PA or 5+ IP); All-Time against career totals. ▲▼ = change from the first season to the last.'
                  : 'Each season ranked against every season on that team in program history; All-Time against career totals. ▲▼ = change from the first season to the last.'
                : Array.isArray(p) ? 'Ranked on combined totals for the selected seasons (50+ PA or 15+ IP combined).' : 'Ranked against teammates that season (20+ PA or 5+ IP).'}{' '}
              50 is the middle; 99 is the best.
            </p>
          </section>

          <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{kind === 'hitter' ? 'Hitter' : 'Pitcher'} profile</div>
              {!locked && !comparing && <select value={compare ?? ''} onChange={(e) => setCompare(e.target.value || null)} className="px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold max-w-[55%]">
                <option value="">Compare With…</option>
                {[...pool].sort((x, y) => x.player_name.localeCompare(y.player_name)).filter((l) => l.id !== player.id).map((l) => <option key={l.id} value={l.player_name}>{l.player_name}</option>)}
              </select>}
            </div>
            <Spider
              kind={kind}
              eaFor={eaFor}
              series={
                comparing
                  ? entries.map((e) => ({ line: e.line, pool: e.pool, color: e.color, label: e.label }))
                  : [{ line: player, pool: lines, color: '#1746b8', label: player.player_name }, ...(other ? [{ line: other, pool: lines, color: '#f59e0b', label: other.player_name }] : [])]
              }
            />
            {kind === 'pitcher' && (
              <p className="text-[10px] font-semibold text-slate-400">
                Pitcher Score = (FPS% + TS% + E+A% + K-BB%) ÷ 2. E% = Early ÷ batters faced, A% = Ahead ÷ batters faced.
                {pitcherCalc.ea(player.stats, eaFor()) == null ? ' No Early / Ahead here, so WHIP (lower is better) replaces E+A%.' : ''}
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

/** Savant-style colour: blue (poor) → grey (average) → red (great) */
function heat(p: number) {
  const lerp = (a: number[], b: number[], t: number) => a.map((x, i) => Math.round(x + (b[i] - x) * t))
  const blue = [50, 90, 175]
  const grey = [178, 186, 196]
  const red = [214, 39, 40]
  const c = p <= 50 ? lerp(blue, grey, p / 50) : lerp(grey, red, (p - 50) / 50)
  return `rgb(${c.join(',')})`
}

function Legend() {
  return (
    <div className="grid grid-cols-3 text-[10px] font-extrabold">
      <span className="text-[#325aaf]">▼ POOR</span>
      <span className="text-center text-slate-400">AVERAGE</span>
      <span className="text-right text-[#d62728]">GREAT ▼</span>
    </div>
  )
}

function Bar({ label, pctl, value }: { label: string; pctl: number | null; value: string }) {
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)_52px] sm:grid-cols-[140px_minmax(0,1fr)_60px] items-center gap-2">
      <span className="text-[11px] font-bold text-slate-600 text-right truncate">{label}</span>
      <div className="relative h-5">
        <div className="absolute inset-y-1.5 inset-x-0 rounded-full bg-slate-100" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300" />
        {pctl != null && (
          <>
            <div className="absolute inset-y-0.5 left-0 rounded-l-md transition-[width] duration-700" style={{ width: `${pctl}%`, background: heat(pctl) }} />
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full border-2 border-white text-[10px] font-black text-white flex items-center justify-center shadow"
              style={{ left: `${Math.max(pctl, 6)}%`, background: heat(pctl) }}
            >
              {pctl}
            </span>
          </>
        )}
      </div>
      <span className="text-xs font-bold text-slate-900 tabular-nums">{value}</span>
    </div>
  )
}

/** One stat, several seasons: a colored dot per season on the same bar, values stacked, ▲▼ first → last season */
function MultiBar({ label, items }: { label: string; items: { pctl: number | null; value: string; color: string; label: string }[] }) {
  const seasonsOnly = items.filter((x) => !x.label.startsWith('All-Time') && x.pctl != null)
  const delta = seasonsOnly.length >= 2 ? seasonsOnly[seasonsOnly.length - 1].pctl! - seasonsOnly[0].pctl! : null
  const last = [...items].reverse().find((x) => x.pctl != null)
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)_52px] sm:grid-cols-[140px_minmax(0,1fr)_60px] items-center gap-2">
      <span className="text-[11px] font-bold text-slate-600 text-right truncate">
        {label}
        {delta != null && delta !== 0 && <span className={`ml-1 text-[10px] font-black ${delta > 0 ? 'text-emerald-600' : 'text-red-600'}`}>{delta > 0 ? '▲' : '▼'}{Math.abs(delta)}</span>}
      </span>
      <div className="relative h-6">
        <div className="absolute inset-y-2 inset-x-0 rounded-full bg-slate-100" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300" />
        {last && <div className="absolute inset-y-[7px] left-0 rounded-l-md opacity-35 transition-[width] duration-700" style={{ width: `${last.pctl}%`, background: heat(last.pctl!) }} />}
        {items.map((x, i) =>
          x.pctl == null ? null : (
            <span
              key={i}
              title={`${x.label}: ${x.value} · ${x.pctl}`}
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full border-2 border-white text-[10px] font-black text-white flex items-center justify-center shadow transition-[left] duration-700"
              style={{ left: `${Math.max(x.pctl, 6)}%`, background: x.color, zIndex: 10 + i }}
            >
              {x.pctl}
            </span>
          ),
        )}
      </div>
      <span className="flex flex-col text-[10px] leading-tight font-bold tabular-nums">
        {items.map((x, i) => (
          <span key={i} style={{ color: x.color }}>{x.value}</span>
        ))}
      </span>
    </div>
  )
}

type Series = { line: GcLine; pool: GcLine[]; color: string; label: string }
function Spider({ kind, series: list, eaFor }: { kind: Kind; series: Series[]; eaFor: (n: string) => EarlyAhead | undefined }) {
  const a = list[0].line
  // No Early/Ahead for this player or season: WHIP takes E+A%'s spot
  const noEA = kind === 'pitcher' && pitcherCalc.ea(a.stats, eaFor(a.player_name)) == null
  const keys = SPIDER[kind].map((k) => (noEA && k === 'E+A%' ? 'WHIP' : k))
  const metrics = keys.map((k) => findMetric(kind, k))
  const size = 300
  const c = size / 2
  const R = 100
  const pt = (i: number, r: number) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / keys.length
    return [c + Math.cos(ang) * r, c + Math.sin(ang) * r]
  }
  const series = list.map((x) => metrics.map((m) => metricPercentile(m, x.pool, x.line, eaFor)))
  const poly = (vals: { pctl: number | null }[]) => vals.map((v, i) => pt(i, ((v.pctl ?? 0) / 100) * R).join(',')).join(' ')
  const colors = list.map((x) => x.color)

  return (
    <div>
      <svg viewBox={`-45 0 ${size + 90} ${size}`} className="w-full max-w-[400px] mx-auto overflow-visible" role="img" aria-label={`${kind} spider chart`}>
        {[25, 50, 75, 100].map((r) => (
          <polygon key={r} points={keys.map((_, i) => pt(i, (r / 100) * R).join(',')).join(' ')} fill="none" stroke={r === 50 ? '#94a3b8' : '#e2e8f0'} strokeDasharray={r === 50 ? '4 3' : undefined} />
        ))}
        {keys.map((_, i) => {
          const [x, y] = pt(i, R)
          return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#e2e8f0" />
        })}
        {series.map((s, si) => (
          <g key={si}>
            <polygon points={poly(s)} fill={colors[si]} fillOpacity={0.18} stroke={colors[si]} strokeWidth={2} />
            {s.map((v, i) => {
              const [x, y] = pt(i, ((v.pctl ?? 0) / 100) * R)
              return <circle key={i} cx={x} cy={y} r={4} fill={colors[si]} stroke="#fff" strokeWidth={1.5} />
            })}
          </g>
        ))}
        {metrics.map((m, i) => {
          const [x, y] = pt(i, R + 26)
          const v = series[0][i]
          return (
            <g key={m.key}>
              <text x={x} y={y - 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#0f172a">{m.key === 'Score' ? 'Pitcher Score' : m.key}</text>
              <text x={x} y={y + 9} textAnchor="middle" fontSize="10" fill="#64748b">
                {formatMetric(m, v.value)}{v.pctl != null ? ` · ${v.pctl}` : ''}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="flex justify-center gap-4 text-[11px] font-bold mt-1">
        {list.map((x) => (
          <span key={x.label} className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: x.color }} />{x.label}</span>
        ))}
        <span className="flex items-center gap-1.5 text-slate-400"><span className="w-3 border-t-2 border-dashed border-slate-400" />Team Middle</span>
      </div>
      <p className="text-[10px] font-semibold text-slate-400 text-center mt-1">Further out = higher team percentile. {kind === 'hitter' ? 'K% is flipped, so fewer strikeouts reaches further out.' : ''}</p>
    </div>
  )
}

const TEAM_SHORT: Record<SeasonType, string> = { Spring: 'Varsity', JV: 'JV', JV2: 'JV2', Summer: 'Summer' }
