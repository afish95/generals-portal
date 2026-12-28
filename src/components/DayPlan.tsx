'use client'

import { useProfile } from '@/components/shell/AppShell'
import { boardDrills, boardKey, pickTemplate, templateDrills, templateName, type Intent, type SwapDrill } from '@/lib/swaps'
import EditEventButton, { useScheduleVersion } from '@/components/EditEventButton'
import RsvpButtons from '@/components/RsvpButtons'
import PlayerRollCall from '@/components/coach/PlayerRollCall'
import { rsvpable } from '@/lib/rsvp'
import { Grow, Morph } from '@/components/motion'
import DirectionsButton from '@/components/DirectionsButton'
import BaseballIcon from '@/components/BaseballIcon'
import CoachEdit from '@/components/CoachEdit'
import { Fragment, useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronDown, Crosshair, FileDown, Pencil, Dumbbell, ExternalLink, GraduationCap, HeartPulse, MapPin, Moon, Play, Target, Trophy, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { getExercises } from '@/lib/exerciseCache'
import { canLogDay, localDate, phaseLabel, prettyDate, type Exercise, type Group, type Workout, type WorkoutItem } from '@/lib/training'
import { withPointsDelta } from '@/lib/pointsDelta'
import { PopCircle, buzz } from '@/components/points/PointBurst'
import PracticePlanView from '@/components/practice/PracticePlanView'
import { normalizePlan } from '@/lib/practicePlan'
import { INTENT_LABEL, INTENT_STYLE, blockNameOf, itemLabels, sectionOf } from '@/lib/programs'
import type { FocusDrill } from '@/lib/focus'
import { normalizePoints, type DayPoints } from '@/lib/points'
import { KIND_STYLE, gameDayLine, isTeamLiftWorkout, kindOf, minutesOf, teamLiftEvent, timeRange, visibleTo, type LiftWorkout } from '@/lib/schedule'
import ReadinessCheckIn from '@/components/wellness/ReadinessCheckIn'
import { useDrillsOfWeek } from '@/components/training/useDrillsOfWeek'
import DrillOfWeekCard from '@/components/training/DrillOfWeekCard'
import LogStat from '@/components/training/LogStat'
import { useOpponents } from '@/lib/opponents'
import { useAppText } from '@/lib/appText'
import Txt from '@/components/Txt'
import Correctives, { CorrectivesInline, useCorrectives } from '@/components/movement/Correctives'
import TodaysWork, { type WorkItem } from '@/components/training/TodaysWork'
import OpponentBadge from '@/components/OpponentBadge'
import { DrillReveal } from '@/components/library/VideoEmbed'

const DRIVELINE_APP_URL = 'https://apps.apple.com/us/app/driveline-training/id6445937141'

type Event = { id: number; title: string; event_type: string; opponent_id: number | null; series_id: string | null; start_time: string | null; end_time: string | null; location: string | null; location_url?: string | null; practice_plan: string | null; notes: string | null; group_ids: number[] | null; is_cancelled: boolean | null; plan: unknown; arrive_time?: string | null; depart_time?: string | null; uniform?: string | null }
type Tool = { id: number; workout_id: number; script_id: number; notes: string | null }
type Script = { id: number; title: string; pitch_count: number }

// Two color families, used on Home and Calendar:
//   Events use the calendar colors (KIND_STYLE): games red, practice indigo, Training (lifts) purple, program events sky, workouts amber;
//   throwing-program workouts use their High/Med/Low intent color. Sleep and class rows stay indigo.
const SCHEDULE = { stripe: 'border-l-indigo-500', tone: 'bg-indigo-100 text-indigo-700' }
const TRAINING = { stripe: 'border-l-amber-500', tone: 'bg-amber-100 text-amber-700' }

const isSchoolDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  const dow = new Date(y, m - 1, d).getDay()
  return dow >= 1 && dow <= 5
}

const isThrowing = (w: Workout) => (w as Workout & { program_kind?: string | null }).program_kind === 'throwing'
/** The day's drills for the step-by-step view: the plan's, or the effort he switched to */
function workItems(w: Workout, its: WorkoutItem[], labels: Map<number, string>, swapped: SwapDrill[] | null, ex: Map<number, Exercise>): WorkItem[] {
  if (swapped)
    // same drill as today's plan: keep its check. A drill only the switched day has uses a number of its own.
    return swapped.map((x, n) => ({ id: its.find((i) => sectionOf(i.notes) === x.section && ex.get(i.exercise_id)?.name === x.name)?.id ?? -(w.id * 1000 + n), section: x.section, label: (x.block || '').split(' ')[0], name: x.name, video: x.video_url, notes: x.notes, dose: [x.sets, x.reps].filter(Boolean).join(' × ') }))
  return its.map((i) => ({ id: i.id, section: sectionOf(i.notes), label: labels.get(i.id) || '', name: ex.get(i.exercise_id)?.name ?? 'Drill', video: ex.get(i.exercise_id)?.video_url ?? null, notes: ex.get(i.exercise_id)?.notes ?? null, dose: [i.sets, i.reps].filter(Boolean).join(' × ') }))
}

