'use client'

import { StaffScheduleList } from '@/components/staff/StaffSchedule'
import { useEffect, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { EventSheet } from '@/components/parts'
import type { Group } from '@/lib/training'
import ScheduleCalendarView from '@/components/ScheduleCalendarView'
import UpcomingEvents from '@/components/calendar/UpcomingEvents'
import DayPlan from '@/components/DayPlan'
import ParentDay from '@/components/parent/ParentDay'
import { NoPlayer } from '@/components/parent/ParentHome'
import { useProfile } from '@/components/shell/AppShell'
import { localDate } from '@/lib/training'

export default function CalendarPage() {
  const { isStaff } = useProfile()
  // Staff coaches get a simple list of what they're attached to, with Present / Absent
  return isStaff ? <StaffScheduleList /> : <FullCalendar />
}

function FullCalendar() {
  const { profile, isCoach, isParent, family } = useProfile()
  const [refreshKey, setRefreshKey] = useState(0)
  const [calKey, setCalKey] = useState(0)
  const [adding, setAdding] = useState<string | null>(null)
  const [groups, setGroups] = useState<Group[]>([])
  const [msg, setMsg] = useState<string | null>(null)
  const canAdd = isCoach
  useEffect(() => {
    if (!canAdd) return
    createClient()
      .from('team_groups')
      .select('*')
      .order('sort_order')
      .then(({ data }) => setGroups((data as Group[]) || []))
  }, [canAdd])
  if (isParent) {
    if (!family.child) return <NoPlayer />
    return (
      <div className="space-y-4">
        <ScheduleCalendarView
          key={family.child.id}
          today={localDate()}
          initialEvents={[]}
          athleteId={family.child.id}
          eventsOnly
          renderDay={(date) => <ParentDay childId={family.child!.id} date={date} />}
        />
        <UpcomingEvents key={`up-${family.child.id}`} athleteId={family.child.id} />
      </div>
    )
  }
  return (
    <>
    <ScheduleCalendarView
      today={localDate()}
      initialEvents={[]}
      athleteId={isCoach ? undefined : profile.id}
      alumni={!isCoach && !!profile.is_alumni}
      refreshKey={calKey}
      renderDay={(date) => (
        <>
        {canAdd && (
          <div className="flex items-center gap-2 mb-2">
            <button type="button" onClick={() => setAdding(date)} className="px-3 py-2 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer">
              <CalendarPlus className="w-4 h-4" /> Add Event
            </button>
            {msg && <span className="text-xs font-bold text-emerald-700">{msg}</span>}
          </div>
        )}
        <DayPlan
          athleteId={profile.id}
          alumni={!isCoach && !!profile.is_alumni}
          date={date}
          isCoach={isCoach}
          showHeader={false}
          refreshKey={refreshKey}
          onChange={() => setRefreshKey((n) => n + 1)}
        />
        </>
      )}
    />
    {(isCoach || !profile.is_alumni) && (
      <div className="mt-4">
        <UpcomingEvents athleteId={isCoach ? undefined : profile.id} refreshKey={calKey} />
      </div>
    )}
    {adding && (
      <EventSheet
        row={null}
        groups={groups}
        initialDate={adding}
        onClose={() => setAdding(null)}
        onSaved={(m) => {
          setAdding(null)
          setMsg(m)
          setCalKey((k) => k + 1)
          setRefreshKey((n) => n + 1)
        }}
      />
    )}
    </>
  )
}
