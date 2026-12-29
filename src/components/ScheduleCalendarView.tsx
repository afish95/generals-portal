'use client'

import { useScheduleVersion } from '@/components/EditEventButton'
import { useState, useEffect, useCallback, useRef } from 'react'
import { createClient } from '@/lib/supabase'
import { lastUser } from '@/lib/offline'
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, MapPin, Clock, CheckCircle2 } from 'lucide-react'
import WeekAgenda, { type AgendaWorkout } from '@/components/calendar/WeekAgenda'
import { KIND_STYLE, kindOf, mergeTeamLifts, visibleTo, type LiftWorkout, type ScheduleEvent } from '@/lib/schedule'

type CalendarDrill = {
  id: number
  phase: string
  drill_name: string
  sets: string | number | null
  reps: string | number | null
  scheduled_date: string
  notes?: string | null
  is_completed?: boolean
}

type CalendarEvent = ScheduleEvent

function formatDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export default function ScheduleCalendarView({
  today,
  initialEvents,
  renderDay,
  athleteId,
  eventsOnly = false,
  refreshKey = 0,
  alumni = false,
}: {
  /** Only his own workouts: no team events or team-wide days */
  alumni?: boolean
  /** Bump to reload events (e.g. after a coach adds one) */
  refreshKey?: number
  /** Parents: team events only (no workouts or training logs) */
  eventsOnly?: boolean
  today: string
  initialEvents: CalendarEvent[]
  /** Player whose workouts and logs to show (defaults to the signed-in user; coaches see every group when omitted) */
  athleteId?: string
  /** When given, the selected day's details are rendered by this (e.g. the Day plan) instead of the built-in list. */
  renderDay?: (date: string) => React.ReactNode
}) {
  const supabase = createClient()
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month')
  const [selectedDate, setSelectedDate] = useState<string>(today || formatDateKey(new Date()))
  const [currentMonth, setCurrentMonth] = useState<Date>(() => {
    const base = today ? new Date(today + 'T12:00:00') : new Date()
    return new Date(base.getFullYear(), base.getMonth(), 1)
  })

  const [monthDrills, setMonthDrills] = useState<CalendarDrill[]>([])
  const [events, setEvents] = useState<CalendarEvent[]>(initialEvents || [])
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({})
  const [workoutTitles, setWorkoutTitles] = useState<Record<string, string>>({})
  const [weekWorkouts, setWeekWorkouts] = useState<AgendaWorkout[]>([])
  const [hiddenKinds, setHiddenKinds] = useState<Set<string>>(new Set())
  const [groupNames, setGroupNames] = useState<Map<number, string>>(new Map())
  const [myGroups, setMyGroups] = useState<Set<number> | null>(null)
  const scheduleV = useScheduleVersion()

  useEffect(() => {
    if (initialEvents?.length) setEvents(initialEvents)
  }, [initialEvents])

  const [loadState, setLoadState] = useState<'loading' | 'ok' | 'error'>('loading')

  const loadRangeData = useCallback(async () => {
    const y = currentMonth.getFullYear()
    const m = currentMonth.getMonth()
    const start = formatDateKey(new Date(y, m, -7))
    const end = formatDateKey(new Date(y, m + 1, 14))
    setLoadState('loading')
    try {
      // Events and workouts load together and show first; drill details (only for the built-in day list) come after.
      // Parents (eventsOnly) only get the lifting program, for Team Lift days
      let wq = supabase
        .from('workouts')
        .select('id, title, workout_date, group_id, sort_order, intent, program_kind, start_time, end_time, location, location_url, notes')
        .eq('paused', false)
        .gte('workout_date', start)
        .lte('workout_date', end)
        .order('sort_order', { ascending: true })
      if (eventsOnly) wq = wq.eq('program_kind', 'lifting')
      const [{ data: workoutRows, error: wErr }, { data: eventRows, error: eErr }, { data: groupRows }, gmRes] = await Promise.all([
        wq,
        supabase.from('team_schedule').select('*').gte('event_date', start).lte('event_date', end).order('event_date', { ascending: true }),
        supabase.from('team_groups').select('id, name'),
        athleteId ? supabase.from('group_members').select('group_id').eq('athlete_id', athleteId) : Promise.resolve({ data: null }),
      ])
      if (wErr && eErr) throw wErr
      let wList = (workoutRows as AgendaWorkout[]) || []
      let mine: Set<number> | null = null
      if (athleteId) {
        mine = new Set((((gmRes as { data: { group_id: number }[] | null }).data) || []).map((g) => g.group_id))
        const mm = mine
        wList = wList.filter((w) => (w.group_id == null ? !alumni : mm.has(w.group_id)))
      }
      const gName = new Map(((groupRows as { id: number; name: string }[]) || []).map((g) => [g.id, g.name]))
      setMyGroups(mine)
      setWeekWorkouts(wList)
      setGroupNames(gName)
      const titles: Record<string, string> = {}
      wList.forEach((w) => {
        titles[`w${w.id}`] = w.group_id ? `${w.title} · ${gName.get(w.group_id) ?? 'Group'}` : w.title
      })
      setWorkoutTitles(titles)
      setEvents(mergeTeamLifts((alumni ? [] : (eventRows as CalendarEvent[]) || []).filter((e) => !e.is_cancelled), wList as unknown as LiftWorkout[]) as CalendarEvent[])
      setLoadState('ok')

      // The built-in day list needs each workout's drills; the Day Plan (renderDay) loads its own.
      if (renderDay) return setMonthDrills([])
      const wIds = wList.map((w) => w.id)
      const [{ data: itemRows }, { data: exRows }] = await Promise.all([
        wIds.length
          ? supabase.from('workout_items').select('id, workout_id, exercise_id, block_index, item_index, sets, reps, notes').in('workout_id', wIds)
          : Promise.resolve({ data: [] }),
        supabase.from('exercises').select('id, name'),
      ])
      const items = (itemRows as { id: number; workout_id: number; exercise_id: number; block_index: number; item_index: number; sets: number; reps: string | null; notes: string | null }[]) || []
      const { data: { user: authUser } } = await supabase.auth.getUser()
      const lu = authUser ? null : lastUser() // offline: last signed-in person
      const who = athleteId || authUser?.id || lu
      const loggedSets = new Map<number, number>()
      const itemIds = items.map((i) => i.id)
      for (let i = 0; who && i < itemIds.length; i += 300) {
        const { data: logRows } = await supabase.from('set_logs').select('workout_item_id').eq('athlete_id', who).in('workout_item_id', itemIds.slice(i, i + 300))
        for (const l of (logRows as { workout_item_id: number }[]) || []) loggedSets.set(l.workout_item_id, (loggedSets.get(l.workout_item_id) || 0) + 1)
      }
      const exName = new Map(((exRows as { id: number; name: string }[]) || []).map((e) => [e.id, e.name]))
      const byWorkout = new Map(wList.map((w) => [w.id, w]))
      setMonthDrills(
        items
          .sort((a, b) => a.workout_id - b.workout_id || a.block_index - b.block_index || a.item_index - b.item_index)
          .map((i) => ({
            id: i.id,
            phase: `w${i.workout_id}`,
            drill_name: exName.get(i.exercise_id) ?? 'Drill',
            sets: i.sets,
            reps: i.reps,
            scheduled_date: byWorkout.get(i.workout_id)?.workout_date ?? '',
            notes: i.notes,
            is_completed: (loggedSets.get(i.id) || 0) >= i.sets,
          }))
      )
    } catch {
      setLoadState('error')
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMonth, supabase, athleteId, eventsOnly, alumni, refreshKey, scheduleV])

  useEffect(() => {
    loadRangeData()
  }, [loadRangeData])

  const toggleCard = (key: string) => {
    setExpandedCards((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  // ---- swipe between months/weeks
  const [swipeX, setSwipeX] = useState(0)
  const [swipeAnim, setSwipeAnim] = useState(false)
  const swipe = useRef<{ x: number; y: number; t: number; dir: 'h' | 'v' | null; w: number } | null>(null)
  const swiped = useRef(false)
  const swipeStart = (e: React.TouchEvent) => {
    if (swipeAnim) return
    const t = e.touches[0]
    swipe.current = { x: t.clientX, y: t.clientY, t: Date.now(), dir: null, w: (e.currentTarget as HTMLElement).clientWidth || 320 }
    swiped.current = false
  }
  const swipeMove = (e: React.TouchEvent) => {
    const s0 = swipe.current
    if (!s0) return
    const t = e.touches[0]
    const dx = t.clientX - s0.x
    const dy = t.clientY - s0.y
    if (!s0.dir && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) s0.dir = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'
    if (s0.dir !== 'h') return
    swiped.current = true
    setSwipeX(dx)
  }
  const swipeEnd = () => {
    const s0 = swipe.current
    swipe.current = null
    if (!s0 || s0.dir !== 'h') return setSwipeX(0)
    const dx = swipeX
    const fast = Math.abs(dx) / Math.max(1, Date.now() - s0.t) > 0.5
    if (Math.abs(dx) < s0.w * 0.22 && !(fast && Math.abs(dx) > 30)) {
      setSwipeAnim(true)
      setSwipeX(0)
      setTimeout(() => setSwipeAnim(false), 230)
      return
    }
    const next = dx < 0
    setSwipeAnim(true)
    setSwipeX(next ? -s0.w : s0.w) // slide out
    setTimeout(() => {
      if (next) navigateNext()
      else navigatePrev()
      setSwipeAnim(false)
      setSwipeX(next ? s0.w : -s0.w) // new month starts off the other side…
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          setSwipeAnim(true)
          setSwipeX(0) // …and slides in
          setTimeout(() => setSwipeAnim(false), 230)
        })
      )
    }, 200)
  }
  // A swipe isn't a tap on a day
  const swipeClick = (e: React.MouseEvent) => {
    if (swiped.current) {
      e.stopPropagation()
      e.preventDefault()
      swiped.current = false
    }
  }

  const navigatePrev = () => {
    if (viewMode === 'month') {
      setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))
    } else {
      const d = new Date(selectedDate + 'T12:00:00')
      d.setDate(d.getDate() - 7)
      setSelectedDate(formatDateKey(d))
      setCurrentMonth(new Date(d.getFullYear(), d.getMonth(), 1))
    }
  }

  const navigateNext = () => {
    if (viewMode === 'month') {
      setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))
    } else {
      const d = new Date(selectedDate + 'T12:00:00')
      d.setDate(d.getDate() + 7)
      setSelectedDate(formatDateKey(d))
      setCurrentMonth(new Date(d.getFullYear(), d.getMonth(), 1))
    }
  }

  const visibleDays: { date: Date; inCurrentMonth: boolean }[] = []
  if (viewMode === 'month') {
    const y = currentMonth.getFullYear()
    const m = currentMonth.getMonth()
    const firstDow = new Date(y, m, 1).getDay()
    const daysInMonth = new Date(y, m + 1, 0).getDate()
    for (let i = firstDow - 1; i >= 0; i--) {
      visibleDays.push({ date: new Date(y, m, -i), inCurrentMonth: false })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      visibleDays.push({ date: new Date(y, m, d), inCurrentMonth: true })
    }
    while (visibleDays.length % 7 !== 0) {
      const nextOffset = visibleDays.length - (firstDow + daysInMonth) + 1
      visibleDays.push({ date: new Date(y, m + 1, nextOffset), inCurrentMonth: false })
    }
  } else {
    const sel = new Date(selectedDate + 'T12:00:00')
    const startOfWeek = new Date(sel)
    startOfWeek.setDate(sel.getDate() - sel.getDay())
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfWeek)
      d.setDate(startOfWeek.getDate() + i)
      visibleDays.push({ date: d, inCurrentMonth: d.getMonth() === currentMonth.getMonth() })
    }
  }

  const monthLabel = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  // Category filter (legend chips): everything shows each time the calendar opens
  const shownEvents = events.filter((e) => visibleTo(e, myGroups) && !hiddenKinds.has(kindOf(e.event_type)))
  const shownWorkouts = weekWorkouts.filter((w) => !hiddenKinds.has(w.program_kind === 'lifting' ? 'lift' : 'training'))
  const selectedDayEvents = shownEvents.filter((e) => e.event_date === selectedDate)
  const selectedDayDrills = monthDrills.filter((d) => d.scheduled_date === selectedDate)
  const groupedPhases = Array.from(new Set(selectedDayDrills.map((d) => d.phase))).map((phase) => ({
    phase,
    items: selectedDayDrills.filter((d) => d.phase === phase),
  }))

  return (
    <section className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_350px] lg:gap-5 lg:items-start">
      <div className="@container bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between gap-1 @[340px]:gap-2 mb-4">
          <div className="flex items-center @[340px]:gap-2 min-w-0">
            <button type="button" onClick={navigatePrev} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="text-sm @[340px]:text-base font-extrabold text-slate-900 min-w-[104px] @[340px]:min-w-[135px] text-center whitespace-nowrap">{monthLabel}</h2>
            <button type="button" onClick={navigateNext} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-2 @[340px]:px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                viewMode === 'month' ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-2 @[340px]:px-3 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                viewMode === 'week' ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Week
            </button>
          </div>
        </div>

        {/* Legend doubles as the filter: tap a category to hide or show it */}
        {!alumni && (
        <div className={`grid ${eventsOnly ? 'grid-cols-4' : 'grid-cols-5'} gap-1 mb-1`}>
          {(eventsOnly ? (['game', 'practice', 'lift', 'program'] as const) : (['game', 'practice', 'lift', 'program', 'training'] as const)).map((k) => {
            const off = hiddenKinds.has(k)
            return (
              <button
                key={k}
                type="button"
                aria-pressed={!off}
                onClick={() => setHiddenKinds((h) => { const n = new Set(h); if (off) n.delete(k); else n.add(k); return n })}
                className={`min-w-0 h-7 px-0.5 rounded-full border text-[9px] min-[360px]:text-[10px] font-bold tracking-tight flex items-center justify-center gap-[3px] cursor-pointer whitespace-nowrap overflow-hidden ${off ? 'bg-white border-slate-200 text-slate-400 line-through' : 'bg-slate-50 border-slate-200 text-slate-700'}`}
              >
                <span className={`w-1.5 h-1.5 shrink-0 rounded-full inline-block ${off ? 'bg-slate-300' : KIND_STYLE[k].dot}`} />
                {KIND_STYLE[k].label}
              </button>
            )
          })}
        </div>
        )}
        <div className="h-5 mb-1.5 flex justify-center">
          {hiddenKinds.size > 0 && (
            <button type="button" onClick={() => setHiddenKinds(new Set())} className="px-2 text-[10px] font-extrabold text-[#1746b8] cursor-pointer">Show All</button>
          )}
        </div>

        {loadState === 'error' && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
            <span className="text-xs font-bold text-amber-900">Couldn’t load the calendar.</span>
            <button type="button" onClick={() => loadRangeData()} className="px-3 py-1.5 rounded-lg bg-[#1746b8] text-white text-xs font-extrabold cursor-pointer">Retry</button>
          </div>
        )}
        {loadState === 'loading' && <div className="mb-2 h-1 rounded-full bg-slate-100 overflow-hidden"><div className="h-full w-1/3 bg-[#1746b8]/40 animate-pulse" /></div>}
        <div className="grid grid-cols-7 text-center text-[11px] font-bold text-slate-400 pb-2">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
            <div key={day}>{day}</div>
          ))}
        </div>

        {/* Swipe left/right to change month (or week). The grid follows the finger, then slides to the next one. */}
        <div className="overflow-hidden" style={{ touchAction: 'pan-y' }} onTouchStart={swipeStart} onTouchMove={swipeMove} onTouchEnd={swipeEnd} onTouchCancel={swipeEnd} onClickCapture={swipeClick}>
        <div className="grid grid-cols-7 gap-y-1.5 text-center will-change-transform" style={{ transform: `translateX(${swipeX}px)`, transition: swipeAnim ? 'transform 220ms ease-out' : 'none' }}>
          {visibleDays.map(({ date, inCurrentMonth }) => {
            const key = formatDateKey(date)
            const isSelected = key === selectedDate
            const isToday = key === today
            const kinds = Array.from(new Set(shownEvents.filter((e) => e.event_date === key).map((e) => kindOf(e.event_type))))
            if (!kinds.includes('lift') && shownWorkouts.some((w) => w.workout_date === key && w.program_kind === 'lifting')) kinds.push('lift')
            const dayWorkouts = shownWorkouts.filter((w) => w.workout_date === key && w.program_kind !== 'lifting')
            const hasWorkout = dayWorkouts.length > 0
            const dayEvents = shownEvents.filter((e) => e.event_date === key)
            const labels = [
              ...dayEvents.map((e) => ({ t: e.title, k: kindOf(e.event_type) })),
              ...[...new Set(dayWorkouts.map((w) => w.title))].map((t) => ({ t, k: 'training' as const })),
            ]

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDate(key)}
                className="flex flex-col items-center justify-start py-1.5 sm:min-h-[76px] rounded-xl hover:bg-slate-50 transition cursor-pointer min-w-0"
              >
                <span
                  className={`w-8 h-8 flex items-center justify-center rounded-full text-xs font-extrabold transition ${
                    isSelected
                      ? 'bg-[#1746b8] text-white shadow-sm'
                      : isToday
                      ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300'
                      : inCurrentMonth
                      ? 'text-slate-900'
                      : 'text-slate-300'
                  }`}
                >
                  {date.getDate()}
                </span>
                <div className="flex items-center justify-center gap-1 h-2 mt-1">
                  {kinds.map((k) => <span key={k} className={`w-1.5 h-1.5 rounded-full ${KIND_STYLE[k].dot}`} />)}
                  {hasWorkout && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                </div>
                {/* Wider screens: the day's events and workouts by name */}
                <div className="hidden sm:block w-full px-0.5 mt-0.5 space-y-px text-left">
                  {labels.slice(0, 2).map((l, i) => (
                    <div key={i} className={`gen-exact truncate rounded px-1 text-[9px] lg:text-[11px] leading-[14px] lg:leading-[17px] font-bold ${KIND_STYLE[l.k].block} ${KIND_STYLE[l.k].text}`}>{l.t}</div>
                  ))}
                  {labels.length > 2 && <div className="px-1 text-[9px] font-bold text-slate-400">+{labels.length - 2} more</div>}
                </div>
              </button>
            )
          })}
        </div>
        </div>
      </div>

      {viewMode === 'week' ? (
        <div className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">Week of {visibleDays[0].date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</h3>
          <WeekAgenda
            days={visibleDays.map((v) => formatDateKey(v.date))}
            today={today}
            events={shownEvents}
            workouts={shownWorkouts}
            groups={groupNames}
            isCoach={!athleteId}
            onPickDay={(d) => {
              setSelectedDate(d)
              setViewMode('month')
            }}
          />
        </div>
      ) : renderDay ? (
        <div className="space-y-2 lg:sticky lg:top-24">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
            {eventsOnly ? 'Schedule' : 'Day Plan'} · {new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
          </h3>
          {renderDay(selectedDate)}
        </div>
      ) : (
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Schedule for {new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
          </h3>
          <span className="text-[11px] font-bold text-slate-400">
            {selectedDayEvents.length + groupedPhases.length} Items
          </span>
        </div>

        {selectedDayEvents.length === 0 && groupedPhases.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs font-semibold text-slate-500">
            No games, practices, or throwing blocks scheduled for this day.
          </div>
        )}

        {selectedDayEvents.map((ev) => {
          const cardKey = `ev-${ev.id}`
          const isOpen = !!expandedCards[cardKey]
          return (
            <div key={cardKey} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="h-1.5 w-full bg-indigo-600" />
              <button
                type="button"
                onClick={() => toggleCard(cardKey)}
                className="w-full p-4 flex items-center justify-between text-left cursor-pointer hover:bg-slate-50/70 transition"
              >
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">{ev.event_type}</span>
                  <div className="text-sm font-extrabold text-slate-900 mt-0.5">{ev.title}</div>
                </div>
                <div className="flex items-center gap-2.5">
                  {ev.start_time && (
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {ev.start_time}
                    </span>
                  )}
                  {isOpen ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                </div>
              </button>
              {isOpen && (
                <div className="px-4 pb-4 pt-1 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                  {ev.start_time && (
                    <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-indigo-600" />
                      Start Time: {ev.start_time}
                    </div>
                  )}
                  {ev.location && (
                    <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                      <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                      Location: {ev.location}
                    </div>
                  )}
                  {ev.practice_plan ? (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 whitespace-pre-line">
                      <span className="font-extrabold text-slate-900 block mb-1">Itinerary / Notes:</span>
                      {ev.practice_plan}
                    </div>
                  ) : (
                    <p className="text-slate-400 italic">No additional notes listed.</p>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {groupedPhases.map((group) => {
          const cardKey = `phase-${group.phase}`
          const isOpen = !!expandedCards[cardKey]
          const phaseTitle = workoutTitles[group.phase] ?? group.phase.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
          return (
            <div key={cardKey} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="h-1.5 w-full bg-amber-500" />
              <button
                type="button"
                onClick={() => toggleCard(cardKey)}
                className="w-full p-4 flex items-center justify-between text-left cursor-pointer hover:bg-slate-50/70 transition"
              >
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600">Throwing &amp; Workout Block</span>
                  <div className="text-sm font-extrabold text-slate-900 mt-0.5">{phaseTitle}</div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                    {group.items.filter((d) => d.is_completed).length}/{group.items.length} Drills
                  </span>
                  {isOpen ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                </div>
              </button>
              {isOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2">
                  {group.items.map((drill) => (
                    <div key={drill.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">{drill.drill_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {drill.sets ? `${drill.sets} sets` : ''} {drill.reps ? `• ${drill.reps}` : ''}
                        </div>
                        {drill.notes && <div className="text-[11px] text-slate-600 mt-1">{drill.notes}</div>}
                      </div>
                      {drill.is_completed && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
      )}
    </section>
  )
}
