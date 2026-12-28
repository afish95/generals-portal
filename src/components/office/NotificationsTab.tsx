'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bell, Check, Clock } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { callApi } from '@/lib/api'
import { clockLabel, mergeNotify, parseClock, type NotifySettings } from '@/lib/autoNotify'
import { clearNotifyDefaults } from '@/lib/notifyDefaults'
import { useProfile } from '@/components/shell/AppShell'

const card = 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const KINDS: [string, string][] = [
  ['game', 'Games'],
  ['practice', 'Practices'],
  ['lift', 'Team Lifts & Training'],
  ['program', 'Program Events (meetings, cage cleanup…)'],
  ['deadline', 'Deadlines'],
  ['workout', 'Timed Workouts'],
]
const DEFAULTS: [string, string][] = [
  ['events', 'New calendar events'],
  ['eventEdits', 'Edited calendar events'],
  ['workouts', 'New workouts'],
  ['workoutEdits', 'Edited workouts'],
  ['assignments', 'Program and progression assignments'],
  ['tools', 'Scheduled training tools'],
  ['plans', 'Player plans'],
  ['dow', 'Drill of the Week'],
]
type Item = { key: string; kind: string; title: string; body: string; sendAt: number; recipients: number; sent: { sent_at: string; recipients: number } | null }

function Toggle({ on, set, label, sub }: { on: boolean; set: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer">
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-extrabold text-slate-900">{label}</span>
        {sub && <span className="block text-[11px] font-semibold text-slate-500">{sub}</span>}
      </span>
      <input type="checkbox" className="sr-only peer" checked={on} onChange={(e) => set(e.target.checked)} />
      <span className="w-11 h-6 rounded-full bg-slate-300 peer-checked:bg-[#1746b8] relative transition after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5 shrink-0" />
    </label>
  )
}

