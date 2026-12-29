'use client'

import { openPlayerCard } from '@/components/player/PlayerCardHost'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, Gauge, LogOut } from 'lucide-react'
import { GUEST_ID, isGuest, testFirst } from '@/lib/guest'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import { PageTitle } from '@/components/ui'
import NotificationSetup from '@/components/NotificationSetup'
import ThoughtOfWeek from '@/components/ThoughtOfWeek'
import SocialLinks from '@/components/SocialLinks'
import ChangePassword from '@/components/ChangePassword'
import { signOutSafely } from '@/components/OfflineStatus'
import InviteParentCard from '@/components/parent/InviteParentCard'
import TrainingTools from '@/components/training/TrainingTools'
import { CalendarSync, MyTeams } from '@/components/staff/StaffExtras'
import ToolRunnerSheet from '@/components/training/ToolRunnerSheet'
import { useEffect, useState } from 'react'

export default function OtherPage() {
  const { profile, isCoach, isStaff, isParent, family, viewAs } = useProfile()
  const router = useRouter()
  const [running, setRunning] = useState<{ scriptId: number; title: string } | null>(null)
  const [toolsKey, setToolsKey] = useState(0)
  // Coaches run a pen for a player; everything saves to that player's profile
  const [players, setPlayers] = useState<{ id: string; full_name: string; is_alumni?: boolean }[]>([])
  const [toolPlayer, setToolPlayer] = useState('')
  useEffect(() => {
    if (!isCoach) return
    createClient()
      .from('profiles')
      .select('id, full_name, is_alumni')
      .eq('role', 'player')
      .eq('is_active', true)
      .order('full_name')
      .then(({ data }) => setPlayers(data || []))
  }, [isCoach])
  const toolPlayerName = isGuest(toolPlayer) ? 'Guest' : players.find((p) => p.id === toolPlayer)?.full_name
  const { test, rest } = testFirst(players)

  const signOut = async () => {
    if (await signOutSafely()) router.replace('/login')
  }

  return (
    <div className="space-y-4">
      <div className={isCoach && !isStaff ? 'lg:hidden' : ''}>
        <PageTitle title="Other" />
      </div>
      <div className={isCoach && !isStaff ? 'space-y-4 lg:space-y-0 lg:columns-2 lg:gap-5 lg:[&>*]:break-inside-avoid lg:[&>*]:mb-5' : 'space-y-4'}>
      <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs">
        <div className="text-sm font-extrabold text-slate-900">{profile.full_name}</div>
        <div className="text-xs font-semibold text-slate-500">
          {isParent ? `Parent · ${family.kids.map((k) => k.full_name).join(', ') || 'No player connected'}` : `@${profile.username} · ${isCoach ? 'Coach' : 'Player'}`}
        </div>
        {!isCoach && !isParent && (
          <button type="button" onClick={() => openPlayerCard(profile.id)} className="mt-3 w-full py-2.5 rounded-xl bg-[#1558A2] text-white text-sm font-extrabold flex items-center justify-center gap-1 cursor-pointer">
            My Player Card <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </section>
      {!isCoach && !isParent && !viewAs.active && <InviteParentCard />}
      {isStaff && <MyTeams />}
      {!isParent && !viewAs.active && !profile.is_alumni && <CalendarSync />}
      {!isParent && !isStaff && (
      <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#1746b8] flex items-center justify-center shrink-0">
            <Gauge className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-slate-900">Benchmark Report</div>
            <div className="text-xs font-medium text-slate-500">See how your numbers stack up against high school and college players.</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(['hitter', 'pitcher'] as const).map((k) => (
            <Link key={k} href={`/benchmark?kind=${k}`} className="py-2.5 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold flex items-center justify-center gap-1">
              {k === 'hitter' ? 'Hitter Report' : 'Pitcher Report'} <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          ))}
        </div>
      </section>
      )}
      {/* Coaches run the bullpen tools for a chosen player */}
      {isCoach && !isStaff && !viewAs.active && (
        <section className="space-y-2">
          <div className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs">
            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400" htmlFor="tool-player">
              Training Tools · Player
            </label>
            <select id="tool-player" value={toolPlayer} onChange={(e) => setToolPlayer(e.target.value)} className="mt-1.5 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold bg-white">
              <option value="">Choose a player…</option>
              <option value={GUEST_ID}>Guest (not saved)</option>
              {test && <option value={test.id}>Test Player (only you see it)</option>}
              {rest.filter((p) => !p.is_alumni).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
              {rest.some((p) => p.is_alumni) && (
                <optgroup label="Alumni">
                  {rest.filter((p) => p.is_alumni).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {!toolPlayer && <p className="text-xs text-slate-500 mt-1.5">Pick who is throwing. The session saves to their profile.</p>}
          </div>
          {toolPlayer && <TrainingTools key={toolPlayer} athleteId={toolPlayer} refreshKey={toolsKey} onStart={(scriptId, title) => setRunning({ scriptId, title: `${title} · ${toolPlayerName}` })} />}
        </section>
      )}
      {/* two columns on a coach's computer */}
      {running && (
        <ToolRunnerSheet
          playerId={isCoach ? toolPlayer : profile.id}
          scriptId={running.scriptId}
          title={running.title}
          onClose={() => setRunning(null)}
          onSaved={() => setToolsKey((k) => k + 1)}
        />
      )}
      {!profile.is_alumni && <ThoughtOfWeek />}
      <SocialLinks />
      {viewAs.active ? (
        <button type="button" onClick={viewAs.exit} className="w-full py-3 rounded-2xl bg-amber-400 text-amber-950 text-sm font-extrabold cursor-pointer">
          Exit Player View
        </button>
      ) : (
      <>
      <ChangePassword minLength={isParent ? 8 : 6} />
      <NotificationSetup />
      <button
        type="button"
        onClick={signOut}
        className="w-full py-3 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-red-600 flex items-center justify-center gap-2 cursor-pointer"
      >
        <LogOut className="w-4 h-4" /> Sign Out
      </button>
      </>
      )}
      </div>
    </div>
  )
}
