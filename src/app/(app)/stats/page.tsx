'use client'

import { inHistory, useScreen } from '@/lib/backNav'
import { slideTab } from '@/lib/tabSlide'
import { useEffect } from 'react'
import { useProfile, useSubnav } from '@/components/shell/AppShell'
import { PageTitle } from '@/components/ui'
import GameStatsHub from '@/components/stats/GameStatsHub'
import PercentileRankings from '@/components/stats/PercentileRankings'
import CoachTrainingStats from '@/components/stats/CoachTrainingStats'

/** Stats = game stats (GameChanger history and game percentiles); coaches also get Training. Players' training numbers live on their Training tab. */
export default function StatsPage() {
  const { profile, isCoach, isStaff } = useProfile()
  // Staff coaches have no desktop top bar, so they keep the on-page toggle
  const deskTabs = isCoach && !isStaff
  type Mode = 'game' | 'percentiles' | 'training'
  const [mode, setMode] = useScreen<Mode>('stats.mode', 'game')
  // Deep link from the Player Card: /stats?mode=training&tile=pct&player=ID
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get('mode') as Mode | null
    if (m && ['game', 'percentiles', 'training'].includes(m) && !inHistory('stats.mode')) setMode(m, { replace: true })
  }, [])
  // Coaches also get Training (leaderboards and any player's training percentiles); players have these on their Training tab
  const modes: Mode[] = isCoach ? ['game', 'percentiles', 'training'] : ['game', 'percentiles']
  const LABEL: Record<Mode, string> = { game: 'Game Stats', percentiles: 'Percentiles', training: 'Training' }
  useSubnav(
    modes.map((k) => ({ key: k, label: LABEL[k] })),
    mode,
    (k) => setMode(k as Mode)
  )

  return (
    <div className={mode === 'game' ? 'space-y-2.5' : 'space-y-4'}>
      <div className={deskTabs ? 'lg:hidden' : ''}>
        <PageTitle title="Stats" subtitle={mode === 'game' ? undefined : mode === 'training' ? 'Arsenals, leaderboards, PRs and trends' : 'How you rank against teammates'} />
      </div>
      <div data-still className={`grid ${modes.length === 3 ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 rounded-2xl bg-white border border-slate-200 shadow-xs sticky top-[calc(env(safe-area-inset-top)+3.5rem)] lg:top-2 z-20 gen-tabs ${deskTabs ? 'lg:hidden' : ''}`}>
        {modes.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => slideTab(modes, mode, m, setMode)}
            className={`py-2 rounded-xl text-[11px] font-extrabold cursor-pointer ${mode === m ? 'bg-[#1746b8] text-white' : 'text-slate-500'}`}
          >
            {LABEL[m]}
          </button>
        ))}
      </div>
      {mode === 'training' && isCoach ? <CoachTrainingStats myId={profile.id} /> : mode === 'percentiles' ? <PercentileRankings myId={profile.id} isCoach={isCoach} /> : <GameStatsHub myId={profile.id} isCoach={isCoach} />}
    </div>
  )
}
