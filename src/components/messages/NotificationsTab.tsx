'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Activity, BarChart3, Bell, CalendarDays, Check, ChevronRight, ClipboardList, Flame, HeartPulse, Megaphone, PersonStanding, Scale, X } from 'lucide-react'
import LoadRetry from '@/components/LoadRetry'
import { MechViewer, MechanicsCheck, MovementScreen, MovementViewer } from '@/components/parts'
import { useProfile } from '@/components/shell/AppShell'
import { SheetFrame } from '@/components/office/roster/shared'
import { holdNav } from '@/lib/backNav'
import { kindOf, timeRange, type ScheduleEvent } from '@/lib/schedule'
import { useMyRsvps, type Rsvp } from '@/lib/rsvp'
import { createClient } from '@/lib/supabase'
import { prettyDate, timeAgo } from '@/lib/training'

type Need = 'mech' | 'screen' | 'rsvp' | 'checkin' | 'weigh' | 'testscreen' | 'testmech' | 'mechdue'
type Note = { id: number; kind: string; title: string; body: string | null; url: string | null; created_at: string; unread: boolean; announcement_id: number | null; need: Need | null; open: boolean; refs: string[] | null; who: string | null; who_name: string | null }
type Over = { do: 'mech' | 'screen'; id: string; name: string } | { do: 'testmech' | 'testscreen' } | { do: 'rsvp'; refs: string[] }

const ACT: Record<Need, string> = { mech: 'Assign', screen: 'Approve', rsvp: 'RSVP', checkin: 'Check In', weigh: 'Log', testscreen: 'Start', testmech: 'Start', mechdue: 'Start' }

function look(n: Note) {
  if (n.need === 'checkin' || n.title === 'Readiness Check-In') return { Icon: HeartPulse, tone: 'bg-rose-50 text-rose-700' }
  if (n.need === 'weigh' || n.title === 'Weekly weigh-in') return { Icon: Scale, tone: 'bg-sky-50 text-sky-700' }
  if (n.need === 'screen' || n.need === 'testscreen' || n.kind === 'movement') return { Icon: PersonStanding, tone: 'bg-violet-50 text-violet-700' }
  if (n.title === 'Mechanics: This Week') return { Icon: BarChart3, tone: 'bg-blue-50 text-[#1746b8]' }
  if (n.need === 'mech' || n.need === 'testmech' || n.need === 'mechdue' || n.kind === 'mechanics') return { Icon: Activity, tone: 'bg-blue-50 text-[#1746b8]' }
  if (n.kind === 'streak') return { Icon: Flame, tone: 'bg-orange-50 text-orange-700' }
  if (n.kind === 'drills') return { Icon: ClipboardList, tone: 'bg-emerald-50 text-emerald-700' }
  if (n.need === 'rsvp' || n.url?.startsWith('/calendar')) return { Icon: CalendarDays, tone: 'bg-emerald-50 text-emerald-700' }
  if (n.kind === 'announcement') return { Icon: Megaphone, tone: 'bg-amber-50 text-amber-800' }
  return { Icon: Bell, tone: 'bg-slate-100 text-slate-700' }
}
/** The badge already says it with a picture */
const plain = (s: string) => s.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '')

/**
 * Messages → Notifications. Needs You: what's still to do, worked out from the real records, so it clears by itself.
 * Earlier: every other push. Reports, tests and RSVPs open right here, so a swipe back lands on this list.
 */
