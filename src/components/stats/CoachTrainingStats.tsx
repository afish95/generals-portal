'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import PositionLeaderboard from '@/components/stats/PositionLeaderboard'
import TrainingPercentiles from '@/components/training/TrainingPercentiles'

type P = { id: string; full_name: string; position_group: string | null }

/** Stats → Training for coaches: team training leaderboards, plus any player's training percentiles. */
export default function CoachTrainingStats({ myId }: { myId: string }) {
  const [players, setPlayers] = useState<P[]>([])
  const [pick, setPick] = useState('')
  useEffect(() => {
    createClient()
      .from('profiles')
      .select('id, full_name, position_group')
      .eq('role', 'player')
      .eq('is_active', true)
      .order('full_name')
      .then(({ data }) => setPlayers((data as P[]) || []))
  }, [])
  const player = players.find((p) => p.id === pick)
  return (
    <div className="space-y-4">
      <PositionLeaderboard myId={myId} />
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
        <label htmlFor="tp-player" className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Player Training Percentiles
        </label>
        <select id="tp-player" value={pick} onChange={(e) => setPick(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold bg-white">
          <option value="">Choose a player…</option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
            </option>
          ))}
        </select>
      </section>
      {player && <TrainingPercentiles key={player.id} myId={player.id} position={player.position_group} />}
    </div>
  )
}
