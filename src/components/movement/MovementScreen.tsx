'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Play, Plus, Ruler, Smartphone } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { isGuest } from '@/lib/guest'
import { createClient } from '@/lib/supabase'
import { usePageLock } from '@/lib/usePageLock'
import { TESTS, pastBall, show, unit, zoneOf, zones, type Results, type Screen, type Shot, type Side, type Slot, type Test } from '@/lib/movement'
import { HOLD_MS, askMotion, held, pose, swing, turn, type Pose } from '@/lib/tilt'
import { TestArt } from './Figures'
import MovementReport from './MovementReport'

const SHOTS: { test: Test; n: number; shot: Shot; slot: Slot }[] = TESTS.flatMap((test, n) => test.shots.map((shot) => ({ test, n, shot, slot: `${shot.m}_${shot.side}` as Slot })))
const btn = 'w-full min-h-[52px] rounded-2xl text-base font-black cursor-pointer'
const START: Partial<Record<Shot['m'], number>> = { ankle: 4, stride: 0 }
type Saved = { at: number; i: number; throws: Side; r: Results }

/** The Movement Screen: seven tests, the phone or a tape gives every number */
export default function MovementScreen({ athleteId, athleteName, onClose, onSaved }: { athleteId: string; athleteName: string; onClose: () => void; onSaved?: () => void }) {
  const guest = isGuest(athleteId)
  const key = `generals.movement.${athleteId}`
  const [i, setI] = useState(-1)
  const [throws, setThrows] = useState<Side | null>(null)
  const [r, setR] = useState<Results>({ v: {}, hurt: [] })
  const [back, setBack] = useState<Saved | null>(null)
  const [done, setDone] = useState<Screen | null>(null)
  const [save, setSave] = useState<'busy' | 'saved' | string>('busy')
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)

  useEffect(() => {
    if (guest) return
    try {
      const s = JSON.parse(localStorage.getItem(key) || 'null') as Saved | null
      if (s && Date.now() - s.at < 3600_000 && s.i > 0) setBack(s)
      const t = localStorage.getItem(`${key}.throws`)
      if (t === 'R' || t === 'L') setThrows(t)
    } catch {}
  }, [guest, key])

  const send = useCallback(
    async (s: Screen) => {
      if (guest) return setSave('saved')
      setSave('busy')
      const { error } = await createClient().from('movement_screens').insert({ athlete_id: athleteId, throws: s.throws, results: s.results })
      if (error) return setSave(error.message || 'No connection')
      setSave('saved')
      try {
        localStorage.removeItem(key)
      } catch {}
      onSaved?.()
    },
    [athleteId, guest, key, onSaved],
  )

  const next = (res: Results) => {
    setR(res)
    const to = i + 1
    if (to < SHOTS.length) {
      setI(to)
      if (!guest)
        try {
          localStorage.setItem(key, JSON.stringify({ at: Date.now(), i: to, throws, r: res }))
        } catch {}
      page.current?.scrollTo({ top: 0 })
      return
    }
    const s: Screen = { id: 0, athlete_id: athleteId, created_at: new Date().toISOString(), created_by: null, throws: throws || 'R', results: res, status: 'draft', plan: [], approved_at: null }
    setDone(s)
    setI(SHOTS.length)
    send(s)
    page.current?.scrollTo({ top: 0 })
  }
  const cur = SHOTS[i]
  /** Past everything left in this test */
  const hurts = () => {
    const res = { v: { ...r.v }, hurt: [...r.hurt, cur.slot] }
    delete res.v[cur.slot]
    next(res)
  }

  return createPortal(
    <div ref={page} role="dialog" aria-modal="true" aria-label="Movement Screen" className="gen-page fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-100 text-slate-900">
      <div className="sticky top-0 z-30 bg-[#1746b8] text-white flex items-center gap-3 px-4 pb-3" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-extrabold text-blue-100 truncate">{cur ? `Test ${cur.n + 1} of ${TESTS.length} · ${athleteName}` : done ? athleteName : 'Training Tool'}</div>
          <h1 className="text-lg font-black leading-tight">{cur?.test.name ?? 'Movement Screen'}</h1>
        </div>
        <CloseX onClick={onClose} tone="dark" />
      </div>

      {done ? (
        <>
          {save !== 'saved' && (
            <div role="status" className="max-w-xl mx-auto px-4 pt-4">
              {save === 'busy' ? (
                <div className="rounded-2xl bg-white p-3 text-sm font-bold text-slate-600">Saving</div>
              ) : (
                <button type="button" onClick={() => send(done)} className="w-full rounded-2xl bg-red-50 border border-red-200 p-3 text-left text-sm font-bold text-red-800 cursor-pointer">
                  Not saved yet. <span className="underline">Try Again</span>
                </button>
              )}
            </div>
          )}
          <MovementReport screen={done} guest={guest} />
        </>
      ) : !cur ? (
        <div className="max-w-xl mx-auto p-4 pb-[calc(env(safe-area-inset-bottom)+24px)] space-y-3">
          <section className="rounded-3xl bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-4">
            <h2 className="text-xl font-black leading-tight">What&apos;s Limiting Your Movement?</h2>
            <p className="text-[13px] font-bold text-blue-100 mt-1">You need a helper, phone, tape measure, bench, wall, 2 baseballs, a soccer ball and a towel.</p>
          </section>
          <ol className="bg-white rounded-3xl border border-slate-200/90 px-4 py-1.5 shadow-xs divide-y divide-slate-100">
            {TESTS.map((t, n) => (
              <li key={t.key} className="flex items-center gap-3 py-2">
                <span className="w-7 h-7 rounded-lg bg-blue-50 text-[#1746b8] text-[13px] font-black flex items-center justify-center shrink-0">{n + 1}</span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-black leading-tight">{t.name}</span>
                  <span className="block text-xs font-bold text-slate-500">{t.sub}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="flex items-center gap-2 bg-white rounded-3xl border border-slate-200/90 p-2 pl-4">
            <span className="flex-1 text-sm font-black">Throws</span>
            {(['R', 'L'] as Side[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={throws === s}
                onClick={() => {
                  setThrows(s)
                  if (!guest)
                    try {
                      localStorage.setItem(`${key}.throws`, s)
                    } catch {}
                }}
                className={`h-11 px-5 rounded-2xl text-sm font-black cursor-pointer ${throws === s ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-700'}`}
              >
                {s === 'R' ? 'Right' : 'Left'}
              </button>
            ))}
          </div>
          {back && (
            <button type="button" onClick={() => (setR(back.r), setThrows(back.throws), setI(back.i), setBack(null))} className={`${btn} bg-[#ffd447] text-[#0b1c4d]`}>
              Resume at Test {SHOTS[back.i].n + 1}
            </button>
          )}
          <button type="button" disabled={!throws} onClick={() => setI(0)} className={`${btn} bg-[#1746b8] text-white disabled:opacity-40`}>
            {back ? 'Start Over' : 'Start'}
          </button>
          <p className="text-center text-xs font-bold text-slate-500">Screen before you warm up, with the same helper each time.</p>
        </div>
      ) : (
        <div className="max-w-xl mx-auto p-4 pb-[calc(env(safe-area-inset-bottom)+24px)] space-y-3">
          <div className="flex gap-1.5" aria-hidden="true">
            {TESTS.map((t, n) => (
              <i key={t.key} className={`flex-1 h-1.5 rounded-full ${n < cur.n ? 'bg-emerald-500' : n === cur.n ? 'bg-[#1746b8]' : 'bg-slate-300'}`} />
            ))}
          </div>
          <Reading key={cur.slot} shot={cur.shot} tool={cur.test.tool} fresh={i === 0 || SHOTS[i - 1].n !== cur.n} onSave={(v) => next({ v: { ...r.v, [cur.slot]: v }, hurt: r.hurt.filter((h) => h !== cur.slot) })} />
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" disabled={i === 0} onClick={() => setI(i - 1)} className="min-h-12 rounded-2xl bg-white border border-slate-200 text-slate-700 text-sm font-extrabold cursor-pointer disabled:opacity-40">
              Go Back
            </button>
            <button type="button" onClick={hurts} className="min-h-12 rounded-2xl bg-white border border-red-200 text-red-600 text-sm font-extrabold cursor-pointer">
              It Hurts · Skip
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}

/** Good, close, limited: the range he's in lights up once there's a number */
function Zones({ m, v }: { m: Shot['m']; v: number | null }) {
  const at = v == null ? null : zoneOf(m, v)
  const z = zones(m)
  const arm = m.startsWith('sh_')
  return (
    <div className="mt-2.5">
      <div className="grid grid-cols-3 gap-1.5">
        {(['Good', 'Close', 'Limited'] as const).map((k, i) => (
          <div key={k} aria-current={at === i || undefined} className={`rounded-xl px-1 py-1.5 leading-tight ${['bg-emerald-400', 'bg-amber-300', 'bg-red-300'][i]} text-[#0b1c4d] ${at === i ? 'ring-[3px] ring-white' : at != null ? 'opacity-40' : ''}`}>
            <div className="text-[12px] font-black">{k}</div>
            <div className="text-[11px] font-extrabold">{z[i]}</div>
          </div>
        ))}
      </div>
      {arm && <div className="text-xs font-bold text-blue-100 mt-1.5">{m === 'sh_flex' ? 'Throwing arm vs. your other arm' : 'Throwing arm’s total vs. your other arm'}</div>}
    </div>
  )
}

const toTop = (el: HTMLElement) => el.closest('[role=dialog]')?.scrollTo({ top: 0 })

type Stage = 'ready' | 'count' | 'move' | 'got'
/** One reading: tap, get set, move, hold still. The phone locks the number by itself, so nobody has to reach for it. */
function Reading({ shot, tool, fresh, onSave }: { shot: Shot; tool: Test['tool']; /** first look at this test: open on how to set up */ fresh: boolean; onSave: (v: number) => void }) {
  const tape = tool === 'tape'
  const step = tape ? 0.5 : 1
  const [stage, setStage] = useState<Stage>('ready')
  const [setup, setSetup] = useState(fresh)
  const [typed, setTyped] = useState(tape)
  const [v, setV] = useState<number>(START[shot.m] ?? 0)
  const [left, setLeft] = useState(4)
  const [note, setNote] = useState('')
  const now = useRef<Pose | null>(null)
  const live = useRef(0)
  const audio = useRef<AudioContext | null>(null)
  useEffect(() => () => void audio.current?.close().catch(() => {}), [])

  const beep = (hz: number, ms = 140) => {
    const a = audio.current
    if (!a) return
    const o = a.createOscillator()
    const g = a.createGain()
    o.frequency.value = hz
    g.gain.value = 0.15
    o.connect(g).connect(a.destination)
    o.start()
    o.stop(a.currentTime + ms / 1000)
  }
  const start = async () => {
    setNote('')
    // the tap has to ask first: iPhones only listen inside it
    const ok = await askMotion()
    try {
      audio.current ??= new AudioContext()
      audio.current.resume().catch(() => {})
    } catch {}
    if (!ok) {
      setTyped(true)
      setNote('No motion sensor here. Type the number instead.')
      return
    }
    now.current = null
    setLeft(4)
    setV(0)
    setStage('count')
  }

  const listening = stage === 'count' || stage === 'move'
  useEffect(() => {
    if (!listening) return
    const on = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return
      now.current = pose(e.alpha ?? 0, e.beta, e.gamma)
    }
    window.addEventListener('deviceorientation', on)
    return () => window.removeEventListener('deviceorientation', on)
  }, [listening])

  useEffect(() => {
    if (stage !== 'count') return
    const t = setTimeout(() => {
      if (left > 1) {
        beep(520, 90)
        return setLeft(left - 1)
      }
      if (!now.current) {
        setStage('ready')
        setTyped(true)
        setNote('No reading from this phone. Type the number instead.')
        return
      }
      beep(880, 220)
      setStage('move')
    }, 1000)
    return () => clearTimeout(t)
  }, [stage, left])

  useEffect(() => {
    if (stage !== 'move' || !now.current) return
    const zero = now.current
    let recent: { t: number; v: number }[] = []
    const id = setInterval(() => {
      if (!now.current) return
      const a = (tool === 'turn' ? turn : swing)(zero, now.current)
      const t = Date.now()
      live.current = a
      setV(a)
      recent = [...recent.filter((x) => t - x.t < HOLD_MS), { t, v: a }]
      const h = a > 8 ? held(recent) : null
      if (h == null) return
      live.current = h
      setV(h)
      beep(1175, 320)
      navigator.vibrate?.(120)
      setStage('got')
    }, 60)
    return () => clearInterval(id)
  }, [stage, tool])

  const num = Math.round(v / step) * step
  const nudge = (d: number) => setV(Math.max(shot.m === 'stride' ? -30 : 0, Math.min(tape ? 30 : 200, num + d)))
  const tabs = (
    <div role="tablist" aria-label="Steps" className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white border border-slate-200">
      {([['1 · Set Up', true], ['2 · Move', false]] as const).map(([t, on]) => (
        <button key={t} type="button" role="tab" aria-selected={setup === on} disabled={listening} onClick={(e) => (setSetup(on), toTop(e.currentTarget))} className={`min-h-10 rounded-xl text-sm font-black cursor-pointer ${setup === on ? 'bg-[#1746b8] text-white' : 'text-slate-600'}`}>
          {t}
        </button>
      ))}
    </div>
  )
  const where = (
    <section className="rounded-3xl bg-[#fff6d6] border-2 border-[#ffd447] px-4 py-3 flex items-center gap-3">
      <span className="w-10 h-10 shrink-0 rounded-2xl bg-[#ffd447] text-[#0b1c4d] flex items-center justify-center">{tape ? <Ruler className="w-5 h-5" /> : <Smartphone className="w-5 h-5" />}</span>
      <span className="min-w-0">
        <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#7a5b00]">{tape ? 'Measure' : 'Phone Goes Here'}</span>
        <span className="block text-[15px] font-black leading-snug">{shot.spot}</span>
        {shot.face && <span className="block text-[13px] font-extrabold text-[#1746b8] leading-snug mt-0.5">{shot.face}</span>}
        {shot.hold && <span className="block text-xs font-bold text-slate-600">{shot.hold}</span>}
      </span>
    </section>
  )
  if (setup)
    return (
      <>
        {tabs}
        <section className="rounded-3xl bg-[#0b1c4d] text-white text-center px-4 pt-3.5 pb-3">
          <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-[#ffd447]">{shot.label}</h2>
          <TestArt m={shot.m} side={shot.side} set />
        </section>
        <dl className="bg-white rounded-3xl border border-slate-200/90 px-4 divide-y divide-slate-100">
          {shot.set.map(([k, t]) => (
            <div key={k} className="flex gap-3 py-2.5">
              <dt className="w-[76px] shrink-0 text-[13px] font-extrabold text-[#1746b8] leading-snug pt-px">{k}</dt>
              <dd className="flex-1 text-[15px] font-extrabold leading-snug">{t}</dd>
            </div>
          ))}
        </dl>
        {!tape && where}
        <button type="button" onClick={(e) => (setSetup(false), toTop(e.currentTarget))} className={`${btn} bg-[#1746b8] text-white flex items-center justify-center gap-2`}>
          <Play className="w-4 h-4" /> I&apos;m Set
        </button>
      </>
    )
  return (
    <>
      {tabs}
      <section className="rounded-3xl bg-[#0b1c4d] text-white text-center px-4 pt-3.5 pb-4">
        <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-[#ffd447]">{shot.label}</h2>
        <TestArt m={shot.m} side={shot.side} />
        {typed ? (
          <div className="flex items-center justify-center gap-4">
            <button type="button" aria-label={shot.m === 'stride' ? 'Shorter' : 'Less'} onClick={() => nudge(-step)} className="w-14 h-14 shrink-0 rounded-2xl bg-white/15 flex items-center justify-center cursor-pointer">
              <Minus className="w-7 h-7" />
            </button>
            <div role="status" className="min-w-[128px] text-6xl font-black tabular-nums tracking-tight">{shot.m === 'stride' ? `${Math.abs(num)} in` : show(shot.m, num)}</div>
            <button type="button" aria-label={shot.m === 'stride' ? 'Farther' : 'More'} onClick={() => nudge(step)} className="w-14 h-14 shrink-0 rounded-2xl bg-white/15 flex items-center justify-center cursor-pointer">
              <Plus className="w-7 h-7" />
            </button>
          </div>
        ) : stage === 'ready' ? null : (
          <div role="status" className="text-7xl font-black tabular-nums tracking-tight leading-none py-1">{stage === 'count' ? left : show(shot.m, num)}</div>
        )}
        {shot.m === 'stride' && <div className={`text-lg font-black ${num < 0 ? 'text-[#ffd447]' : 'text-emerald-300'}`}>{pastBall(num)}</div>}
        {typed && !tape && (
          <input type="range" min={0} max={200} value={num} onChange={(e) => setV(Number(e.target.value))} aria-label="Degrees" className="w-full mt-3 accent-[#ffd447]" />
        )}
        {listening ? <div className="min-h-[52px] flex items-center justify-center text-base font-extrabold text-blue-100 mt-1.5">{stage === 'count' ? 'Hold still at the start' : 'Move, then hold the end'}</div> : <Zones m={shot.m} v={stage === 'got' || (typed && (tape || num > 0)) ? num : null} />}
      </section>
      {where}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 text-[15px] font-extrabold leading-snug space-y-1.5">
        {shot.how.map((h, n) => (
          <p key={h} className="flex gap-2.5">
            <span className="w-6 h-6 shrink-0 rounded-lg bg-blue-50 text-[#1746b8] text-xs font-black flex items-center justify-center">{n + 1}</span>
            <span>{h}</span>
          </p>
        ))}
        {note && <p className="text-sm font-bold text-amber-700">{note}</p>}
      </section>
      {typed || stage === 'got' ? (
        <button type="button" disabled={!tape && num === 0} onClick={() => onSave(num)} className={`${btn} bg-[#1746b8] text-white disabled:opacity-40`}>
          Save {show(shot.m, num)}
        </button>
      ) : (
        <button
          type="button"
          disabled={stage === 'count'}
          onClick={() => {
            if (stage === 'ready') start()
            else {
              setV(live.current)
              setStage('got')
            }
          }}
          className={`${btn} bg-[#1746b8] text-white disabled:opacity-60`}
        >
          {stage === 'ready' ? 'Start Reading' : stage === 'count' ? 'Get Set' : `Lock ${show(shot.m, num)}`}
        </button>
      )}
      {!tape && (
        <button
          type="button"
          onClick={() => {
            if (typed) {
              setTyped(false)
              setNote('')
              setStage('ready')
            } else if (stage === 'ready') setTyped(true)
            else setStage('ready')
          }}
          className="w-full min-h-11 text-sm font-extrabold text-[#1746b8] cursor-pointer"
        >
          {typed ? `Use the Phone Level` : stage === 'ready' ? `Type the Number (${unit(shot.m).trim()})` : 'Try Again'}
        </button>
      )}
    </>
  )
}
