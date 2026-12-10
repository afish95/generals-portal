'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { localDate, prettyDate } from '@/lib/training'
import { readinessMeta, type Checkin } from '@/lib/wellness'
import ReadinessRing from './ReadinessRing'
import { withPointsDelta } from '@/lib/pointsDelta'
import { PointBubble, buzz } from '@/components/points/PointBurst'

// Bad → good: red, orange, yellow, lime, green
const TONE = [
  { solid: 'bg-red-500 text-white', soft: 'bg-red-50 text-red-700', border: 'border-red-200', text: 'text-red-600' },
  { solid: 'bg-orange-500 text-white', soft: 'bg-orange-50 text-orange-700', border: 'border-orange-200', text: 'text-orange-600' },
  { solid: 'bg-yellow-400 text-yellow-950', soft: 'bg-yellow-50 text-yellow-800', border: 'border-yellow-200', text: 'text-yellow-700' },
  { solid: 'bg-lime-500 text-white', soft: 'bg-lime-50 text-lime-800', border: 'border-lime-200', text: 'text-lime-700' },
  { solid: 'bg-emerald-500 text-white', soft: 'bg-emerald-50 text-emerald-700', border: 'border-emerald-200', text: 'text-emerald-600' },
]
const SCALES = [
  { key: 'sleep_quality', label: 'Sleep Quality', low: 'Rough', high: 'Great' },
  { key: 'soreness', label: 'Body Soreness', low: 'None', high: 'Very sore' },
  { key: 'arm_soreness', label: 'Arm Soreness', low: 'None', high: 'Very sore' },
  { key: 'stress', label: 'Stress', low: 'Calm', high: 'Stressed' },
] as const
type ScaleKey = (typeof SCALES)[number]['key']

export default function ReadinessCheckIn({ athleteId, onSaved, embedded = false, date }: { athleteId: string; onSaved?: () => void; embedded?: boolean; date?: string }) {
  const day = date ?? localDate()
  const isToday = day === localDate()
  const [today, setToday] = useState<Checkin | null | undefined>(undefined)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Record<ScaleKey, number | null>>({ sleep_quality: null, soreness: null, arm_soreness: null, stress: null })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [burst, setBurst] = useState(0)

  useEffect(() => {
    let cancelled = false
    setToday(undefined)
    setEditing(false)
    setForm({ sleep_quality: null, soreness: null, arm_soreness: null, stress: null })
    createClient()
      .from('daily_checkins')
      .select('*')
      .eq('athlete_id', athleteId)
      .eq('check_date', day)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return
        const c = (data as Checkin) || null
        setToday(c)
        if (c) setForm({ sleep_quality: c.sleep_quality, soreness: c.soreness, arm_soreness: c.arm_soreness, stress: c.stress })
      })
    return () => {
      cancelled = true
    }
  }, [athleteId, day])

  const save = async () => {
    if (SCALES.some((s) => form[s.key] == null)) {
      setError('Pick a number for each question.')
      return
    }
    setSaving(true)
    setError(null)
    let result: { data: unknown; error: { message: string } | null } = { data: null, error: null }
    const gained = await withPointsDelta(athleteId, day, async () => {
      result = await createClient()
        .from('daily_checkins')
        .upsert(
          {
            athlete_id: athleteId,
            check_date: day,
            sleep_quality: form.sleep_quality,
            soreness: form.soreness,
            arm_soreness: form.arm_soreness,
            stress: form.stress,
          },
          { onConflict: 'athlete_id,check_date' }
        )
        .select('*')
        .single()
    })
    const { data, error: e } = result
    setSaving(false)
    if (e || !data) {
      setError(e?.message || 'Could not save')
      return
    }
    if (gained > 0) {
      buzz()
      setBurst(gained)
      setTimeout(() => setBurst(0), 1400)
    }
    const c = data as Checkin
    // Saved offline: the database works out readiness on upload, so show the same formula now
    if (c.readiness == null && form.sleep_quality && form.soreness && form.arm_soreness && form.stress)
      c.readiness = Math.round(((form.sleep_quality - 1) / 4) * 30 + ((5 - form.soreness) / 4) * 25 + ((5 - form.arm_soreness) / 4) * 25 + ((5 - form.stress) / 4) * 20)
    setToday(c)
    setEditing(false)
    onSaved?.()
  }

  if (today === undefined) return <div className="h-32 rounded-3xl bg-white/60 animate-pulse" />

  const meta = readinessMeta(today?.readiness)
  const done = !!today && today.soreness != null && today.stress != null
  const showForm = !done || editing

  return (
    <section className={embedded ? 'space-y-4' : 'bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4'}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{embedded ? 'Readiness Score' : 'Readiness Check-In'}</span>
        <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full ${meta.chip}`}>{meta.label}</span>
      </div>

      {!showForm && today && done && (
        <div className="flex items-center gap-4">
          <span key={burst > 0 ? 'pop' : 'still'} className={`relative inline-flex ${burst > 0 ? 'animate-gen-pop' : ''}`}>
            <ReadinessRing score={today.readiness ?? 0} color={meta.ring} />
            <PointBubble amount={burst} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900">{meta.headline}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sleep {today.sleep_quality}/5 · Body {today.soreness}/5{today.arm_soreness != null ? ` · Arm ${today.arm_soreness}/5` : ''} · Stress {today.stress}/5
            </p>
            <button type="button" onClick={() => setEditing(true)} className="text-xs font-extrabold text-[#1746b8] mt-1 cursor-pointer">
              Update Check-In
            </button>
          </div>
        </div>
      )}

      {showForm && (
        <div className="space-y-3">
          {!done && <p className="text-sm font-bold text-slate-700">{isToday ? 'How are you feeling today?' : `How were you feeling on ${prettyDate(day, { weekday: 'long' })}?`}</p>}
          {SCALES.map((s) => (
            <div key={s.key}>
              <div className="text-xs font-extrabold text-slate-700 mb-1">{s.label}</div>
              {/* Word for each end sits right above its number */}
              <div className="grid grid-cols-5 gap-1.5 mb-1 text-[10px] font-extrabold">
                <span className={`text-center truncate ${TONE[s.key === 'sleep_quality' ? 0 : 4].text}`}>{s.low}</span>
                <span className="col-span-3" />
                <span className={`text-center truncate ${TONE[s.key === 'sleep_quality' ? 4 : 0].text}`}>{s.high}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => {
                  // Green = feeling good, yellow = OK, red = not good. Sleep quality: 5 is good; soreness and stress: 1 is good.
                  const t = TONE[s.key === 'sleep_quality' ? n - 1 : 5 - n]
                  const on = form[s.key] === n
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, [s.key]: n }))}
                      aria-pressed={on}
                      className={`min-h-11 rounded-xl text-sm font-extrabold cursor-pointer transition border-2 ${on ? `${t.solid} border-transparent shadow-sm scale-105` : `${t.soft} ${t.border}`}`}
                    >
                      {n}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          {error && <p className="text-xs font-bold text-red-600">{error}</p>}
          <div className="flex gap-2">
            {done && (
              <button type="button" onClick={() => setEditing(false)} className="flex-1 py-3 rounded-2xl bg-slate-100 text-sm font-extrabold text-slate-600 cursor-pointer">
                Cancel
              </button>
            )}
            <button type="button" onClick={save} disabled={saving} className="flex-1 py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold disabled:opacity-60 cursor-pointer">
              {saving ? 'Saving…' : 'Save Check-In'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
