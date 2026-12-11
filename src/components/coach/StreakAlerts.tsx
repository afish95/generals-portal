'use client'

import { useEffect, useState } from 'react'
import { Trophy } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { prettyDate } from '@/lib/training'
import { useProfile } from '@/components/shell/AppShell'
import { SwipeRow, useDismissals } from '@/components/Dismissible'

type Award = { id: number; athlete_id: string; achieved_on: string; days: number; profiles: { full_name: string } | null }

/** Coach Home: players who recently reached a perfect-points streak goal (14, 30, 60, 90…). */
export default function StreakAlerts({ compact = false }: { compact?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const [awards, setAwards] = useState<Award[]>([])
  const { profile } = useProfile()
  const { dismissed, dismiss } = useDismissals('streak_award', profile.id)

  useEffect(() => {
    let cancelled = false
    const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)
    createClient()
      .from('streak_awards')
      .select('id, athlete_id, achieved_on, days, profiles(full_name)')
      .gte('achieved_on', since)
      .order('achieved_on', { ascending: false })
      .then(({ data }) => {
        if (!cancelled) setAwards((data as unknown as Award[]) || [])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const shown = dismissed ? awards.filter((a) => !dismissed.has(a.id)) : []
  if (shown.length === 0) return null
  if (compact && !expanded)
    return (
      <button type="button" onClick={() => setExpanded(true)} className="w-full rounded-2xl bg-gradient-to-br from-[#0f2a6e] to-[#1746b8] px-4 py-2.5 text-white flex items-center gap-2 cursor-pointer">
        <Trophy className="w-4 h-4 text-amber-300" />
        <span className="text-xs font-extrabold flex-1 text-left">{shown.length} Streak Alert{shown.length === 1 ? '' : 's'}</span>
        <span className="text-[11px] font-bold text-blue-200">View</span>
      </button>
    )
  return (
    <section className="rounded-3xl bg-gradient-to-br from-[#0f2a6e] to-[#1746b8] p-4 text-white shadow-md space-y-2">
      <div className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-amber-300">Streak Alerts</div>
      <ul className="space-y-1.5">
        {shown.map((a) => (
          <li key={a.id}>
            <SwipeRow dark onDismiss={() => dismiss([a.id])}>
            <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4 text-white" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-extrabold truncate">{a.profiles?.full_name ?? 'A player'} · {a.days}-day perfect streak</div>
              <div className="text-[10px] font-semibold text-blue-200">{prettyDate(a.achieved_on)} · congrats message sent</div>
            </div>
            </div>
            </SwipeRow>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Coach Home: confetti pop-up the first time a coach opens Home after a player reaches a streak goal (14, 30, 60, 90…). */
export function StreakMilestonePopup() {
  const { profile, viewAs } = useProfile()
  const [fresh, setFresh] = useState<Award[]>([])
  const key = `generals.coach.streakSeen.${profile.id}`
  useEffect(() => {
    if (viewAs.active) return
    let cancelled = false
    let seen = 0
    try {
      seen = Number(localStorage.getItem(key) || 0)
    } catch {}
    const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)
    createClient()
      .from('streak_awards')
      .select('id, athlete_id, achieved_on, days, profiles(full_name)')
      .gte('achieved_on', since)
      .gt('id', seen)
      .order('days', { ascending: false })
      .then(({ data }) => {
        const list = (data as unknown as Award[]) || []
        if (cancelled || !list.length) return
        // First time on this device: don't replay the whole week, just remember where we are
        if (!seen && list.length > 3) {
          try {
            localStorage.setItem(key, String(Math.max(...list.map((a) => a.id))))
          } catch {}
          return
        }
        setFresh(list)
      })
    return () => {
      cancelled = true
    }
  }, [key, viewAs.active])
  if (!fresh.length) return null
  const close = () => {
    try {
      localStorage.setItem(key, String(Math.max(...fresh.map((a) => a.id))))
    } catch {}
    setFresh([])
  }
  const pieces = Array.from({ length: 36 }, (_, i) => ({
    left: (i * 53) % 100,
    delay: (i % 9) * 0.12,
    duration: 2.2 + ((i * 7) % 10) / 10,
    color: ['#fbbf24', '#f97316', '#ffffff', '#60a5fa', '#34d399'][i % 5],
    size: 6 + (i % 3) * 3,
  }))
  return (
    <button type="button" onClick={close} className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0b1f55]/70 backdrop-blur-[2px] px-6 cursor-pointer">
      {pieces.map((p, i) => (
        <span key={i} className="absolute top-0 animate-gen-confetti rounded-sm" style={{ left: `${p.left}%`, width: p.size, height: p.size * 1.6, background: p.color, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s` }} />
      ))}
      <div className="relative w-full max-w-xs rounded-3xl bg-gradient-to-br from-[#0f2a6e] to-[#1746b8] border border-amber-300/50 p-6 text-center text-white shadow-2xl animate-gen-burst">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center shadow-lg shadow-orange-500/50">
          <Trophy className="w-9 h-9 text-white" />
        </div>
        <div className="mt-3 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300">Streak Goal Reached</div>
        <ul className="mt-2 space-y-1">
          {fresh.slice(0, 6).map((a) => (
            <li key={a.id} className="text-base font-black leading-tight">
              {a.profiles?.full_name ?? 'A player'} <span className="text-amber-300">· {a.days} days</span>
            </li>
          ))}
          {fresh.length > 6 && <li className="text-xs font-bold text-blue-200">+{fresh.length - 6} more</li>}
        </ul>
        <p className="text-xs text-blue-100 mt-2">Every daily point, every day. A congrats message was sent to {fresh.length === 1 ? 'them' : 'each player'}.</p>
        <div className="mt-4 text-[10px] font-bold text-blue-200">Tap to Continue</div>
      </div>
    </button>
  )
}
