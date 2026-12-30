'use client'

import LoadRetry from '@/components/LoadRetry'
import { PlayerName } from '@/components/player/PlayerCardHost'
import PlayerPhoto from '@/components/PlayerPhoto'
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Settings } from 'lucide-react'
import Segmented from './Segmented'
import { ordinal } from '@/lib/rank'
import ProfileCard from '@/components/profile/ProfileCard'
import { COLS, LABELS, LOWER_BETTER, applyEarlyAhead, fmt, ipOuts, leaders, linesFor, num, withDerived, rankIn, type GcLine, type GcType, type SeasonType } from '@/lib/gcStats'
import { useGcData } from './useGcData'
import { useGrantPbpHitting } from '@/lib/scoutStats'
import TeamRecords, { type Span } from './TeamRecords'
import { useScreen } from '@/lib/backNav'
import SeasonFilter, { getStatsContext, saveStatsContext, type Period } from './SeasonFilter'
import Trend from '@/components/Trend'
import { createClient } from '@/lib/supabase'

/** Game stats from GameChanger: my season (players), team leaders, and the full team table. */
export default function GameStatsHub({ myId, isCoach }: { myId: string; isCoach: boolean }) {
  const { lines: all, ea, error: gcError, retry: gcRetry } = useGcData()
  const [typePick, setTypePick] = useState<SeasonType | null>(getStatsContext().type)
  const [period, setPeriodPick] = useState<Period | null>(getStatsContext().period)
  const [side, setSidePick] = useState<LeaderSide>(getStatsContext().side)
  const [level, setLevelPick] = useState<LeaderLevel>(getStatsContext().level)
  const setType = (t: SeasonType | null) => { setTypePick(t); saveStatsContext({ type: t }) }
  const setPeriod = (p: Period | null) => { setPeriodPick(p); saveStatsContext({ period: p }) }
  const setSide = (v: LeaderSide) => { setSidePick(v); saveStatsContext({ side: v }) }
  const setLevel = (v: LeaderLevel) => { setLevelPick(v); saveStatsContext({ level: v }) }
  const [page, setPage] = useScreen<'stats' | 'records'>('stats.game', 'stats')
  const [span, setSpan] = useState<Span>('season')

  const merged = useMemo(() => (all ? withDerived(applyEarlyAhead(all, ea)) : null), [all, ea])
  // Game stats open on the most recent season: the player's newest (Summer after Spring), coaches the newest Spring Varsity
  const recent = useMemo(() => {
    if (!merged) return null
    const ORDER: Record<string, number> = { Summer: 0, Spring: 1, JV: 2, JV2: 3 }
    const pool = isCoach ? merged.filter((l) => l.season_type === 'Spring') : merged.filter((l) => l.player_id === myId)
    const top = [...(pool.length ? pool : merged)].sort((a, b) => b.season_year - a.season_year || ORDER[a.season_type] - ORDER[b.season_type])[0]
    return top ? { type: top.season_type as SeasonType, year: top.season_year } : null
  }, [merged, isCoach, myId])
  const type: SeasonType = typePick ?? recent?.type ?? 'Spring'
  const latest = useMemo(() => (merged ? Math.max(0, ...merged.filter((l) => l.season_type === type).map((l) => l.season_year)) : 0), [merged, type])
  const p: Period = period ?? (!typePick && recent ? recent.year : latest)
  const baseLines = useMemo(() => (merged ? linesFor(merged, type, p) : null), [merged, type, p])
  const lines = useGrantPbpHitting(baseLines, type, p)

  if (gcError) return <LoadRetry what="game stats" onRetry={gcRetry} />
  if (!merged || !lines) return <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />
  if (merged.length === 0)
    return (
      <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs text-sm text-slate-600">
        No game stats yet. {isCoach ? 'Import a GameChanger export in Coach Office → Game stats.' : 'Your coach will add them after the season.'}
      </section>
    )

  const mine = lines.filter((l) => l.player_id === myId)
  const myName = mine[0]?.player_name
  const prevMine = typeof p === 'number' ? merged.filter((l) => l.player_id === myId && l.season_type === type && l.season_year < p).sort((a, b) => b.season_year - a.season_year) : []
  const prevYear = prevMine[0]?.season_year
  const prev = prevMine.filter((l) => l.season_year === prevYear)

  return (
    <div className={page === 'records' ? 'space-y-2.5' : 'space-y-4'}>
      <SeasonFilter
        records={{ on: page === 'records', onPick: () => setPage('records') }}
        lines={merged}
        type={type}
        period={p}
        onType={(t) => {
          setType(t)
          setPeriod(null)
          setPage('stats')
        }}
        onPeriod={(v) => { setPeriod(v); setPage('stats') }}
      />
      {page === 'records' ? <TeamRecords span={span} onSpan={setSpan} lines={merged} myId={isCoach ? undefined : myId} /> : <>
      {Array.isArray(p) && <p className="text-[11px] font-semibold text-slate-500 -mt-2">Combined {Math.min(...p)}–{Math.max(...p)} totals. Rates need 50+ PA or 15+ IP combined.</p>}
      <div className={isCoach ? 'space-y-4' : 'space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start'}>
        {!isCoach && (myName ? <MySeason lines={lines} mine={mine} name={myName} prev={prev} prevYear={prevYear} side={side} setSide={setSide} level={level} setLevel={setLevel} /> : <NotLinked />)}
        <TeamLeaders lines={lines} wide={isCoach} isCoach={isCoach} />
      </div>
      {all && <ProfileCard key={`${type}-${Array.isArray(p) ? p.join('-') : p}`} athleteId={isCoach ? null : myId} coach={isCoach} data={{ lines: all, ea }} period={{ type, year: Array.isArray(p) ? 'all' : p }} />}
      <TeamTable lines={lines} myName={myName} career={Array.isArray(p)} side={side} setSide={setSide} level={level} setLevel={setLevel} />
      </>}
    </div>
  )
}

