'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, SlidersHorizontal } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { applyEarlyAhead, type GcLine, type SeasonType } from '@/lib/gcStats'
import { useGcData, TYPE_LABEL, type EarlyAheadRow } from '@/components/stats/useGcData'
import { AXES, BANDS_KEY, IMPROVE, fmtX, fmtY, level, parseBands, point, zoneFor, type Bands, type ImproveKey, type ProfileKind } from '@/lib/profile'
import ActionSheet from '@/components/library/ActionSheet'

// Red (bottom-left) → green (top-right); the player's own zone is a stronger shade with an outline
const TONE = {
  red: { cell: '#fdecec', on: '#fbc8c8', pill: 'bg-red-100 text-red-800' },
  orange: { cell: '#fff1e6', on: '#fed7b5', pill: 'bg-orange-100 text-orange-800' },
  yellow: { cell: '#fefbe8', on: '#fdf0a6', pill: 'bg-yellow-100 text-yellow-800' },
  lime: { cell: '#f1f9e8', on: '#d4efb5', pill: 'bg-lime-100 text-lime-800' },
  green: { cell: '#e8f7ee', on: '#b6e8c9', pill: 'bg-emerald-100 text-emerald-800' },
} as const
type Dot = { id: string; name: string; playerId: string | null; x: number; y: number }

let bandsCache: Bands | null = null

/**
 * Hitter / Pitcher Profile: one chart answering "where do I rank and what do I need to improve?"
 * Player mode (athleteId): your dot is labeled, teammates are unnamed until tapped.
 * Coach team mode (no athleteId): every dot named; tap one to open that player.
 */
