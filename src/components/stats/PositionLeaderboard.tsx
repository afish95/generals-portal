'use client'

import { PlayerName } from '@/components/player/PlayerCardHost'
import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { addDays, localDate, round1 } from '@/lib/training'
import { ordinal, percentileRank, rankOf } from '@/lib/rank'
import Trend from '@/components/Trend'
import PlayerPhoto from '@/components/PlayerPhoto'
import { Trophy } from 'lucide-react'
import { useStatTrends } from '@/components/training/useStatTrends'

type Group = 'pitchers' | 'hitters'
type Metric = { key: string; label: string; short: string; /** Medium name where there's room */ mid?: string; unit: string; lowerIsBetter?: boolean; howTo: string; catchersOnly?: boolean }
type Row = { athlete_id: string; full_name: string; position_group: string | null; metric: string; value: number; sample: number }

export const METRICS: Record<Group, Metric[]> = {
  pitchers: [
    { key: 'mound_velo', label: 'Mound Velo', short: 'Mound', unit: ' mph', howTo: 'Log Mound Velo or a bullpen with velo.' },
    { key: 'pulldown_velo', label: 'Pulldown Velo', short: 'Pulldown', unit: ' mph', howTo: 'Log Pulldown Throws.' },
    { key: 'plyo_velo', label: 'Plyo Velo (Yellow / 150g)', short: 'Plyo Velo', mid: 'Plyo Velo (150g)', unit: ' mph', howTo: 'Log Plyo Velo (Yellow / 150g).' },
    { key: 'long_toss', label: 'Long Toss Distance', short: 'Long Toss', unit: ' ft', howTo: 'Log Long Toss.' },
    { key: 'strike_pct', label: 'Strike %', short: 'Strike %', unit: '%', howTo: 'Throw a tracked bullpen (10+ pitches).' },
    { key: 'ahead_pct', label: 'Ahead %', short: 'Ahead %', unit: '%', howTo: 'Throw the Ahead in the Count (2 of 3) bullpen in Training tools.' },
    { key: 'miss_in', label: 'Avg. Miss Distance', short: 'Avg Miss', unit: '"', lowerIsBetter: true, howTo: 'Track intended zones in a bullpen (10+ pitches).' },
  ],
  hitters: [
    { key: 'bat_speed', label: 'Bat Speed', short: 'Bat Speed', unit: ' mph', howTo: 'Log Bat Speed.' },
    { key: 'exit_velo', label: 'Exit Velo', short: 'Exit Velo', unit: ' mph', howTo: 'Log Exit Velo (tee or machine).' },
    { key: 'time_to_first', label: 'Home to 1st', short: 'Home-1st', unit: 's', lowerIsBetter: true, howTo: 'Log Home to 1st.' },
    { key: 'pos_velo', label: 'Positional Velo', short: 'Pos. velo', unit: ' mph', howTo: 'Log Positional Throw Velo.' },
    { key: 'pop_time', label: 'Pop Time (Catchers)', short: 'Pop Time', unit: 's', lowerIsBetter: true, howTo: 'Catchers: log Pop Time.', catchersOnly: true },
  ],
}

const PERIODS = [
  { key: '30d', label: '30 Days', days: 30 },
  { key: '90d', label: '90 Days', days: 90 },
  { key: '12m', label: '12 Months', days: 365 },
  { key: 'all', label: 'All Time', days: 0 },
] as const
type Period = (typeof PERIODS)[number]['key']

const fmt = (m: Metric, v: number) => (m.lowerIsBetter && m.unit === 's' ? v.toFixed(2) : v.toFixed(1)) + m.unit

