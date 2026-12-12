'use client'

import { useMemo, useState } from 'react'
import { DAYS_OFF, GAMES, SEASON_END_ISO, SEASON_START_ISO, SESSIONS, WEIGHT_ROOM, prettyDate } from './data'

type Ev = { kind: 'lift' | 'pitchers' | 'game'; label: string; short: string; detail: string }

const STYLE = {
  lift: { dot: 'bg-purple-600', chip: 'bg-purple-100 text-purple-800', name: 'Team Lift' },
  pitchers: { dot: 'bg-amber-500', chip: 'bg-amber-100 text-amber-800', name: 'Pitchers Workout' },
  game: { dot: 'bg-red-600', chip: 'bg-red-100 text-red-800', name: 'Game' },
} as const

const DAY_MS = 86400000
const pad = (n: number) => String(n).padStart(2, '0')
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function buildEvents() {
  const map: Record<string, Ev[]> = {}
  const add = (day: string, e: Ev) => {
    if (!map[day]) map[day] = []
    map[day].push(e)
  }
  const end = Date.parse(SEASON_END_ISO + 'T00:00:00Z')
  for (let t = Date.parse(SEASON_START_ISO + 'T00:00:00Z'); t <= end; t += DAY_MS) {
    const d = new Date(t)
    const day = d.toISOString().slice(0, 10)
    const dow = d.getUTCDay()
    for (const s of SESSIONS) {
      if (s.dow !== dow) continue
      if (s.schoolDays && DAYS_OFF[day]) continue
      const lift = s.kind === 'lift'
      add(day, {
        kind: s.kind,
        label: lift ? 'Team Lift' : 'Pitchers Workout (Pitchers Only)',
        short: lift ? `Lift ${s.startLabel}` : `Pitchers ${s.startLabel}`,
        detail: `${s.time} · ${WEIGHT_ROOM}`,
      })
    }
  }
  for (const g of GAMES) {
    add(g.date, { kind: 'game', label: g.title, short: g.title, detail: `${g.where} · ${g.type} · Time TBA` })
  }
  return map
}

const MONTHS = (() => {
  const out: { y: number; m: number }[] = []
  let y = 2026
  let m = 11
  while (y < 2027 || m <= 5) {
    out.push({ y, m })
    m += 1
    if (m > 11) {
      m = 0
      y += 1
    }
  }
  return out
})()

export default function ScheduleCalendar() {
  const events = useMemo(buildEvents, [])
  const counts = useMemo(() => {
    const c = { lift: 0, pitchers: 0, game: 0 }
    Object.values(events).forEach((list) => list.forEach((e) => (c[e.kind] += 1)))
    return c
  }, [events])

  const firstEventDay = (idx: number) => {
    const { y, m } = MONTHS[idx]
    const prefix = `${y}-${pad(m + 1)}-`
    return Object.keys(events).filter((d) => d.startsWith(prefix)).sort()[0] ?? null
  }

  const [idx, setIdx] = useState(0)
  const [sel, setSel] = useState<string | null>(() => firstEventDay(0))

  const { y, m } = MONTHS[idx]
  const offset = new Date(Date.UTC(y, m, 1)).getUTCDay()
  const total = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)]
  const title = new Date(Date.UTC(y, m, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })

  const go = (n: number) => {
    const next = Math.min(MONTHS.length - 1, Math.max(0, idx + n))
    setIdx(next)
    setSel(firstEventDay(next))
  }

  const selEvents = sel ? events[sel] ?? [] : []

  return (
    <section className="rounded-3xl bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Season Calendar</h2>
          <p className="text-xs font-semibold text-slate-500">
            {counts.lift} Team Lifts · {counts.pitchers} Pitchers Workouts · {counts.game} Games · through June 8, 2027
          </p>
        </div>
        <div className="flex items-center gap-1 print:hidden">
          <button
            type="button"
            onClick={() => go(-1)}
            disabled={idx === 0}
            aria-label="Previous Month"
            className="gen-hit h-9 w-9 rounded-full bg-slate-100 font-bold text-slate-700 disabled:opacity-30"
          >
            ‹
          </button>
          <span className="w-36 text-center text-sm font-extrabold text-slate-900">{title}</span>
          <button
            type="button"
            onClick={() => go(1)}
            disabled={idx === MONTHS.length - 1}
            aria-label="Next Month"
            className="gen-hit h-9 w-9 rounded-full bg-slate-100 font-bold text-slate-700 disabled:opacity-30"
          >
            ›
          </button>
        </div>
      </div>

      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600">
        {(Object.keys(STYLE) as (keyof typeof STYLE)[]).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${STYLE[k].dot}`} />
            {STYLE[k].name}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          No School
        </span>
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-2xl bg-slate-200 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} className="bg-slate-50 py-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            {w}
          </div>
        ))}
        {cells.map((day, i) => {
          if (day == null) return <div key={`b${i}`} className="min-h-12 bg-slate-50 md:min-h-28" />
          const iso = `${y}-${pad(m + 1)}-${pad(day)}`
          const list = events[iso] ?? []
          const off = DAYS_OFF[iso]
          const outside = iso < SEASON_START_ISO || iso > SEASON_END_ISO
          const active = sel === iso
          return (
            <button
              key={iso}
              type="button"
              onClick={() => setSel(iso)}
              className={`flex min-h-12 flex-col items-stretch gap-1 p-1 text-left align-top md:min-h-28 md:p-1.5 ${
                off ? 'bg-slate-100' : outside ? 'bg-slate-50' : 'bg-white'
              } ${active ? 'ring-2 ring-inset ring-[#1746b8]' : ''}`}
            >
              <span className={`text-xs font-bold md:text-sm ${outside ? 'text-slate-300' : 'text-slate-700'}`}>{day}</span>
              {off && <span className="hidden truncate text-[10px] font-semibold text-slate-400 md:block">{off}</span>}
              <span className="flex flex-wrap gap-0.5 md:hidden">
                {list.map((e, j) => (
                  <span key={j} className={`h-2 w-2 rounded-full ${STYLE[e.kind].dot}`} />
                ))}
              </span>
              <span className="hidden flex-col gap-0.5 md:flex">
                {list.map((e, j) => (
                  <span key={j} className={`truncate rounded px-1.5 py-0.5 text-[11px] font-bold ${STYLE[e.kind].chip}`}>
                    {e.short}
                  </span>
                ))}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-4 rounded-2xl bg-slate-50 p-4">
        {sel ? (
          <>
            <p className="text-sm font-extrabold text-slate-900">{prettyDate(sel)}</p>
            {DAYS_OFF[sel] && <p className="text-xs font-semibold text-slate-500">No school · {DAYS_OFF[sel]}</p>}
            {selEvents.length === 0 ? (
              <p className="mt-1 text-sm text-slate-500">Nothing scheduled.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {selEvents.map((e, j) => (
                  <li key={j} className="flex items-start gap-2">
                    <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${STYLE[e.kind].dot}`} />
                    <div>
                      <p className="text-sm font-bold text-slate-900">{e.label}</p>
                      <p className="text-xs text-slate-500">{e.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="text-sm text-slate-500">Tap a day to see details.</p>
        )}
      </div>
    </section>
  )
}