function NotLinked() {
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs text-sm text-slate-600">
      Your game stats show here once the name on your GameChanger line matches your name in this app. Ask your coach if they’re missing.
    </section>
  )
}

function Tile({ k, v, type, lines, name, big = false, pv }: { k: string; v: number | string | null | undefined; type: GcType; lines: GcLine[]; name: string; big?: boolean; pv?: number | string | null }) {
  const r = rankIn(lines, type, k, name)
  const tone = !r ? '' : r.pctl >= 75 ? 'bg-emerald-100 text-emerald-700' : r.pctl >= 50 ? 'bg-blue-100 text-[#1746b8]' : 'bg-amber-100 text-amber-700'
  return (
    <div className="rounded-2xl bg-slate-50 p-3" title={LABELS[k]}>
      <div className="flex flex-wrap items-center justify-between gap-x-1">
        <span className="text-[11px] font-bold text-slate-500">{k}</span>
        {r && <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${tone}`}>{ordinal(r.pctl)}</span>}
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className={`${big ? 'text-2xl' : 'text-lg'} font-black text-slate-900`}>{fmt(k, v)}</span>
        {num(v) != null && num(pv) != null && (
          <Trend delta={num(v)! - num(pv)!} lowerIsBetter={LOWER_BETTER[type].has(k)} digits={Math.abs(num(v)!) < 2 ? 3 : 1} className="text-[10px]" />
        )}
      </div>
      <div className="text-[10px] font-semibold text-slate-400 truncate">{LABELS[k]}</div>
    </div>
  )
}

function MySeason({ lines, mine, name, prev = [], prevYear, side, setSide, level, setLevel }: { lines: GcLine[]; mine: GcLine[]; name: string; prev?: GcLine[]; prevYear?: number; side: LeaderSide; setSide: (v: LeaderSide) => void; level: LeaderLevel; setLevel: (v: LeaderLevel) => void }) {
  const pBat = prev.find((l) => l.stat_type === 'batting')?.stats
  const pPit = prev.find((l) => l.stat_type === 'pitching')?.stats
  const pFld = prev.find((l) => l.stat_type === 'fielding')?.stats
  const bat = mine.find((l) => l.stat_type === 'batting')?.stats
  const pit = mine.find((l) => l.stat_type === 'pitching')?.stats
  const fld = mine.find((l) => l.stat_type === 'fielding')?.stats
  const positions = fld ? (['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const).map((p) => ({ p, inn: num(fld[p]) ?? 0 })).filter((x) => x.inn > 0).sort((a, b) => b.inn - a.inn) : []
  return (
    <section className="@container bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
      <div className="flex items-start gap-3">
        <PlayerPhoto id={mine[0]?.player_id} name={name} size={48} />
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">My Season</div>
          <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Badges show your team percentile. {prevYear ? `▲▼ compare to ${prevYear}.` : ''}</p>
        </div>
        <div className="ml-auto flex flex-col items-end gap-1.5">
          <Segmented label="My Season side" options={[{ v: 'batting' as const, label: 'Hitting' }, { v: 'pitching' as const, label: 'Pitching' }]} value={side} onPick={setSide} />
          <Segmented label="My Season level" options={[{ v: 'standard' as const, label: 'Standard' }, { v: 'advanced' as const, label: 'Advanced' }]} value={level} onPick={setLevel} />
        </div>
      </div>
      {bat && side === 'batting' && (
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-900">Hitting</div>
          <div className="grid grid-cols-2 @md:grid-cols-4 gap-2">
            {['AVG', 'OBP', 'SLG', 'OPS'].map((k) => <Tile key={k} k={k} v={bat[k]} type="batting" lines={lines} name={name} pv={pBat?.[k]} big />)}
          </div>
          {level === 'standard' ? (
          <div className="grid grid-cols-3 @lg:grid-cols-6 gap-2">
            {['H', '2B', 'HR', 'RBI', 'R', 'SB'].map((k) => <Tile key={k} k={k} v={bat[k]} type="batting" lines={lines} name={name} pv={pBat?.[k]} />)}
          </div>) : (<>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 pt-1">Approach</div>
          <div className="grid grid-cols-3 gap-2">
            {['wRC+', 'Contact%', 'BB-K%', 'HH%', 'ISO', 'BA/RISP'].map((k) => <Tile key={k} k={k} v={bat[k]} type="batting" lines={lines} name={name} pv={pBat?.[k]} />)}
          </div></>)}
        </div>
      )}
      {pit && side === 'pitching' && (
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-900">Pitching</div>
          <div className="grid grid-cols-2 @md:grid-cols-4 gap-2">
            {['ERA', 'WHIP', 'IP', 'SO'].map((k) => <Tile key={k} k={k} v={pit[k]} type="pitching" lines={lines} name={name} pv={pPit?.[k]} big />)}
          </div>
          {level === 'advanced' && (
          <div className="grid grid-cols-3 gap-2">
            {['S%', 'FPS%', 'K/BB', 'BAA', 'BB/INN', 'FIP'].map((k) => <Tile key={k} k={k} v={pit[k]} type="pitching" lines={lines} name={name} pv={pPit?.[k]} />)}
          </div>)}
        </div>
      )}
      {fld && (
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-slate-900">Fielding</div>
          <div className="grid grid-cols-3 gap-2">
            {['FPCT', 'TC', 'E'].map((k) => <Tile key={k} k={k} v={fld[k]} type="fielding" lines={lines} name={name} pv={pFld?.[k]} />)}
          </div>
          {positions.length > 0 && (
            <p className="text-[11px] font-semibold text-slate-500">Innings by position: {positions.map((x) => `${x.p} ${x.inn}`).join(' · ')}</p>
          )}
        </div>
      )}
    </section>
  )
}

type LeaderSide = 'batting' | 'pitching'
type LeaderLevel = 'standard' | 'advanced'
type LeaderPicks = Record<LeaderSide, Record<LeaderLevel, string[]>>

const LEADER_DEFAULTS: LeaderPicks = {
  batting: {
    standard: ['AVG', 'OBP', 'OPS', 'RBI', 'SB', 'HR'],
    advanced: ['wRC+', 'wOBA', 'ISO', 'Contact%', 'HH%', 'BB-K%'],
  },
  pitching: {
    standard: ['ERA', 'WHIP', 'SO', 'IP', 'W', 'SV'],
    advanced: ['FPS%', 'S%', 'K/BB', 'FIP', 'BAA', 'BB/INN'],
  },
}
const LEADERS_KEY = 'stats.teamLeaders' // app_text: coach picks, everyone sees them
let leadersCache: LeaderPicks | null = null

function leaderPool(side: LeaderSide): string[] {
  return [...COLS[side].standard, ...COLS[side].advanced]
}
function cleanPicks(raw: unknown): LeaderPicks {
  const out = JSON.parse(JSON.stringify(LEADER_DEFAULTS)) as LeaderPicks
  if (!raw || typeof raw !== 'object') return out
  for (const side of ['batting', 'pitching'] as const) {
    const pool = new Set(leaderPool(side))
    for (const level of ['standard', 'advanced'] as const) {
      const v = (raw as Record<string, Record<string, unknown>>)[side]?.[level]
      if (Array.isArray(v)) {
        const clean = [...new Set(v.map((k) => (k === 'C%' ? 'Contact%' : k)).filter((k): k is string => typeof k === 'string' && pool.has(k)))].slice(0, 6)
        if (clean.length) out[side][level] = clean
      }
    }
  }
  return out
}

function TeamLeaders({ lines, wide = false, isCoach = false }: { lines: GcLine[]; wide?: boolean; isCoach?: boolean }) {
  const [picks, setPicks] = useState<LeaderPicks>(leadersCache || LEADER_DEFAULTS)
  // Independent Standard/Advanced per section: Hitting and Pitching both shown.
  const [levels, setLevels] = useState<Record<LeaderSide, LeaderLevel>>({ batting: 'standard', pitching: 'standard' })
  const [editing, setEditing] = useState<{ side: LeaderSide; level: LeaderLevel } | null>(null)
  const [draft, setDraft] = useState<string[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (leadersCache) return
    createClient()
      .from('app_text')
      .select('value')
      .eq('key', LEADERS_KEY)
      .maybeSingle()
      .then(({ data: r }) => {
        try {
          leadersCache = cleanPicks(JSON.parse((r as { value: string } | null)?.value || 'null'))
        } catch {
          leadersCache = LEADER_DEFAULTS
        }
        setPicks(leadersCache)
      })
  }, [])

  const openEdit = (side: LeaderSide) => {
    const level = levels[side]
    if (editing?.side === side && editing.level === level) return setEditing(null)
    setDraft([...picks[side][level]]); setErr(null); setEditing({ side, level })
  }
  const toggleDraft = (k: string) =>
    setDraft((d) => (d.includes(k) ? d.filter((x) => x !== k) : d.length >= 6 ? d : [...d, k]))
  const save = async () => {
    if (!editing) return
    if (!draft.length) return setErr('Pick at least one stat.')
    const { side, level } = editing
    const next: LeaderPicks = { ...picks, [side]: { ...picks[side], [level]: draft } }
    setSaving(true)
    const { error } = await createClient().from('app_text').upsert({ key: LEADERS_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() })
    setSaving(false)
    if (error) return setErr(error.message)
    leadersCache = next
    setPicks(next)
    setEditing(null)
  }

  const section = (side: LeaderSide, title: string) => {
    const level = levels[side]
    const shown = picks[side][level]
    const isEditing = editing?.side === side && editing.level === level
    return (
      <div key={side} className="space-y-2">
        <div className="flex flex-nowrap items-center gap-1.5">
          <div className="mr-auto min-w-0 truncate text-[11px] font-extrabold uppercase tracking-wider text-slate-500">{title}</div>
          <Segmented compact label={`${title} level`} options={[{ v: 'standard' as const, label: 'Standard' }, { v: 'advanced' as const, label: 'Advanced' }]} value={level} onPick={(v) => { setLevels((l) => ({ ...l, [side]: v })); setEditing(null) }} />
          {isCoach && (
            <button type="button" aria-label={`Customize ${title} stats`} aria-pressed={isEditing} title="Customize stats" onClick={() => openEdit(side)} className={`shrink-0 p-1.5 rounded-full border cursor-pointer ${isEditing ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'border-slate-200 text-[#1746b8]'}`}>
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {isCoach && isEditing && (
          <div className="rounded-2xl bg-slate-50 p-3 space-y-2">
            <p className="text-[11px] font-semibold text-slate-500">
              Choose up to 6 stats for {title} · {level === 'standard' ? 'Standard' : 'Advanced'}. Order is tap order. Everyone sees these picks. ({draft.length}/6)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {leaderPool(side).map((k) => {
                const i = draft.indexOf(k)
                return (
                  <button key={k} type="button" title={LABELS[k]} onClick={() => toggleDraft(k)} className={`px-2.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${i >= 0 ? 'bg-[#1746b8] text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
                    {i >= 0 ? `${i + 1}. ` : ''}{k}
                  </button>
                )
              })}
            </div>
            {err && <p className="text-xs font-bold text-red-600">{err}</p>}
            <div className="flex gap-2">
              <button type="button" disabled={saving} onClick={save} className="px-3 py-2 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50">{saving ? 'Saving…' : 'Save picks'}</button>
              <button type="button" onClick={() => setDraft([...LEADER_DEFAULTS[side][level]])} className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-600 cursor-pointer">Reset this view</button>
            </div>
          </div>
        )}
        <div className={`grid grid-cols-2 gap-2 ${wide ? 'min-[700px]:grid-cols-3' : ''}`}>
          {shown.map((key) => {
            const top = leaders(lines, side, key)
            return (
              <div key={`${side}-${key}`} className="rounded-2xl border border-slate-200 p-3" title={LABELS[key]}>
                <div className="text-[11px] font-extrabold text-[#1746b8]">{key} <span className="font-semibold text-slate-400">· {LABELS[key] ?? key}</span></div>
                <ol className="mt-1 space-y-0.5">
                  {top.map((l, i) => (
                    <li key={l.id} className="flex justify-between gap-2 text-xs">
                      <span className={`truncate ${i === 0 ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-600'}`}>{i + 1}. {l.player_name}</span>
                      <span className="font-bold text-slate-900">{fmt(key, l.stats[key])}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-4">
      <div className="flex flex-nowrap items-start gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Team Leaders</div>
          <p className="text-[11px] font-semibold text-slate-500 mt-0.5">Rate stats need enough playing time to qualify.</p>
        </div>
      </div>
      {section('batting', 'Hitting Leaders')}
      {section('pitching', 'Pitching Leaders')}
    </section>
  )
}

function TeamTable({ lines, myName, career = false, side, setSide, level, setLevel }: { lines: GcLine[]; myName?: string; career?: boolean; side: LeaderSide; setSide: (v: LeaderSide) => void; level: LeaderLevel; setLevel: (v: LeaderLevel) => void }) {
  const [fielding, setFielding] = useState(false)
  const type: GcType = fielding ? 'fielding' : side
  const view = level
  const setView = setLevel
  const [sort, setSort] = useState<{ key: string; desc: boolean }>({ key: 'PA', desc: true })
  const cols = COLS[type][view] as readonly string[]

  const pick = (t: GcType) => {
    if (t === 'fielding') setFielding(true)
    else { setFielding(false); setSide(t) }
    setSort({ key: t === 'batting' ? 'PA' : t === 'pitching' ? 'IP' : 'Total', desc: true })
  }
  const rows = useMemo(() => {
    const val = (l: GcLine) => (sort.key === 'IP' ? ipOuts(num(l.stats.IP)) : num(l.stats[sort.key]))
    return lines
      .filter((l) => l.stat_type === type)
      .sort((a, b) => {
        const x = val(a)
        const y = val(b)
        if (x == null && y == null) return a.player_name.localeCompare(b.player_name)
        if (x == null) return 1
        if (y == null) return -1
        return sort.desc ? y - x : x - y
      })
  }, [lines, type, sort])

  const clickHeader = (k: string) =>
    setSort((s) => (s.key === k ? { key: k, desc: !s.desc } : { key: k, desc: !LOWER_BETTER[type].has(k) }))

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
      <div className="p-4 flex flex-wrap items-center gap-2 border-b border-slate-100">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-auto">{career ? 'Program History' : 'Team Stats'}</div>
        <div className="flex flex-col items-end gap-1.5">
          <Segmented label="Team Stats side" options={[{ v: 'batting' as const, label: 'Hitting' }, { v: 'pitching' as const, label: 'Pitching' }, { v: 'fielding' as const, label: 'Fielding' }]} value={type} onPick={pick} />
          <Segmented label="Team Stats level" options={[{ v: 'standard' as const, label: type === 'fielding' ? 'Fielding' : 'Standard' }, { v: 'advanced' as const, label: type === 'fielding' ? 'Innings by position' : 'Advanced' }]} value={view} onPick={setView} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 text-slate-500">
              <th className="sticky left-0 z-10 bg-slate-50 text-left px-3 py-2 font-extrabold">Player</th>
              {cols.map((k) => (
                <th key={k} title={LABELS[k]} className="px-2.5 py-2 font-extrabold text-right whitespace-nowrap">
                  <button type="button" onClick={() => clickHeader(k)} className={`inline-flex items-center gap-0.5 cursor-pointer ${sort.key === k ? 'text-[#1746b8]' : ''}`}>
                    {k}
                    {sort.key === k && (sort.desc ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((l) => {
              const me = l.player_name === myName
              return (
                <tr key={l.id} className={me ? 'bg-blue-50' : ''}>
                  <td className={`sticky left-0 z-10 px-3 py-2 whitespace-nowrap font-bold ${me ? 'bg-blue-50 text-[#1746b8]' : 'bg-white text-slate-900'}`}>
                    {!career && <span className="text-slate-400 font-semibold mr-1.5">{l.stats.number ?? ''}</span>}
                    <PlayerName id={l.player_id} name={l.player_name} />
                    {career && <span className="text-slate-400 font-semibold ml-1.5">{String(l.stats.seasons)} szn</span>}
                  </td>
                  {cols.map((k) => (
                    <td key={k} className={`px-2.5 py-2 text-right tabular-nums whitespace-nowrap ${sort.key === k ? 'font-extrabold text-slate-900' : 'text-slate-700'}`}>
                      {fmt(k, l.stats[k])}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-2.5 text-[10px] font-semibold text-slate-400 border-t border-slate-100">Tap a column to sort. Hold or hover a column name to see what it means.</p>
    </section>
  )
}
