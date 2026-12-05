'use client'

import { useEffect, useMemo, useState } from 'react'
import { Award, ChevronLeft, ChevronRight, Crosshair, Radar, Target, TrendingUp, Trophy } from 'lucide-react'
import PositionLeaderboard from '@/components/stats/PositionLeaderboard'
import TrainingPercentiles from '@/components/training/TrainingPercentiles'
import TeamArsenal from '@/components/arsenal/TeamArsenal'
import { useStaffPitches } from '@/components/arsenal/staffData'
import StaffCompare from './training/StaffCompare'
import PrWall from './training/PrWall'
import ProgramTrends from './training/ProgramTrends'
import CoachTools from './training/CoachTools'
import { findPrs, useMarks } from './training/marks'
import { useCohorts } from './training/useCohorts'

type Tile = 'arsenals' | 'leaders' | 'prs' | 'pct' | 'trends' | 'tools'
const TILE_KEY = 'generals.trainingTile'
const TITLES: Record<Tile, string> = { arsenals: 'Pitching Arsenals', leaders: 'Leaderboards', prs: 'PR Wall', pct: 'Percentile Charts', trends: 'Program Trends', tools: 'Training Tools' }

/** Stats → Training for coaches: a tile home, each tile opening one training view */
export default function CoachTrainingStats({ myId }: { myId: string }) {
  const [tile, setTileState] = useState<Tile | null>(null)
  useEffect(() => {
    try {
      const t = sessionStorage.getItem(TILE_KEY) as Tile | null
      if (t && t in TITLES) setTileState(t)
    } catch {}
  }, [])
  const setTile = (t: Tile | null) => {
    setTileState(t)
    try {
      if (t) sessionStorage.setItem(TILE_KEY, t)
      else sessionStorage.removeItem(TILE_KEY)
    } catch {}
    window.scrollTo({ top: 0 })
  }

  if (!tile) return <TileHome open={setTile} />
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setTile(null)} className="flex items-center gap-0.5 pl-1 pr-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-extrabold text-[#1746b8] cursor-pointer">
          <ChevronLeft className="w-4 h-4" /> Training
        </button>
        <h2 className="text-lg font-black text-slate-900">{TITLES[tile]}</h2>
      </div>
      {tile === 'arsenals' && <Arsenals />}
      {tile === 'leaders' && <Leaders myId={myId} />}
      {tile === 'prs' && <PrWall />}
      {tile === 'pct' && <Percentiles />}
      {tile === 'trends' && <ProgramTrends />}
      {tile === 'tools' && <CoachTools />}
    </div>
  )
}

function TileHome({ open }: { open: (t: Tile) => void }) {
  const staff = useStaffPitches()
  const marks = useMarks()
  const arsenal = useMemo(() => {
    if (!staff) return null
    const ids = new Set(staff.rows.map((p) => p.athlete_id).filter(Boolean))
    const last = staff.rows.reduce((a, p) => (p.session_date > a ? p.session_date : a), '')
    return { n: ids.size, last }
  }, [staff])
  const prs30 = useMemo(() => {
    if (!marks) return null
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)
    return findPrs(marks).filter((p) => p.day >= since).length
  }, [marks])
  const card = 'text-left rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs cursor-pointer active:scale-[0.99] transition'
  const sub = 'text-[11px] font-semibold text-slate-500 mt-0.5'
  const Small = ({ t, icon, color, title, line }: { t: Tile; icon: React.ReactNode; color: string; title: string; line: string }) => (
    <button type="button" onClick={() => open(t)} className={card}>
      <div className={`w-9 h-9 rounded-2xl flex items-center justify-center ${color}`}>{icon}</div>
      <div className="text-sm font-black text-slate-900 mt-2.5">{title}</div>
      <div className={sub}>{line}</div>
    </button>
  )
  return (
    <div className="space-y-3">
      <button type="button" onClick={() => open('arsenals')} className="w-full text-left rounded-3xl p-4 cursor-pointer text-white active:scale-[0.99] transition" style={{ background: 'linear-gradient(135deg,#1746b8,#0f2f7a)' }}>
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center"><Target className="w-5 h-5" /></div>
          <div className="flex-1 min-w-0">
            <div className="text-base font-black">Pitching Arsenal Reports</div>
            <div className="text-[11px] font-semibold text-blue-100">
              {arsenal ? `${arsenal.n} roster pitcher${arsenal.n === 1 ? '' : 's'} · Staff Compare · last pen ${arsenal.last ? new Date(`${arsenal.last}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '–'}` : 'Rapsodo bullpens, release points, arm angles'}
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-blue-200" />
        </div>
      </button>
      <div className="grid grid-cols-2 gap-3">
        <Small t="leaders" icon={<Trophy className="w-5 h-5 text-amber-600" />} color="bg-amber-50" title="Leaderboards" line="Pitchers and hitters" />
        <Small t="prs" icon={<Award className="w-5 h-5 text-emerald-600" />} color="bg-emerald-50" title="PR Wall" line={prs30 == null ? 'New personal bests' : `${prs30} PR${prs30 === 1 ? '' : 's'} in 30 days`} />
        <Small t="pct" icon={<Radar className="w-5 h-5 text-violet-600" />} color="bg-violet-50" title="Percentile Charts" line="Any player vs the team" />
        <Small t="trends" icon={<TrendingUp className="w-5 h-5 text-sky-600" />} color="bg-sky-50" title="Program Trends" line="Team averages by month" />
      </div>
      <button type="button" onClick={() => open('tools')} className={`${card} w-full flex items-center gap-3`}>
        <div className="w-9 h-9 rounded-2xl flex items-center justify-center bg-rose-50 shrink-0"><Crosshair className="w-5 h-5 text-rose-600" /></div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-black text-slate-900">Training Tools</div>
          <div className={sub}>Run a bullpen tool live or schedule one for a player</div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-300" />
      </button>
    </div>
  )
}

function Arsenals() {
  const [who, setWho] = useState<'roster' | 'all'>('roster')
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 p-1 rounded-2xl bg-white border border-slate-200 shadow-xs">
        {(['roster', 'all'] as const).map((w) => (
          <button key={w} type="button" onClick={() => setWho(w)} className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${who === w ? 'bg-[#1746b8] text-white' : 'text-slate-500'}`}>
            {w === 'roster' ? 'Current Roster' : 'All-Time'}
          </button>
        ))}
      </div>
      <TeamArsenal full who={who} />
      <StaffCompare who={who} />
    </div>
  )
}

function Leaders({ myId }: { myId: string }) {
  const { active, filter } = useCohorts()
  return (
    <div className="space-y-3">
      {filter}
      <PositionLeaderboard key={`lb-${active.key}`} myId={myId} onlyIds={active.ids} />
    </div>
  )
}

function Percentiles() {
  const { active, filter, players } = useCohorts()
  const [pick, setPick] = useState('')
  const shown = players.filter((p) => !active.ids || active.ids.has(p.id))
  const player = players.find((p) => p.id === pick)
  return (
    <div className="space-y-3">
      {filter}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
        <label htmlFor="tp-player" className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Player{active.ids ? ` · vs ${active.label}` : ''}
        </label>
        <select id="tp-player" value={pick} onChange={(e) => setPick(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold bg-white">
          <option value="">Choose a player…</option>
          {shown.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
            </option>
          ))}
        </select>
      </section>
      {player && <TrainingPercentiles key={`${player.id}-${active.key}`} myId={player.id} position={player.position_group} onlyIds={active.ids} />}
    </div>
  )
}
