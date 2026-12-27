'use client'

import { useEffect, useMemo, useState } from 'react'
import { Award, ChevronLeft, Crosshair, Dumbbell, Radar, Target, TrendingUp, Trophy } from 'lucide-react'
import PositionLeaderboard from '@/components/stats/PositionLeaderboard'
import TrainingPercentiles from '@/components/training/TrainingPercentiles'
import TeamArsenal from '@/components/arsenal/TeamArsenal'
import { useStaffPitches } from '@/components/arsenal/staffData'
import StaffCompare from './training/StaffCompare'
import PrWall from './training/PrWall'
import ProgramTrends from './training/ProgramTrends'
import CoachTools from './training/CoachTools'
import CoachMech from './training/CoachMech'
import { MovementIcon } from '@/components/movement/MovementCard'
import { part } from '@/lib/part'
import { findPrs, useMarks } from './training/marks'
import { useCohorts } from './training/useCohorts'

const CoachCombine = part(() => import('@/components/combine/CoachCombine').then((m) => m.default), { inline: true })

const CoachMovement = part(() => import('@/components/movement/CoachMovement').then((m) => m.default), { inline: true })

type Tile = 'mech' | 'movement' | 'combine' | 'arsenals' | 'leaders' | 'prs' | 'pct' | 'trends' | 'tools'
const TILE_KEY = 'generals.trainingTile'
const TITLES: Record<Tile, string> = { mech: 'Mechanics Check', movement: 'Movement Screen', combine: 'Strength Combine', arsenals: 'Pitching Arsenals', leaders: 'Leaderboards', prs: 'PR Wall', pct: 'Percentile Charts', trends: 'Program Trends', tools: 'Training Tools' }

/** Stats → Training for coaches: a tile home, each tile opening one training view */
export default function CoachTrainingStats({ myId }: { myId: string }) {
  const [tile, setTileState] = useState<Tile | null>(null)
  // A Player Card link can open a tile for one player: ?tile=tools|pct&player=ID
  const [linkPlayer, setLinkPlayer] = useState('')
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const qt = q.get('tile') as Tile | null
    if (qt && qt in TITLES) {
      setTileState(qt)
      setLinkPlayer(q.get('player') || '')
      return
    }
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
      {tile === 'pct' && <Percentiles initial={linkPlayer} />}
      {tile === 'trends' && <ProgramTrends />}
      {tile === 'tools' && <CoachTools initialPlayer={linkPlayer} />}
      {tile === 'mech' && <CoachMech />}
      {tile === 'movement' && <CoachMovement initialPlayer={linkPlayer} />}
      {tile === 'combine' && <CoachCombine />}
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
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => open('mech')} className="col-span-2 text-left rounded-3xl overflow-hidden bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-4 shadow-xs cursor-pointer active:scale-[0.99] transition flex items-center gap-3.5">
          <svg width="56" height="56" viewBox="0 0 64 64" aria-hidden="true" className="shrink-0 rounded-2xl bg-white/10">
            <g stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none">
              <circle cx="34" cy="14" r="5" fill="#fff" />
              <path d="M33 20 L31 34" />
              <path d="M31 34 L44 40 L48 52" />
              <path d="M31 34 L20 44 L10 50" />
              <path d="M26 22 L16 22 L14 12" />
              <path d="M38 22 L50 24" />
            </g>
            <circle cx="31" cy="34" r="3.5" fill="#ffd447" />
            <circle cx="44" cy="40" r="3.5" fill="#ffd447" />
            <circle cx="48" cy="52" r="3.5" fill="#ffd447" />
          </svg>
          <div className="flex-1 min-w-0">
            <div className="text-lg font-black">Mechanics Check</div>
            <div className="text-[11px] font-extrabold text-blue-200 mt-0.5">Run a check · reports · team buckets</div>
          </div>
          <ChevronLeft className="w-5 h-5 rotate-180" />
        </button>
        <button type="button" onClick={() => open('movement')} className={`${card} col-span-2 flex items-center gap-3.5`}>
          <MovementIcon className="w-11 h-11" />
          <div className="flex-1 min-w-0">
            <div className="text-base font-black text-slate-900">Movement Screen</div>
            <div className={sub}>Limitations, corrective drills, retests</div>
          </div>
          <ChevronLeft className="w-5 h-5 rotate-180 text-slate-300" />
        </button>
        <button type="button" onClick={() => open('combine')} className={`${card} col-span-2 flex items-center gap-3.5`}>
          <div className="w-11 h-11 rounded-2xl bg-blue-50 flex items-center justify-center shrink-0"><Dumbbell className="w-6 h-6 text-[#1746b8]" /></div>
          <div className="flex-1 min-w-0">
            <div className="text-base font-black text-slate-900">Strength Combine</div>
            <div className={sub}>Players log it. 0–100 scores vs the team</div>
          </div>
          <ChevronLeft className="w-5 h-5 rotate-180 text-slate-300" />
        </button>
        <Small
          t="arsenals"
          icon={<Target className="w-5 h-5 text-[#1746b8]" />}
          color="bg-blue-50"
          title="Pitching Arsenals"
          line={arsenal ? `${arsenal.n} pitchers · last pen ${arsenal.last ? new Date(`${arsenal.last}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '–'}` : 'Rapsodo reports'}
        />
        <Small t="tools" icon={<Crosshair className="w-5 h-5 text-rose-600" />} color="bg-rose-50" title="Training Tools" line="Run live or schedule" />
        <Small t="leaders" icon={<Trophy className="w-5 h-5 text-amber-600" />} color="bg-amber-50" title="Leaderboards" line="Pitchers and hitters" />
        <Small t="prs" icon={<Award className="w-5 h-5 text-emerald-600" />} color="bg-emerald-50" title="PR Wall" line={prs30 == null ? 'New personal bests' : `${prs30} PR${prs30 === 1 ? '' : 's'} in 30 days`} />
        <Small t="pct" icon={<Radar className="w-5 h-5 text-violet-600" />} color="bg-violet-50" title="Percentile Charts" line="Any player vs the team" />
        <Small t="trends" icon={<TrendingUp className="w-5 h-5 text-sky-600" />} color="bg-sky-50" title="Program Trends" line="Team averages by month" />
      </div>
    </div>
  )
}

function Arsenals() {
  const [who, setWho] = useState<'roster' | 'all'>('roster')
  return (
    <div className="space-y-3">
      {/* "Include graduates" in the list's header drives the whole page (list + Staff Compare) */}
      <TeamArsenal full who={who} onWho={setWho} />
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

function Percentiles({ initial = '' }: { initial?: string }) {
  const { active, filter, players } = useCohorts()
  const [pick, setPick] = useState(initial)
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