export default function PositionLeaderboard({ myId, myPosition, onlyIds }: { myId: string; myPosition?: string | null; /** Coaches: limit to a team or class */ onlyIds?: Set<string> | null }) {
  const [group, setGroup] = useState<Group>(myPosition && myPosition !== 'pitcher' ? 'hitters' : 'pitchers')
  const [period, setPeriod] = useState<Period>('all')
  const [metricKey, setMetricKey] = useState<string>(METRICS[group][0].key)
  const [rows, setRows] = useState<Row[] | null>(null)
  const trends = useStatTrends(myId)

  useEffect(() => {
    let cancelled = false
    const today = localDate()
    createClient()
      .rpc('position_leaderboard', { p_since: (() => { const d = PERIODS.find((x) => x.key === period)!.days; return d ? addDays(today, -(d - 1)) : '2000-01-01' })() })
      .then(({ data }) => {
        if (cancelled) return
        setRows(((data as Row[]) || []).map((r) => ({ ...r, value: Number(r.value), sample: Number(r.sample) })))
      })
    return () => {
      cancelled = true
    }
  }, [period])

  const metrics = METRICS[group]
  const metric = metrics.find((m) => m.key === metricKey) ?? metrics[0]

  const boards = useMemo(() => {
    const out = new Map<string, Row[]>()
    for (const m of METRICS[group]) {
      const list = (rows || []).filter((r) => r.metric === m.key && (!onlyIds || onlyIds.has(r.athlete_id)))
      list.sort((a, b) => (m.lowerIsBetter ? a.value - b.value : b.value - a.value) || a.full_name.localeCompare(b.full_name))
      out.set(m.key, list)
    }
    return out
  }, [rows, group, onlyIds])

  const myRanks = METRICS[group]
    .filter((m) => !m.catchersOnly || myPosition === 'catcher')
    .map((m) => {
      const list = boards.get(m.key) || []
      const mine = list.find((r) => r.athlete_id === myId)
      if (!mine) return { m, mine: null as Row | null, rank: 0, n: list.length, pctl: 0 }
      const rank = rankOf(list.map((r) => r.value), mine.value, !m.lowerIsBetter)
      return { m, mine, rank, n: list.length, pctl: percentileRank(rank, list.length) }
    })

  const board = boards.get(metric.key) || []
  const medal = ['🥇', '🥈', '🥉']

  const switchGroup = (g: Group) => {
    setGroup(g)
    setMetricKey(METRICS[g][0].key)
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3 lg:space-y-0 lg:flex lg:gap-3 lg:items-center">
      <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-slate-100 lg:w-64">
        {(['pitchers', 'hitters'] as const).map((g) => (
          <button key={g} type="button" onClick={() => switchGroup(g)} className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${group === g ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
            {g === 'pitchers' ? 'Pitchers' : 'Hitters'}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1 p-1 rounded-full bg-slate-100 lg:w-[430px]">
        {PERIODS.map((p) => (
          <button key={p.key} type="button" onClick={() => setPeriod(p.key)} className={`py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer whitespace-nowrap ${period === p.key ? 'bg-[#1746b8] text-white' : 'text-slate-600'}`}>
            {p.label}
          </button>
        ))}
      </div>
      </div>

      {rows === null ? (
        <div className="h-48 rounded-2xl bg-slate-50 animate-pulse" />
      ) : (
        <>
          {/* Your percentile ranks */}
          {myPosition != null && (
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">Your %ile Ranks</div>
            <div className="grid grid-cols-2 gap-2">
              {myRanks.map(({ m, mine, rank, n, pctl }) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMetricKey(m.key)}
                  className={`text-left rounded-2xl p-3 cursor-pointer border ${metric.key === m.key ? 'border-[#1746b8] bg-blue-50/60' : 'border-transparent bg-slate-50'}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-slate-500 truncate">{m.short}</span>
                    {mine && <PctlBadge p={pctl} />}
                  </div>
                  {mine ? (
                    <>
                      <div className="flex items-baseline gap-1.5 mt-1">
                        <span className="text-lg font-black text-slate-900">{fmt(m, mine.value)}</span>
                        {trends.get(m.key)?.isPR ? (
                          <span className="px-1.5 rounded bg-amber-400 text-[9px] font-black text-slate-900">PR</span>
                        ) : (
                          <Trend delta={trends.get(m.key)?.delta} lowerIsBetter={m.lowerIsBetter} digits={m.unit === 's' ? 2 : 1} className="text-[11px]" />
                        )}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">#{rank} of {n}</div>
                    </>
                  ) : (
                    <div className="text-[10px] font-semibold text-slate-400 mt-1 leading-snug">{m.howTo}</div>
                  )}
                </button>
              ))}
            </div>
          </div>
          )}

          {/* Metric picker + board */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            {metrics.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetricKey(m.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap cursor-pointer ${metric.key === m.key ? 'bg-amber-500 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className={board.length > 3 ? 'space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start' : 'space-y-3'}>
          {board.length > 0 && (
            <Podium
              key={`${metric.key}|${period}|${group}`}
              top={board.slice(0, 3).map((r) => ({ id: r.athlete_id, name: r.full_name, value: r.value, rank: rankOf(board.map((b) => b.value), r.value, !metric.lowerIsBetter), me: r.athlete_id === myId }))}
              fmtValue={(v) => (metric.lowerIsBetter && metric.unit === 's' ? v.toFixed(2) : v.toFixed(1))}
              unit={metric.unit.trim()}
              count={board.length}
            />
          )}
          <section className="rounded-2xl border border-slate-200 overflow-hidden lg:bg-white">
            {board.length === 0 ? (
              <p className="p-4 text-xs font-medium text-slate-500">No one on the board yet. {metric.howTo}</p>
            ) : board.length <= 3 ? null : (
              <ol className="divide-y divide-slate-100">
                {board.slice(3).map((r) => {
                  const rank = rankOf(board.map((b) => b.value), r.value, !metric.lowerIsBetter)
                  return (
                    <li key={r.athlete_id} className={`flex items-center gap-3 px-4 py-1.5 ${r.athlete_id === myId ? 'bg-blue-50' : ''}`}>
                      <span className="w-6 text-center text-xs font-black text-slate-400">{rank <= 3 ? medal[rank - 1] : rank}</span>
                      <PlayerName id={r.athlete_id} name={r.full_name} className={`flex-1 min-w-0 text-sm truncate ${r.athlete_id === myId ? 'font-black text-[#1746b8]' : 'font-bold text-slate-800'}`} />
                      <span className="text-sm font-black text-slate-900">{fmt(metric, r.value)}</span>
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
          </div>
          <p className="text-[10px] font-semibold text-slate-400 px-1">
            {metric.lowerIsBetter ? 'Lower is better. ' : ''}
            {metric.key === 'strike_pct' && 'Every tracked bullpen pitch plus logged strike sets (10+ pitches to qualify). '}
            {metric.key === 'miss_in' && 'Estimated inches between the zone you aimed at and where it went, from tracked bullpens. '}
            {metric.key === 'ahead_pct' && 'Aheads ÷ batters faced. Ahead = 2 of the first 3 pitches are strikes, from the Ahead in the Count bullpen. '}
            Percentile = how you compare with teammates (99th is the top).
          </p>
        </>
      )}
    </div>
  )
}

/** Top 3 on a podium (VeloBeam style, Generals colors): #1 in the middle with a trophy and glow, photos with gold/silver/bronze rings. */
// Metallic gold / silver / bronze for the 1 2 3 on the blocks (by podium place)
const MEDAL_TEXT = [
  'linear-gradient(180deg, #fff3b0 0%, #f5c842 35%, #d4af37 60%, #9c7a1c 100%)',
  'linear-gradient(180deg, #ffffff 0%, #e3e7ee 35%, #b8bfca 65%, #7d8594 100%)',
  'linear-gradient(180deg, #ffd7b0 0%, #e0954f 35%, #cd7f32 60%, #8a4f1a 100%)',
]
type PodiumSpot = { id: string; name: string; value: number; rank: number; me: boolean }
function Podium({ top, fmtValue, unit, count }: { top: PodiumSpot[]; fmtValue: (v: number) => string; unit: string; count: number }) {
  // order on screen: 2nd, 1st, 3rd
  const slots = [top[1], top[0], top[2]]
  const RING = ['#d4af37', '#c0c6d0', '#cd7f32'] // gold, silver, bronze (by place on the podium)
  const HEIGHT = [92, 128, 70] // block heights for 2nd, 1st, 3rd
  const PLACE = [1, 0, 2]
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#1f56d6] via-[#1746b8] to-[#113694] px-3 pt-5 pb-0 text-white">
      {/* Faded drone shot of the Grant field behind the podium (public/photos/grant-field-3.jpg) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/photos/grant-field-3.jpg" alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover object-center opacity-40 mix-blend-luminosity scale-110" />
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-[#1746b8]/20 via-[#1746b8]/55 to-[#113694]" />
      <div aria-hidden="true" className="absolute left-1/2 top-0 -translate-x-1/2 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(212,175,55,0.28),transparent_65%)]" />
      <div className="relative text-center text-[11px] font-bold text-blue-100/80">{count} player{count === 1 ? '' : 's'} on the board</div>
      <div className="relative grid grid-cols-3 items-end gap-0 mt-3">
        {slots.map((p, i) => {
          const place = PLACE[i]
          const first = place === 0
          return (
            <div key={i} className="flex flex-col items-center min-w-0">
              {p ? (
                <div className="flex flex-col items-center gen-podium-pop min-w-0 w-full px-1" style={{ animationDelay: `${first ? 250 : place === 1 ? 400 : 520}ms` }}>
                  {first && <Trophy className="w-7 h-7 text-[#d4af37] mb-1.5" strokeWidth={2.4} />}
                  <div className="rounded-full p-[3px]" style={{ background: `linear-gradient(145deg, ${RING[place]}, #ffffff55, ${RING[place]})` }}>
                    <PlayerPhoto id={p.id} name={p.name} size={first ? 76 : 60} className="rounded-full ring-2 ring-[#1746b8]" />
                  </div>
                  <PlayerName id={p.id} name={p.name} className={`mt-2 max-w-full truncate text-center text-[13px] font-extrabold ${p.me ? 'text-amber-300' : 'text-white'}`} />
                  <div className="flex items-baseline gap-1">
                    <span className={`${first ? 'text-[28px]' : 'text-[22px]'} font-black tabular-nums leading-none`}>{fmtValue(p.value)}</span>
                    {unit && <span className="text-xs font-bold text-blue-100">{unit}</span>}
                  </div>
                </div>
              ) : (
                <div className="h-24" />
              )}
              <div
                className="gen-podium-rise relative w-full mt-2.5 origin-bottom"
                style={{ height: HEIGHT[i], animationDelay: `${place * 90}ms` }}
              >
                <div className="absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-slate-300 to-slate-400 [clip-path:polygon(8%_0,92%_0,100%_100%,0_100%)]" />
                <div className={`absolute inset-x-0 top-3 bottom-0 bg-gradient-to-b from-slate-400 via-slate-500 to-[#113694] flex justify-center ${first ? 'border-x border-slate-400/30' : ''}`}>
                  <span
                    className="mt-2 text-5xl font-black bg-clip-text text-transparent drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]"
                    style={{ backgroundImage: MEDAL_TEXT[place] }}
                  >
                    {p ? p.rank : place + 1}
                  </span>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function PctlBadge({ p }: { p: number }) {
  const tone = p >= 75 ? 'bg-emerald-100 text-emerald-700' : p >= 50 ? 'bg-blue-100 text-[#1746b8]' : 'bg-amber-100 text-amber-700'
  return <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full whitespace-nowrap ${tone}`}>{ordinal(p)}</span>
}
