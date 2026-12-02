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
  const xMin = kind === 'hitter' ? Math.min(40, Math.floor((Math.min(...dots.map((d) => d.x), 100) - 5) / 10) * 10) : 0
  const xMax = 100
  const yMax = kind === 'hitter' ? Math.max(0.35, ...dots.map((d) => d.y * 1.1)) : Math.max(35, ...dots.map((d) => d.y * 1.1))
  const W = 340, H = 250, L = 34, R = 8, T = 8, B = 28
  const sx = (v: number) => L + ((Math.max(xMin, Math.min(xMax, v)) - xMin) / (xMax - xMin)) * (W - L - R)
  const sy = (v: number) => T + (1 - Math.min(yMax, Math.max(0, v)) / yMax) * (H - T - B)
  const xCuts = [xMin, b.xLo, b.xHi, xMax]
  const yCuts = [0, b.yLo, b.yHi, yMax]
  const LV = ['low', 'avg', 'high'] as const
  const myZone = me ? zoneFor(kind, level(me.x, b.xLo, b.xHi), level(me.y, b.yLo, b.yHi)) : null
  const prevZone = prev ? zoneFor(kind, level(prev.x, b.xLo, b.xHi), level(prev.y, b.yLo, b.yHi)) : null
  const sel = dots.find((d) => d.id === picked && d !== me)
  const selZone = sel ? zoneFor(kind, level(sel.x, b.xLo, b.xHi), level(sel.y, b.yLo, b.yHi)) : null
  const showNames = coach && !athleteId
  const trend = (now: number, before: number | undefined) =>
    before == null ? null : now > before ? <span className="text-emerald-600">▲</span> : now < before ? <span className="text-red-500">▼</span> : null

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3">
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
          <button type="button" onClick={() => setEditBands(true)} aria-label="Edit Zones" title="Edit zone cutoffs" className="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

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
          {[b.yLo, b.yHi].map((v) => v < yMax && <line key={`y${v}`} x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} stroke="#94a3b8" strokeDasharray="4 3" strokeWidth={1} />)}
          {/* Axes */}
          <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="#cbd5e1" />
          <line x1={L} x2={L} y1={T} y2={H - B} stroke="#cbd5e1" />
          {[xMin, b.xLo, b.xHi, xMax].map((v) => (
            <text key={`tx${v}`} x={sx(v)} y={H - B + 11} textAnchor={v === xMax ? "end" : "middle"} fontSize="8" fill="#64748b">{fmtX(kind, v)}</text>
          ))}
          {[0, b.yLo, b.yHi].map((v) => (
            <text key={`ty${v}`} x={L - 3} y={sy(v) + 3} textAnchor="end" fontSize="8" fill="#64748b">{fmtY(kind, v)}</text>
          ))}
          <text x={(L + W - R) / 2} y={H - 3} textAnchor="middle" fontSize="9" fontWeight="800" fill="#334155">{ax.x} ({ax.xKey}) →</text>
          <text x={9} y={(T + H - B) / 2} textAnchor="middle" fontSize="9" fontWeight="800" fill="#334155" transform={`rotate(-90 9 ${(T + H - B) / 2})`}>{ax.y} ({ax.yKey}) →</text>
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
          {dots.filter((d) => d !== me).map((d) => {
            const on = picked === d.id
            return (
              <g key={d.id} onClick={() => (onPickPlayer && showNames && d.playerId ? onPickPlayer(d.playerId) : setPicked(on ? null : d.id))} className="cursor-pointer">
                <circle cx={sx(d.x)} cy={sy(d.y)} r={12} fill="transparent" />
                <circle cx={sx(d.x)} cy={sy(d.y)} r={on ? 5.5 : 4} fill={on ? '#475569' : '#94a3b8'} stroke="white" strokeWidth={1.5} opacity={on ? 1 : 0.8} />
                {(on || showNames) && (
                  <text x={sx(d.x)} y={sy(d.y) - 7} textAnchor="middle" fontSize={showNames ? 7 : 8.5} fontWeight="700" fill="#334155" stroke="white" strokeWidth={2.5} paintOrder="stroke">
                    {showNames ? d.name : d.name}
                  </text>
                )}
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
      {!showNames && dots.length > 1 && <p className="text-[10px] font-semibold text-slate-400">Tap a dot to see a teammate.</p>}

      {editBands && <BandsSheet bands={bands} onClose={() => setEditBands(false)} onSaved={(nb) => ((bandsCache = nb), setBands(nb), setEditBands(false))} />}
      {season &&
        QUAD_CHARTS[kind].map((spec) => (
          <QuadChart
            key={`${kind}-${spec.title}`}
            spec={spec}
            lines={merged.filter((l) => l.stat_type === type && l.season_year === season.year && l.season_type === season.type)}
            meId={athleteId || null}
            showNames={showNames}
            pathLines={career ? pathLines : undefined}
          />
        ))}
    </section>
  )
}

function BandsSheet({ bands, onClose, onSaved }: { bands: Bands; onClose: () => void; onSaved: (b: Bands) => void }) {
  const [b, setB] = useState<Bands>(bands)
  const [err, setErr] = useState<string | null>(null)
  const field = (kind: ProfileKind, key: keyof Bands['hitter'], label: string, step: number) => (
    <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
      {label}
      <input type="number" step={step} value={b[kind][key]} onChange={(e) => setB({ ...b, [kind]: { ...b[kind], [key]: Number(e.target.value) } })} className="w-24 px-2 py-1.5 rounded-lg border border-slate-200 text-right" />
    </label>
  )
  const save = async () => {
    const { error } = await createClient().from('app_text').upsert({ key: BANDS_KEY, value: JSON.stringify(b), updated_at: new Date().toISOString() })
    if (error) return setErr(error.message)
    onSaved(b)
  }
  return (
    <ActionSheet title="Zone Cutoffs" onClose={onClose}>
      <div className="space-y-3">
        <div className="space-y-2 bg-slate-50 rounded-2xl p-3">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Hitters</div>
          {field('hitter', 'xLo', 'Low contact below (C%)', 1)}
          {field('hitter', 'xHi', 'High contact at (C%)', 1)}
          {field('hitter', 'yLo', 'Low damage below (ISO)', 0.005)}
          {field('hitter', 'yHi', 'High damage at (ISO)', 0.005)}
        </div>
        <div className="space-y-2 bg-slate-50 rounded-2xl p-3">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Pitchers</div>
          {field('pitcher', 'xLo', 'Low attack below (E+A%)', 1)}
          {field('pitcher', 'xHi', 'High attack at (E+A%)', 1)}
          {field('pitcher', 'yLo', 'Low stuff below (K%)', 1)}
          {field('pitcher', 'yHi', 'Great stuff at (K%)', 1)}
        </div>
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
  corners: Record<'00' | '02' | '20' | '22', string>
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

/** Extra charts under the profile chart (Coach's staff charts), 3 × 3 bands like the profile chart. */
const QUAD_CHARTS: Record<ProfileKind, QuadSpec[]> = {
  hitter: [
    {
      title: 'Strikeouts vs Walks',
      xLabel: 'Batting K% →',
      yLabel: 'Batting BB% →',
      x: pctOf('SO', 'PA'),
      y: pctOf('BB', 'PA'),
      qualifies: (s) => (num(s.PA) ?? 0) >= 20,
      xBands: [15, 25],
      yBands: [8, 14],
      xBetter: 'low',
      yBetter: 'high',
      xWords: ['Low K', 'Avg K', 'High K'],
      yWords: ['Few Walks', 'Avg Walks', 'Walks a Lot'],
      corners: { '02': 'Selective, No Chase', '22': 'High Whiff, Deep Counts', '00': 'Swings Early & Often', '20': 'Free-Swinging & Will Chase' },
      xMax: (v) => Math.max(40, roundUp(Math.max(...v), 10)),
      yMax: (v) => Math.max(30, roundUp(Math.max(...v), 5)),
      xStep: 10,
      yStep: 5,
      fmtX: pctFmt,
      fmtY: pctFmt,
      note: 'Bands: K% under 15 / 15–25 / 25+, BB% under 8 / 8–14 / 14+. Up and to the left is best. 20+ PA.',
    },
  ],
  pitcher: [
    {
      title: 'Traffic vs Damage',
      xLabel: 'WHIP →',
      yLabel: 'Opponent Avg (BAA) →',
      x: (s) => num(s.WHIP),
      y: (s) => num(s.BAA),
      qualifies: (s) => (num(s.BF) ?? 0) >= 20,
      xBands: [1.25, 1.75],
      yBands: [0.2, 0.26],
      xBetter: 'low',
      yBetter: 'low',
      xWords: ['Low Traffic', 'Avg Traffic', 'High Traffic'],
      yWords: ['Low Damage', 'Avg Damage', 'High Damage'],
      corners: { '02': 'Low Traffic, High Damage', '22': 'High Traffic & Damage', '00': 'Limits Hits & Traffic', '20': 'High Traffic, Low Damage' },
      xMax: (v) => Math.max(3, roundUp(Math.max(...v), 0.5)),
      yMax: (v) => Math.max(0.4, roundUp(Math.max(...v), 0.05)),
      xStep: 0.5,
      yStep: 0.05,
      fmtX: (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '')),
      fmtY: (v) => (v === 0 ? '0' : v.toFixed(3).replace(/^0/, '')),
      note: 'Bands: WHIP under 1.25 / 1.25–1.75 / 1.75+, opponent avg under .200 / .200–.260 / .260+. Down and to the left is best. 20+ batters faced.',
    },
    {
      title: 'Strikeouts vs Walks',
      xLabel: 'K% →',
      yLabel: 'BB% →',
      x: pctOf('SO', 'BF'),
      y: pctOf('BB', 'BF'),
      qualifies: (s) => (num(s.BF) ?? 0) >= 20,
      xBands: [15, 25],
      yBands: [8, 12],
      xBetter: 'high',
      yBetter: 'low',
      xWords: ['Low K', 'Avg K', 'High K'],
      yWords: ['Low BB', 'Avg BB', 'High BB'],
      corners: { '02': 'Poor', '22': 'Wild With Good Stuff · Be Patient', '00': 'Bad Stuff, In-Zone a Lot · Be Aggressive', '20': 'Great Stuff & Command' },
      xMax: (v) => Math.max(40, roundUp(Math.max(...v), 10)),
      yMax: (v) => Math.max(25, roundUp(Math.max(...v), 5)),
      xStep: 10,
      yStep: 5,
      fmtX: pctFmt,
      fmtY: pctFmt,
      note: 'K% and BB% of batters faced. Bands: K% under 15 / 15–25 / 25+, BB% under 8 / 8–12 / 12+. Down and to the right is best. 20+ batters faced.',
    },
  ],
}

function QuadChart({ spec, lines, meId, showNames, pathLines }: { spec: QuadSpec; lines: GcLine[]; meId: string | null; showNames: boolean; pathLines?: GcLine[] }) {
  const [picked, setPicked] = useState<string | null>(null)
  const dots = lines
    .filter((l) => spec.qualifies(l.stats))
    .map((l) => ({ id: String(l.id), name: l.player_name, playerId: l.player_id, x: spec.x(l.stats), y: spec.y(l.stats) }))
    .filter((d): d is { id: string; name: string; playerId: string | null; x: number; y: number } => d.x != null && d.y != null)
  if (dots.length < 2) return null
  const xMax = spec.xMax(dots.map((d) => d.x))
  const yMax = spec.yMax(dots.map((d) => d.y))
  const W = 340, H = 250, L = 38, R = 8, T = 8, B = 28
  const sx = (v: number) => L + (Math.min(xMax, Math.max(0, v)) / xMax) * (W - L - R)
  const sy = (v: number) => T + (1 - Math.min(yMax, Math.max(0, v)) / yMax) * (H - T - B)
  const me = meId ? dots.find((d) => d.playerId === meId) : undefined
  const sel = dots.find((d) => d.id === picked && d !== me)
  const lvs = (d: { x: number; y: number }) => [lvOf(d.x, spec.xBands), lvOf(d.y, spec.yBands)] as [Lv, Lv]
  const nameOf = (d: { x: number; y: number }) => cellName(spec, ...lvs(d))
  const toneOf = (xl: Lv, yl: Lv) => TONE[QTONE[goodSteps(xl, spec.xBetter) + goodSteps(yl, spec.yBetter)]]
  const focus = me || sel
  const path = (pathLines || [])
    .filter((l) => spec.qualifies(l.stats))
    .map((l) => ({ year: l.season_year, x: spec.x(l.stats), y: spec.y(l.stats) }))
    .filter((q): q is { year: number; x: number; y: number } => q.x != null && q.y != null)
  const ticks = (max: number, step: number) => Array.from({ length: Math.round(max / step) + 1 }, (_, i) => Math.round(i * step * 1000) / 1000)
  return (
    <div className="pt-3 border-t border-slate-100 space-y-2">
      <div className="text-sm font-extrabold text-slate-900">{spec.title}</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={spec.title}>
        {([0, 1, 2] as Lv[]).map((xl) =>
          ([0, 1, 2] as Lv[]).map((yl) => {
            const xs = [0, spec.xBands[0], spec.xBands[1], xMax]
            const ys = [0, spec.yBands[0], spec.yBands[1], yMax]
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
        {spec.xBands.map((v) => <line key={`xb${v}`} x1={sx(v)} x2={sx(v)} y1={sy(0)} y2={sy(yMax)} stroke="#94a3b8" strokeDasharray="4 3" />)}
        {spec.yBands.map((v) => <line key={`yb${v}`} x1={sx(0)} x2={sx(xMax)} y1={sy(v)} y2={sy(v)} stroke="#94a3b8" strokeDasharray="4 3" />)}
        {ticks(xMax, spec.xStep).map((v) => (
          <text key={`x${v}`} x={sx(v)} y={H - 14} textAnchor={v >= xMax ? 'end' : v === 0 ? 'start' : 'middle'} fontSize="9" fill="#64748b">{spec.fmtX(v)}</text>
        ))}
        {ticks(yMax, spec.yStep).map((v) => (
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
        {dots
          .filter((d) => d !== me)
          .map((d) => (
            <g key={d.id} onClick={() => setPicked(d.id === picked ? null : d.id)} className="cursor-pointer">
              <circle cx={sx(d.x)} cy={sy(d.y)} r={d === sel ? 6 : 4.5} fill={d === sel ? '#1746b8' : '#94a3b8'} stroke="#fff" strokeWidth="1.5" />
              {(showNames || d === sel) && (
                <text x={sx(d.x)} y={sy(d.y) - 7} textAnchor="middle" fontSize="8" fontWeight="700" fill="#334155">{d.name}</text>
              )}
            </g>
          ))}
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
      <p className="text-[10px] font-semibold text-slate-400">{spec.note} Tap a dot to see who it is.</p>
    </div>
  )
}
