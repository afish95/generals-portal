'use client'

import { CloseX } from '@/components/ui'
import { useEffect, useMemo, useState } from 'react'
import LocationField from './LocationField'
import Link from 'next/link'
import { CalendarPlus, ChevronRight, Trash2, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { inputClass, SectionLabel } from '@/components/ui'
import { SheetFrame } from '@/components/office/roster/shared'
import { isAlumGroup, addDays, localDate, prettyDate, type Group } from '@/lib/training'
import { notifyPlayers } from '@/lib/notify'
import SendNotification from '@/components/SendNotification'
import OpponentBadge from '@/components/OpponentBadge'
import OpponentsSheet from './OpponentsSheet'
import { opponentFromTitle, useOpponents } from '@/lib/opponents'
import { EVENT_KINDS, KIND_STYLE, kindOf, timeRange, to12h, to24h, type EventKind, type ScheduleEvent } from '@/lib/schedule'
import { useNotifyDefault } from '@/lib/notifyDefaults'

type Row = { key: string; first: ScheduleEvent; days: ScheduleEvent[] }
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SCHOOL_YEAR_END = '2027-06-08'

/** Coach Office → Schedule: games, practices and program events (fundraisers, meetings, deadlines) for the whole program or chosen groups. */
export default function ScheduleTab({ groups, openEventId }: { groups: Group[]; openEventId?: number | null }) {
  const today = localDate()
  const [events, setEvents] = useState<ScheduleEvent[] | null>(null)
  const [kind, setKind] = useState<EventKind | 'all'>('all')
  const [past, setPast] = useState(false)
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [version, setVersion] = useState(0)
  const [msg, setMsg] = useState<string | null>(null)
  const [showOpps, setShowOpps] = useState(false)
  const opps = useOpponents()

  useEffect(() => {
    createClient()
      .from('team_schedule')
      .select('*')
      .gte('event_date', past ? addDays(today, -365) : addDays(today, -1))
      .lte('event_date', past ? addDays(today, -1) : addDays(today, 400))
      .order('event_date', { ascending: !past })
      .then(({ data }) => setEvents((data as ScheduleEvent[]) || []))
  }, [past, today, version])

  // Days created together (a series) show as one row
  const rows = useMemo(() => {
    const out: Row[] = []
    const bySeries = new Map<string, Row>()
    for (const e of events || []) {
      if (kind !== 'all' && kindOf(e.event_type) !== kind) continue
      if (e.series_id) {
        const r = bySeries.get(e.series_id)
        if (r) {
          r.days.push(e)
          continue
        }
        const n = { key: e.series_id, first: e, days: [e] }
        bySeries.set(e.series_id, n)
        out.push(n)
      } else out.push({ key: `e${e.id}`, first: e, days: [e] })
    }
    return out
  }, [events, kind])

  useEffect(() => {
    if (!openEventId || !events) return
    const r = rows.find((x) => x.days.some((d) => d.id === openEventId))
    if (r) setEditing(r)
  }, [openEventId, events, rows])

  const gName = new Map(groups.map((g) => [g.id, g.name]))
  const who = (ids: number[] | null | undefined) => (!ids?.length ? 'Whole program' : ids.map((i) => gName.get(i) || 'Group').join(', '))
  const dateLabel = (r: Row) => {
    const ds = r.days.map((d) => d.event_date).sort()
    if (ds.length === 1) return prettyDate(ds[0], { weekday: 'short', month: 'short', day: 'numeric' })
    return `${prettyDate(ds[0], { month: 'short', day: 'numeric' })} – ${prettyDate(ds[ds.length - 1], { month: 'short', day: 'numeric' })} · ${ds.length} days`
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3 lg:space-y-0 lg:flex lg:flex-row-reverse lg:items-center lg:gap-4">
      <div className="flex gap-2 lg:shrink-0">
        <button type="button" onClick={() => setEditing('new')} className="flex-1 lg:flex-none lg:px-8 py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
          <CalendarPlus className="w-4 h-4" /> Add Event
        </button>
        <button type="button" onClick={() => setShowOpps(true)} className="px-4 py-3 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 cursor-pointer">
          Opponents
        </button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1 lg:pb-0 lg:flex-1 lg:flex-wrap">
        {(['all', ...EVENT_KINDS.map((k) => k.key)] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold shrink-0 cursor-pointer ${kind === k ? 'bg-[#1746b8] text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
            {k === 'all' ? 'All' : k === 'lift' ? 'Training' : EVENT_KINDS.find((x) => x.key === k)!.label + 's'}
          </button>
        ))}
        <button type="button" onClick={() => setPast((p) => !p)} className={`ml-auto lg:ml-3 px-3 py-1.5 rounded-full text-[11px] font-extrabold shrink-0 cursor-pointer ${past ? 'bg-slate-700 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
          {past ? 'Past' : 'Upcoming'}
        </button>
      </div>
      </div>
      {showOpps && <OpponentsSheet onClose={() => setShowOpps(false)} />}
      {msg && <p className="text-xs font-extrabold text-emerald-700">{msg}</p>}
      {events === null ? (
        <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />
      ) : rows.length === 0 ? (
        <p className="text-center text-xs font-semibold text-slate-500 py-8">Nothing scheduled.</p>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 divide-y divide-slate-100 overflow-hidden lg:grid lg:grid-cols-2 lg:divide-y-0 lg:gap-px lg:bg-slate-100">
          {rows.map((r) => {
            const st = KIND_STYLE[kindOf(r.first.event_type)]
            return (
              <button key={r.key} type="button" onClick={() => setEditing(r)} className="w-full flex items-center gap-3 px-4 py-3 text-left bg-white hover:bg-slate-50 cursor-pointer">
                <span className={`w-1.5 self-stretch rounded-full ${st.bar}`} />
                {r.first.opponent_id && opps.get(r.first.opponent_id) && <OpponentBadge opp={opps.get(r.first.opponent_id)} size={32} />}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 truncate">{r.first.title}</div>
                  <div className="text-[11px] font-semibold text-slate-500 truncate">
                    {dateLabel(r)} · {timeRange(r.first)}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-400 truncate">{[r.first.location, who(r.first.group_ids)].filter(Boolean).join(' · ')}</div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
              </button>
            )
          })}
        </div>
      )}
      {editing && (
        <EventSheet
          row={editing === 'new' ? null : editing}
          groups={groups}
          onClose={() => setEditing(null)}
          onSaved={(m) => {
            setEditing(null)
            setMsg(m)
            setVersion((v) => v + 1)
          }}
        />
      )}
    </div>
  )
}

export function EventSheet({ row, groups, onClose, onSaved, initialDate }: { row: Row | null; groups: Group[]; onClose: () => void; onSaved: (msg: string) => void; /** New events: start on this day */ initialDate?: string }) {
  const first = row?.first
  const today = localDate()
  const [title, setTitle] = useState(first?.title || '')
  const [kind, setKind] = useState<EventKind>(first ? kindOf(first.event_type) : 'program')
  const [start, setStart] = useState(first?.event_date || initialDate || today)
  // Google Calendar–style repeat
  const seriesDays = row ? row.days.map((d) => d.event_date).sort() : []
  const seriesDows = [...new Set(seriesDays.map((d) => new Date(`${d}T12:00:00`).getDay()))].sort()
  const [changeRepeat, setChangeRepeat] = useState(false)
  const [repeat, setRepeat] = useState<'none' | 'daily' | 'weekdays' | 'weekly'>(row && row.days.length > 1 ? 'weekly' : 'none')
  const [weekdays, setWeekdays] = useState<number[]>(row && row.days.length > 1 ? seriesDows : [new Date(`${first?.event_date || initialDate || today}T12:00:00`).getDay()])
  const [every, setEvery] = useState(1)
  const [endMode, setEndMode] = useState<'date' | 'count'>('date')
  const [end, setEnd] = useState(row && row.days.length > 1 ? seriesDays[seriesDays.length - 1] : SCHOOL_YEAR_END)
  const [count, setCount] = useState(10)
  const [schoolOnly, setSchoolOnly] = useState(true)
  const [daysOff, setDaysOff] = useState<Set<string>>(new Set())
  useEffect(() => {
    createClient()
      .from('school_days_off')
      .select('day')
      .then(({ data }) => setDaysOff(new Set(((data as { day: string }[]) || []).map((d) => d.day))))
  }, [])
  const [startTime, setStartTime] = useState(to24h(first?.start_time))
  const [endTime, setEndTime] = useState(to24h(first?.end_time))
  const [location, setLocation] = useState(first?.location || '')
  const [locationUrl, setLocationUrl] = useState(first?.location_url || '')
  // Places already on the schedule (newest first), offered first in the location search
  const [recentPlaces, setRecentPlaces] = useState<{ location: string; url: string | null }[]>([])
  useEffect(() => {
    createClient()
      .from('team_schedule')
      .select('location, location_url')
      .not('location', 'is', null)
      .order('event_date', { ascending: false })
      .limit(400)
      .then(({ data }) => {
        const seen = new Map<string, { location: string; url: string | null }>()
        for (const r of (data as { location: string | null; location_url: string | null }[]) || []) {
          const l = (r.location || '').trim()
          if (!l || /^(home|away|tba)$/i.test(l)) continue
          const k = l.toLowerCase()
          if (!seen.has(k)) seen.set(k, { location: l, url: r.location_url })
          else if (!seen.get(k)!.url && r.location_url) seen.get(k)!.url = r.location_url
        }
        setRecentPlaces([...seen.values()])
      })
  }, [])
  const [arrive, setArrive] = useState(to24h(first?.arrive_time))
  const [depart, setDepart] = useState(to24h(first?.depart_time))
  const [uniform, setUniform] = useState(first?.uniform || '')
  const [groupIds, setGroupIds] = useState<number[]>(first?.group_ids || [])
  const [notes, setNotes] = useState(first?.notes || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notify, setNotify] = useNotifyDefault(row ? 'eventEdits' : 'events', !row)
  const opps = useOpponents()
  const [opponentId, setOpponentId] = useState<number | null>(first?.opponent_id ?? null)
  const [oppTouched, setOppTouched] = useState(!!first?.opponent_id)
  // Pick the opponent from the title as the coach types ("Varsity vs Lincoln"), until they choose one by hand
  useEffect(() => {
    if (oppTouched) return
    const n = opponentFromTitle(title)?.toLowerCase()
    const hit = n ? [...opps.values()].find((o) => o.name.toLowerCase() === n || n.startsWith(o.name.toLowerCase())) : null
    setOpponentId(hit?.id ?? null)
  }, [title, opps, oppTouched])

  // Push + announcement to everyone the event is for (whole program, or players in the chosen groups)
  const sendNotice = async (days: string[], updated: boolean) => {
    const sorted = [...days].sort()
    const when =
      sorted.length > 1
        ? `${prettyDate(sorted[0], { month: 'short', day: 'numeric' })} – ${prettyDate(sorted[sorted.length - 1], { month: 'short', day: 'numeric' })}`
        : prettyDate(sorted[0], { weekday: 'short', month: 'short', day: 'numeric' })
    const f = fields()
    const body = [when, f.start_time ? (f.end_time ? `${f.start_time} – ${f.end_time}` : f.start_time) : null, f.location].filter(Boolean).join(' · ')
    let recipientIds: string[] | undefined
    if (f.group_ids) {
      const sb = createClient()
      const { data: gm } = await sb.from('group_members').select('athlete_id').in('group_id', f.group_ids)
      const ids = [...new Set(((gm as { athlete_id: string }[]) || []).map((m) => m.athlete_id))]
      const { data: pl } = ids.length ? await sb.from('profiles').select('id').in('id', ids).eq('role', 'player').eq('is_active', true).eq('is_alumni', false) : { data: [] }
      recipientIds = ((pl as { id: string }[]) || []).map((p) => p.id)
      if (!recipientIds.length) return
    }
    await notifyPlayers({ title: `${updated ? 'Updated: ' : ''}${f.title}`.slice(0, 120), body, url: '/calendar', recipientIds, everyone: !f.group_ids, kind: 'workout' })
  }

  const pickable = groups.filter((g) => !isAlumGroup(g) && !g.name.startsWith('Demo') && !(g.category === 'Workout' && g.name.includes(' · ')))
  const dates = useMemo(() => {
    if (row && !changeRepeat) return []
    if (repeat === 'none') return [start]
    const out: string[] = []
    const startDow = new Date(`${start}T12:00:00`).getDay()
    const weekStart = addDays(start, -startDow)
    const limit = endMode === 'count' ? Math.min(count, 300) : 300
    for (let d = start; out.length < limit && d <= (endMode === 'date' ? end || start : '2100-01-01') && d <= addDays(start, 730); d = addDays(d, 1)) {
      const dow = new Date(`${d}T12:00:00`).getDay()
      const weekIdx = Math.floor((Date.parse(`${d}T12:00:00`) - Date.parse(`${weekStart}T12:00:00`)) / (7 * 86400000))
      const on =
        repeat === 'daily' ? true : repeat === 'weekdays' ? dow >= 1 && dow <= 5 : weekdays.includes(dow) && weekIdx % every === 0
      if (!on) continue
      if (schoolOnly && (dow === 0 || dow === 6 || daysOff.has(d))) continue
      out.push(d)
    }
    return out
  }, [row, changeRepeat, start, repeat, weekdays, every, endMode, end, count, schoolOnly, daysOff])

  const fields = () => ({
    title: title.trim(),
    event_type: first && kindOf(first.event_type) === kind ? first.event_type : EVENT_KINDS.find((k) => k.key === kind)!.type,
    start_time: startTime ? to12h(startTime) : null,
    end_time: endTime ? to12h(endTime) : null,
    location: location.trim() || null,
    location_url: /^https?:\/\//.test(locationUrl.trim()) ? locationUrl.trim() : null,
    group_ids: groupIds.length ? groupIds : null,
    notes: notes.trim() || null,
    opponent_id: kind === 'game' ? opponentId : null,
    arrive_time: arrive ? to12h(arrive) : null,
    depart_time: depart ? to12h(depart) : null,
    uniform: uniform.trim() || null,
    updated_at: new Date().toISOString(),
  })

  const save = async () => {
    if (!title.trim()) return setError('Add a title.')
    if (!row && dates.length === 0) return setError('Pick at least one day.')
    setBusy(true)
    setError(null)
    const sb = createClient()
    if (row && changeRepeat) {
      // Keep days before the new start date; replace everything from then on with the new pattern
      if (!dates.length) {
        setBusy(false)
        return setError('No days match the new repeat.')
      }
      const sid = first!.series_id || crypto.randomUUID()
      const ids = row.days.map((d) => d.id)
      const { error: e1 } = await sb.from('team_schedule').update({ ...fields(), series_id: sid }).in('id', ids)
      const drop = row.days.filter((d) => d.event_date >= start).map((d) => d.id)
      const { error: e2 } = e1 ? { error: e1 } : drop.length ? await sb.from('team_schedule').delete().in('id', drop) : { error: null }
      const { error: e3 } = e2 ? { error: e2 } : await sb.from('team_schedule').insert(dates.map((d) => ({ ...fields(), event_date: d, series_id: sid, source: 'manual' })))
      if (!e3 && notify) await sendNotice(dates, true)
      setBusy(false)
      if (e3) return setError(e3.message)
      return onSaved(`Repeat updated: ${dates.length} day${dates.length === 1 ? '' : 's'} from ${prettyDate(start, { month: 'short', day: 'numeric' })}.`)
    }
    if (row) {
      const ids = row.days.map((d) => d.id)
      const patch: Record<string, unknown> = fields()
      if (row.days.length === 1) patch.event_date = start
      const { error: e } = await sb.from('team_schedule').update(patch).in('id', ids)
      if (!e && notify) await sendNotice(row.days.length === 1 ? [start] : row.days.map((d) => d.event_date), true)
      setBusy(false)
      if (e) return setError(e.message)
      return onSaved(row.days.length > 1 ? `Updated all ${row.days.length} days.` : 'Event saved.')
    }
    const series = dates.length > 1 ? crypto.randomUUID() : null
    const { error: e } = await sb.from('team_schedule').insert(dates.map((d) => ({ ...fields(), event_date: d, series_id: series, source: 'manual' })))
    if (!e && notify) await sendNotice(dates, false)
    setBusy(false)
    if (e) return setError(e.message)
    onSaved(dates.length > 1 ? `Added ${dates.length} days.` : 'Event added.')
  }

  const remove = async (all: boolean) => {
    if (!row) return
    const ids = all ? row.days.map((d) => d.id) : [first!.id]
    if (!window.confirm(all && ids.length > 1 ? `Delete all ${ids.length} days of "${title}"?` : `Delete "${title}" on ${prettyDate(first!.event_date)}?`)) return
    const { error: e } = await createClient().from('team_schedule').delete().in('id', ids)
    if (e) return setError(e.message)
    onSaved('Deleted.')
  }

  const toggleGroup = (id: number) => setGroupIds((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]))

  return (
    <SheetFrame title={row ? 'Edit Event' : 'New Event'} subtitle={row && row.days.length > 1 ? `${row.days.length} days · changes apply to every day` : undefined} onClose={onClose}>
      <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (e.g. Poinsettia sales)" className={inputClass} />
        <div>
          <div className="text-[11px] font-bold text-slate-500 mb-1.5">Category</div>
          <div className="flex flex-wrap gap-1.5">
            {EVENT_KINDS.map((k) => {
              const on = kind === k.key
              return (
                <button
                  key={k.key}
                  type="button"
                  onClick={() => setKind(k.key)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-extrabold border cursor-pointer ${on ? `${KIND_STYLE[k.key].block} ${KIND_STYLE[k.key].text} ring-2 ring-offset-1 ring-current` : 'bg-white border-slate-200 text-slate-600'}`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${KIND_STYLE[k.key].dot}`} />
                  {k.label}
                </button>
              )
            })}
          </div>
          <p className="text-[10px] font-semibold text-slate-400 mt-1.5">
            {kind === 'lift' ? 'Team lifts, conditioning, group training. Shows in players’ Lift / Workout row.' : kind === 'program' ? 'Fundraisers, meetings, team events.' : kind === 'deadline' ? 'Forms, payments, cut-off dates.' : kind === 'game' ? 'Pick the opponent below for its logo.' : 'Shows with the practice plan.'}
          </p>
        </div>
      </section>

      {kind === 'game' && (
        <section className="bg-white rounded-3xl border border-slate-200 p-5 flex items-center gap-3">
          <OpponentBadge opp={opponentId ? opps.get(opponentId) : null} size={40} />
          <select
            value={opponentId ?? ''}
            onChange={(e) => {
              setOppTouched(true)
              setOpponentId(e.target.value ? Number(e.target.value) : null)
            }}
            className={inputClass}
          >
            <option value="">Opponent (none)</option>
            {[...opps.values()].map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </section>
      )}

      <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
        <SectionLabel>When</SectionLabel>
        {row && (
          <div className="flex items-center gap-2 rounded-2xl bg-slate-50 border border-slate-200 px-3 py-2">
            <span className="flex-1 text-[11px] font-bold text-slate-600">
              {row.days.length > 1
                ? `Repeats ${seriesDows.map((d) => DOW[d]).join(', ')} · ${row.days.length} days · ${prettyDate(seriesDays[0], { month: 'short', day: 'numeric' })} – ${prettyDate(seriesDays[seriesDays.length - 1], { month: 'short', day: 'numeric' })}`
                : 'Does not repeat'}
            </span>
            {changeRepeat ? <CloseX onClick={() => {
                const next = !changeRepeat
                setChangeRepeat(next)
                if (next) {
                  const upcoming = seriesDays.find((d) => d >= today)
                  setStart(row.days.length > 1 ? (upcoming && upcoming > today ? upcoming : today) : start)
                  if (row.days.length === 1) setRepeat('weekly')
                }
              }} label="Keep the current repeat" className="!w-8 !h-8" /> : (<button
              type="button"
              onClick={() => {
                const next = !changeRepeat
                setChangeRepeat(next)
                if (next) {
                  const upcoming = seriesDays.find((d) => d >= today)
                  setStart(row.days.length > 1 ? (upcoming && upcoming > today ? upcoming : today) : start)
                  if (row.days.length === 1) setRepeat('weekly')
                }
              }}
              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-extrabold text-[#1746b8] cursor-pointer"
            >
              {row.days.length > 1 ? 'Change Repeat' : 'Make It Repeat'}
            </button>)}
          </div>
        )}
        {row && changeRepeat && <p className="text-[10px] font-semibold text-slate-400">Days before the start date stay as they are. From the start date on, the new pattern replaces the old one.</p>}
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] font-bold text-slate-500">
            {row ? 'Date' : 'Starts'}
            <input type="date" value={start} disabled={!!row && row.days.length > 1 && !changeRepeat} onChange={(e) => e.target.value && setStart(e.target.value)} className={inputClass} />
          </label>
          {(!row || changeRepeat) && (
            <label className="text-[11px] font-bold text-slate-500">
              Repeat
              <select value={repeat} onChange={(e) => setRepeat(e.target.value as typeof repeat)} className={inputClass}>
                <option value="none">Does not repeat</option>
                <option value="daily">Every day</option>
                <option value="weekdays">Every weekday (Mon–Fri)</option>
                <option value="weekly">Weekly on…</option>
              </select>
            </label>
          )}
        </div>
        {(!row || changeRepeat) && repeat === 'weekly' && (
          <div className="space-y-2">
            <div className="flex gap-1">
              {DOW.map((d, i) => (
                <button key={d} type="button" onClick={() => setWeekdays((w) => (w.includes(i) ? (w.length > 1 ? w.filter((x) => x !== i) : w) : [...w, i]))} className={`flex-1 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${weekdays.includes(i) ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-500'}`}>
                  {d}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-500">
              Every
              <select value={every} onChange={(e) => setEvery(Number(e.target.value))} className="px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold">
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>{n === 1 ? 'week' : `${n} weeks`}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {(!row || changeRepeat) && repeat !== 'none' && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
              Ends
              <select value={endMode} onChange={(e) => setEndMode(e.target.value as 'date' | 'count')} className="px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold">
                <option value="date">On</option>
                <option value="count">After</option>
              </select>
              {endMode === 'date' ? (
                <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className="px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold" />
              ) : (
                <>
                  <input inputMode="numeric" value={count} onChange={(e) => setCount(Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1))} className="w-14 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold text-center" />
                  times
                </>
              )}
            </div>
            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 cursor-pointer">
              <input type="checkbox" checked={schoolOnly} onChange={(e) => setSchoolOnly(e.target.checked)} className="w-4 h-4 accent-[#1746b8]" />
              Only on school days (skips weekends, breaks and holidays)
            </label>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] font-bold text-slate-500">
            Start time
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputClass} />
          </label>
          <label className="text-[11px] font-bold text-slate-500">
            End time
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputClass} />
          </label>
        </div>
        <p className="text-[11px] font-semibold text-slate-400">
          {(!row || changeRepeat) && repeat !== 'none'
            ? dates.length
              ? `${dates.length} day${dates.length === 1 ? '' : 's'}: ${dates.slice(0, 3).map((d) => prettyDate(d, { weekday: 'short', month: 'short', day: 'numeric' })).join(', ')}${dates.length > 3 ? ` … ${prettyDate(dates[dates.length - 1], { month: 'short', day: 'numeric' })}` : ''}`
              : 'No days match. Check the repeat days and end date.'
            : 'Leave times blank for an all-day item.'}
        </p>
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
        <SectionLabel>Where & Who</SectionLabel>
        <LocationField
          value={location}
          url={locationUrl}
          recent={recentPlaces}
          onChange={(l, u) => {
            setLocation(l)
            setLocationUrl(u)
          }}
        />
        {/* Game day: what players and staff need to know (shows on everyone's calendar) */}
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] font-extrabold text-slate-500">
            Arrive By
            <input type="time" value={arrive} onChange={(e) => setArrive(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <label className="text-[11px] font-extrabold text-slate-500">
            Bus / Leave
            <input type="time" value={depart} onChange={(e) => setDepart(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
        </div>
        <input value={uniform} onChange={(e) => setUniform(e.target.value)} placeholder="Uniform (e.g. Gray tops, black pants)" className={inputClass} />
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setGroupIds([])} className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ${groupIds.length === 0 ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
            <Users className="w-3 h-3" /> Whole Program
          </button>
          {pickable.map((g) => (
            <button key={g.id} type="button" onClick={() => toggleGroup(g.id)} className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer ${groupIds.includes(g.id) ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
              {g.name}
            </button>
          ))}
        </div>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Details (shifts, what to wear, what to bring)" className={inputClass} />
      </section>

      <SendNotification checked={notify} onChange={setNotify} />
      <button type="button" onClick={save} disabled={busy} className="w-full py-3 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold disabled:opacity-40 cursor-pointer">
        {busy ? 'Saving…' : row && changeRepeat ? `Save · ${dates.length} Day${dates.length === 1 ? '' : 's'}` : row ? 'Save Event' : dates.length > 1 ? `Add ${dates.length} Days` : 'Add Event'}
      </button>
      {error && <p className="text-xs font-bold text-red-600">{error}</p>}
      {row && (
        <div className="flex gap-2">
          {kind === 'practice' && (
            <Link href={`/office?tab=practices&event=${first!.id}`} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-extrabold text-center">
              Practice Plan
            </Link>
          )}
          <button type="button" onClick={() => remove(false)} className="flex-1 py-2.5 rounded-xl bg-red-50 text-red-700 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer">
            <Trash2 className="w-3.5 h-3.5" /> {row.days.length > 1 ? 'Delete First Day' : 'Delete'}
          </button>
          {row.days.length > 1 && (
            <button type="button" onClick={() => remove(true)} className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-xs font-extrabold cursor-pointer">
              Delete All Days
            </button>
          )}
        </div>
      )}
    </SheetFrame>
  )
}