export default function ProfileCard({
  athleteId,
  position,
  coach = false,
  onAdd,
  onPickPlayer,
  data,
  period,
}: {
  athleteId?: string | null
  position?: string | null
  coach?: boolean
  /** Plan editor: add an Improve item as a focus */
  onAdd?: (item: ImproveKey, zoneLabel: string, kind: ProfileKind) => void
  onPickPlayer?: (playerId: string) => void
  /** Optional preloaded stats (plan editor already has them) */
  data?: { lines: GcLine[]; ea: EarlyAheadRow[] }
  /** Game Stats page: follow its team + season filter ('all' = every season of that team, shown as a path) */
  period?: { type: SeasonType; year: number | 'all' } | null
}) {
  const own = useGcData(!!data)
  const lines0 = data?.lines ?? own.lines
  const ea = data?.ea ?? own.ea
  const merged = useMemo(() => (lines0 ? applyEarlyAhead(lines0, ea) : null), [lines0, ea])
  const [bands, setBands] = useState<Bands>(bandsCache || parseBands(null))
  const [editBands, setEditBands] = useState(false)
  // Quadrant charts: cutoffs everyone sees (app_text) + a coach's own metric swaps (this browser)
  const [quadGlobal, setQuadGlobal] = useState<Record<string, QOverride>>(quadGlobalCache || {})
  const [quadMine, setQuadMine] = useState<Record<string, QOverride>>(() => {
    if (typeof window === 'undefined' || !coach) return {}
    try {
      return JSON.parse(localStorage.getItem(QUADS_MINE) || '{}')
    } catch {
      return {}
    }
  })
  const [editQuad, setEditQuad] = useState<string | null>(null)
  // Profile chart axis titles (coach-edited, everyone sees them)
  const [titles, setTitles] = useState<AxisTitles>(titlesCache || {})
  useEffect(() => {
    if (titlesCache) return
    createClient()
      .from('app_text')
      .select('value')
      .eq('key', TITLES_KEY)
      .maybeSingle()
      .then(({ data: r }) => {
        try {
          titlesCache = JSON.parse((r as { value: string } | null)?.value || '{}')
        } catch {
          titlesCache = {}
        }
        setTitles(titlesCache!)
      })
  }, [])
  useEffect(() => {
    if (quadGlobalCache) return
    createClient()
      .from('app_text')
      .select('value')
      .eq('key', QUADS_KEY)
      .maybeSingle()
      .then(({ data: r }) => {
        try {
          quadGlobalCache = JSON.parse((r as { value: string } | null)?.value || '{}')
        } catch {
          quadGlobalCache = {}
        }
        setQuadGlobal(quadGlobalCache!)
      })
  }, [])
  useEffect(() => {
    if (bandsCache) return
    createClient()
      .from('app_text')
      .select('value')
      .eq('key', BANDS_KEY)
      .maybeSingle()
      .then(({ data: r }) => {
        bandsCache = parseBands((r as { value: string } | null)?.value)
        setBands(bandsCache)
      })
  }, [])

  // A season counts if it has a profile dot or qualifies for one of the quadrant charts (pitchers without E+A% still get those)
  const usable = (k: ProfileKind, st: Record<string, unknown>) => !!point(k, st as GcLine['stats']) || QUAD_CHARTS[k].some((q) => q.qualifies(st))
  const has = (k: ProfileKind) => !!merged?.some((l) => l.player_id === athleteId && l.stat_type === (k === 'hitter' ? 'batting' : 'pitching') && usable(k, l.stats))
  const defaultKind: ProfileKind = athleteId ? (position === 'pitcher' || (!has('hitter') && has('pitcher')) ? 'pitcher' : 'hitter') : 'hitter'
  const [kindPick, setKind] = useState<ProfileKind | null>(null)
  const kind = kindPick ?? defaultKind
  const type = kind === 'hitter' ? 'batting' : 'pitching'
  const showToggle = !athleteId || position === 'two_way' || (has('hitter') && has('pitcher'))

  // Seasons: the player's own seasons with a dot (newest first), or every season with 3+ dots for the team view
  const seasons = useMemo(() => {
    if (!merged) return []
    const RANK: Record<string, number> = { Spring: 0, Summer: 1, JV: 2, JV2: 3 }
    const keyOf = (l: GcLine) => `${l.season_year}|${l.season_type}`
    const counts = new Map<string, number>()
    merged.filter((l) => l.stat_type === type && usable(kind, l.stats)).forEach((l) => counts.set(keyOf(l), (counts.get(keyOf(l)) || 0) + 1))
    const mine = athleteId ? new Set(merged.filter((l) => l.player_id === athleteId && l.stat_type === type && usable(kind, l.stats)).map(keyOf)) : null
    return [...counts.entries()]
      .filter(([k, n]) => (mine ? mine.has(k) : n >= 3))
      .map(([k]) => ({ key: k, year: Number(k.split('|')[0]), type: k.split('|')[1] as SeasonType }))
      .sort((a, b) => b.year - a.year || RANK[a.type] - RANK[b.type])
  }, [merged, type, kind, athleteId])
  const [seasonPick, setSeason] = useState<string | null>(null)
  const ofType = period ? seasons.filter((s) => s.type === period.type) : seasons
  const season = period
    ? period.year === 'all'
      ? ofType[0]
      : { key: `${period.year}|${period.type}`, year: period.year, type: period.type }
    : seasons.find((s) => s.key === seasonPick) ?? seasons[0]
  // All seasons of one team: the player's dots season by season, oldest → newest
  const career = !!(period && period.year === 'all' && athleteId)
  const pathLines = useMemo(
    () =>
      career && merged
        ? merged.filter((l) => l.player_id === athleteId && l.stat_type === type && l.season_type === period!.type).sort((a, b) => a.season_year - b.season_year)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [career, merged, athleteId, type, period?.type]
  )
  const [picked, setPicked] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)

  const eaFor = (l: GcLine) => ea.find((e) => e.player_name === l.player_name && e.season_year === l.season_year && e.season_type === l.season_type)
  const dots: Dot[] = useMemo(() => {
    if (!merged || !season) return []
    return merged
      .filter((l) => l.stat_type === type && l.season_year === season.year && l.season_type === season.type)
      .map((l) => ({ l, p: point(kind, l.stats, eaFor(l)) }))
      .filter((d) => d.p)
      .map(({ l, p }) => ({ id: String(l.id), name: l.player_name, playerId: l.player_id, x: p!.x, y: p!.y }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merged, season, type, kind, ea])
  const me = athleteId ? dots.find((d) => d.playerId === athleteId) : undefined
  // Last season (same team) for the progress arrow
  const prev = useMemo(() => {
    if (!merged || !season || !athleteId || career) return null
    const l = merged.find((x) => x.player_id === athleteId && x.stat_type === type && x.season_type === season.type && x.season_year === season.year - 1)
    const p = l ? point(kind, l.stats, eaFor(l)) : null
    return p
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merged, season, athleteId, type, kind, ea, career])
  const path = career
    ? pathLines
        .map((l) => ({ year: l.season_year, p: point(kind, l.stats, eaFor(l)) }))
        .filter((x): x is { year: number; p: { x: number; y: number } } => !!x.p)
    : []

  if (!merged) return <div className="h-72 rounded-3xl bg-white/60 animate-pulse" />

  const b = bands[kind]
  const ax = AXES[kind]
  // Axes hug the dots (and the zone cutoffs) so there's little empty space
  const allPts = [...dots, ...path.map((q) => q.p)]
  const [xMin, xMax] = fitDomain(allPts.map((d) => d.x), b.xLo, b.xHi, 100)
  const [yMin, yMax] = fitDomain(allPts.map((d) => d.y), b.yLo, b.yHi)
  const W = 340, H = 250, L = 34, R = 8, T = 8, B = 28
  const sx = (v: number) => L + ((Math.max(xMin, Math.min(xMax, v)) - xMin) / (xMax - xMin)) * (W - L - R)
  const sy = (v: number) => T + (1 - (Math.min(yMax, Math.max(yMin, v)) - yMin) / (yMax - yMin)) * (H - T - B)
  const xCuts = [xMin, b.xLo, b.xHi, xMax]
  const yCuts = [yMin, b.yLo, b.yHi, yMax]
  const LV = ['low', 'avg', 'high'] as const
  const myZone = me ? zoneFor(kind, level(me.x, b.xLo, b.xHi), level(me.y, b.yLo, b.yHi)) : null
  const prevZone = prev ? zoneFor(kind, level(prev.x, b.xLo, b.xHi), level(prev.y, b.yLo, b.yHi)) : null
  const sel = dots.find((d) => d.id === (hover ?? picked) && d !== me)
  const selZone = sel ? zoneFor(kind, level(sel.x, b.xLo, b.xHi), level(sel.y, b.yLo, b.yHi)) : null
  const showNames = coach && !athleteId
  const trend = (now: number, before: number | undefined) =>
    before == null ? null : now > before ? <span className="text-emerald-600">▲</span> : now < before ? <span className="text-red-500">▼</span> : null

  return (
    <section className="@container bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <h2 className="text-sm font-extrabold text-slate-900 mr-auto">{kind === 'hitter' ? 'Hitter Profile' : 'Pitcher Profile'}</h2>
        {showToggle && (
          <div className="flex p-0.5 rounded-lg bg-slate-100">
            {(['hitter', 'pitcher'] as const).map((k) => (
              <button key={k} type="button" onClick={() => (setKind(k), setSeason(null), setPicked(null))} className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold cursor-pointer ${kind === k ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
                {k === 'hitter' ? 'Hitting' : 'Pitching'}
              </button>
            ))}
          </div>
        )}
        {!period && seasons.length > 0 && (
          <select value={season?.key} onChange={(e) => (setSeason(e.target.value), setPicked(null))} aria-label="Season" className="text-[11px] font-extrabold text-slate-600 bg-slate-100 rounded-lg px-2 py-1 pr-6 outline-none cursor-pointer">
            {seasons.map((s) => (
              <option key={s.key} value={s.key}>{TYPE_LABEL[s.type]} {s.year}</option>
            ))}
          </select>
        )}
        {coach && (
          <button type="button" onClick={() => setEditBands(true)} aria-label="Edit Chart" title="Edit zones and axis titles" className="gen-hit w-7 h-7 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Wide screens: profile chart and the quadrant charts sit 3 across (container query, so narrow sheets stay stacked) */}
      <div className="space-y-3 @4xl:space-y-0 @4xl:grid @4xl:grid-cols-3 @4xl:gap-5 @4xl:items-start">
        <div className="space-y-3 min-w-0">
      {!season ? (
        <p className="text-xs text-slate-500 py-6 text-center">
          {athleteId ? `Your dot shows up once you have ${ax.min}+ ${ax.minLabel} in a season${kind === 'pitcher' ? ' with Early/Ahead counts' : ''}.` : 'No seasons with enough data yet.'}
        </p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none" role="img" aria-label={`${ax.x} vs ${ax.y}`}>
          {/* Zones */}
          {LV.map((xl, i) =>
            LV.map((yl, j) => {
              const z = zoneFor(kind, xl, yl)
              const on = myZone && myZone.label === z.label
              const x0 = sx(xCuts[i]), x1 = sx(xCuts[i + 1]), y0 = sy(yCuts[j + 1]), y1 = sy(yCuts[j])
              if (x1 <= x0 || y1 <= y0) return null
              return <rect key={`${xl}${yl}`} x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={on ? TONE[z.tone].on : TONE[z.tone].cell} stroke={on ? '#1746b8' : 'none'} strokeWidth={on ? 1.5 : 0} />
            })
          )}
          {/* Cutoff lines */}
          {[b.xLo, b.xHi].map((v) => v > xMin && <line key={`x${v}`} x1={sx(v)} x2={sx(v)} y1={T} y2={H - B} stroke="#94a3b8" strokeDasharray="4 3" strokeWidth={1} />)}
          {[b.yLo, b.yHi].map((v) => v < yMax && v > yMin && <line key={`y${v}`} x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} stroke="#94a3b8" strokeDasharray="4 3" strokeWidth={1} />)}
          {/* Axes */}
          <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="#cbd5e1" />
          <line x1={L} x2={L} y1={T} y2={H - B} stroke="#cbd5e1" />
          {[b.xLo, b.xHi].map((v) => (
            <text key={`tx${v}`} x={sx(v)} y={H - B + 11} textAnchor={v === xMax ? "end" : "middle"} fontSize="8" fill="#64748b">{fmtX(kind, v)}</text>
          ))}
          {[b.yLo, b.yHi].map((v) => (
            <text key={`ty${v}`} x={L - 3} y={sy(v) + 3} textAnchor="end" fontSize="8" fill="#64748b">{fmtY(kind, v)}</text>
          ))}
          <text x={(L + W - R) / 2} y={H - 3} textAnchor="middle" fontSize="9" fontWeight="800" fill="#334155">{titles[kind]?.x || `${ax.x} (${ax.xKey})`} →</text>
          <text x={9} y={(T + H - B) / 2} textAnchor="middle" fontSize="9" fontWeight="800" fill="#334155" transform={`rotate(-90 9 ${(T + H - B) / 2})`}>{titles[kind]?.y || `${ax.y} (${ax.yKey})`} →</text>
          {/* Last season → this season */}
          {me && prev && (
            <>
              <line x1={sx(prev.x)} y1={sy(prev.y)} x2={sx(me.x)} y2={sy(me.y)} stroke="#1746b8" strokeWidth={1.5} strokeDasharray="3 2" opacity={0.6} />
              <circle cx={sx(prev.x)} cy={sy(prev.y)} r={4} fill="white" stroke="#1746b8" strokeWidth={1.5} opacity={0.7} />
            </>
          )}
          {/* Every season of this team: oldest → newest */}
          {path.length > 1 && (
            <g>
              <polyline points={path.map((q) => `${sx(q.p.x)},${sy(q.p.y)}`).join(' ')} fill="none" stroke="#1746b8" strokeWidth={1.5} strokeDasharray="3 2" opacity={0.65} />
              {path.slice(0, -1).map((q) => (
                <g key={q.year}>
                  <circle cx={sx(q.p.x)} cy={sy(q.p.y)} r={4} fill="white" stroke="#1746b8" strokeWidth={1.5} />
                  <text x={sx(q.p.x)} y={sy(q.p.y) + 12} textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#1746b8" stroke="white" strokeWidth={2.5} paintOrder="stroke">’{String(q.year).slice(2)}</text>
                </g>
              ))}
            </g>
          )}
          {/* Teammates */}
          {/* Every dot shows its name small; tap or hover makes it bold and highlighted (active one drawn last, on top) */}
          {[...dots.filter((d) => d !== me && d.id !== picked && d.id !== hover), ...dots.filter((d) => d !== me && (d.id === picked || d.id === hover))].map((d) => {
            const on = picked === d.id || hover === d.id
            return (
              <g
                key={d.id}
                onClick={() => (onPickPlayer && showNames && d.playerId ? onPickPlayer(d.playerId) : setPicked(picked === d.id ? null : d.id))}
                onMouseEnter={() => setHover(d.id)}
                onMouseLeave={() => setHover(null)}
                className="cursor-pointer"
              >
                <circle cx={sx(d.x)} cy={sy(d.y)} r={12} fill="transparent" />
                <circle cx={sx(d.x)} cy={sy(d.y)} r={on ? 6 : 4} fill={on ? '#0f172a' : '#94a3b8'} stroke="white" strokeWidth={1.5} opacity={on ? 1 : 0.85} />
                <text x={sx(d.x)} y={sy(d.y) - (on ? 9 : 6.5)} textAnchor="middle" fontSize={on ? 9 : 6} fontWeight={on ? 900 : 600} fill={on ? '#0f172a' : '#64748b'} stroke="white" strokeWidth={on ? 3 : 2} paintOrder="stroke">
                  {d.name}
                </text>
              </g>
            )
          })}
          {me && (
            <g>
              <circle cx={sx(me.x)} cy={sy(me.y)} r={7} fill="#1746b8" stroke="white" strokeWidth={2} />
              <text x={sx(me.x)} y={sy(me.y) - 10} textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#1746b8" stroke="white" strokeWidth={3} paintOrder="stroke">
                {me.name}
              </text>
            </g>
          )}
        </svg>
      )}

      {sel && selZone && (
        <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600 bg-slate-50 rounded-xl px-3 py-2">
          <span className="font-extrabold text-slate-900">{sel.name}</span>
          <span>{fmtX(kind, sel.x)} · {fmtY(kind, sel.y)}</span>
          <span className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-extrabold ${TONE[selZone.tone].pill}`}>{selZone.label}</span>
        </div>
      )}

      {me && myZone && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${TONE[myZone.tone].pill}`}>{myZone.label}</span>
            <span className="text-[11px] font-bold text-slate-500">
              {ax.xKey} {fmtX(kind, me.x)} {trend(me.x, prev?.x)} · {ax.yKey} {fmtY(kind, me.y)} {trend(me.y, prev?.y)}
            </span>
            {prevZone && prevZone.label !== myZone.label && <span className="text-[10px] font-semibold text-slate-400">was {prevZone.label}</span>}
          </div>
          {myZone.improve.length === 0 ? (
            <p className="text-xs font-semibold text-emerald-700">Top zone. Keep doing what you’re doing.</p>
          ) : (
            <div className="space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Improve</div>
              {myZone.improve.map((k, i) => (
                <div key={k} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1746b8] text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-slate-900">{IMPROVE[k].label}</div>
                    <div className="text-[11px] text-slate-500">{IMPROVE[k].short}</div>
                  </div>
                  {onAdd && (
                    <button type="button" onClick={() => onAdd(k, myZone.label, kind)} className="shrink-0 px-2 py-1 rounded-lg bg-blue-50 text-[#1746b8] text-[11px] font-extrabold flex items-center gap-0.5 cursor-pointer">
                      <Plus className="w-3 h-3" /> Plan
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {athleteId && season && !me && <p className="text-xs text-slate-500">No dot for this season yet (needs {ax.min}+ {ax.minLabel}).</p>}
      {dots.length > 1 && <p className="text-[10px] font-semibold text-slate-400">Tap or hover a name to highlight it.</p>}
        </div>
      {season &&
        QUAD_DEFAULTS[kind].filter((d) => coach || !d.sandbox).map((def) => {
          const spec = buildSpec(kind, def, def.sandbox ? quadMine[def.id] : quadGlobal[def.id])
          return (
          <QuadChart
            key={`${kind}-${def.id}-${spec.xKey}-${spec.yKey}`}
            spec={spec}
            onEdit={coach ? () => setEditQuad(def.id) : undefined}
            lines={merged.filter((l) => l.stat_type === type && l.season_year === season.year && l.season_type === season.type)}
            meId={athleteId || null}
            showNames={showNames}
            pathLines={career ? pathLines : undefined}
          />
          )
        })}
      </div>

      {editBands && (
        <BandsSheet
          bands={bands}
          titles={titles}
          onClose={() => setEditBands(false)}
          onSaved={(nb, nt) => ((bandsCache = nb), (titlesCache = nt), setBands(nb), setTitles(nt), setEditBands(false))}
        />
      )}
      {editQuad && (() => {
        const def = QUAD_DEFAULTS[kind].find((d) => d.id === editQuad)!
        const spec = buildSpec(kind, def, def.sandbox ? quadMine[def.id] : quadGlobal[def.id])
        return (
          <QuadEditSheet
            kind={kind}
            def={def}
            spec={spec}
            onClose={() => setEditQuad(null)}
            onSaved={(scope, o) => {
              const mine = { ...quadMine }
              if (scope === 'global' && o) {
                setQuadGlobal({ ...quadGlobal, [def.id]: o })
                delete mine[def.id]
              } else if (o) mine[def.id] = o
              else delete mine[def.id]
              setQuadMine(mine)
              try {
                localStorage.setItem(QUADS_MINE, JSON.stringify(mine))
              } catch {}
              setEditQuad(null)
            }}
          />
        )
      })()}
    </section>
  )
}

type AxisTitles = Partial<Record<ProfileKind, { x?: string; y?: string }>>
const TITLES_KEY = 'profile.axisTitles'
let titlesCache: AxisTitles | null = null

function BandsSheet({ bands, titles, onClose, onSaved }: { bands: Bands; titles: AxisTitles; onClose: () => void; onSaved: (b: Bands, t: AxisTitles) => void }) {
  const [b, setB] = useState<Bands>(bands)
  const [t, setT] = useState<AxisTitles>(titles)
  const titleField = (kind: ProfileKind, axis: 'x' | 'y') => (
    <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
      {axis === 'x' ? 'X axis title' : 'Y axis title'}
      <input
        value={t[kind]?.[axis] ?? ''}
        onChange={(e) => setT({ ...t, [kind]: { ...t[kind], [axis]: e.target.value } })}
        placeholder={axis === 'x' ? `${AXES[kind].x} (${AXES[kind].xKey})` : `${AXES[kind].y} (${AXES[kind].yKey})`}
        className="w-44 px-2 py-1.5 rounded-lg border border-slate-200 text-right"
      />
    </label>
  )
  const [err, setErr] = useState<string | null>(null)
  const field = (kind: ProfileKind, key: keyof Bands['hitter'], label: string, step: number) => (
    <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
      {label}
      <input type="number" step={step} value={b[kind][key]} onChange={(e) => setB({ ...b, [kind]: { ...b[kind], [key]: Number(e.target.value) } })} className="w-24 px-2 py-1.5 rounded-lg border border-slate-200 text-right" />
    </label>
  )
  const save = async () => {
    const now = new Date().toISOString()
    const { error } = await createClient()
      .from('app_text')
      .upsert([
        { key: BANDS_KEY, value: JSON.stringify(b), updated_at: now },
        { key: TITLES_KEY, value: JSON.stringify(t), updated_at: now },
      ])
    if (error) return setErr(error.message)
    onSaved(b, t)
  }
  return (
    <ActionSheet title="Edit Profile Chart" onClose={onClose}>
      <div className="space-y-3">
        <div className="space-y-2 bg-slate-50 rounded-2xl p-3">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Hitters</div>
          {field('hitter', 'xLo', 'Low contact below (C%)', 1)}
          {field('hitter', 'xHi', 'High contact at (C%)', 1)}
          {field('hitter', 'yLo', 'Low damage below (ISO)', 0.005)}
          {field('hitter', 'yHi', 'High damage at (ISO)', 0.005)}
          {titleField('hitter', 'x')}
          {titleField('hitter', 'y')}
        </div>
        <div className="space-y-2 bg-slate-50 rounded-2xl p-3">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Pitchers</div>
          {field('pitcher', 'xLo', 'Low attack below (E+A%)', 1)}
          {field('pitcher', 'xHi', 'High attack at (E+A%)', 1)}
          {field('pitcher', 'yLo', 'Low stuff below (K%)', 1)}
          {field('pitcher', 'yHi', 'Great stuff at (K%)', 1)}
          {titleField('pitcher', 'x')}
          {titleField('pitcher', 'y')}
        </div>
        <p className="text-[10px] font-semibold text-slate-400">This chart&apos;s metrics stay fixed because the Improve list and plan suggestions are built on them. Swap metrics on the charts below it.</p>
        {err && <p className="text-xs font-bold text-red-600">{err}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={() => setB(parseBands(null))} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-sm font-extrabold text-slate-600 cursor-pointer">Defaults</button>
          <button type="button" onClick={save} className="flex-1 py-2.5 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">Save</button>
        </div>
      </div>
    </ActionSheet>
  )
}

type Lv = 0 | 1 | 2
type QuadSpec = {
  title: string
  xLabel: string
  yLabel: string
  x: (s: Record<string, unknown>) => number | null
  y: (s: Record<string, unknown>) => number | null
  qualifies: (s: Record<string, unknown>) => boolean
  /** Low / average / high bands on each axis */
  xBands: [number, number]
  yBands: [number, number]
  xBetter: 'low' | 'high'
  yBetter: 'low' | 'high'
  xWords: [string, string, string]
  yWords: [string, string, string]
  /** Coach's names for the four corners, keyed `${xLevel}${yLevel}` (0 = low, 2 = high) */
  corners: Partial<Record<'00' | '02' | '20' | '22', string>>
  xMax: (vals: number[]) => number
  yMax: (vals: number[]) => number
  xStep: number
  yStep: number
  fmtX: (v: number) => string
  fmtY: (v: number) => string
  note: string
}
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : null)
const pctOf = (a: string, b: string) => (s: Record<string, unknown>) => {
  const d = num(s[b])
  const v = num(s[a])
  return d && v != null ? (100 * v) / d : null
}
const roundUp = (v: number, step: number) => Math.ceil(v / step) * step
/** Axis range hugging the data (and the band cutoffs) with a small margin, never below 0 */
export function fitDomain(vals: number[], lo: number, hi: number, cap = Infinity): [number, number] {
  const mn = Math.min(lo, ...vals)
  const mx = Math.max(hi, ...vals)
  const pad = (mx - mn || Math.abs(mx) || 1) * 0.08
  return [Math.max(0, mn - pad), Math.min(cap, mx + pad)]
}
/** Round ticks inside a range (about 4–6 of them) */
export function niceTicks(min: number, max: number, step: number) {
  let st = step
  while ((max - min) / st > 6) st *= 2
  while ((max - min) / st < 3 && st > 1e-6) st /= 2
  const out: number[] = []
  for (let v = Math.ceil(min / st - 1e-9) * st; v <= max + 1e-9; v += st) out.push(Math.round(v * 10000) / 10000)
  return out
}
const pctFmt = (v: number) => `${Math.round(v)}%`
const lvOf = (v: number, [lo, hi]: [number, number]): Lv => (v < lo ? 0 : v < hi ? 1 : 2)
/** 0 (worst) … 4 (best), same five tones as the profile zones */
const QTONE = ['red', 'orange', 'yellow', 'lime', 'green'] as const
const goodSteps = (lv: Lv, better: 'low' | 'high') => (better === 'high' ? lv : 2 - lv)
function cellName(spec: QuadSpec, xl: Lv, yl: Lv) {
  const k = `${xl}${yl}` as keyof QuadSpec['corners']
  if (spec.corners[k]) return spec.corners[k]
  if (xl === 1 && yl === 1) return 'Average'
  return `${spec.xWords[xl]} · ${spec.yWords[yl]}`
}

/** Metrics a coach can put on a quadrant chart axis */
type QMetric = { label: string; short: string; get: (s: Record<string, unknown>) => number | null; better: 'low' | 'high'; bands: [number, number]; step: number; fmt: (v: number) => string; floor: number }
const dec = (d: number) => (v: number) => (v === 0 ? '0' : Number.isInteger(v) && d <= 1 ? String(v) : v.toFixed(d).replace(/0$/, ''))
const avgFmt = (v: number) => (v === 0 ? '0' : v.toFixed(3).replace(/^0/, ''))
const stat = (k: string) => (s: Record<string, unknown>) => num(s[k])
const QMETRICS: Record<ProfileKind, Record<string, QMetric>> = {
  hitter: {
    'K%': { label: 'Batting K%', short: 'K', get: pctOf('SO', 'PA'), better: 'low', bands: [15, 25], step: 10, fmt: pctFmt, floor: 40 },
    'BB%': { label: 'Batting BB%', short: 'Walks', get: pctOf('BB', 'PA'), better: 'high', bands: [8, 14], step: 5, fmt: pctFmt, floor: 30 },
    AVG: { label: 'AVG', short: 'AVG', get: stat('AVG'), better: 'high', bands: [0.25, 0.33], step: 0.1, fmt: avgFmt, floor: 0.5 },
    OBP: { label: 'OBP', short: 'OBP', get: stat('OBP'), better: 'high', bands: [0.33, 0.42], step: 0.1, fmt: avgFmt, floor: 0.6 },
    SLG: { label: 'SLG', short: 'SLG', get: stat('SLG'), better: 'high', bands: [0.33, 0.45], step: 0.1, fmt: avgFmt, floor: 0.7 },
    OPS: { label: 'OPS', short: 'OPS', get: stat('OPS'), better: 'high', bands: [0.7, 0.85], step: 0.2, fmt: avgFmt, floor: 1.2 },
    ISO: { label: 'ISO', short: 'Power', get: (s) => { const a = num(s.SLG), b = num(s.AVG); return a != null && b != null ? a - b : null }, better: 'high', bands: [0.1, 0.175], step: 0.05, fmt: avgFmt, floor: 0.35 },
    'QAB%': { label: 'QAB%', short: 'QAB', get: stat('QAB%'), better: 'high', bands: [40, 55], step: 10, fmt: pctFmt, floor: 80 },
    'C%': { label: 'Contact Rate (C%)', short: 'Contact', get: stat('C%'), better: 'high', bands: [70, 80], step: 10, fmt: pctFmt, floor: 100 },
    'HHB%': { label: 'Hard-Hit Ball %', short: 'Hard Hit', get: stat('HHB%'), better: 'high', bands: [25, 40], step: 10, fmt: pctFmt, floor: 60 },
    'LD%': { label: 'Line Drive %', short: 'LD', get: stat('LD%'), better: 'high', bands: [15, 25], step: 10, fmt: pctFmt, floor: 50 },
  },
  pitcher: {
    WHIP: { label: 'WHIP', short: 'Traffic', get: stat('WHIP'), better: 'low', bands: [1.25, 1.75], step: 0.5, fmt: dec(2), floor: 3 },
    BAA: { label: 'Opponent Avg (BAA)', short: 'Damage', get: stat('BAA'), better: 'low', bands: [0.2, 0.26], step: 0.05, fmt: avgFmt, floor: 0.4 },
    ERA: { label: 'ERA', short: 'ERA', get: stat('ERA'), better: 'low', bands: [2.5, 4.5], step: 2, fmt: dec(1), floor: 8 },
    FIP: { label: 'FIP', short: 'FIP', get: stat('FIP'), better: 'low', bands: [3, 4.5], step: 2, fmt: dec(1), floor: 8 },
    'K%': { label: 'K%', short: 'K', get: pctOf('SO', 'BF'), better: 'high', bands: [15, 25], step: 10, fmt: pctFmt, floor: 40 },
    'BB%': { label: 'BB%', short: 'BB', get: pctOf('BB', 'BF'), better: 'low', bands: [8, 12], step: 5, fmt: pctFmt, floor: 25 },
    'K-BB%': { label: 'K-BB%', short: 'K-BB', get: (s) => { const k = pctOf('SO', 'BF')(s), b = pctOf('BB', 'BF')(s); return k != null && b != null ? k - b : null }, better: 'high', bands: [5, 15], step: 10, fmt: pctFmt, floor: 30 },
    'FPS%': { label: 'First-Pitch Strike %', short: 'FPS', get: stat('FPS%'), better: 'high', bands: [55, 65], step: 10, fmt: pctFmt, floor: 100 },
    'TS%': { label: 'Total Strike %', short: 'Strikes', get: stat('S%'), better: 'high', bands: [58, 64], step: 10, fmt: pctFmt, floor: 100 },
    'SM%': { label: 'Swing & Miss %', short: 'Whiff', get: stat('SM%'), better: 'high', bands: [10, 18], step: 10, fmt: pctFmt, floor: 40 },
    'WEAK%': { label: 'Weak Contact %', short: 'Weak Contact', get: stat('WEAK%'), better: 'high', bands: [15, 25], step: 10, fmt: pctFmt, floor: 50 },
    'GB%': { label: 'Ground Ball %', short: 'GB', get: stat('GB%'), better: 'high', bands: [35, 50], step: 10, fmt: pctFmt, floor: 80 },
  },
}

type QDef = { id: string; title: string; x: string; y: string; corners: Partial<Record<'00' | '02' | '20' | '22', string>>; note: string; /** Coach-only chart whose metrics can be swapped */ sandbox?: boolean }
const QUAD_DEFAULTS: Record<ProfileKind, QDef[]> = {
  hitter: [
    { id: 'h-kbb', title: 'Strikeouts vs Walks', x: 'K%', y: 'BB%', corners: { '02': 'Selective, No Chase', '22': 'High Whiff, Deep Counts', '00': 'Swings Early & Often', '20': 'Free-Swinging & Will Chase' }, note: 'Up and to the left is best. 20+ PA.' },
    { id: 'h-sandbox', title: 'Coach Sandbox', x: 'OBP', y: 'ISO', corners: {}, note: 'Coach-only chart: pick any two stats with the filter button.', sandbox: true },
  ],
  pitcher: [
    { id: 'p-traffic', title: 'Traffic vs Damage', x: 'WHIP', y: 'BAA', corners: { '02': 'Low Traffic, High Damage', '22': 'High Traffic & Damage', '00': 'Limits Hits & Traffic', '20': 'High Traffic, Low Damage' }, note: 'Down and to the left is best. 20+ batters faced.' },
    { id: 'p-kbb', title: 'Strikeouts vs Walks', x: 'K%', y: 'BB%', corners: { '02': 'Poor', '22': 'Wild With Good Stuff', '00': 'Bad Stuff, In-Zone a Lot', '20': 'Great Stuff & Command' }, note: 'K% and BB% of batters faced. Down and to the right is best. 20+ batters faced.' },
    { id: 'p-sandbox', title: 'Coach Sandbox', x: 'FPS%', y: 'SM%', corners: {}, note: 'Coach-only chart: pick any two stats with the filter button.', sandbox: true },
  ],
}
type QOverride = { x?: string; y?: string; xBands?: [number, number]; yBands?: [number, number]; xTitle?: string; yTitle?: string }
const QUADS_KEY = 'profile.quads' // app_text: cutoffs for the default charts (everyone)
const QUADS_MINE = 'generals.quadView' // this browser: a coach's own metric swaps
let quadGlobalCache: Record<string, QOverride> | null = null

function buildSpec(kind: ProfileKind, def: QDef, o?: QOverride): QuadSpec & { id: string; xKey: string; yKey: string; isDefault: boolean } {
  const xKey = o?.x && QMETRICS[kind][o.x] ? o.x : def.x
  const yKey = o?.y && QMETRICS[kind][o.y] ? o.y : def.y
  const X = QMETRICS[kind][xKey]
  const Y = QMETRICS[kind][yKey]
  const isDefault = xKey === def.x && yKey === def.y
  const xBands = o?.xBands ?? X.bands
  const yBands = o?.yBands ?? Y.bands
  return {
    id: def.id,
    xKey,
    yKey,
    isDefault,
    title: def.sandbox ? `Coach Sandbox · ${X.label} vs ${Y.label}` : def.title,
    xLabel: `${o?.xTitle?.trim() || X.label} →`,
    yLabel: `${o?.yTitle?.trim() || Y.label} →`,
    x: X.get,
    y: Y.get,
    qualifies: (s) => (num(kind === 'hitter' ? s.PA : s.BF) ?? 0) >= 20,
    xBands,
    yBands,
    xBetter: X.better,
    yBetter: Y.better,
    xWords: [`Low ${X.short}`, `Avg ${X.short}`, `High ${X.short}`],
    yWords: [`Low ${Y.short}`, `Avg ${Y.short}`, `High ${Y.short}`],
    corners: (isDefault ? def.corners : {}) as QuadSpec['corners'],
    xMax: (v) => Math.max(X.floor, roundUp(Math.max(...v), X.step)),
    yMax: (v) => Math.max(Y.floor, roundUp(Math.max(...v), Y.step)),
    xStep: X.step,
    yStep: Y.step,
    fmtX: X.fmt,
    fmtY: Y.fmt,
    note: `Bands: ${X.label} ${X.fmt(xBands[0])} / ${X.fmt(xBands[1])}, ${Y.label} ${Y.fmt(yBands[0])} / ${Y.fmt(yBands[1])}. ${def.note}`,
  }
}
/** Default charts (used to decide which seasons have something to show) */
const QUAD_CHARTS: Record<ProfileKind, QuadSpec[]> = {
  hitter: QUAD_DEFAULTS.hitter.filter((d) => !d.sandbox).map((d) => buildSpec('hitter', d)),
  pitcher: QUAD_DEFAULTS.pitcher.filter((d) => !d.sandbox).map((d) => buildSpec('pitcher', d)),
}

/** Coach: pick each axis's metric and its low / high cutoffs. Default metrics → cutoffs saved for everyone; other metrics → this coach's own view. */
function QuadEditSheet({ kind, def, spec, onClose, onSaved }: { kind: ProfileKind; def: QDef; spec: ReturnType<typeof buildSpec>; onClose: () => void; onSaved: (scope: 'global' | 'mine', o: QOverride | null) => void }) {
  const [x, setX] = useState(spec.xKey)
  const [y, setY] = useState(spec.yKey)
  const [xb, setXb] = useState<[number, number]>(spec.xBands)
  const [yb, setYb] = useState<[number, number]>(spec.yBands)
  const [xt, setXt] = useState(spec.xLabel.replace(' →', '') === QMETRICS[kind][spec.xKey].label ? '' : spec.xLabel.replace(' →', ''))
  const [yt, setYt] = useState(spec.yLabel.replace(' →', '') === QMETRICS[kind][spec.yKey].label ? '' : spec.yLabel.replace(' →', ''))
  const [err, setErr] = useState<string | null>(null)
  const opts = Object.entries(QMETRICS[kind])
  const pick = (axis: 'x' | 'y', k: string) => {
    if (axis === 'x') (setX(k), setXb(QMETRICS[kind][k].bands))
    else (setY(k), setYb(QMETRICS[kind][k].bands))
  }
  const num2 = (v: string) => Number(v)
  const axisRow = (axis: 'x' | 'y') => {
    const key = axis === 'x' ? x : y
    const bands = axis === 'x' ? xb : yb
    const set = axis === 'x' ? setXb : setYb
    const title = axis === 'x' ? xt : yt
    const setTitle = axis === 'x' ? setXt : setYt
    const m = QMETRICS[kind][key]
    return (
      <div className="space-y-1.5 rounded-2xl bg-slate-50 border border-slate-200 p-3">
        <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
          {axis === 'x' ? 'X Axis (across)' : 'Y Axis (up)'}
          {!def.sandbox ? (
            <div className="mt-1 text-sm font-extrabold normal-case tracking-normal text-slate-900">{m.label}</div>
          ) : (
          <select value={key} onChange={(e) => pick(axis, e.target.value)} className="mt-1 w-full h-10 px-2 rounded-xl border border-slate-300 bg-white text-sm font-bold normal-case tracking-normal text-slate-900">
            {opts.map(([k, o]) => (
              <option key={k} value={k}>{o.label}</option>
            ))}
          </select>
          )}
        </label>
        <div className="grid grid-cols-2 gap-2">
          {(['Low below', 'High at'] as const).map((lbl, i) => (
            <label key={lbl} className="text-[11px] font-bold text-slate-600">
              {lbl}
              <input type="number" step="any" value={bands[i]} onChange={(e) => set((b) => (i === 0 ? [num2(e.target.value), b[1]] : [b[0], num2(e.target.value)]))} className="mt-1 w-full h-10 px-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-right" />
            </label>
          ))}
        </div>
        <label className="block text-[11px] font-bold text-slate-600">
          Axis title
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={m.label} className="mt-1 w-full h-10 px-2 rounded-xl border border-slate-300 bg-white text-sm font-bold" />
        </label>
        <p className="text-[10px] font-semibold text-slate-400">{m.better === 'low' ? 'Lower is better.' : 'Higher is better.'} {key.endsWith('%') ? 'Enter percents (e.g. 15).' : ''}</p>
      </div>
    )
  }
  const save = async () => {
    if (!(xb[0] < xb[1]) || !(yb[0] < yb[1])) return setErr('Low must be below High on each axis.')
    if (!def.sandbox) {
      const all = { ...(quadGlobalCache || {}), [def.id]: { xBands: xb, yBands: yb, xTitle: xt, yTitle: yt } }
      const { error } = await createClient().from('app_text').upsert({ key: QUADS_KEY, value: JSON.stringify(all), updated_at: new Date().toISOString() })
      if (error) return setErr(error.message)
      quadGlobalCache = all
      onSaved('global', { xBands: xb, yBands: yb, xTitle: xt, yTitle: yt })
    } else onSaved('mine', { x, y, xBands: xb, yBands: yb, xTitle: xt, yTitle: yt })
  }
  return (
    <ActionSheet title={`Edit Chart · ${def.title}`} onClose={onClose}>
      <div className="space-y-3">
        {axisRow('x')}
        {axisRow('y')}
        <p className="text-[11px] font-semibold text-slate-500">
          {def.sandbox ? 'Coach Sandbox: just for you on this device. Players never see it.' : 'Bands and titles apply for everyone. This chart’s stats stay fixed (they feed player plans).'}
        </p>
        {err && <p className="text-xs font-bold text-red-600">{err}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              if (def.sandbox) return onSaved('mine', null)
              const m = QMETRICS[kind]
              setXb(m[def.x].bands)
              setYb(m[def.y].bands)
              setXt('')
              setYt('')
            }}
            className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-extrabold cursor-pointer"
          >
            Back to Default
          </button>
          <button type="button" onClick={save} className="py-2.5 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">
            Save
          </button>
        </div>
      </div>
    </ActionSheet>
  )
}

function QuadChart({ spec, lines, meId, showNames, pathLines, onEdit }: { spec: QuadSpec; lines: GcLine[]; meId: string | null; showNames: boolean; pathLines?: GcLine[]; onEdit?: () => void }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const dots = lines
    .filter((l) => spec.qualifies(l.stats))
    .map((l) => ({ id: String(l.id), name: l.player_name, playerId: l.player_id, x: spec.x(l.stats), y: spec.y(l.stats) }))
    .filter((d): d is { id: string; name: string; playerId: string | null; x: number; y: number } => d.x != null && d.y != null)
  if (dots.length < 2) return null
  const [xMin, xMax] = fitDomain([...dots.map((d) => d.x), ...(pathLines || []).map((l) => spec.x(l.stats)).filter((v): v is number => v != null)], spec.xBands[0], spec.xBands[1])
  const [yMin, yMax] = fitDomain([...dots.map((d) => d.y), ...(pathLines || []).map((l) => spec.y(l.stats)).filter((v): v is number => v != null)], spec.yBands[0], spec.yBands[1])
  const W = 340, H = 250, L = 38, R = 8, T = 8, B = 28
  const sx = (v: number) => L + ((Math.min(xMax, Math.max(xMin, v)) - xMin) / (xMax - xMin)) * (W - L - R)
  const sy = (v: number) => T + (1 - (Math.min(yMax, Math.max(yMin, v)) - yMin) / (yMax - yMin)) * (H - T - B)
  const me = meId ? dots.find((d) => d.playerId === meId) : undefined
  const sel = dots.find((d) => d.id === (hover ?? picked) && d !== me)
  const lvs = (d: { x: number; y: number }) => [lvOf(d.x, spec.xBands), lvOf(d.y, spec.yBands)] as [Lv, Lv]
  const nameOf = (d: { x: number; y: number }) => cellName(spec, ...lvs(d))
  const toneOf = (xl: Lv, yl: Lv) => TONE[QTONE[goodSteps(xl, spec.xBetter) + goodSteps(yl, spec.yBetter)]]
  const focus = me || sel
  const path = (pathLines || [])
    .filter((l) => spec.qualifies(l.stats))
    .map((l) => ({ year: l.season_year, x: spec.x(l.stats), y: spec.y(l.stats) }))
    .filter((q): q is { year: number; x: number; y: number } => q.x != null && q.y != null)
  return (
    <div className="pt-3 border-t border-slate-100 space-y-2 min-w-0 @4xl:pt-0 @4xl:border-t-0">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="text-sm font-extrabold text-slate-900 mr-auto">{spec.title}</div>
        {onEdit && (
          <button type="button" onClick={onEdit} aria-label="Edit Chart" title="Edit bands, axis titles and metrics" className="gen-hit w-7 h-7 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={spec.title}>
        {([0, 1, 2] as Lv[]).map((xl) =>
          ([0, 1, 2] as Lv[]).map((yl) => {
            const xs = [xMin, spec.xBands[0], spec.xBands[1], xMax]
            const ys = [yMin, spec.yBands[0], spec.yBands[1], yMax]
            const x0 = sx(xs[xl]), x1 = sx(xs[xl + 1]), y0 = sy(ys[yl + 1]), y1 = sy(ys[yl])
            if (x1 <= x0 || y1 <= y0) return null
            const on = focus && lvs(focus)[0] === xl && lvs(focus)[1] === yl
            const t = toneOf(xl, yl)
            const corner = spec.corners[`${xl}${yl}` as keyof QuadSpec['corners']]
            const parts = corner ? corner.toUpperCase().split(' · ') : []
            return (
              <g key={`${xl}${yl}`}>
                <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={on ? t.on : t.cell} stroke={on ? '#1746b8' : 'none'} strokeWidth={on ? 1.5 : 0} />
                {parts.map((txt, i) => (
                  <text key={i} x={xl === 2 ? x1 - 3 : x0 + 3} y={yl === 2 ? y0 + 10 + i * 9 : y1 - 4 - (parts.length - 1 - i) * 9} textAnchor={xl === 2 ? 'end' : 'start'} fontSize="6.5" fontWeight="900" fill="#334155" opacity="0.7">
                    {txt}
                  </text>
                ))}
                {xl === 1 && yl === 1 && (
                  <text x={(x0 + x1) / 2} y={(y0 + y1) / 2 + 3} textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#334155" opacity="0.55">AVERAGE</text>
                )}
              </g>
            )
          })
        )}
        {spec.xBands.map((v) => <line key={`xb${v}`} x1={sx(v)} x2={sx(v)} y1={sy(yMin)} y2={sy(yMax)} stroke="#94a3b8" strokeDasharray="4 3" />)}
        {spec.yBands.map((v) => <line key={`yb${v}`} x1={sx(xMin)} x2={sx(xMax)} y1={sy(v)} y2={sy(v)} stroke="#94a3b8" strokeDasharray="4 3" />)}
        {niceTicks(xMin, xMax, spec.xStep).map((v) => (
          <text key={`x${v}`} x={sx(v)} y={H - 14} textAnchor={sx(v) > W - R - 12 ? 'end' : sx(v) < L + 12 ? 'start' : 'middle'} fontSize="9" fill="#64748b">{spec.fmtX(v)}</text>
        ))}
        {niceTicks(yMin, yMax, spec.yStep).map((v) => (
          <text key={`y${v}`} x={L - 4} y={sy(v) + 3} textAnchor="end" fontSize="9" fill="#64748b">{spec.fmtY(v)}</text>
        ))}
        <text x={(L + W - R) / 2} y={H - 1} textAnchor="middle" fontSize="10" fontWeight="800" fill="#334155">{spec.xLabel}</text>
        <text x={8} y={(T + H - B) / 2} textAnchor="middle" fontSize="10" fontWeight="800" fill="#334155" transform={`rotate(-90 8 ${(T + H - B) / 2})`}>{spec.yLabel}</text>
        {path.length > 1 && (
          <g>
            <polyline points={path.map((q) => `${sx(q.x)},${sy(q.y)}`).join(' ')} fill="none" stroke="#1746b8" strokeWidth={1.5} strokeDasharray="3 2" opacity={0.65} />
            {path.slice(0, -1).map((q) => (
              <g key={q.year}>
                <circle cx={sx(q.x)} cy={sy(q.y)} r={4} fill="white" stroke="#1746b8" strokeWidth={1.5} />
                <text x={sx(q.x)} y={sy(q.y) + 12} textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#1746b8">’{String(q.year).slice(2)}</text>
              </g>
            ))}
          </g>
        )}
        {[...dots.filter((d) => d !== me && d.id !== picked && d.id !== hover), ...dots.filter((d) => d !== me && (d.id === picked || d.id === hover))].map((d) => {
          const on = d.id === picked || d.id === hover
          return (
            <g key={d.id} onClick={() => setPicked(d.id === picked ? null : d.id)} onMouseEnter={() => setHover(d.id)} onMouseLeave={() => setHover(null)} className="cursor-pointer">
              <circle cx={sx(d.x)} cy={sy(d.y)} r={12} fill="transparent" />
              <circle cx={sx(d.x)} cy={sy(d.y)} r={on ? 6 : 4} fill={on ? '#0f172a' : '#94a3b8'} stroke="#fff" strokeWidth="1.5" />
              <text x={sx(d.x)} y={sy(d.y) - (on ? 9 : 6.5)} textAnchor="middle" fontSize={on ? 9 : 6} fontWeight={on ? 900 : 600} fill={on ? '#0f172a' : '#64748b'} stroke="#fff" strokeWidth={on ? 3 : 2} paintOrder="stroke">
                {d.name}
              </text>
            </g>
          )
        })}
        {me && (
          <g>
            <circle cx={sx(me.x)} cy={sy(me.y)} r={7} fill="#1746b8" stroke="#fff" strokeWidth="2" />
            <text x={sx(me.x)} y={sy(me.y) - 10} textAnchor="middle" fontSize="9" fontWeight="900" fill="#1746b8">{me.name}</text>
          </g>
        )}
      </svg>
      {focus && (
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${toneOf(...lvs(focus)).pill}`}>{nameOf(focus)}</span>
          <span className="text-slate-500 tabular-nums">
            {focus !== me ? `${focus.name} · ` : ''}
            {spec.xLabel.replace(' →', '')} {spec.fmtX(Math.round(focus.x * 100) / 100)} · {spec.yLabel.replace(' →', '')} {spec.fmtY(Math.round(focus.y * 1000) / 1000)}
          </span>
        </div>
      )}
      <p className="text-[10px] font-semibold text-slate-400">{spec.note} Tap or hover a name to highlight it.</p>
    </div>
  )
}
