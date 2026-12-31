'use client'

import { useMemo, useState } from 'react'
import { DrillCards, MechanicsCheck, MechViewer, SwingDesign } from '@/components/parts'
import { ChevronRight, Pencil } from 'lucide-react'
import MechBuckets from '@/components/mechanics/MechBuckets'
import MechEngine from '@/components/mechanics/MechEngine'
import { GUEST, GUEST_ID, isGuest } from '@/lib/guest'
import { useProfile } from '@/components/shell/AppShell'
import { useCohorts } from './useCohorts'

/** Stats → Training → Mechanics Check (coaches): run a check for any player, open their reports, and see everyone's bucket. */
export default function CoachMech() {
  const { players } = useCohorts()
  const [pid, setPid] = useState('')
  const [open, setOpen] = useState<'new' | 'swing' | 'view' | 'cards' | null>(null)
  const [key, setKey] = useState(0)
  const { isCoach, profile, viewAs } = useProfile()
  const sorted = useMemo(
    () => [...players].filter((p) => p.full_name !== 'Test Player').sort((a, b) => Number(!['pitcher', 'two_way'].includes(a.position_group ?? '')) - Number(!['pitcher', 'two_way'].includes(b.position_group ?? '')) || a.full_name.localeCompare(b.full_name)),
    [players],
  )
  // Test Player is only visible to Coach Fisher, so this button only shows for him
  const test = players.find((p) => p.full_name === 'Test Player')
  const names = useMemo(() => new Map(players.map((p) => [p.id, p.full_name])), [players])
  const player = isGuest(pid) ? GUEST : players.find((p) => p.id === pid)
  return (
    <div className="space-y-3">
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs">
        <label htmlFor="mech-player" className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Player</label>
        <select id="mech-player" value={pid} onChange={(e) => setPid(e.target.value)} className="mt-1.5 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold bg-white">
          <option value="">Choose a player</option>
          <option value={GUEST_ID}>Guest (not saved)</option>
          {test && <option value={test.id}>Test Player (only you see this)</option>}
          {sorted.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
            </option>
          ))}
        </select>
        <div className="flex gap-2 mt-3 lg:max-w-md">
          <button type="button" disabled={!pid} onClick={() => setOpen('new')} className="flex-1 h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer disabled:opacity-40">
            Pitchers
          </button>
          <button type="button" disabled={!pid} onClick={() => setOpen('swing')} className="flex-1 h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer disabled:opacity-40">
            Hitters
          </button>
        </div>
        <button type="button" disabled={!pid || isGuest(pid)} onClick={() => setOpen('view')} className="mt-2 w-full lg:max-w-md h-11 rounded-2xl bg-white border border-slate-300 text-slate-700 text-sm font-extrabold cursor-pointer disabled:opacity-40">
          Pitching Reports
        </button>
        {test && (
          <button type="button" onClick={() => (setPid(test.id), setOpen('new'))} className="mt-2 w-full h-10 rounded-2xl bg-slate-100 text-slate-700 text-[13px] font-extrabold cursor-pointer">
            Pitching Test Run on Test Player
          </button>
        )}
      </section>
      {players.length > 0 && (
        <MechEngine
          key={`e${key}`}
          pitchers={[...sorted.filter((p) => ['pitcher', 'two_way'].includes(p.position_group ?? '')), ...(test ? [test] : [])]}
          onOpen={(id) => {
            setPid(id)
            setOpen('view')
          }}
        />
      )}
      {players.length > 0 && <MechBuckets key={key} names={names} onOpen={(id) => { setPid(id); setOpen('view') }} />}
      {isCoach && !viewAs.active && profile?.coach_access === 'full' && (
        <button type="button" onClick={() => setOpen('cards')} className="w-full min-h-14 rounded-3xl bg-white border border-slate-200/90 px-4 py-3 shadow-xs flex items-center gap-3 text-left cursor-pointer">
          <Pencil className="w-5 h-5 text-[#1746b8] shrink-0" />
          <span className="flex-1">
            <span className="block text-sm font-black">Edit Drill Cards</span>
            <span className="block text-xs font-bold text-slate-500">Cues, steps, sets and reps</span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
        </button>
      )}
      {open === 'cards' && <DrillCards onClose={() => setOpen(null)} />}
      {open === 'swing' && player && <SwingDesign athleteId={player.id} athleteName={player.full_name} onClose={() => setOpen(null)} />}
      {open === 'new' && player && <MechanicsCheck athleteId={player.id} athleteName={player.full_name} onClose={() => setOpen(null)} onSaved={() => setKey((k) => k + 1)} />}
      {open === 'view' && player && <MechViewer key={`${pid}-${key}`} athleteId={player.id} athleteName={player.full_name} onClose={() => setOpen(null)} />}
    </div>
  )
}