export default function NotificationsTab({ go, onGone, onAnnouncement }: { /** opened from a push: 'mech:ATHLETE', 'rsvp:event:40', 'mechdue' */ go: string | null; onGone: () => void; onAnnouncement: (id: number | null) => void }) {
  const { profile, isCoach, viewAs } = useProfile()
  const router = useRouter()
  const [rows, setRows] = useState<Note[] | null>(null)
  const [bad, setBad] = useState(false)
  const [over, setOver] = useState<Over | null>(null)
  const [more, setMore] = useState(false)
  const [key, setKey] = useState(0)
  /** new since he last looked: stays bold for this visit */
  const fresh = useRef(new Set<number>())
  const me = profile.id
  const reload = useCallback(() => {
    setKey((k) => k + 1)
    window.dispatchEvent(new Event('generals-unread-refresh'))
  }, [])

  useEffect(() => {
    let off = false
    createClient()
      .rpc('my_notifications', { p_user: me })
      .then(({ data, error }) => {
        if (off) return
        setBad(!!error)
        if (error) return
        const list = (data as Note[]) || []
        list.forEach((n) => n.unread && fresh.current.add(n.id))
        setRows(list)
        if (!viewAs.active && list.some((n) => n.unread)) createClient().from('notifications').update({ read_at: new Date().toISOString() }).eq('profile_id', me).is('read_at', null).then(() => {})
      })
    return () => {
      off = true
    }
  }, [me, key, viewAs.active])
  // Back from another screen or app: see what got done
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && setKey((k) => k + 1)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  // A tapped push lands on the thing itself
  useEffect(() => {
    if (!go || !rows) return
    const [what, a, b] = go.split(':')
    if ((what === 'mech' || what === 'screen') && a && isCoach) setOver({ do: what, id: a, name: rows.find((n) => n.who === a)?.who_name || 'Player' })
    else if (what === 'rsvp' && b) setOver({ do: 'rsvp', refs: [`${a}:${b}`] })
    else if (what === 'mechdue') setOver({ do: 'testmech' })
    onGone()
  }, [go, rows, isCoach, onGone])

  const act = (n: Note) => {
    if ((n.kind === 'mechanics' || n.need === 'mech') && n.who && isCoach) return setOver({ do: 'mech', id: n.who, name: n.who_name || 'Player' })
    if ((n.kind === 'movement' || n.need === 'screen') && n.who && isCoach) return setOver({ do: 'screen', id: n.who, name: n.who_name || 'Player' })
    if (n.open && n.need === 'rsvp') return setOver({ do: 'rsvp', refs: n.refs || [] })
    if (n.open && (n.need === 'testmech' || n.need === 'mechdue')) return setOver({ do: 'testmech' })
    if (n.open && n.need === 'testscreen') return setOver({ do: 'testscreen' })
    const url = n.url || '/'
    if (n.announcement_id && (url === '/' || url.startsWith('/messages')) && n.need == null) return onAnnouncement(n.announcement_id)
    if (url.startsWith('/messages')) return
    if (/^https:/.test(url)) return void window.open(url, '_blank', 'noopener')
    holdNav()
    router.push(url)
  }
  const close = () => {
    setOver(null)
    reload()
  }

  if (bad && !rows) return <LoadRetry onRetry={reload} />
  if (!rows) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  const needs = rows.filter((n) => n.open)
  const rest = rows.filter((n) => !n.open)
  const shown = more ? rest : rest.slice(0, 20)
  const list = 'bg-white rounded-3xl border border-slate-200 overflow-hidden divide-y divide-slate-100'
  return (
    <div className="space-y-3 max-w-2xl text-slate-900">
      {needs.length > 0 ? (
        <section aria-label="Needs You">
          <h2 className="px-1 pb-2 text-base font-black">Needs You</h2>
          <ul className={list}>
            {needs.map((n) => {
              const { Icon, tone } = look(n)
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => act(n)} className="w-full flex items-center gap-3 px-3 py-3 text-left cursor-pointer active:bg-slate-50">
                    <span className={`shrink-0 w-10 h-10 rounded-2xl flex items-center justify-center ${tone}`}><Icon className="w-5 h-5" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-black leading-tight">{plain(n.title)}</span>
                      {n.body && <span className="block text-[13px] font-semibold text-slate-600 leading-snug mt-0.5 line-clamp-2">{n.body}</span>}
                      <span className="block text-xs font-semibold text-slate-500 mt-0.5">{timeAgo(n.created_at)}</span>
                    </span>
                    <span className="shrink-0 min-w-[4.75rem] min-h-11 px-3 rounded-2xl bg-[#ffd447] text-[#0b1c4d] text-[13px] font-black flex items-center justify-center">{ACT[n.need!]}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : (
        <p role="status" className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3.5 text-center text-sm font-extrabold text-emerald-800">{viewAs.active ? 'Nothing to do' : 'You’re all caught up'}</p>
      )}

      {rest.length > 0 && (
        <section aria-label="Earlier">
          <h2 className="px-1 pt-1 pb-2 text-base font-black">Earlier</h2>
          <ul className={list}>
            {shown.map((n) => {
              const { Icon, tone } = look(n)
              const bold = n.unread || fresh.current.has(n.id)
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => act(n)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left cursor-pointer active:bg-slate-50">
                    <span className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center ${tone}`}><Icon className="w-[18px] h-[18px]" /></span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-sm leading-tight ${bold ? 'font-black' : 'font-bold text-slate-700'}`}>{plain(n.title)}</span>
                      {n.body && <span className="block text-[13px] font-medium text-slate-600 leading-snug mt-0.5 line-clamp-2">{n.body}</span>}
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-slate-500">{timeAgo(n.created_at)}</span>
                    <ChevronRight aria-hidden className="shrink-0 w-4 h-4 text-slate-400" />
                  </button>
                </li>
              )
            })}
          </ul>
          {!more && rest.length > shown.length && (
            <button type="button" onClick={() => setMore(true)} className="mt-2 w-full min-h-11 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-[#1746b8] cursor-pointer">Show Older</button>
          )}
        </section>
      )}

      {over?.do === 'mech' && <MechViewer athleteId={over.id} athleteName={over.name} onClose={close} />}
      {over?.do === 'screen' && <MovementViewer coach athleteId={over.id} athleteName={over.name} onClose={close} />}
      {over?.do === 'testmech' && <MechanicsCheck athleteId={me} athleteName={profile.full_name} onClose={close} />}
      {over?.do === 'testscreen' && <MovementScreen athleteId={me} athleteName={profile.full_name} onClose={close} />}
      {over?.do === 'rsvp' && <RsvpSheet refs={over.refs} onClose={close} />}
    </div>
  )
}

type Ask = { kind: 'event' | 'workout'; id: number; title: string; line: string }
/** Going / Can't Go for each event he was asked about */
function RsvpSheet({ refs, onClose }: { refs: string[]; onClose: () => void }) {
  const { profile, viewAs } = useProfile()
  const mine = useMyRsvps(viewAs.active ? null : profile.id)
  const [asks, setAsks] = useState<Ask[] | null>(null)
  const [ans, setAns] = useState<Map<string, Rsvp>>(new Map())
  const [err, setErr] = useState('')
  const wanted = refs.join()
  useEffect(() => {
    let off = false
    const ids = (k: string) => wanted.split(',').filter((r) => r.startsWith(`${k}:`)).map((r) => Number(r.split(':')[1]))
    const sb = createClient()
    const date = (d: string) => prettyDate(d, { weekday: 'long', month: 'short', day: 'numeric' })
    Promise.all([
      sb.from('team_schedule').select('id, title, event_type, event_date, start_time, end_time, location').in('id', ids('event')),
      sb.from('workouts').select('id, workout_date, start_time, location').in('id', ids('workout')),
      sb.from('coach_rsvps').select('kind, ref_id, status').eq('user_id', profile.id).in('ref_id', [...ids('event'), ...ids('workout')]),
    ]).then(([e, w, r]) => {
      if (off) return
      if (e.error || w.error) return setErr('Couldn’t load. Close and try again.')
      setAsks([
        ...((e.data as ScheduleEvent[]) || []).map((x): Ask => ({ kind: 'event', id: x.id, title: x.title || kindOf(x.event_type), line: [date(x.event_date), x.start_time ? timeRange(x) : 'Time TBA', x.location].filter(Boolean).join(' · ') })),
        ...((w.data as { id: number; workout_date: string; start_time: string | null; location: string | null }[]) || []).map((x): Ask => ({ kind: 'workout', id: x.id, title: 'Team Lift', line: [date(x.workout_date), x.start_time, x.location].filter(Boolean).join(' · ') })),
      ])
      setAns(new Map(((r.data as { kind: string; ref_id: number; status: Rsvp }[]) || []).map((x) => [`${x.kind}:${x.ref_id}`, x.status])))
    })
    return () => {
      off = true
    }
  }, [wanted, profile.id])
  const answer = async (a: Ask, status: Rsvp) => {
    const k = `${a.kind}:${a.id}`
    const prev = ans.get(k)
    setErr('')
    setAns((m) => new Map(m).set(k, status))
    const ok = viewAs.active
      ? false
      : a.kind === 'event'
        ? await mine.set(a.id, status)
        : !(await createClient().from('coach_rsvps').upsert({ user_id: profile.id, kind: a.kind, ref_id: a.id, status, updated_at: new Date().toISOString() }, { onConflict: 'user_id,kind,ref_id' })).error
    if (ok) return
    setErr(viewAs.active ? 'Player View is read-only.' : 'Not saved. Try again.')
    setAns((m) => {
      const n = new Map(m)
      if (prev) n.set(k, prev)
      else n.delete(k)
      return n
    })
  }
  return (
    <SheetFrame title="Are You In?" onClose={onClose}>
      {!asks && !err && <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />}
      {asks?.length === 0 && <p className="rounded-3xl bg-white border border-slate-200 p-4 text-sm font-bold">This event was taken off the calendar.</p>}
      {asks?.map((a) => {
        const v = ans.get(`${a.kind}:${a.id}`)
        const btn = (s: Rsvp) => {
          const on = v === s
          const tone = s === 'present' ? (on ? 'bg-emerald-700 border-emerald-700 text-white' : 'bg-white border-emerald-300 text-emerald-800') : on ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-red-300 text-red-700'
          return (
            <button type="button" aria-pressed={on} onClick={() => answer(a, s)} className={`flex-1 min-h-12 rounded-2xl border-2 text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer ${tone}`}>
              {s === 'present' ? <Check className="w-4 h-4" strokeWidth={3} /> : <X className="w-4 h-4" strokeWidth={3} />}
              {s === 'present' ? 'Going' : 'Can’t Go'}
            </button>
          )
        }
        return (
          <section key={`${a.kind}${a.id}`} className="rounded-3xl bg-white border border-slate-200 p-4 space-y-3">
            <div>
              <h2 className="text-lg font-black leading-tight">{a.title}</h2>
              <p className="text-sm font-semibold text-slate-600 mt-0.5">{a.line}</p>
            </div>
            <div className="flex gap-2">{btn('present')}{btn('absent')}</div>
          </section>
        )
      })}
      {err && <p role="alert" className="text-sm font-bold text-red-700">{err}</p>}
    </SheetFrame>
  )
}