export default function DayPlan({
  athleteId,
  date,
  isCoach = false,
  onChange,
  refreshKey = 0,
  showHeader = true,
  onStartTool,
  renderWorkout,
  alumni = false,
}: {
  athleteId: string
  date?: string
  isCoach?: boolean
  onChange?: () => void
  refreshKey?: number
  showHeader?: boolean
  /** Start a prescribed training tool; when absent, the Start button links to the Training tab */
  onStartTool?: (scriptId: number, workoutId: number, title: string) => void
  /** Replaces the simple drill list inside an open workout (the Training tab uses this for set logging) */
  renderWorkout?: (workout: Workout, items: WorkoutItem[]) => React.ReactNode
  /** Alumni: only workouts sent to them (no team programming, points, class, lift or check-in rows) */
  alumni?: boolean
}) {
  const day = date ?? localDate()
  const scheduleV = useScheduleVersion()
  const today = localDate()
  // Players check items off for today and the past week (to catch up on forgotten items); older days are read-only.
  const interactive = !isCoach && canLogDay(day, today)
  // Coach previewing a player (Player View): intensity swaps and Rest show on screen so the coach can see what they do, but nothing is saved
  const { viewAs, profile } = useProfile()
  const preview = viewAs.active

  const [events, setEvents] = useState<Event[]>([])
  const [workouts, setWorkouts] = useState<Workout[]>([])
  // Today's Offseason Lifting Program workout(s): shown in the Lift row, not as baseball training
  const [liftWorkouts, setLiftWorkouts] = useState<Workout[]>([])
  const [items, setItems] = useState<WorkoutItem[]>([])
  const [exercises, setExercises] = useState<Map<number, Exercise>>(new Map())
  const [groups, setGroups] = useState<Map<number, string>>(new Map())
  const [logged, setLogged] = useState<Map<number, number>>(new Map())
  const [open, setOpen] = useState<string | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const [checks, setChecks] = useState<Set<string>>(new Set())
  // Intensity swaps (did High on a Med day…): workout id → what they did, and that workout's drills
  const [swaps, setSwaps] = useState<Map<number, { intent: Intent; template_id: number | null }>>(new Map())
  const [swapDrills, setSwapDrills] = useState<Map<number, { name: string | null; drills: SwapDrill[]; failed?: boolean }>>(new Map())
  const [liftStatus, setLiftStatus] = useState<'done' | 'rest' | null>(null)
  const [pts, setPts] = useState<DayPoints | null>(null)
  const [sleepHours, setSleepHours] = useState<number | null>(null)
  const [hoursInput, setHoursInput] = useState('')
  const [classOverride, setClassOverride] = useState<string | null>(null)
  const [schoolOff, setSchoolOff] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const dow = useDrillsOfWeek(day)
  const opps = useOpponents()
  const t = useAppText()
  const [busy, setBusy] = useState<string | null>(null)
  const [pop, setPop] = useState<{ key: string; amount: number } | null>(null)
  const [tools, setTools] = useState<Tool[]>([])
  const [scripts, setScripts] = useState<Map<number, Script>>(new Map())
  const [toolDone, setToolDone] = useState<Set<string>>(new Set())
  const [focus, setFocus] = useState<{ title: string; drills: FocusDrill[] }[]>([])
  // Throwing Board: his drill group, and the step-by-step day that's open
  const [team, setTeam] = useState<{ name: string; why: string | null } | null>(null)
  const [working, setWorking] = useState<number | null>(null)
  const cor = useCorrectives({ athleteId, day, on: !isCoach, interactive, preview, refreshKey: refreshKey + reload })

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    const loadSeparately = async () => {
      const [{ data: ev }, { data: w }, { data: gr }, { data: off }] = await Promise.all([
        supabase.from('team_schedule').select('id, title, event_type, start_time, end_time, location, location_url, practice_plan, notes, group_ids, is_cancelled, plan, opponent_id, series_id').eq('event_date', day),
        supabase.from('workouts').select('*').eq('paused', false).eq('workout_date', day).order('sort_order'),
        supabase.from('team_groups').select('id, name'),
        supabase.from('school_days_off').select('label').eq('day', day).maybeSingle(),
      ])
      let wList = (w as Workout[]) || []
      let evList = ((ev as Event[]) || []).filter((e) => !e.is_cancelled)
      if (!isCoach) {
        const { data: gm } = await supabase.from('group_members').select('group_id').eq('athlete_id', athleteId)
        const mine = new Set(((gm as { group_id: number }[]) || []).map((g) => g.group_id))
        wList = wList.filter((x) => (x.group_id == null ? !alumni : mine.has(x.group_id)))
        evList = alumni ? [] : evList.filter((e) => visibleTo(e, mine))
      }
      evList.sort((a, b) => (minutesOf(a.start_time) ?? -1) - (minutesOf(b.start_time) ?? -1))
      const ids = wList.map((x) => x.id)
      const [{ data: it }, { data: ex }, { data: tl }, { data: sc }, { data: bs }, { data: pf }] = await Promise.all([
        ids.length ? supabase.from('workout_items').select('*').in('workout_id', ids) : Promise.resolve({ data: [] }),
        getExercises().then((data) => ({ data })),
        ids.length ? supabase.from('workout_tools').select('id, workout_id, script_id, notes').in('workout_id', ids).order('sort_order') : Promise.resolve({ data: [] }),
        supabase.from('bullpen_scripts').select('id, title, pitch_count'),
        !isCoach && ids.length
          ? supabase.from('bullpen_sessions').select('workout_id, script_id').eq('player_id', athleteId).in('workout_id', ids)
          : Promise.resolve({ data: [] }),
        !isCoach && wList.some((x) => x.focus_block)
          ? supabase.from('player_focus').select('title, drills').eq('athlete_id', athleteId).eq('status', 'published').order('sort_order')
          : Promise.resolve({ data: [] }),
      ])
      const itemList = (it as WorkoutItem[]) || []
      const itemIds = itemList.map((i) => i.id)
      const [{ data: lg }, { data: pc }, { data: hl }, { data: dp }, { data: ci }, { data: ca }] = await Promise.all([
        !isCoach && itemIds.length
          ? supabase.from('set_logs').select('workout_item_id').eq('athlete_id', athleteId).in('workout_item_id', itemIds)
          : Promise.resolve({ data: [] }),
        !isCoach
          ? supabase.from('plan_checks').select('item_type, item_id').eq('athlete_id', athleteId).eq('check_date', day)
          : Promise.resolve({ data: [] }),
        !isCoach
          ? supabase.from('habit_logs').select('status').eq('athlete_id', athleteId).eq('log_date', day).eq('habit', 'lift').maybeSingle()
          : Promise.resolve({ data: null }),
        !isCoach ? supabase.rpc('athlete_points', { p_athlete: athleteId, p_from: day, p_to: day }) : Promise.resolve({ data: [] }),
        !isCoach ? supabase.from('daily_checkins').select('sleep_hours').eq('athlete_id', athleteId).eq('check_date', day).maybeSingle() : Promise.resolve({ data: null }),
        !isCoach ? supabase.from('class_attendance').select('status').eq('athlete_id', athleteId).eq('attend_date', day).maybeSingle() : Promise.resolve({ data: null }),
      ])
      return { ev: evList, w: wList, gr, off, it, ex, tl, sc, bs, pf, lg, pc, hl, dp, ci, ca }
    }
    const load = async () => {
      // One request for the whole day (day_plan_bundle); falls back to the separate reads if it fails
      type B = Record<string, unknown>
      let d: { ev: Event[]; w: Workout[]; gr: unknown; off: unknown; it: unknown; ex: unknown; tl: unknown; sc: unknown; bs: unknown; pf: unknown; lg: unknown; pc: unknown; hl: unknown; dp: unknown; ci: unknown; ca: unknown; sw?: unknown; tg?: unknown }
      const [{ data: bundle, error: bErr }, ex] = await Promise.all([
        supabase.rpc('day_plan_bundle2', { p_athlete: athleteId, p_day: day, p_coach: isCoach }),
        getExercises(),
      ])
      if (bErr || !bundle) d = await loadSeparately()
      else {
        const b = bundle as B
        // paused assignments are off every Day Plan, View as Player included
        let wList = ((b.w as Workout[]) || []).filter((x) => !x.paused)
        let evList = ((b.ev as Event[]) || []).filter((e) => !e.is_cancelled)
        if (!isCoach) {
          const mine = new Set(((b.gm as { group_id: number }[]) || []).map((g) => g.group_id))
          wList = wList.filter((x) => (x.group_id == null ? !alumni : mine.has(x.group_id)))
          evList = alumni ? [] : evList.filter((e) => visibleTo(e, mine))
        }
        evList.sort((a, b2) => (minutesOf(a.start_time) ?? -1) - (minutesOf(b2.start_time) ?? -1))
        const keep = new Set(wList.map((x) => x.id))
        const its = ((b.it as WorkoutItem[]) || []).filter((i) => keep.has(i.workout_id))
        const itemKeep = new Set(its.map((i) => i.id))
        d = {
          ev: evList,
          w: wList,
          gr: b.gr,
          off: b.off,
          it: its,
          ex,
          tl: ((b.tl as Tool[]) || []).filter((t) => keep.has(t.workout_id)),
          sc: b.sc,
          bs: b.bs,
          pf: wList.some((x) => x.focus_block) ? b.pf : [],
          lg: ((b.lg as { workout_item_id: number }[]) || []).filter((l) => itemKeep.has(l.workout_item_id)),
          pc: b.pc,
          hl: b.hl,
          dp: b.dp,
          ci: b.ci,
          ca: b.ca,
          sw: b.sw,
          tg: b.tg,
        }
      }
      const { ev: evList, w: wList, gr, off, it, tl, sc, bs, pf, lg, pc, hl, dp, ci, ca } = d
      const exList = d.ex
      const itemList = (it as WorkoutItem[]) || []
      if (cancelled) return
      const counts = new Map<number, number>()
      for (const l of (lg as { workout_item_id: number }[]) || []) counts.set(l.workout_item_id, (counts.get(l.workout_item_id) || 0) + 1)
      setChecks(new Set(((pc as { item_type: string; item_id: number }[]) || []).map((c) => `${c.item_type}:${c.item_id}`)))
      const ls = (hl as { status: string } | null)?.status
      setLiftStatus(ls === 'done' || ls === 'rest' ? ls : null)
      setPts(normalizePoints(dp).find((x) => x.athlete_id === athleteId) || null)
      const sh = (ci as { sleep_hours: number | null } | null)?.sleep_hours ?? null
      setSleepHours(sh)
      setHoursInput(sh != null ? String(sh) : '')
      setClassOverride((ca as { status: string } | null)?.status ?? null)
      setSchoolOff((off as { label: string | null } | null) ? (off as { label: string | null }).label || 'No school' : null)
      setEvents(evList)
      const isLiftW = (x: Workout) => (x as Workout & { program_kind?: string | null }).program_kind === 'lifting'
      setWorkouts(wList.filter((x) => !isLiftW(x)))
      setLiftWorkouts(wList.filter(isLiftW))
      setItems(itemList)
      setExercises(new Map(((exList as Exercise[]) || []).map((e) => [e.id, e])))
      setGroups(new Map(((gr as Pick<Group, 'id' | 'name'>[]) || []).map((g) => [g.id, g.name])))
      setLogged(counts)
      setTools((tl as Tool[]) || [])
      setScripts(new Map(((sc as Script[]) || []).map((x) => [x.id, x])))
      setFocus(((pf as { title: string; drills: FocusDrill[] | null }[]) || []).map((f) => ({ title: f.title, drills: f.drills || [] })).filter((f) => f.drills.length))
      setToolDone(new Set(((bs as { workout_id: number; script_id: number }[]) || []).map((b) => `${b.workout_id}:${b.script_id}`)))
      const sw = new Map(((d.sw as { workout_id: number; intent: Intent; template_id: number | null }[]) || []).map((x) => [x.workout_id, { intent: x.intent, template_id: x.template_id }]))
      setSwaps(sw)
      const boards = new Set(wList.filter((x) => x.board_id).map((x) => x.id))
      sw.forEach((x, id) => (boards.has(id) ? loadBoardSwap(id, x.intent) : x.template_id && loadSwapDrills(x.template_id)))
      setTeam((d.tg as { name: string; why: string | null } | null) ?? null)
      setLoadedFor(day)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [athleteId, day, isCoach, refreshKey, reload, alumni, scheduleV])

  // Plays the "+N point" animation only when the check-off actually earned points.
  const celebrate = (key: string, amount: number) => {
    buzz()
    if (amount <= 0) return
    setPop({ key, amount })
    setTimeout(() => setPop((p) => (p?.key === key ? null : p)), 1300)
  }
  const popFor = (key: string) => (pop?.key === key ? pop.amount : 0)

  // Each check-off saves (or removes) just that one record, then refreshes Today's points.
  const after = () => {
    setReload((n) => n + 1)
    onChange?.()
  }

  const loadSwapDrills = (tid: number) =>
    Promise.all([templateDrills(tid), templateName(tid)]).then(([drills, name]) => setSwapDrills((m) => new Map(m).set(tid, { name, drills })))

  /** Throwing Board days: his own drill group at that effort */
  const loadBoardSwap = (id: number, intent: Intent) => {
    const put = (drills: SwapDrill[] | null) => setSwapDrills((m) => new Map(m).set(boardKey(id, intent), { name: `your ${INTENT_LABEL[intent]} day`, drills: drills || [], failed: !drills }))
    return boardDrills(id, athleteId, intent).then(put, () => put(null))
  }

  /** "Today I Did": a different intensity than assigned. Same as assigned = back to the plan. */
  const setSwap = async (w: Workout, intent: Intent) => {
    if (!interactive) return
    const supabase = createClient()
    const kind = (w as Workout & { program_kind?: string | null }).program_kind || 'throwing'
    const prev = swaps.get(w.id)
    setBusy(`workout:${w.id}`)
    if (intent === w.intent) {
      setSwaps((m) => {
        const n = new Map(m)
        n.delete(w.id)
        return n
      })
      if (preview) return setBusy(null)
      const { error } = await supabase.from('workout_swaps').delete().eq('athlete_id', athleteId).eq('workout_id', w.id)
      if (error && prev) setSwaps((m) => new Map(m).set(w.id, prev))
    } else {
      const tpl = w.board_id ? null : await pickTemplate(kind, intent, (w as Workout & { template_id?: number | null }).template_id ?? null)
      if (w.board_id) loadBoardSwap(w.id, intent)
      const next = { intent, template_id: tpl?.id ?? null }
      setSwaps((m) => new Map(m).set(w.id, next))
      if (tpl) loadSwapDrills(tpl.id)
      if (preview) return setBusy(null)
      const { error } = await supabase
        .from('workout_swaps')
        .upsert({ athlete_id: athleteId, workout_id: w.id, check_date: day, intent, template_id: tpl?.id ?? null }, { onConflict: 'athlete_id,workout_id' })
      if (error)
        setSwaps((m) => {
          const n = new Map(m)
          if (prev) n.set(w.id, prev)
          else n.delete(w.id)
          return n
        })
    }
    setBusy(null)
  }

  /** Rest a workout: keeps the streak (0 points). On a Low day of a throwing program it's the program's own rest, so it counts as doing it. */
  const toggleRest = async (w: Workout) => {
    if (!interactive) return
    if (preview) {
      const key = `rest:${w.id}`
      return setChecks((c) => {
        const n = new Set(c)
        if (n.has(key)) n.delete(key)
        else n.add(key)
        return n
      })
    }
    const programRest = w.intent === 'low' && (w as Workout & { program_kind?: string | null }).program_kind === 'throwing'
    if (programRest || checks.has(`off_day:${w.id}`)) return toggleOffDay(w.id)
    const key = `rest:${w.id}`
    const supabase = createClient()
    setBusy(`workout:${w.id}`)
    if (checks.has(key)) {
      setChecks((c) => {
        const n = new Set(c)
        n.delete(key)
        return n
      })
      const { error } = await supabase.from('plan_checks').delete().eq('athlete_id', athleteId).eq('check_date', day).eq('item_type', 'rest').eq('item_id', w.id)
      if (error) setChecks((c) => new Set(c).add(key))
    } else {
      setChecks((c) => new Set(c).add(key))
      const { error } = await supabase.from('plan_checks').insert({ athlete_id: athleteId, check_date: day, item_type: 'rest', item_id: w.id })
      if (error)
        setChecks((c) => {
          const n = new Set(c)
          n.delete(key)
          return n
        })
      else buzz()
    }
    setBusy(null)
    after()
  }

  /** Baseball Training with nothing assigned: Rest answers the row (keeps the streak, no point). */
  const toggleTrainingRest = async () => {
    if (!interactive) return
    const key = 'rest_training:0'
    const supabase = createClient()
    setBusy('training:0')
    if (checks.has(key)) {
      setChecks((c) => {
        const n = new Set(c)
        n.delete(key)
        return n
      })
      await supabase.from('plan_checks').delete().eq('athlete_id', athleteId).eq('check_date', day).eq('item_type', 'rest_training')
    } else {
      setChecks((c) => new Set(c).add(key))
      const { error } = await supabase.from('plan_checks').insert({ athlete_id: athleteId, check_date: day, item_type: 'rest_training', item_id: 0 })
      if (error)
        setChecks((c) => {
          const n = new Set(c)
          n.delete(key)
          return n
        })
      else buzz()
    }
    setBusy(null)
    after()
  }

  /** One tap: rest everything not already done today (lift + each open workout or the training row). Tap again to undo. */
  const restDay = async (on: boolean) => {
    if (!interactive) return
    const supabase = createClient()
    setBusy('restday')
    const open = workouts.filter((w) => !checks.has(`workout:${w.id}`))
    if (on) {
      const rows: { athlete_id: string; check_date: string; item_type: string; item_id: number }[] = []
      for (const w of open) {
        const programRest = w.intent === 'low' && (w as Workout & { program_kind?: string | null }).program_kind === 'throwing'
        if (programRest) rows.push({ athlete_id: athleteId, check_date: day, item_type: 'off_day', item_id: w.id }, { athlete_id: athleteId, check_date: day, item_type: 'workout', item_id: w.id })
        else if (!checks.has(`rest:${w.id}`)) rows.push({ athlete_id: athleteId, check_date: day, item_type: 'rest', item_id: w.id })
      }
      if (!workouts.length && !checks.has('training:0') && !checks.has('rest_training:0')) rows.push({ athlete_id: athleteId, check_date: day, item_type: 'rest_training', item_id: 0 })
      const [r1, r2] = await Promise.all([
        rows.length ? supabase.from('plan_checks').upsert(rows, { onConflict: 'athlete_id,check_date,item_type,item_id', ignoreDuplicates: true }) : Promise.resolve({ error: null }),
        liftStatus !== 'done' ? supabase.from('habit_logs').upsert({ athlete_id: athleteId, log_date: day, habit: 'lift', status: 'rest' }, { onConflict: 'athlete_id,log_date,habit' }) : Promise.resolve({ error: null }),
      ])
      if (!r1.error && !r2.error) {
        setChecks((c) => {
          const n = new Set(c)
          rows.forEach((r) => n.add(`${r.item_type}:${r.item_id}`))
          return n
        })
        if (liftStatus !== 'done') setLiftStatus('rest')
        buzz()
      }
    } else {
      await Promise.all([
        supabase.from('plan_checks').delete().eq('athlete_id', athleteId).eq('check_date', day).in('item_type', ['rest', 'rest_training']),
        liftStatus === 'rest' ? supabase.from('habit_logs').delete().eq('athlete_id', athleteId).eq('log_date', day).eq('habit', 'lift') : Promise.resolve(null),
      ])
      setChecks((c) => new Set([...c].filter((k) => !k.startsWith('rest:') && !k.startsWith('rest_training:'))))
      if (liftStatus === 'rest') setLiftStatus(null)
    }
    setBusy(null)
    after()
  }

  // Take Off Day: on a Low/Off throwing day, resting counts as doing the day (saves an off_day mark plus the workout check).
  const toggleOffDay = async (id: number) => {
    if (!interactive) return
    const key = `workout:${id}`
    const supabase = createClient()
    setBusy(key)
    if (checks.has(`off_day:${id}`)) {
      await supabase.from('plan_checks').delete().eq('athlete_id', athleteId).eq('check_date', day).in('item_type', ['off_day', 'workout']).eq('item_id', id)
      setChecks((c) => {
        const n = new Set(c)
        n.delete(`off_day:${id}`)
        n.delete(key)
        return n
      })
    } else {
      let failed = false
      const gained = await withPointsDelta(athleteId, day, async () => {
        const rows = [{ athlete_id: athleteId, check_date: day, item_type: 'off_day', item_id: id }, ...(checks.has(key) ? [] : [{ athlete_id: athleteId, check_date: day, item_type: 'workout', item_id: id }])]
        const { error } = await supabase.from('plan_checks').insert(rows)
        failed = !!error
      })
      if (!failed) {
        setChecks((c) => new Set(c).add(`off_day:${id}`).add(key))
        celebrate(key, gained)
      }
    }
    setBusy(null)
    after()
  }

  const toggleCheck = async (type: 'event' | 'workout' | 'class' | 'training', id: number) => {
    if (!interactive) return
    const key = `${type}:${id}`
    const supabase = createClient()
    setBusy(key)
    // Doherty: the tick changes on tap (optimistic); it flips back only if the save fails
    const drop = (c: Set<string>) => {
      const n = new Set(c)
      n.delete(key)
      return n
    }
    if (checks.has(key)) {
      setChecks(drop)
      const { error } = await supabase.from('plan_checks').delete().eq('athlete_id', athleteId).eq('check_date', day).eq('item_type', type).eq('item_id', id)
      if (error) setChecks((c) => new Set(c).add(key))
    } else {
      setChecks((c) => new Set(c).add(key))
      let failed = false
      const gained = await withPointsDelta(athleteId, day, async () => {
        const { error } = await supabase.from('plan_checks').insert({ athlete_id: athleteId, check_date: day, item_type: type, item_id: id })
        failed = !!error
      })
      if (failed) setChecks(drop)
      else celebrate(key, gained)
    }
    setBusy(null)
    after()
  }

  /** Drills checked off in the step-by-step day. No points of their own: the workout's check earns the point. */
  const checkDrills = async (ids: number[], on: boolean) => {
    if (!interactive || !ids.length) return
    const flip = (c: Set<string>, v: boolean) => {
      const n = new Set(c)
      ids.forEach((id) => (v ? n.add(`drill:${id}`) : n.delete(`drill:${id}`)))
      return n
    }
    setChecks((c) => flip(c, on))
    if (on) buzz()
    if (preview) return
    const t = createClient().from('plan_checks')
    const { error } = on
      ? await t.upsert(ids.map((id) => ({ athlete_id: athleteId, check_date: day, item_type: 'drill', item_id: id })), { onConflict: 'athlete_id,check_date,item_type,item_id', ignoreDuplicates: true })
      : await t.delete().eq('athlete_id', athleteId).eq('check_date', day).eq('item_type', 'drill').in('item_id', ids)
    if (error) setChecks((c) => flip(c, !on))
  }

  // Lift: 'done' earns the point; 'rest' answers the row (keeps the streak, no point).
  const setLift = async (status: 'done' | 'rest') => {
    if (!interactive) return
    const supabase = createClient()
    setBusy('lift')
    if (liftStatus === status) {
      const { error } = await supabase.from('habit_logs').delete().eq('athlete_id', athleteId).eq('log_date', day).eq('habit', 'lift')
      if (!error) setLiftStatus(null)
    } else {
      let failed = false
      const gained = await withPointsDelta(athleteId, day, async () => {
        const { error } = await supabase.from('habit_logs').upsert({ athlete_id: athleteId, log_date: day, habit: 'lift', status }, { onConflict: 'athlete_id,log_date,habit' })
        failed = !!error
      })
      if (!failed) {
        setLiftStatus(status)
        if (status === 'done') celebrate('lift', gained)
      }
    }
    setBusy(null)
    after()
  }

  const saveSleep = async () => {
    const h = parseFloat(hoursInput)
    if (!interactive || !Number.isFinite(h) || h < 0 || h > 16) return
    setBusy('sleep')
    let failed = false
    const gained = await withPointsDelta(athleteId, day, async () => {
      const { error } = await createClient().from('daily_checkins').upsert({ athlete_id: athleteId, check_date: day, sleep_hours: h }, { onConflict: 'athlete_id,check_date' })
      failed = !!error
    })
    setBusy(null)
    if (failed) return
    setSleepHours(h)
    setOpen(null)
    if (h >= 8) celebrate('sleep', gained)
    else buzz()
    after()
  }

  if (loadedFor !== day) return <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />

  const toggle = (k: string) => setOpen((o) => (o === k ? null : k))
  const school = isSchoolDay(day) && !schoolOff
  const showCheck = !isCoach
  const idleLabel = interactive ? 'Mark Complete' : day > today ? 'Upcoming' : 'Not Done'

  const programTeamLift = liftWorkouts.find((w) => isTeamLiftWorkout(w as unknown as LiftWorkout))
  const teamLift: Event | null =
    events.find((e) => kindOf(e.event_type) === 'lift') ||
    (programTeamLift ? ({ ...teamLiftEvent(programTeamLift as unknown as LiftWorkout), opponent_id: null, series_id: null, practice_plan: null, is_cancelled: null, plan: null } as unknown as Event) : null)
  // Lift days come from the lifting program (Mon–Sat); before a player has one, every day but Sunday
  const isSunday = new Date(`${day}T12:00:00`).getDay() === 0
  const liftDay = !!teamLift || liftWorkouts.length > 0 || liftStatus != null || (pts ? pts.lift_avail : !isSunday)
  const earned = pts?.earned ?? 0
  const available = pts?.available ?? 0
  const perfect = available > 0 && earned >= available
  // The day counts toward the streak: sleep 8+, classes, check-in, everything else answered (Done or Rest)
  const counts = pts?.streak_ok ?? perfect
  const trainingRest = (liftStatus === 'rest' && workouts.length === 0) || checks.has('rest_training:0')
  const restingAll = liftStatus === 'rest' && (workouts.length ? workouts.every((w) => checks.has(`rest:${w.id}`) || checks.has(`off_day:${w.id}`) || checks.has(`workout:${w.id}`)) : trainingRest)
  // Coaches: one row per workout (same title + intent), listing every group that has it, instead of one copy per group
  const coachWorkouts: { w: Workout; groups: string[] }[] = []
  for (const w of workouts) {
    const key = `${w.title.trim().toLowerCase()}|${w.intent || ''}`
    const name = w.group_id ? groups.get(w.group_id) || 'Group' : 'Whole Team'
    const hit = coachWorkouts.find((c) => `${c.w.title.trim().toLowerCase()}|${c.w.intent || ''}` === key)
    if (hit) {
      if (!hit.groups.includes(name)) hit.groups.push(name)
    } else coachWorkouts.push({ w, groups: [name] })
  }

  // His Movement Screen drills go before the work, so they show on days with throwing or a lift, and not on a rest day
  const lifts = !alumni && (!!teamLift || liftWorkouts.length > 0)
  // (on a throwing day they're inside the throwing program instead)
  const throwsToday = workouts.some(isThrowing)
  // Alumni have no team program, so theirs show every day
  const correctives = !isCoach && !restingAll && !throwsToday && (alumni || workouts.length > 0 || lifts)

  return (
    <>
    {correctives && <Correctives c={cor} before={workouts.length > 0 ? 'Throw' : lifts ? 'Lift' : null} />}
    <section data-save-pulse className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
      {showHeader && (
        <div className="px-5 pt-4 pb-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Day Plan</span>
              {!isCoach && <CoachEdit href={`/office?tab=data&player=${athleteId}&sub=daily`} label="Edit" />}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-slate-400">{prettyDate(day, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
              {!isCoach && !alumni && interactive && day <= today && (
                <button
                  type="button"
                  onClick={() => restDay(!restingAll)}
                  disabled={busy === 'restday'}
                  className={`gen-hit text-[10px] font-extrabold px-2 py-0.5 rounded-full flex items-center gap-1 cursor-pointer ${restingAll ? 'bg-slate-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  <Moon className="w-3 h-3" /> {restingAll ? 'Rest Day · Undo' : 'Rest Day'}
                </button>
              )}
              {!isCoach && !alumni && pts && (
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${counts ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-600'}`}>
                  {counts ? '✓ ' : ''}
                  {earned}/{available} pts
                </span>
              )}
            </div>
          </div>
          {!isCoach && !alumni && pts && (
            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-full transition-all ${counts ? 'bg-emerald-500' : 'bg-[#1746b8]'}`} style={{ width: `${counts ? 100 : available ? Math.round((100 * earned) / available) : 0}%` }} />
            </div>
          )}
        </div>
      )}
      <ul className="gen-stage divide-y divide-slate-100">
        {/* ---- Schedule: games & practices (info only) ---- */}
        {events.filter((e) => kindOf(e.event_type) !== 'lift').sort((a, b) => KIND_ORDER.indexOf(kindOf(a.event_type)) - KIND_ORDER.indexOf(kindOf(b.event_type))).map((e, i, arr) => {
          const k = `e${e.id}`
          const isGame = /game/i.test(e.event_type)
          const ks = KIND_STYLE[kindOf(e.event_type)]
          const firstOfKind = i === 0 || kindOf(arr[i - 1].event_type) !== kindOf(e.event_type)
          return (
            <Fragment key={k}>
            {isCoach && firstOfKind && <SectionHead kind={kindOf(e.event_type)} />}
            <li className={`border-l-4 ${ks.stripe}`}>
              <Row
                icon={e.opponent_id && opps.get(e.opponent_id) ? <OpponentBadge opp={opps.get(e.opponent_id)} size={36} /> : isGame ? <Trophy className="w-4 h-4" /> : <Users className="w-4 h-4" />}
                tone={ks.tone}
                title={e.title}
                subtitle={[KIND_STYLE[kindOf(e.event_type)].label, e.start_time ? timeRange(e) : null, e.location].filter(Boolean).join(' · ')}
                open={open === k}
                onClick={() => toggle(k)}
                showCheck={false}
                interactive={interactive}
            idleLabel={idleLabel}
                checked={checks.has(`event:${e.id}`)}
                busy={busy === `event:${e.id}`}
                popping={popFor(`event:${e.id}`)}
                onCheck={() => toggleCheck('event', e.id)}
              />
              {open === k && (
                <Grow><div className="px-4 pb-4 space-y-2">
                  <RsvpButtons e={{ ...e, event_date: day }} />
                  {isCoach && rsvpable({ ...e, event_date: day }) && <PlayerRollCall e={{ ...e, event_date: day }} />}
                  {e.location && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="text-xs font-semibold text-slate-600 flex items-center gap-1 min-w-0">
                        <MapPin className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{e.location}</span>
                      </div>
                      <DirectionsButton e={e} compact />
                    </div>
                  )}
                  {gameDayLine(e) && <div className="text-xs font-extrabold text-slate-700">{gameDayLine(e)}</div>}
                  {(() => {
                    const plan = normalizePlan(e.plan)
                    if (!plan || plan.blocks.length === 0)
                      return <p className="text-xs text-slate-600 whitespace-pre-line">{e.notes || e.practice_plan || (kindOf(e.event_type) === 'practice' ? 'No plan posted yet.' : 'No details yet.')}</p>
                    return (
                      <>
                        <PracticePlanView plan={plan} startTime={e.start_time} />
                        <div className="flex gap-2 pt-1">
                          <a href={`/practice-print?event=${e.id}`} className="flex-1 py-2 rounded-xl bg-[#1746b8] text-white text-[11px] font-extrabold flex items-center justify-center gap-1">
                            <FileDown className="w-3.5 h-3.5" /> Export 1-page
                          </a>
                          {isCoach && (
                            <Link href={`/office?tab=practices&event=${e.id}`} className="flex-1 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-[11px] font-extrabold flex items-center justify-center gap-1">
                              <Pencil className="w-3.5 h-3.5" /> Edit Plan
                            </Link>
                          )}
                        </div>
                      </>
                    )
                  })()}
                  {isCoach && kindOf(e.event_type) === 'practice' && !normalizePlan(e.plan)?.blocks.length && (
                    <Link href={`/office?tab=practices&event=${e.id}`} className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1746b8]">
                      <Pencil className="w-3.5 h-3.5" /> Build a Practice Plan
                    </Link>
                  )}
                  <EditEventButton e={e} className="ml-3" />
                </div></Grow>
              )}
            </li>
            </Fragment>
          )
        })}


        {!isCoach && !alumni && (
          <>
            {/* 1. Sleep */}
            <li className="border-l-4 border-l-indigo-500">
              <Row
                icon={<Moon className="w-4 h-4" />}
                tone={SCHEDULE.tone}
                title="8+ Hours Sleep"
                subtitle={sleepHours != null ? `${sleepHours}h last night${sleepHours < 8 ? ' · under 8' : ''}` : <Txt k="dayplan.sleep.sub" />}
                open={open === 'sleep'}
                onClick={() => toggle('sleep')}
                showCheck={showCheck}
                interactive={interactive}
                idleLabel={sleepHours != null ? 'Under 8' : interactive ? 'Enter Hours' : idleLabel}
                checked={!!pts?.sleep_ok}
                busy={busy === 'sleep'}
                popping={popFor('sleep')}
                onCheck={() => toggle('sleep')}
              />
              {open === 'sleep' && (
                <Grow><div className="px-5 pb-4 pl-[4.25rem] flex items-center gap-2">
                  <input
                    inputMode="decimal"
                    value={hoursInput}
                    onChange={(e) => setHoursInput(e.target.value.replace(/[^0-9.]/g, ''))}
                    placeholder="8"
                    disabled={!interactive}
                    className="w-20 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-base font-bold text-slate-900 text-center"
                  />
                  <span className="text-xs font-bold text-slate-500 flex-1">hours</span>
                  {interactive && (
                    <button type="button" onClick={saveSleep} disabled={busy === 'sleep' || !hoursInput} className="px-4 py-2 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold disabled:opacity-40 cursor-pointer">
                      Save
                    </button>
                  )}
                </div></Grow>
              )}
            </li>

            {/* 2. Class attendance (school days; honor system, coach can override) */}
            <li className="border-l-4 border-l-indigo-500">
              <Row
                icon={<GraduationCap className="w-4 h-4" />}
                tone={school ? SCHEDULE.tone : 'bg-slate-100 text-slate-400'}
                title="Class Attendance"
                subtitle={!school ? schoolOff || 'No school today' : classOverride ? `Coach marked ${classOverride}` : <Txt k="dayplan.class.sub" />}
                open={open === 'class'}
                onClick={() => toggle('class')}
                showCheck={showCheck && school}
                interactive={interactive && !classOverride}
                idleLabel={idleLabel}
                checked={classOverride ? classOverride !== 'absent' : checks.has('class:0')}
                busy={busy === 'class:0'}
                popping={popFor('class:0')}
                onCheck={() => toggleCheck('class', 0)}
              />
              {open === 'class' && (
                <Grow>
                  <p className="px-5 pb-4 pl-[4.25rem] text-xs text-slate-600">
                    {school ? <Txt k="dayplan.class.help" /> : 'No school, so this doesn’t count today.'}
                  </p>
                </Grow>
              )}
            </li>
          </>
        )}

        {/* 3. Lift (Offseason Lifting Program in the Driveline Baseball app; Team Lift on Tue/Thu) */}
        {liftDay && !alumni && isCoach && <SectionHead kind="lift" />}
        {liftDay && !alumni && (
        <li className={`border-l-4 ${KIND_STYLE.lift.stripe}`}>
          <Row
            icon={<Dumbbell className="w-4 h-4" />}
            tone={KIND_STYLE.lift.tone}
            title={teamLift ? 'Team Lift' : 'Lift/Mobility'}
            subtitle={liftStatus === 'rest' ? 'Rest Day' : teamLift ? `${timeRange(teamLift)}${teamLift.location ? ` · ${teamLift.location}` : ''}` : null}
            open={open === 'driveline'}
            onClick={() => toggle('driveline')}
            showCheck={showCheck}
            interactive={interactive}
            idleLabel={idleLabel}
            checked={liftStatus === 'done' || liftStatus === 'rest'}
            doneLabel={liftStatus === 'rest' ? 'Rest' : undefined}
            busy={busy === 'lift'}
            popping={popFor('lift')}
            onCheck={() => setLift(liftStatus === 'rest' ? 'rest' : 'done')}
          />
          {open === 'driveline' && (
            <Grow><div className="px-5 pb-4 pl-[4.25rem] space-y-2">
              {teamLift && (
                <div className="rounded-xl bg-purple-50 border border-purple-200 px-3 py-2 text-xs">
                  <div className="font-extrabold text-purple-800">{teamLift.title} · {timeRange(teamLift)}</div>
                  <div className="font-semibold text-purple-700">{teamLift.notes || <>{teamLift.location || 'Weight Room'} · <Txt k="dayplan.teamlift.note" /></>}</div>
                  <div className="mt-1.5"><DirectionsButton e={teamLift} compact /></div>
                  <EditEventButton e={teamLift} className="mt-1" />
                </div>
              )}
              {liftWorkouts[0] && <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-700">{liftWorkouts[0].title}</div>}
              <p className="text-xs text-slate-600">
                {isCoach ? 'Players’ lifts and mobility are programmed in the Driveline Baseball app.' : <Txt k="dayplan.lift.help" />}
              </p>
              {liftWorkouts[0] && <CoachEdit href="/office?tab=programs" label="Edit Lifting Program" />}
              {interactive && (
                <button type="button" onClick={() => setLift('rest')} disabled={busy === 'lift'} className={`w-full py-2 rounded-xl text-xs font-extrabold cursor-pointer ${liftStatus === 'rest' ? 'bg-slate-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                  {liftStatus === 'rest' ? 'Rest day · tap to undo' : 'Mark Rest Day'}
                </button>
              )}
              <a href={DRIVELINE_APP_URL} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-extrabold">
                Open Driveline Baseball <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div></Grow>
          )}
        </li>
        )}

        {/* 4. Baseball training: assigned throwing / hitting work, or your own on the honor system */}
        {isCoach && coachWorkouts.length > 0 && <SectionHead kind="training" />}
        {(isCoach ? coachWorkouts.map((c) => c.w) : workouts).map((w) => {
          const k = `w${w.id}`
          const sameAs = isCoach ? coachWorkouts.find((c) => c.w.id === w.id)?.groups ?? [] : []
          // a coach's own calendar shows what everyone does; each player also gets his group's drills
          const its = items.filter((i) => i.workout_id === w.id && !(isCoach && i.series_id)).sort((a, b) => a.block_index - b.block_index || a.item_index - b.item_index)
          const counts = new Map<number, number>()
          its.forEach((i) => counts.set(i.block_index, (counts.get(i.block_index) || 0) + 1))
          const labels = itemLabels(its)
          const total = its.reduce((n, i) => n + i.sets, 0)
          const done = its.reduce((n, i) => n + Math.min(i.sets, logged.get(i.id) || 0), 0)
          const group = isCoach && sameAs.length > 1 ? `${sameAs.slice(0, 2).join(', ')}${sameAs.length > 2 ? ` +${sameAs.length - 2} more` : ''}` : w.group_id ? groups.get(w.group_id) : 'Whole Team'
          const wTools = tools.filter((t) => t.workout_id === w.id)
          const toolsDone = wTools.filter((t) => toolDone.has(`${w.id}:${t.script_id}`)).length
          const offDay = checks.has(`off_day:${w.id}`)
          const rested = offDay || checks.has(`rest:${w.id}`)
          const sw = isCoach ? undefined : swaps.get(w.id)
          const swInfo = sw ? swapDrills.get(w.board_id ? boardKey(w.id, sw.intent) : sw.template_id ?? 0) : undefined
          const swWait = sw && w.board_id && (!swInfo || swInfo.failed) ? (swInfo ? 'failed' : 'loading') : null
          const throwing = !isCoach && isThrowing(w)
          const pk = (w as Workout & { program_kind?: string | null }).program_kind
          const intentChoice = !!w.intent && !!pk && pk !== 'lifting'
          return (
            <li key={k} className={`border-l-4 ${w.intent ? INTENT_STYLE[w.intent].stripe : KIND_STYLE.training.stripe}`}>
              <Row
                icon={w.intent ? <Target className="w-4 h-4" /> : <BaseballIcon className="w-4 h-4" />}
                tone={w.intent ? INTENT_STYLE[w.intent].chip : TRAINING.tone}
                title={w.title}
                subtitle={
                  isCoach
                    ? `${group} · ${w.intent ? `${INTENT_LABEL[w.intent]} intent` : phaseLabel(w.phase)}${wTools.length ? ` · ${wTools.length} tool${wTools.length === 1 ? '' : 's'}` : ''}`
                    : rested
                      ? offDay
                        ? 'Off Day · rest counts'
                        : 'Rest · counts toward your streak'
                      : sw
                        ? `Did ${INTENT_LABEL[sw.intent]} instead of ${w.intent ? INTENT_LABEL[w.intent] : 'the plan'}`
                        : [w.intent ? `${INTENT_LABEL[w.intent]} intent` : phaseLabel(w.phase), total ? `${done}/${total} sets` : null, wTools.length ? `${toolsDone}/${wTools.length} bullpen` : null].filter(Boolean).join(' · ')
                }
                open={open === k}
                onClick={() => toggle(k)}
                showCheck={showCheck}
                interactive={interactive}
            idleLabel={idleLabel}
                checked={checks.has(`workout:${w.id}`) || (total > 0 && done >= total) || rested}
                doneLabel={rested && !offDay ? 'Rest' : undefined}
                busy={busy === `workout:${w.id}`}
                popping={popFor(`workout:${w.id}`)}
                onCheck={() => (rested ? toggleRest(w) : toggleCheck('workout', w.id))}
              />
              {open === k && (
                <Grow><div className="px-4 pb-4 space-y-2">
                  {!isCoach && interactive && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Today I Did</div>
                      <div className="flex gap-1.5">
                        {(intentChoice ? (['high', 'med', 'low'] as Intent[]) : []).map((it) => {
                          const on = !rested && (sw ? sw.intent === it : w.intent === it)
                          return (
                            <button
                              key={it}
                              type="button"
                              disabled={busy === `workout:${w.id}`}
                              onClick={() => {
                                if (rested) toggleRest(w)
                                setSwap(w, it)
                              }}
                              className={`flex-1 min-h-10 rounded-xl text-xs font-extrabold border-2 cursor-pointer ${on ? `${INTENT_STYLE[it].chip} border-current` : 'bg-white text-slate-500 border-slate-200'}`}
                            >
                              {INTENT_LABEL[it]}
                              {w.intent === it && <span className="block text-[8px] font-bold opacity-70 -mt-0.5">PLAN</span>}
                            </button>
                          )
                        })}
                        {!intentChoice && (
                          <button
                            type="button"
                            disabled={busy === `workout:${w.id}`}
                            onClick={() => (rested ? toggleRest(w) : toggleCheck('workout', w.id))}
                            className={`flex-1 min-h-10 rounded-xl text-xs font-extrabold border-2 cursor-pointer ${!rested && checks.has(`workout:${w.id}`) ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-emerald-700 border-emerald-200'}`}
                          >
                            Did It
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy === `workout:${w.id}`}
                          onClick={() => toggleRest(w)}
                          className={`flex-1 min-h-10 rounded-xl text-xs font-extrabold border-2 flex items-center justify-center gap-1 cursor-pointer ${rested ? 'bg-slate-600 text-white border-slate-600' : 'bg-white text-slate-500 border-slate-200'}`}
                        >
                          <Moon className="w-3.5 h-3.5" /> Rest
                        </button>
                      </div>
                      {preview && <p className="text-[10px] font-bold text-amber-700">Preview: shows what the player would see. Nothing is saved.</p>}
                      {sw && !rested && (
                        <p className="text-[11px] font-semibold text-slate-500">
                          Showing {swInfo?.name || `the ${INTENT_LABEL[sw.intent]} workout`}. Tap Mark Complete when you’re done.
                        </p>
                      )}
                    </div>
                  )}
                  {throwing && !rested && (its.length > 0 || swInfo) && (
                    <button type="button" onClick={() => setWorking(w.id)} className="w-full min-h-12 rounded-2xl bg-[#ffd447] text-[#0b1c4d] text-[15px] font-black cursor-pointer">
                      {interactive ? 'Start Today’s Work' : 'See the Day, Step by Step'}
                    </button>
                  )}
                  {throwing && working === w.id && (
                    <TodaysWork
                      athleteId={athleteId}
                      day={day}
                      title={w.title}
                      wait={swWait}
                      onRetry={() => sw && loadBoardSwap(w.id, sw.intent)}
                      intent={sw?.intent ?? w.intent ?? 'med'}
                      plan={w.intent ?? 'med'}
                      items={workItems(w, its, labels, sw && swInfo ? swInfo.drills : null, exercises)}
                      note={sw ? null : w.notes}
                      board={!!w.board_id}
                      group={w.board_id ? team : null}
                      tools={wTools.map((t) => ({ id: t.script_id, title: scripts.get(t.script_id)?.title ?? 'Bullpen', done: toolDone.has(`${w.id}:${t.script_id}`), start: onStartTool ? () => onStartTool(t.script_id, w.id, scripts.get(t.script_id)?.title ?? 'Bullpen') : undefined }))}
                      correctives={cor}
                      lift={liftDay ? { done: liftStatus === 'done', rest: liftStatus === 'rest', line: teamLift ? timeRange(teamLift) || 'Team Lift' : 'From your lifting program', toggle: () => setLift(liftStatus === 'rest' ? 'rest' : 'done') } : null}
                      checks={checks}
                      complete={checks.has(`workout:${w.id}`)}
                      interactive={interactive}
                      workoutId={w.id}
                      onCheck={checkDrills}
                      onIntent={(i) => setSwap(w, i)}
                      onFinish={() => !checks.has(`workout:${w.id}`) && toggleCheck('workout', w.id)}
                      onClose={() => setWorking(null)}
                    />
                  )}
                  {wTools.length > 0 && (
                    <ul className="space-y-1.5">
                      {wTools.map((t) => {
                        const sc = scripts.get(t.script_id)
                        const finished = toolDone.has(`${w.id}:${t.script_id}`)
                        return (
                          <li key={t.id} className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
                            <Crosshair className="w-4 h-4 text-amber-700 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-extrabold text-slate-900 truncate">{sc?.title ?? 'Bullpen'}</div>
                              <div className="text-[10px] font-semibold text-slate-500">{sc ? `${sc.pitch_count} pitches` : ''}{t.notes ? ` · ${t.notes}` : ''}</div>
                            </div>
                            {isCoach ? null : finished ? (
                              <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-1 rounded-lg">Done</span>
                            ) : onStartTool ? (
                              <button type="button" onClick={() => onStartTool(t.script_id, w.id, sc?.title ?? 'Bullpen')} className="px-2.5 py-1.5 rounded-lg bg-[#1746b8] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer">
                                <Play className="w-3 h-3" /> Start
                              </button>
                            ) : (
                              <Link href="/training" className="px-2.5 py-1.5 rounded-lg bg-[#1746b8] text-white text-[11px] font-extrabold">Start</Link>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                  {!renderWorkout && w.notes && w.intent && <p className="text-xs font-semibold text-slate-600 pl-1">{w.notes}</p>}
                  {w.focus_block && focus.length > 0 && (
                    <div className="rounded-xl bg-violet-50 border border-violet-200 px-3 py-2">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-violet-700 mb-1">Your Focus</div>
                      {focus.map((f) => (
                        <div key={f.title} className="text-xs font-semibold text-slate-700">
                          <span className="font-extrabold text-slate-900">{f.title}:</span> {f.drills.map((d) => d.name + (d.freq ? ` (${d.freq})` : '')).join(', ')}
                        </div>
                      ))}
                    </div>
                  )}
                  {isCoach && w.board_id && <p className="text-xs font-semibold text-slate-600 pl-1">Each player also gets his own group&rsquo;s drills.</p>}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pl-1">
                    <CoachEdit href={w.board_id ? '/office?tab=board' : w.program_assignment_id ? '/office?tab=drills&sub=programs' : `/office?tab=workouts&date=${day}&workout=${w.id}`} label={w.board_id ? 'Throwing Board' : w.program_assignment_id ? 'Edit Program' : 'Edit Workout'} />
                  </div>
                  {!isCoach && dow.team && <DrillOfWeekCard drill={dow.team} />}
                  {!isCoach && <LogStat athleteId={athleteId} date={day} interactive={interactive} />}
                  {throwing && !rested && <CorrectivesInline c={cor} athleteId={athleteId} athleteName={profile.full_name} onSaved={after} />}
                  {swWait && !rested ? (
                    swWait === 'failed' ? (
                      <button type="button" onClick={() => loadBoardSwap(w.id, sw!.intent)} className="w-full min-h-11 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-[#1746b8] cursor-pointer">Drills Didn’t Load. Try Again</button>
                    ) : (
                      <div role="status" aria-label="Loading" className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
                    )
                  ) : sw && !rested && swInfo ? (
                    <ul className="pl-[3.25rem] space-y-1.5">
                      {swInfo.drills.map((x, n) => (
                        <li key={x.key} className="text-xs font-semibold text-slate-700">
                          {x.section && x.section !== swInfo.drills[n - 1]?.section && (
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mt-1 mb-1">{x.section}</div>
                          )}
                          <div className="flex items-start gap-2">
                            <span className="w-7 h-6 rounded-md bg-amber-50 text-amber-700 text-[10px] font-extrabold flex items-center justify-center shrink-0">{(x.block || '').split(' ')[0] || '•'}</span>
                            <DrillReveal compact className="flex-1 min-w-0 pt-0.5" name={x.name} videoUrl={x.video_url} notes={x.notes} meta={`${x.sets ?? ''}× ${x.reps || ''}`} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : renderWorkout ? (
                    its.length > 0 && renderWorkout(w, its)
                  ) : (
                    <div className="pl-[3.25rem] space-y-2">
                      <ul className="space-y-1.5">
                        {its.map((i, n) => (
                          <li key={i.id} className="text-xs font-semibold text-slate-700">
                            {sectionOf(i.notes) && sectionOf(i.notes) !== sectionOf(its[n - 1]?.notes) && (
                              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mt-1 mb-1">{sectionOf(i.notes)}</div>
                            )}
                            <div className="relative flex items-start gap-2">
                            {/* Progression block name sits in the left margin (no extra height): first drill of the block names it, the rest get a thin line */}
                            {blockNameOf(i.notes) &&
                              (blockNameOf(i.notes) !== blockNameOf(its[n - 1]?.notes) || sectionOf(i.notes) !== sectionOf(its[n - 1]?.notes) ? (
                                <span className="absolute -left-[3.25rem] top-0 w-[2.9rem] h-6 flex items-center justify-end text-right text-[8.5px] leading-[1.05] font-extrabold uppercase tracking-tight text-slate-400 line-clamp-2 break-words" title={blockNameOf(i.notes)!}>
                                  {blockNameOf(i.notes)}
                                </span>
                              ) : (
                                <span className="absolute -left-[0.4rem] -top-1.5 bottom-0 w-px bg-slate-200" />
                              ))}
                            <span className="w-7 h-6 rounded-md bg-amber-50 text-amber-700 text-[10px] font-extrabold flex items-center justify-center shrink-0">
                              {labels.get(i.id)}
                            </span>
                            {/* Tap a drill to watch its video and read the how-to right here */}
                            <DrillReveal
                              compact
                              className="flex-1 min-w-0 pt-0.5"
                              name={exercises.get(i.exercise_id)?.name ?? 'Drill'}
                              videoUrl={exercises.get(i.exercise_id)?.video_url}
                              notes={exercises.get(i.exercise_id)?.notes}
                              meta={`${i.sets}× ${i.reps || ''}`}
                            />
                            </div>
                          </li>
                        ))}
                      </ul>
                      {!isCoach && its.length > 0 && (
                        <Link href="/training" className="block text-center py-2.5 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold">
                          Log It in Training
                        </Link>
                      )}
                    </div>
                  )}
                </div></Grow>
              )}
            </li>
          )
        })}

        {!isCoach && workouts.length === 0 && (
          <li className={`border-l-4 ${TRAINING.stripe}`}>
            <Row
              icon={<BaseballIcon className="w-4 h-4" />}
              tone={trainingRest ? 'bg-slate-100 text-slate-400' : TRAINING.tone}
              title="Baseball Training"
              subtitle={trainingRest ? 'Rest Day' : <Txt k="dayplan.training.sub" />}
              open={open === 'training'}
              onClick={() => toggle('training')}
              showCheck={showCheck && !alumni}
              interactive={interactive}
              idleLabel={idleLabel}
              checked={checks.has('training:0') || trainingRest}
              doneLabel={trainingRest && !checks.has('training:0') ? 'Rest' : undefined}
              busy={busy === 'training:0'}
              popping={popFor('training:0')}
              onCheck={() => (checks.has('rest_training:0') ? toggleTrainingRest() : toggleCheck('training', 0))}
            />
            {open === 'training' && (
              <Grow><div className="px-4 pb-4 space-y-2">
                {interactive && !(liftStatus === 'rest' && !checks.has('rest_training:0')) && (
                  <button
                    type="button"
                    onClick={toggleTrainingRest}
                    disabled={busy === 'training:0'}
                    className={`w-full min-h-10 rounded-xl text-xs font-extrabold border-2 flex items-center justify-center gap-1 cursor-pointer ${checks.has('rest_training:0') ? 'bg-slate-600 text-white border-slate-600' : 'bg-white text-slate-500 border-slate-200'}`}
                  >
                    <Moon className="w-3.5 h-3.5" /> {checks.has('rest_training:0') ? 'Resting Today · Undo' : 'Rest Today'}
                  </button>
                )}
                <p className="pl-[3.25rem] text-xs text-slate-600"><Txt k="dayplan.training.help" /></p>
                {dow.team && <DrillOfWeekCard drill={dow.team} />}
                <LogStat athleteId={athleteId} date={day} interactive={interactive} />
              </div></Grow>
            )}
          </li>
        )}

        {/* 5. Readiness check-in */}
        {!isCoach && !alumni && (
          <li className="border-l-4 border-l-emerald-500">
            <Row
              icon={<HeartPulse className="w-4 h-4" />}
              tone="bg-emerald-100 text-emerald-700"
              title="Readiness Check-In"
              subtitle={pts?.readiness_ok ? 'Done · tap to see your score' : <Txt k="dayplan.readiness.sub" />}
              open={open === 'readiness'}
              onClick={() => toggle('readiness')}
              showCheck={showCheck}
              interactive={interactive}
              idleLabel={interactive ? 'Check In' : idleLabel}
              checked={!!pts?.readiness_ok}
              busy={false}
              popping={0}
              onCheck={() => toggle('readiness')}
            />
            {open === 'readiness' && (
              <Grow><div className="px-4 pb-4">
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                  {interactive ? (
                    <ReadinessCheckIn athleteId={athleteId} date={day} embedded onSaved={() => { setOpen(null); after() }} />
                  ) : (
                    <p className="text-xs text-slate-500">{day > today ? 'Check in on the day.' : 'Too far back to change.'}</p>
                  )}
                </div>
              </div></Grow>
            )}
          </li>
        )}
      </ul>
      {!isCoach && day !== today && (
        <p className="px-5 py-3 text-[10px] font-semibold text-slate-400">
          {interactive ? 'Past day: check off anything you forgot to log.' : day < today ? 'More than a week ago: showing what you completed.' : 'Upcoming: you can check items off on the day.'}
        </p>
      )}
    </section>
    </>
  )
}

function Row({
  icon,
  tone,
  title,
  subtitle,
  open,
  onClick,
  showCheck,
  interactive,
  checked,
  busy,
  onCheck,
  popping = 0,
  idleLabel,
  doneLabel,
}: {
  icon: React.ReactNode
  tone: string
  title: string
  subtitle: React.ReactNode
  open: boolean
  onClick: () => void
  showCheck: boolean
  interactive: boolean
  checked: boolean
  busy: boolean
  onCheck: () => void
  popping?: number
  idleLabel: string
  /** label under a filled check (default Complete; Rest for rested items) */
  doneLabel?: string
}) {
  return (
    <div className="flex items-center gap-1 pr-2">
      <button type="button" onClick={onClick} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-3 pl-4 py-3 text-left cursor-pointer">
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>{icon}</span>
        <div className="flex-1 min-w-0">
          <div className={`text-sm font-extrabold truncate ${checked && showCheck ? 'text-slate-400 line-through decoration-2' : 'text-slate-900'}`}>{title}</div>
          <div className="text-[11px] font-semibold text-slate-500 truncate">{subtitle}</div>
        </div>
        <ChevronDown className={`w-4 h-4 text-slate-300 shrink-0 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {showCheck && (
        <button
          type="button"
          onClick={onCheck}
          disabled={busy || !interactive}
          aria-label={checked ? `Mark ${title} not done` : `Mark ${title} complete`}
          aria-pressed={checked}
          className={`shrink-0 w-[4.5rem] flex flex-col items-center gap-1 py-2 ${interactive ? 'cursor-pointer' : 'cursor-default'}`}
        >
          {checked ? (
            <PopCircle amount={popping}>
              <Morph state="on">
                <Check className="w-5 h-5" strokeWidth={3} />
              </Morph>
            </PopCircle>
          ) : (
            <span className={`w-10 h-10 rounded-full flex items-center justify-center bg-white border-[2.5px] text-slate-300 transition active:scale-90 ${interactive ? 'border-slate-300' : 'border-dashed border-slate-200'}`}>
              <Morph state="off">
                <Check className="w-5 h-5" strokeWidth={3} />
              </Morph>
            </span>
          )}
          <Morph state={checked} className={`text-[9px] font-extrabold uppercase tracking-wide leading-none ${checked ? 'text-emerald-600' : 'text-slate-400'}`}>
            {checked ? doneLabel || 'Complete' : idleLabel}
          </Morph>
        </button>
      )}
    </div>
  )
}

/** Calendar order for the coach Day Plan sections */
const KIND_ORDER = ['game', 'practice', 'lift', 'program', 'deadline', 'training'] as const
/** Coach Day Plan: a section title in the calendar color (Games, Practice, Training, Program Events, Workouts) */
function SectionHead({ kind }: { kind: keyof typeof KIND_STYLE }) {
  const ks = KIND_STYLE[kind]
  return (
    <li className="px-4 pt-3 pb-1.5 bg-slate-50 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
      <span className={`w-2 h-2 rounded-full ${ks.dot}`} />
      {ks.group}
    </li>
  )
}