/** Coach Office → Content → Notifications: automatic reminders and the Send Notification defaults */
export default function NotificationsTab() {
  const { profile } = useProfile()
  const canEdit = profile?.coach_access !== 'staff'
  const [s, setS] = useState<NotifySettings | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [items, setItems] = useState<Item[] | null>(null)
  const [now, setNow] = useState<{ mins: number } | null>(null)

  const loadToday = useCallback(() => {
    callApi<{ now: { mins: number }; items: Item[] }>('/api/auto-notify', { method: 'GET' }).then((r) => {
      if (r.ok) {
        setItems(r.data.items)
        setNow(r.data.now)
      } else setItems([])
    })
  }, [])
  useEffect(() => {
    createClient()
      .from('notify_settings')
      .select('settings')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => setS(mergeNotify(data?.settings)))
    loadToday()
  }, [loadToday])

  if (!s) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  const set = (fn: (x: NotifySettings) => void) => {
    const n = structuredClone(s)
    fn(n)
    setS(n)
    setSaved(null)
  }
  const save = async () => {
    setBusy(true)
    const { error } = await createClient().from('notify_settings').upsert({ id: 1, settings: s, updated_by: profile?.id, updated_at: new Date().toISOString() })
    setBusy(false)
    if (error) return setSaved(error.message)
    clearNotifyDefaults()
    setSaved('Saved')
    loadToday()
  }

  return (
    <div className="space-y-3">
      {!canEdit && <p className="text-xs font-bold text-amber-700 bg-amber-50 rounded-2xl px-3 py-2">Head coaches change these settings. You can see them here.</p>}
      <fieldset disabled={!canEdit} className="space-y-3 lg:space-y-0 lg:columns-2 lg:gap-3 lg:[&>*]:break-inside-avoid lg:[&>*]:mb-3">
        <section className={card}>
          <div className={h}>Event Reminders</div>
          <Toggle on={s.event.on} set={(v) => set((n) => (n.event.on = v))} label="Remind before events" sub="A push to everyone invited, before the start time" />
          {s.event.on && (
            <>
              <div>
                <div className="text-[11px] font-bold text-slate-500 mb-1">How long before</div>
                <div className="flex flex-wrap gap-1.5">
                  {[5, 10, 15, 30, 60].map((m) => (
                    <button key={m} type="button" onClick={() => set((n) => (n.event.minutes = m))} className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${s.event.minutes === m ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {m === 60 ? '1 hour' : `${m} min`}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 mb-1">For</div>
                <div className="grid grid-cols-1 gap-1.5">
                  {KINDS.map(([k, l]) => (
                    <label key={k} className="flex items-center gap-2 text-sm font-bold text-slate-700">
                      <input type="checkbox" checked={!!s.event.kinds[k]} onChange={(e) => set((n) => (n.event.kinds[k] = e.target.checked))} className="w-4 h-4 accent-[#1746b8]" /> {l}
                    </label>
                  ))}
                </div>
              </div>
              <Toggle on={s.event.coaches} set={(v) => set((n) => (n.event.coaches = v))} label="Remind coaches too" sub="Off = players only" />
              <p className="text-[10px] font-semibold text-slate-400">Only events with a start time get reminders (Time TBA is skipped). Cancelled events are skipped.</p>
            </>
          )}
        </section>

        <section className={card}>
          <div className={h}>Evening Check-In Nudge</div>
          <Toggle on={s.checkin.on} set={(v) => set((n) => (n.checkin.on = v))} label="Nudge players who haven't checked in" sub="Players with a login who haven't done today's Readiness Check-In" />
          {s.checkin.on && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-500">Time</span>
                  <input
                    type="time"
                    value={(() => {
                      const m = parseClock(s.checkin.time) ?? 1170
                      return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
                    })()}
                    onChange={(e) => set((n) => (n.checkin.time = e.target.value))}
                    className="mt-1 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold gen-field"
                  />
                </label>
                <div className="flex flex-wrap gap-1.5 items-end pb-1">
                  {['19:00', '19:30', '20:00'].map((t) => (
                    <button key={t} type="button" onClick={() => set((n) => (n.checkin.time = t))} className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${s.checkin.time === t ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {clockLabel(parseClock(t)!)}
                    </button>
                  ))}
                </div>
              </div>
              <label className="block">
                <span className="text-[11px] font-bold text-slate-500">Title</span>
                <input value={s.checkin.title} onChange={(e) => set((n) => (n.checkin.title = e.target.value.slice(0, 60)))} className="mt-1 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm gen-field" />
              </label>
              <label className="block">
                <span className="text-[11px] font-bold text-slate-500">Message</span>
                <input value={s.checkin.body} onChange={(e) => set((n) => (n.checkin.body = e.target.value.slice(0, 160)))} className="mt-1 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm gen-field" />
              </label>
            </>
          )}
        </section>

        <section className={card}>
          <div className={h}>Send Notification Defaults</div>
          <p className="text-[11px] font-semibold text-slate-500 -mt-1">Whether the Send Notification box starts checked. You can still change it each time.</p>
          <div className="grid grid-cols-1 gap-1.5">
            {DEFAULTS.map(([k, l]) => (
              <label key={k} className="flex items-center gap-2 text-sm font-bold text-slate-700">
                <input type="checkbox" checked={!!s.defaults[k]} onChange={(e) => set((n) => (n.defaults[k] = e.target.checked))} className="w-4 h-4 accent-[#1746b8]" /> {l}
              </label>
            ))}
          </div>
        </section>

        {canEdit && (
          <div className="flex items-center gap-3">
            <button type="button" onClick={save} disabled={busy} className="flex-1 h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60">
              {busy ? 'Saving…' : 'Save Settings'}
            </button>
            {saved && <span className={`text-xs font-extrabold ${saved === 'Saved' ? 'text-emerald-600' : 'text-red-600'}`}>{saved}</span>}
          </div>
        )}
      </fieldset>

      <section className={card}>
        <div className="flex items-center justify-between">
          <div className={h}>Today’s Automatic Reminders</div>
          <button type="button" onClick={loadToday} className="text-[11px] font-extrabold text-[#1746b8] cursor-pointer">Refresh</button>
        </div>
        {items === null ? (
          <div className="h-12 rounded-xl bg-slate-50 animate-pulse" />
        ) : items.length === 0 ? (
          <p className="text-xs text-slate-500">Nothing automatic today. Events need a start time to get a reminder.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((it) => {
              const past = now != null && now.mins >= it.sendAt
              return (
                <li key={it.key} className="py-2 flex items-center gap-2.5">
                  <div className={`w-14 shrink-0 text-[11px] font-black tabular-nums ${it.sent ? 'text-emerald-600' : 'text-slate-700'}`}>{clockLabel(Math.max(0, it.sendAt))}</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 truncate">{it.title}</div>
                    <div className="text-[11px] font-semibold text-slate-500 truncate">{it.body}</div>
                  </div>
                  <div className="shrink-0 text-right text-[11px] font-extrabold">
                    {it.sent ? (
                      <span className="text-emerald-600 flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Sent to {it.sent.recipients}</span>
                    ) : past ? (
                      <span className="text-slate-400">{it.recipients ? 'Not sent' : 'No one to send to'}</span>
                    ) : (
                      <span className="text-slate-600 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {it.recipients}</span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <p className="text-[10px] font-semibold text-slate-400 flex items-center gap-1"><Bell className="w-3 h-3" /> Checked every 5 minutes. Players only get pushes on phones where they turned notifications on.</p>
      </section>
    </div>
  )
}
