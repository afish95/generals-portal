'use client'

import EditEventButton, { useScheduleVersion } from '@/components/EditEventButton'
import { Grow } from '@/components/motion'
import DirectionsButton from '@/components/DirectionsButton'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { BellRing, CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, Dumbbell, Megaphone, Plus, Target, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { addDays, localDate, prettyDate, type Group, type Profile, type Workout } from '@/lib/training'
import { needsAttention, type Checkin } from '@/lib/wellness'
import KindLegend from '@/components/KindLegend'
import { kindOf, KIND_STYLE, minutesOf, timeRange, type ScheduleEvent, mergeTeamLifts, type LiftWorkout } from '@/lib/schedule'
import { INTENT_LABEL, INTENT_STYLE } from '@/lib/programs'
import { useOpponents } from '@/lib/opponents'
import { notifyPlayers } from '@/lib/notify'
import OpponentBadge from '@/components/OpponentBadge'
import BaseballIcon from '@/components/BaseballIcon'
import AthleteSheet from './AthleteSheet'
import BullpenReportSheet from '@/components/bullpen/BullpenReportSheet'
import StreakAlerts, { StreakMilestonePopup } from './StreakAlerts'
import ActionSheet from '@/components/library/ActionSheet'
import { readinessMeta } from '@/lib/wellness'

type Ev = ScheduleEvent & { is_cancelled?: boolean | null }
type WeekW = { id: number; title: string; workout_date: string; group_id: number | null; intent: Workout['intent']; program_kind?: string | null }
type PlanItem = {
  key: string
  title: string
  sub: string
  time: number
  icon: ReactNode
  stripe: string
  expected: Profile[]
  done: Set<string> | null
  edit: string
  /** players who answered Rest, and who did a different intensity (name → High/Med/Low) */
  rest?: Set<string>
  swaps?: Map<string, string>
  /** event rows: edit the event right here */
  ev?: { id: number; series_id?: string | null }
  opp?: number | null
  /** event place, for the Directions button */
  loc?: { location: string | null; location_url?: string | null }
  workoutId?: number
  /** every workout merged into this row (same title + intent, different groups) */
  workoutIds?: number[]
}
type Pen = { id: number; total_pitches: number; strikes_count: number; intended_hits_count: number; batters_faced: number | null; aheads_count: number | null; created_at: string }
const pct = (n: number, d: number | null | undefined) => (d ? Math.round((100 * n) / d) : 0)
/** Headline line for a finished bullpen: strike % plus hit-zone % (or ahead % for at-bat games). */
const penLine = (s: Pen) =>
  s.batters_faced ? `${pct(s.aheads_count ?? 0, s.batters_faced)}% Ahead · ${s.total_pitches}P` : `${pct(s.strikes_count, s.total_pitches)}% K · ${pct(s.intended_hits_count, s.total_pitches)}% Zone · ${s.total_pitches}P`

const weekStartOf = (d: string) => addDays(d, -new Date(`${d}T12:00:00`).getDay())
const DOW1 = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** Coach Home: day picker, the day at a glance (check-ins + the day's plan by group), needs a look, and this week. */
export default function CoachHome() {
  const today = localDate()
  const [day, setDay] = useState(today)
  const [players, setPlayers] = useState<Profile[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [members, setMembers] = useState<{ group_id: number; athlete_id: string }[]>([])
  const [checkins, setCheckins] = useState<Map<string, Checkin>>(new Map())
  const [flags, setFlags] = useState<Map<string, string | null>>(new Map())
  const [events, setEvents] = useState<Ev[]>([])
  const [workouts, setWorkouts] = useState<Workout[]>([])
  const [workoutDone, setWorkoutDone] = useState<Map<number, Set<string>>>(new Map())
  const [lift, setLift] = useState<{ done: Set<string>; rest: Set<string> }>({ done: new Set(), rest: new Set() })
  // Honest logging (Dec 16): who rested each workout, who did a different intensity, and who has rested 3+ days this week
  const [restByW, setRestByW] = useState<Map<number, Set<string>>>(new Map())
  const [swapByW, setSwapByW] = useState<Map<number, Map<string, string>>>(new Map())
  const [restWeek, setRestWeek] = useState<Map<string, number>>(new Map())
  const [perfect, setPerfect] = useState(0)
  const [pts, setPts] = useState<Map<string, { earned: number; available: number; missed: string[] }>>(new Map())
  const [glance, setGlance] = useState<'checkin' | 'perfect' | 'look' | null>(null)
  const [week, setWeek] = useState<{ events: Ev[]; workouts: WeekW[] }>({ events: [], workouts: [] })
  const [loaded, setLoaded] = useState(false)
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Profile | null>(null)
  const [nudged, setNudged] = useState<string | null>(null)
  const [penReport, setPenReport] = useState<number | null>(null)
  const [penMap, setPenMap] = useState<Map<string, Pen>>(new Map())
  const [rowNudged, setRowNudged] = useState<Map<string, string>>(new Map())
  const [version, setVersion] = useState(0)
  const scheduleV = useScheduleVersion()
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  const opponents = useOpponents()

  useEffect(() => {
    let cancelled = false
    const sb = createClient()
    const ws = weekStartOf(day)
    const we = addDays(ws, 6)
    const dayStart = new Date(`${day}T00:00:00`).toISOString()
    const dayEnd = new Date(`${addDays(day, 1)}T00:00:00`).toISOString()
    ;(async () => {
      const [p, g, m, c, f, ev, w, hl, pc, dp, wev, ww, rc, sws, dd] = await Promise.all([
        sb.from('profiles').select('id, username, full_name, role, position_group, grad_year, is_active, is_demo').eq('role', 'player').eq('is_active', true).eq('has_login', true).eq('is_alumni', false).order('full_name'),
        sb.from('team_groups').select('*').order('sort_order'),
        sb.from('group_members').select('group_id, athlete_id'),
        sb.from('daily_checkins').select('*').eq('check_date', day),
        sb.from('athlete_flags').select('athlete_id, reason'),
        sb.from('team_schedule').select('*').eq('event_date', day),
        sb.from('workouts').select('*').eq('workout_date', day).order('sort_order'),
        sb.from('habit_logs').select('athlete_id, status').eq('log_date', day).eq('habit', 'lift'),
        sb.from('plan_checks').select('athlete_id, item_id').eq('check_date', day).eq('item_type', 'workout'),
        sb.rpc('daily_points', { p_from: day, p_to: day }),
        sb.from('team_schedule').select('*').gte('event_date', ws).lte('event_date', we),
        sb.from('workouts').select('id, title, workout_date, group_id, intent, program_kind, start_time, end_time, location, location_url, notes').gte('workout_date', ws).lte('workout_date', we).order('sort_order'),
        sb.from('plan_checks').select('athlete_id, item_id').eq('check_date', day).in('item_type', ['rest', 'off_day']),
        sb.from('workout_swaps').select('athlete_id, workout_id, intent').eq('check_date', day),
        sb.rpc('daily_days', { p_from: addDays(day, -6), p_to: day }),
      ])
      const wl = (w.data as Workout[]) || []
      const ids = wl.map((x) => x.id)
      const { data: it } = ids.length ? await sb.from('workout_items').select('id, workout_id').in('workout_id', ids) : { data: [] }
      const items = (it as { id: number; workout_id: number }[]) || []
      const itemIds = items.map((i) => i.id)
      const [{ data: logs }, { data: bs }, { data: wt }] = await Promise.all([
        itemIds.length
          ? sb.from('set_logs').select('athlete_id, workout_item_id').in('workout_item_id', itemIds).gte('logged_at', dayStart).lt('logged_at', dayEnd)
          : Promise.resolve({ data: [] }),
        ids.length
          ? sb.from('bullpen_sessions').select('id, workout_id, script_id, player_id, total_pitches, strikes_count, intended_hits_count, batters_faced, aheads_count, created_at').or(`workout_id.in.(${ids.join(',')}),session_date.eq.${day}`).order('created_at', { ascending: false })
          : Promise.resolve({ data: [] }),
        ids.length ? sb.from('workout_tools').select('workout_id, script_id').in('workout_id', ids) : Promise.resolve({ data: [] }),
      ])
      if (cancelled) return
      const doneMap = new Map<number, Set<string>>()
      const add = (wid: number, a: string) => (doneMap.get(wid) || doneMap.set(wid, new Set()).get(wid)!).add(a)
      const itemToW = new Map(items.map((i) => [i.id, i.workout_id]))
      for (const l of (logs as { athlete_id: string; workout_item_id: number }[]) || []) {
        const wid = itemToW.get(l.workout_item_id)
        if (wid) add(wid, l.athlete_id)
      }
      for (const x of (pc.data as { athlete_id: string; item_id: number }[]) || []) add(x.item_id, x.athlete_id)
      const pens = new Map<string, Pen>()
      // A bullpen counts for a workout when it was run from that workout, or it's the same tool on the same day (players often start it from Training Tools).
      const toolW = new Map<number, number[]>()
      for (const t of (wt as { workout_id: number; script_id: number }[]) || []) (toolW.get(t.script_id) || toolW.set(t.script_id, []).get(t.script_id)!).push(t.workout_id)
      for (const x of (bs as (Pen & { workout_id: number | null; script_id: number | null; player_id: string })[]) || []) {
        const wids = x.workout_id != null && ids.includes(x.workout_id) ? [x.workout_id] : x.script_id != null ? toolW.get(x.script_id) || [] : []
        for (const wid of wids) {
          add(wid, x.player_id)
          const k = `${wid}:${x.player_id}`
          if (!pens.has(k)) pens.set(k, x)
        }
      }
      setPenMap(pens)
      const hls = (hl.data as { athlete_id: string; status: string }[]) || []
      setPlayers((p.data as Profile[]) || [])
      setGroups((g.data as Group[]) || [])
      setMembers((m.data as { group_id: number; athlete_id: string }[]) || [])
      setCheckins(new Map(((c.data as Checkin[]) || []).filter((x) => x.readiness != null).map((x) => [x.athlete_id, x])))
      setFlags(new Map(((f.data as { athlete_id: string; reason: string | null }[]) || []).map((x) => [x.athlete_id, x.reason])))
      setEvents(mergeTeamLifts(((ev.data as Ev[]) || []).filter((e) => !e.is_cancelled), (w.data as LiftWorkout[]) || []) as Ev[])
      setWorkouts(wl)
      setWorkoutDone(doneMap)
      const rb = new Map<number, Set<string>>()
      for (const x of (rc.data as { athlete_id: string; item_id: number }[]) || []) (rb.get(x.item_id) || rb.set(x.item_id, new Set()).get(x.item_id)!).add(x.athlete_id)
      setRestByW(rb)
      const sb2 = new Map<number, Map<string, string>>()
      for (const x of (sws.data as { athlete_id: string; workout_id: number; intent: string }[]) || []) (sb2.get(x.workout_id) || sb2.set(x.workout_id, new Map()).get(x.workout_id)!).set(x.athlete_id, x.intent)
      setSwapByW(sb2)
      const rw = new Map<string, number>()
      for (const x of (dd.data as { athlete_id: string; rest_day: boolean }[]) || []) if (x.rest_day) rw.set(x.athlete_id, (rw.get(x.athlete_id) || 0) + 1)
      setRestWeek(rw)
      setLift({ done: new Set(hls.filter((x) => x.status === 'done').map((x) => x.athlete_id)), rest: new Set(hls.filter((x) => x.status === 'rest').map((x) => x.athlete_id)) })
      type DP = { athlete_id: string; earned: number | null; available: number; sleep_ok: boolean; readiness_ok: boolean; attend_avail: boolean; attend_ok: boolean; lift_avail: boolean; lift_ok: boolean; throw_avail: boolean; throw_ok: boolean }
      const dpRows = (dp.data as DP[]) || []
      const missedOf = (r: DP) =>
        [!r.sleep_ok && 'Sleep', r.attend_avail && !r.attend_ok && 'Class', r.lift_avail && !r.lift_ok && 'Lift', r.throw_avail && !r.throw_ok && 'Training', !r.readiness_ok && 'Check-In'].filter(Boolean) as string[]
      // "Perfect" = the day counts toward the streak (new rules: everything answered, sleep 8+, classes, check-in)
      const counted = ((dd.data as { athlete_id: string; d: string; streak_ok: boolean }[]) || []).filter((x) => String(x.d) === day && x.streak_ok)
      setPerfect(dd.error ? dpRows.filter((r) => r.available > 0 && Number(r.earned ?? 0) === Number(r.available)).length : counted.length)
      setPts(new Map(dpRows.map((r) => [r.athlete_id, { earned: Number(r.earned ?? 0), available: Number(r.available), missed: missedOf(r) }])))
      setWeek({ events: mergeTeamLifts(((wev.data as Ev[]) || []).filter((e) => !e.is_cancelled), (ww.data as LiftWorkout[]) || []) as Ev[], workouts: (ww.data as WeekW[]) || [] })
      setLoaded(true)
    })()
    return () => {
      cancelled = true
    }
  }, [day, version, scheduleV])

  const playerIds = useMemo(() => new Set(players.map((p) => p.id)), [players])
  const inGroups = useCallback(
    (gids: number[] | null | undefined) => {
      if (!gids?.length) return players
      const ids = new Set(members.filter((m) => gids.includes(m.group_id)).map((m) => m.athlete_id))
      return players.filter((p) => ids.has(p.id))
    },
    [players, members]
  )
  const gName = useCallback((id: number) => groups.find((g) => g.id === id)?.name ?? 'Group', [groups])

  /** The day's plan, grouped like the calendar: Games, Practice, Training, Program Events, Workouts.
   *  Each event or workout shows once with every group it's for (no copy per group). */
  const byGroup = useMemo(() => {
    const ORDER = ['game', 'practice', 'lift', 'program', 'deadline', 'training'] as const
    type K = (typeof ORDER)[number]
    const buckets = new Map<K, PlanItem[]>()
    const put = (k: K, item: PlanItem) => buckets.set(k, [...(buckets.get(k) || []), item])
    const who = (gids: (number | null)[]) => (gids.some((g) => g == null) || !gids.length ? 'Everyone' : gids.map((g) => gName(g!)).join(', '))
    const teamLift = events.find((e) => kindOf(e.event_type) === 'lift' && !e.group_ids?.length)
    for (const e of events) {
      const k = kindOf(e.event_type) as K
      const isLift = k === 'lift'
      put(k, {
        key: `e${e.id}`,
        title: e.title,
        sub: [timeRange(e), e.location, who(e.group_ids?.length ? e.group_ids : [null])].filter(Boolean).join(' · '),
        time: minutesOf(e.start_time) ?? 0,
        icon: isLift ? <Dumbbell className="w-4 h-4 text-purple-600" /> : <span className={`w-2.5 h-2.5 rounded-full ${KIND_STYLE[k].dot}`} />,
        stripe: KIND_STYLE[k].bar,
        expected: inGroups(e.group_ids).filter((p) => !(isLift && lift.rest.has(p.id))),
        done: isLift ? lift.done : null,
        rest: isLift ? lift.rest : undefined,
        edit: e.id < 0 ? '/office?tab=programs' : `/office?tab=schedule&event=${e.id}`,
        ev: { id: e.id, series_id: e.series_id },
        opp: e.opponent_id,
        loc: e.location ? { location: e.location, location_url: e.location_url } : undefined,
      })
    }
    // Lift (Offseason Lifting Program, Driveline Baseball): Mon–Sat; a Team Lift event already covers Tue/Thu.
    const liftW = workouts.find((w) => (w as typeof w & { program_kind?: string | null }).program_kind === 'lifting')
    const sunday = new Date(`${day}T12:00:00`).getDay() === 0
    if (!teamLift && (liftW || !sunday))
      put('lift', {
        key: 'lift',
        title: 'Lift/Mobility',
        sub: 'Everyone',
        time: 23 * 60,
        icon: <Dumbbell className="w-4 h-4 text-purple-600" />,
        stripe: 'bg-purple-600',
        expected: players.filter((p) => !lift.rest.has(p.id)),
        done: lift.done,
        edit: '/office?tab=data&sub=daily',
      })
    // Workouts: one row per title + intent, for every group that has it
    const merged = new Map<string, { item: PlanItem; gids: (number | null)[]; ids: Set<string> }>()
    for (const w of workouts) {
      if ((w as typeof w & { program_kind?: string | null }).program_kind === 'lifting') continue
      const key = `${w.title.trim().toLowerCase()}|${w.intent || ''}`
      const exp = w.group_id == null ? players : inGroups([w.group_id])
      const doneSet = workoutDone.get(w.id) || new Set<string>()
      const hit = merged.get(key)
      if (hit) {
        hit.gids.push(w.group_id)
        for (const p of exp) if (!hit.ids.has(p.id)) (hit.ids.add(p.id), hit.item.expected.push(p))
        for (const id of doneSet) hit.item.done!.add(id)
        for (const id of restByW.get(w.id) || []) hit.item.rest!.add(id)
        for (const [id, it] of swapByW.get(w.id) || []) hit.item.swaps!.set(id, it)
        hit.item.workoutIds!.push(w.id)
        continue
      }
      merged.set(key, {
        gids: [w.group_id],
        ids: new Set(exp.map((p) => p.id)),
        item: {
          key: `w${w.id}`,
          title: w.title,
          sub: '',
          time: 24 * 60,
          icon: w.intent ? <Target className="w-4 h-4 text-slate-500" /> : <BaseballIcon className="w-4 h-4 text-amber-600" />,
          stripe: w.intent ? INTENT_STYLE[w.intent].dot : 'bg-amber-500',
          expected: [...exp],
          done: new Set(doneSet),
          rest: new Set(restByW.get(w.id) || []),
          swaps: new Map(swapByW.get(w.id) || []),
          edit: `/office?tab=workouts&date=${day}&workout=${w.id}`,
          workoutId: w.id,
          workoutIds: [w.id],
        },
      })
    }
    for (const { item, gids } of merged.values()) {
      const w = workouts.find((x) => x.id === item.workoutId)!
      item.sub = [w.intent ? `${INTENT_LABEL[w.intent]} intent` : null, who(gids)].filter(Boolean).join(' · ')
      put('training', item)
    }
    return ORDER.filter((k) => buckets.get(k)?.length).map((k) => ({ key: k, label: KIND_STYLE[k].group, dot: KIND_STYLE[k].dot, items: buckets.get(k)!.sort((a, c) => a.time - c.time) }))
  }, [events, workouts, players, inGroups, gName, lift, workoutDone, restByW, swapByW, day])

  const checkedIn = players.filter((p) => checkins.has(p.id)).length
  const missing = players.filter((p) => !checkins.has(p.id))
  const alerts = players.filter((p) => needsAttention(checkins.get(p.id)) || flags.has(p.id) || (restWeek.get(p.id) || 0) >= 3)
  const isToday = day === today
  const dayLabel = isToday ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : day === addDays(today, -1) ? 'Yesterday' : prettyDate(day)

  const nudge = async () => {
    if (!missing.length || !window.confirm(`Send a check-in reminder to ${missing.length} player${missing.length === 1 ? '' : 's'}?`)) return
    const res = await notifyPlayers({ title: 'Readiness Check-In', body: 'Take 30 seconds to check in for today.', url: '/', recipientIds: missing.map((p) => p.id) })
    setNudged(res.ok ? `Reminder sent to ${missing.length}` : res.error)
  }

  const nudgeRow = async (r: PlanItem, ids: string[]) => {
    if (!ids.length || !window.confirm(`Remind ${ids.length} player${ids.length === 1 ? '' : 's'} to finish ${r.title}?`)) return
    const res = await notifyPlayers({ title: r.title, body: 'Still on your plan for today. Knock it out!', url: '/', recipientIds: ids })
    setRowNudged((m) => new Map(m).set(r.key, res.ok ? `Reminder sent to ${ids.length}` : res.error || 'Could not send'))
  }

  const ws = weekStartOf(day)
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(ws, i))

  return (
    <div className="space-y-4">
      {/* Day picker */}
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setDay(addDays(day, -1))} className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer" aria-label="Previous day">
          <ChevronLeft className="w-4 h-4 text-slate-600" />
        </button>
        <button type="button" onClick={() => setDay(today)} className="flex-1 text-center cursor-pointer">
          <div className="text-base font-extrabold text-slate-900">{dayLabel}</div>
          <div className="text-[11px] font-semibold text-slate-400">{isToday ? prettyDate(day) : <span className="text-[#1746b8]">Back to Today</span>}</div>
        </button>
        <button type="button" onClick={() => setDay(addDays(day, 1))} className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer" aria-label="Next day">
          <ChevronRight className="w-4 h-4 text-slate-600" />
        </button>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { href: '/office?tab=workouts', label: 'Workout', icon: Plus },
          { href: '/office?tab=schedule', label: 'Event', icon: CalendarPlus },
          { href: '/messages?tab=announcements', label: 'Announce', icon: Megaphone },
          { href: '/office?tab=attendance', label: 'Attendance', icon: ClipboardCheck },
        ].map((a) => (
          <Link key={a.label} href={a.href} className="rounded-2xl bg-white border border-slate-200 py-2.5 flex flex-col items-center gap-1 text-[11px] font-extrabold text-slate-700">
            <a.icon className="w-4 h-4 text-[#1746b8]" />
            {a.label}
          </Link>
        ))}
      </div>

      <StreakAlerts compact />
      <StreakMilestonePopup />

      {/* Week strip */}
      <section className="bg-white rounded-3xl border border-slate-200 p-3">
        <div className="grid grid-cols-7 gap-1">
          {weekDays.map((d, i) => {
            const kinds = new Set(week.events.filter((e) => e.event_date === d).map((e) => kindOf(e.event_type)))
            const hasW = week.workouts.some((w) => w.workout_date === d && w.program_kind !== 'lifting')
            if (week.workouts.some((w) => w.workout_date === d && w.program_kind === 'lifting')) kinds.add('lift')
            const sel = d === day
            return (
              <button key={d} type="button" onClick={() => setDay(d)} className={`rounded-xl py-1.5 flex flex-col items-center cursor-pointer ${sel ? 'bg-[#1746b8] text-white' : d === today ? 'bg-blue-50' : ''}`}>
                <span className={`text-[10px] font-bold ${sel ? 'text-blue-100' : 'text-slate-400'}`}>{DOW1[i]}</span>
                <span className="text-sm font-extrabold">{Number(d.slice(8))}</span>
                <span className="flex gap-0.5 h-1.5 mt-0.5">
                  {(['game', 'practice', 'lift'] as const).filter((k) => kinds.has(k)).map((k) => (
                    <span key={k} className={`w-1.5 h-1.5 rounded-full ${KIND_STYLE[k].dot}`} />
                  ))}
                  {hasW && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                </span>
              </button>
            )
          })}
        </div>
        <KindLegend kinds={['game', 'practice', 'lift', 'training']} className="mt-2" />
      </section>

      {!loaded ? (
        <div className="h-48 rounded-3xl bg-white/60 animate-pulse" />
      ) : (
        <>
          {/* The day at a glance: check-ins, then the day's plan by group */}
          <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
            <div className="p-4 space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{dayLabel} at a Glance</div>
              <div className="grid grid-cols-3 gap-2">
                <button type="button" onClick={() => setGlance('checkin')} className="rounded-2xl bg-slate-50 p-2.5 text-left cursor-pointer active:scale-[.98] transition">
                  <div className="text-xl font-black text-slate-900">{checkedIn}<span className="text-xs font-extrabold text-slate-400">/{players.length}</span></div>
                  <div className="text-[10px] font-bold text-slate-500 flex items-center gap-0.5">Checked In <ChevronRight className="w-3 h-3" /></div>
                </button>
                <button type="button" onClick={() => setGlance('perfect')} className="rounded-2xl bg-slate-50 p-2.5 text-left cursor-pointer active:scale-[.98] transition">
                  <div className="text-xl font-black text-emerald-600">{perfect}</div>
                  <div className="text-[10px] font-bold text-slate-500 flex items-center gap-0.5">Perfect Days <ChevronRight className="w-3 h-3" /></div>
                </button>
                <button type="button" onClick={() => setGlance('look')} className="rounded-2xl bg-slate-50 p-2.5 text-left cursor-pointer active:scale-[.98] transition">
                  <div className={`text-xl font-black ${alerts.length ? 'text-amber-600' : 'text-slate-900'}`}>{alerts.length}</div>
                  <div className="text-[10px] font-bold text-slate-500 flex items-center gap-0.5">Needs a Look <ChevronRight className="w-3 h-3" /></div>
                </button>
              </div>
              {isToday && missing.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-xs font-semibold text-slate-500">{nudged || `${missing.length} haven’t checked in yet`}</span>
                  {!nudged && (
                    <button type="button" onClick={nudge} className="px-3 py-1.5 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer">
                      <BellRing className="w-3.5 h-3.5" /> Nudge
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-slate-100">
              <div className="px-4 pt-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Day Plan</div>
              {byGroup.map((b) => (
                <div key={b.key} className="pt-2">
                  <div className="px-4 pb-1 flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                    <span className={`w-2.5 h-2.5 rounded-full ${b.dot}`} /> {b.label}
                  </div>
                  <ul className="gen-stage divide-y divide-slate-100">
                    {b.items.map((r) => {
                      const exp = r.expected.filter((p) => playerIds.has(p.id))
                      const doneN = r.done ? exp.filter((p) => r.done!.has(p.id)).length : null
                      const opp = r.opp ? opponents.get(r.opp) : null
                      const isOpen = openRow === r.key
                      const restList = r.rest ? r.expected.filter((p) => r.rest!.has(p.id) && !r.done?.has(p.id)) : []
                      const swapList = r.swaps ? exp.filter((p) => r.swaps!.has(p.id)) : []
                      const notDone = r.done ? exp.filter((p) => !r.done!.has(p.id) && !r.rest?.has(p.id)) : []
                      const doneList = r.done ? exp.filter((p) => r.done!.has(p.id)) : []
                      const penOf = (pid: string) => (r.workoutIds || (r.workoutId != null ? [r.workoutId] : [])).map((wid) => penMap.get(`${wid}:${pid}`)).find(Boolean)
                      const hasPens = doneList.some((p) => penOf(p.id))
                      return (
                        <li key={r.key}>
                          <button type="button" onClick={() => setOpenRow(isOpen ? null : r.key)} aria-expanded={isOpen} className="w-full flex items-center gap-3 px-4 py-2.5 text-left cursor-pointer">
                            <span className={`w-1 self-stretch rounded-full ${r.stripe}`} />
                            <span className="w-6 flex justify-center">{opp ? <OpponentBadge opp={opp} size={24} /> : r.icon}</span>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-extrabold text-slate-900 truncate">{r.title}</div>
                              {r.sub && <div className="text-[11px] font-semibold text-slate-500 truncate">{r.sub}</div>}
                            </div>
                            {doneN != null && (
                              <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${exp.length && doneN === exp.length ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                {doneN}/{exp.length}
                              </span>
                            )}
                            <ChevronDown className={`w-4 h-4 text-slate-300 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                          </button>
                          {isOpen && (
                            <Grow><div className="px-4 pb-3 space-y-2">
                              {r.loc && <DirectionsButton e={r.loc} compact />}
                              {r.done && doneList.length > 0 && (
                                <div>
                                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Done</div>
                                  <div className="flex flex-wrap gap-1">
                                    {doneList.map((p) => {
                                      const pen = penOf(p.id)
                                      return pen ? (
                                        <button key={p.id} type="button" onClick={() => setPenReport(pen.id)} className="cursor-pointer px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                                          {p.full_name} <span className="font-extrabold text-emerald-600">· {penLine(pen)} ›</span>
                                        </button>
                                      ) : (
                                        <button key={p.id} type="button" onClick={() => setSheet(p)} className="px-2 py-0.5 rounded-md bg-emerald-50 text-[11px] font-bold text-emerald-800 cursor-pointer">
                                          {p.full_name}
                                        </button>
                                      )
                                    })}
                                  </div>
                                  {hasPens && <p className="text-[10px] text-slate-400 mt-1">Tap a player to open their bullpen report.</p>}
                                </div>
                              )}
                              {swapList.length > 0 && (
                                <div>
                                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Changed Intensity</div>
                                  <div className="flex flex-wrap gap-1">
                                    {swapList.map((p) => {
                                      const it = r.swaps!.get(p.id) as 'low' | 'med' | 'high'
                                      return (
                                        <button key={p.id} type="button" onClick={() => setSheet(p)} className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${INTENT_STYLE[it]?.chip || 'bg-slate-100 text-slate-700'}`}>
                                          {p.full_name} · {INTENT_LABEL[it] || it}
                                        </button>
                                      )
                                    })}
                                  </div>
                                </div>
                              )}
                              {restList.length > 0 && (
                                <div>
                                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Rested</div>
                                  <div className="flex flex-wrap gap-1">
                                    {restList.map((p) => (
                                      <button key={p.id} type="button" onClick={() => setSheet(p)} className="px-2 py-0.5 rounded-md bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer">
                                        🌙 {p.full_name}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {r.done && (
                                <div>
                                  <div className="flex items-center gap-2 mb-1">
                                    <div className="flex-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Not Done Yet</div>
                                    {isToday && notDone.length > 0 && !rowNudged.has(r.key) && (
                                      <button type="button" onClick={() => nudgeRow(r, notDone.map((p) => p.id))} className="px-2 py-0.5 rounded-lg bg-[#1746b8] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer">
                                        <BellRing className="w-3 h-3" /> Nudge
                                      </button>
                                    )}
                                    {rowNudged.has(r.key) && <span className="text-[11px] font-bold text-emerald-700">{rowNudged.get(r.key)}</span>}
                                  </div>
                                  {notDone.length === 0 ? (
                                    <p className="text-xs font-bold text-emerald-700">Everyone’s done.</p>
                                  ) : (
                                    <div className="flex flex-wrap gap-1">
                                      {notDone.map((p) => (
                                        <button key={p.id} type="button" onClick={() => setSheet(p)} className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer">
                                          {p.full_name}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                              {r.ev ? <EditEventButton e={r.ev} className="text-xs" /> : <Link href={r.edit} className="inline-block text-xs font-extrabold text-[#1746b8]">Edit</Link>}
                            </div></Grow>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
              <div className="h-2" />
            </div>
          </section>

          {/* Needs a look */}
          {alerts.length > 0 && (
            <section className="rounded-3xl border border-amber-200 bg-amber-50 p-4">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 mb-1.5">Needs a Look</div>
              <ul className="space-y-1">
                {alerts.map((p) => {
                  const c = checkins.get(p.id)
                  return (
                    <li key={p.id}>
                      <button type="button" onClick={() => setSheet(p)} className="text-sm font-bold text-amber-900 cursor-pointer text-left">
                        {flags.has(p.id) && '🚩 '}
                        {p.full_name}
                        {c && needsAttention(c) ? ` · readiness ${c.readiness}, body ${c.soreness}/5${c.arm_soreness != null ? `, arm ${c.arm_soreness}/5` : ''}` : flags.get(p.id) ? ` · ${flags.get(p.id)}` : ''}
                        {(restWeek.get(p.id) || 0) >= 3 && ` · ${restWeek.get(p.id)} rest days in 7`}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </>
      )}

      {glance && (
        <ActionSheet title={glance === 'checkin' ? `Check-Ins · ${dayLabel}` : glance === 'perfect' ? `Perfect Days · ${dayLabel}` : `Needs a Look · ${dayLabel}`} onClose={() => setGlance(null)}>
          <GlanceSummary
            kind={glance}
            players={players}
            checkins={checkins}
            pts={pts}
            alerts={alerts}
            flags={flags}
            onOpen={(p) => (setGlance(null), setSheet(p))}
            nudge={isToday && missing.length > 0 && !nudged ? () => (setGlance(null), nudge()) : null}
          />
        </ActionSheet>
      )}
      {sheet && <AthleteSheet athlete={sheet} onClose={() => setSheet(null)} onChanged={refresh} />}
    </div>
  )
}

const avg = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}
const fmt = (n: number | null, d = 1) => (n == null ? '–' : n.toFixed(d))

/** Popups behind the At a Glance tiles: who checked in (and how they feel), who had a perfect day, who needs a look. */
function GlanceSummary({
  kind,
  players,
  checkins,
  pts,
  alerts,
  flags,
  onOpen,
  nudge,
}: {
  kind: 'checkin' | 'perfect' | 'look'
  players: Profile[]
  checkins: Map<string, Checkin>
  pts: Map<string, { earned: number; available: number; missed: string[] }>
  alerts: Profile[]
  flags: Map<string, string | null>
  onOpen: (p: Profile) => void
  nudge: (() => void) | null
}) {
  const Row = ({ p, right, sub }: { p: Profile; right: ReactNode; sub?: string }) => (
    <li>
      <button type="button" onClick={() => onOpen(p)} className="w-full flex items-center gap-2 px-3 py-2 text-left cursor-pointer hover:bg-white">
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-slate-800 truncate">{p.full_name}</span>
          {sub && <span className="block text-[11px] font-semibold text-slate-500 truncate">{sub}</span>}
        </span>
        {right}
      </button>
    </li>
  )
  const list = 'bg-slate-50 rounded-2xl border border-slate-200 divide-y divide-slate-200 overflow-hidden max-h-[45vh] overflow-y-auto'
  const stat = (label: string, value: string) => (
    <div className="rounded-xl bg-slate-50 border border-slate-200 px-2 py-2 text-center">
      <div className="text-lg font-black text-slate-900 tabular-nums">{value}</div>
      <div className="text-[10px] font-bold text-slate-500">{label}</div>
    </div>
  )

  if (kind === 'checkin') {
    const inList = players.filter((p) => checkins.has(p.id)).sort((a, b) => (checkins.get(a.id)!.readiness ?? 0) - (checkins.get(b.id)!.readiness ?? 0))
    const out = players.filter((p) => !checkins.has(p.id))
    const cs = inList.map((p) => checkins.get(p.id)!)
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-1.5">
          {stat('Readiness', fmt(avg(cs.map((c) => c.readiness)), 0))}
          {stat('Sleep Hrs', fmt(avg(cs.map((c) => c.sleep_hours))))}
          {stat('Body Sore', fmt(avg(cs.map((c) => c.soreness))))}
          {stat('Arm Sore', fmt(avg(cs.map((c) => c.arm_soreness))))}
        </div>
        {inList.length > 0 && (
          <>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Checked In · {inList.length} (lowest readiness first)</div>
            <ul className={list}>
              {inList.map((p) => {
                const c = checkins.get(p.id)!
                const m = readinessMeta(c.readiness)
                return (
                  <Row
                    key={p.id}
                    p={p}
                    sub={`Sleep ${c.sleep_hours ?? '–'}h · body ${c.soreness ?? '–'}/5 · arm ${c.arm_soreness ?? '–'}/5 · stress ${c.stress ?? '–'}/5`}
                    right={<span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${m.chip}`}>{c.readiness ?? '–'}</span>}
                  />
                )
              })}
            </ul>
          </>
        )}
        {out.length > 0 && (
          <>
            <div className="flex items-center gap-2">
              <div className="flex-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Not Yet · {out.length}</div>
              {nudge && (
                <button type="button" onClick={nudge} className="px-3 py-1 rounded-xl bg-[#1746b8] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer">
                  <BellRing className="w-3 h-3" /> Nudge
                </button>
              )}
            </div>
            <p className="text-xs font-semibold text-slate-600 leading-relaxed">{out.map((p) => p.full_name).join(', ')}</p>
          </>
        )}
      </div>
    )
  }

  if (kind === 'perfect') {
    const rows = players
      .map((p) => ({ p, v: pts.get(p.id) || { earned: 0, available: 0, missed: [] as string[] } }))
      .sort((a, b) => b.v.earned / (b.v.available || 1) - a.v.earned / (a.v.available || 1) || a.p.full_name.localeCompare(b.p.full_name))
    const perfect = rows.filter((r) => r.v.available > 0 && r.v.earned === r.v.available)
    const totE = rows.reduce((a, r) => a + r.v.earned, 0)
    const totA = rows.reduce((a, r) => a + r.v.available, 0)
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1.5">
          {stat('Perfect', String(perfect.length))}
          {stat('Points', `${totE}/${totA}`)}
          {stat('Team %', totA ? `${Math.round((100 * totE) / totA)}%` : '–')}
        </div>
        <ul className={list}>
          {rows.map(({ p, v }) => {
            const full = v.available > 0 && v.earned === v.available
            return (
              <Row
                key={p.id}
                p={p}
                sub={!full && v.missed.length ? `Missing: ${v.missed.join(', ')}` : undefined}
                right={
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tabular-nums ${full ? 'bg-emerald-100 text-emerald-700' : v.earned === 0 ? 'bg-slate-100 text-slate-400' : 'bg-amber-50 text-amber-700'}`}>
                    {full ? '✓ ' : ''}
                    {v.earned}/{v.available}
                  </span>
                }
              />
            )
          })}
        </ul>
      </div>
    )
  }

  return alerts.length ? (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-slate-500">Readiness under 50, body or arm soreness 4+, or a coach flag. Tap a player to open their card.</p>
      <ul className={list}>
        {alerts.map((p) => {
          const c = checkins.get(p.id)
          const why = [
            c && needsAttention(c) ? `Readiness ${c.readiness} · body ${c.soreness ?? '–'}/5 · arm ${c.arm_soreness ?? '–'}/5` : '',
            flags.has(p.id) ? `🚩 ${flags.get(p.id) || 'Flagged'}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
          return <Row key={p.id} p={p} sub={why} right={<ChevronRight className="w-4 h-4 text-slate-300" />} />
        })}
      </ul>
    </div>
  ) : (
    <p className="text-sm font-semibold text-slate-500 py-4 text-center">Everyone looks good today.</p>
  )
}
