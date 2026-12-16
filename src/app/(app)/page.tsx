'use client'

import RsvpPrompt from '@/components/RsvpPrompt'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, canLogDay, localDate, prettyDate } from '@/lib/training'
import { useProfile } from '@/components/shell/AppShell'
import NotificationSetup from '@/components/NotificationSetup'
import AnnouncementsFeed from '@/components/AnnouncementsFeed'
import TeamPrFeed from '@/components/TeamPrFeed'
import CoachHome from '@/components/coach/CoachHome'
import DayPlan from '@/components/DayPlan'
import TeamLogFeed from '@/components/coach/TeamLogFeed'
import AppUseBoard from '@/components/coach/AppUseBoard'
import ClassStandings from '@/components/points/ClassStandings'
import BodyWeightCard from '@/components/wellness/BodyWeightCard'
import ViewAsPicker from '@/components/shell/ViewAsPicker'
import StreakCard from '@/components/points/StreakCard'
import FocusLine from '@/components/plan/FocusLine'
import ParentHome from '@/components/parent/ParentHome'
import { StaffHome } from '@/components/staff/StaffSchedule'

export default function HomePage() {
  const { profile, isCoach, isStaff, isParent, viewAs } = useProfile()
  const [pointsKey, setPointsKey] = useState(0)
  const [day, setDay] = useState(localDate())

  if (isParent) return <ParentHome />
  if (isStaff)
    return (
      <div className="space-y-4">
        <ViewAsPicker />
        <StaffHome topSlot={<AnnouncementsFeed limit={3} dismissible />} />
        <NotificationSetup />
      </div>
    )

  if (isCoach) {
    return (
      <div className="space-y-4">
        <div className="lg:hidden">
          <div className="text-xs font-bold text-slate-500">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Welcome back, {profile.full_name.split(' ').slice(-1)[0]}</h1>
        </div>
        <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-3 lg:gap-6 lg:items-start">
          <div className="lg:hidden">
            <ViewAsPicker />
          </div>
          <div className="space-y-4 lg:col-span-2">
            <NotificationSetup />
            <CoachHome />
          </div>
          <div className="space-y-4">
            <div className="hidden lg:block">
              <ViewAsPicker />
            </div>
            <ClassStandings coach />
            <AppUseBoard />
            <TeamPrFeed limit={3} />
            <TeamLogFeed />
            <AnnouncementsFeed limit={2} dismissible />
          </div>
        </div>
      </div>
    )
  }

  // Player Home, in Coach's order: date + greeting → Announcements → Streak → Day plan (with points and the readiness check-in) → Class Cup → Body weight by week
  const today = localDate()
  const isToday = day === today
  const refresh = () => setPointsKey((n) => n + 1)
  return (
    <div className="space-y-4">
      <PlayerGreeting
        name={profile.full_name.split(' ')[0]}
        day={day}
        isToday={isToday}
        isFuture={day > today}
        canLog={canLogDay(day, today)}
        onBack={() => setDay((d) => addDays(d, -1))}
        onForward={() => setDay((d) => addDays(d, 1))}
        onToday={() => setDay(today)}
        alumni={!!profile.is_alumni}
      />
      {!viewAs.active && <NotificationSetup hideWhenOn />}
      {!profile.is_alumni && <AnnouncementsFeed limit={3} dismissible />}
      {!profile.is_alumni && <RsvpPrompt />}
      <FocusLine athleteId={profile.id} />
      {!profile.is_alumni && <StreakCard athleteId={profile.id} refreshKey={pointsKey} />}
      <DayPlan athleteId={profile.id} date={day} refreshKey={pointsKey} onChange={refresh} alumni={!!profile.is_alumni} />
      {!profile.is_alumni && <ClassStandings myClass={profile.grad_year} />}
      <BodyWeightCard athleteId={profile.id} date={day} key={day} />
    </div>
  )
}

/** Player Home header: the day being shown (step any direction to view; logging stays limited to today and the past week) and a short greeting. */
function PlayerGreeting({
  name,
  day,
  isToday,
  isFuture,
  canLog,
  onBack,
  onForward,
  onToday,
  alumni = false,
}: {
  alumni?: boolean
  name: string
  day: string
  isToday: boolean
  isFuture: boolean
  canLog: boolean
  onBack: () => void
  onForward: () => void
  onToday: () => void
}) {
  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  return (
    <div>
      <div className="flex items-center gap-1 -ml-1.5">
        <button type="button" onClick={onBack} aria-label="Previous day" className="gen-hit w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 disabled:opacity-30 cursor-pointer">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className={`text-xs font-bold ${isToday ? 'text-slate-500' : 'text-[#1746b8]'}`}>
          {prettyDate(day, { weekday: 'long', month: 'long', day: 'numeric' })}
        </div>
        <button type="button" onClick={onForward} aria-label="Next day" className="gen-hit w-8 h-8 rounded-xl flex items-center justify-center text-slate-500 disabled:opacity-30 cursor-pointer">
          <ChevronRight className="w-4 h-4" />
        </button>
        {!isToday && (
          <button type="button" onClick={onToday} className="ml-auto px-3 py-1.5 rounded-full bg-[#1746b8] text-white text-[11px] font-extrabold cursor-pointer">
            Back to Today
          </button>
        )}
      </div>
      <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">{isToday ? `${hello}, ${name}` : isFuture ? 'Looking Ahead' : canLog ? 'Catching Up?' : 'Looking Back'}</h1>
      <p className="text-sm font-semibold text-slate-500">
        {alumni
          ? isToday
            ? 'Here’s what Coach sent you today.'
            : canLog && !isFuture
              ? 'Log anything you forgot for this day.'
              : isFuture
                ? 'Here’s what’s planned.'
                : 'This day is past the 7-day window, so it’s view only.'
          : isToday
          ? 'Stack your points today and keep the streak alive.'
          : isFuture
            ? 'Here’s what’s planned. You can check things off once the day comes.'
            : canLog
              ? 'Check off anything you forgot to log for this day. It counts toward your points.'
              : 'This day is past the 7-day window, so it’s view only.'}
      </p>
    </div>
  )
}
