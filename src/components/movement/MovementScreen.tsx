'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Plus } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { isGuest } from '@/lib/guest'
import { createClient } from '@/lib/supabase'
import { usePageLock } from '@/lib/usePageLock'
import { GOAL, PARTS, leanHurt, LEANS, pastBall, show, unit, zoneOf, zones, type Part, type Results, type Screen, type Shot, type Side, type Slot, type Test } from '@/lib/movement'
import { HOLD_MS, askMotion, held, kneeUp, level, pose, roll, swing, turn, type Pose } from '@/lib/tilt'
import { TestArt } from './Figures'
import { HoldTimer, PainCheck, Touches } from './Checks'
import MovementReport from './MovementReport'
import ScapCheck from './ScapCheck'
import StabilityReport from './StabilityReport'
import { How, SetUp, Tabs, Where, btn, useAwake, useBeep } from './Steps'

type Step = { test: Test; n: number; shot: Shot; slot: Slot }
const shotsOf = (part: Part): Step[] => PARTS[part].flatMap((test, n) => test.shots.map((shot) => ({ test, n, shot, slot: `${shot.m}_${shot.side}` as Slot })))
const GEAR: Record<Part, string> = {
  mobility: 'You need a helper, phone, tape measure, bench, wall, 2 baseballs, a soccer ball and a towel.',
  stability: 'You need a helper, phone, tape measure and athletic tape.',
}
/** Typing starts at the goal. Shoulders have no goal of their own, so they start at the usual clinic normal. */
const START: Partial<Record<Shot['m'], number>> = { sh_flex: 180, sh_er: 90, sh_ir: 70 }
const startAt = (m: Shot['m']) => GOAL[m]?.goal ?? START[m] ?? 0
type Saved = { at: number; part?: Part; i: number; throws: Side; r: Results }

/** The Movement Screen in two parts, mobility and stability. The phone or a tape gives every number. */
export default function MovementScreen({ athleteId, athleteName, onClose, onSaved }: { athleteId: string; athleteName: string; onClose: () => void; onSaved?: () => void }) {
  const guest = isGuest(athleteId)
  const key = `generals.movement.${athleteId}`
  const [part, setPart] = useState<Part>('mobility')
  const SHOTS = useMemo(() => shotsOf(part), [part])
  const TESTS = PARTS[part]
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
      if (s && Date.now() - s.at < 3600_000 && s.i > 0) (setBack(s), setPart(s.part ?? 'mobility'))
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

  /** Once leaning back hurts, the other lean-back shots are skipped, going forward or back */
  const skipped = (at: number, res: Results) => leanHurt(res) && LEANS.includes(SHOTS[at].shot.m) && !res.hurt.includes(SHOTS[at].slot)
  const next = (res: Results) => {
    let to = i + 1
    while (to < SHOTS.length && skipped(to, res)) to++
    SHOTS.forEach((x, at) => skipped(at, res) && delete res.v[x.slot])
    setR(res)
    if (to < SHOTS.length) {
      setI(to)
      if (!guest)
        try {
          localStorage.setItem(key, JSON.stringify({ at: Date.now(), part, i: to, throws, r: res }))
        } catch {}
      page.current?.scrollTo({ top: 0 })
      return
    }
    const s: Screen = { id: 0, athlete_id: athleteId, created_at: new Date().toISOString(), created_by: null, throws: throws || 'R', results: part === 'stability' ? { ...res, part } : res, status: 'draft', plan: [], approved_at: null }
    setDone(s)
    setI(SHOTS.length)
    send(s)
    page.current?.scrollTo({ top: 0 })
  }
  const cur = SHOTS[i]
  const goBack = () => {
    let to = i - 1
    while (to > 0 && skipped(to, r)) to--
    setI(Math.max(0, to))
  }
  const hurts = () => {
    const res = { v: { ...r.v }, hurt: [...new Set([...r.hurt, cur.slot])] }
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
          {part === 'stability' ? (
            <StabilityReport screen={done} guest={guest} />
          ) : (
            <MovementReport screen={done} guest={guest}>
              {guest ? <ScapCheck screen={null} /> : undefined}
            </MovementReport>
          )}
        </>
      ) : !cur ? (
        <div className="max-w-xl mx-auto p-4 pb-[calc(env(safe-area-inset-bottom)+24px)] space-y-3">
          <div role="tablist" aria-label="Parts" className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white border border-slate-200">
            {(['mobility', 'stability'] as Part[]).map((p) => (
              <button key={p} type="button" role="tab" aria-selected={part === p} onClick={() => setPart(p)} className={`min-h-12 rounded-xl leading-tight cursor-pointer ${part === p ? 'bg-[#1746b8] text-white' : 'text-slate-600'}`}>
                <span className="block text-sm font-black">{p === 'mobility' ? 'Mobility' : 'Stability'}</span>
                <span className={`block text-[11px] font-extrabold ${part === p ? 'text-blue-100' : 'text-slate-500'}`}>{PARTS[p].length} tests</span>
              </button>
            ))}
          </div>
          <section className="rounded-3xl bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white p-4">
            <h2 className="text-xl font-black leading-tight">{part === 'mobility' ? 'What’s Limiting Your Movement?' : 'How Well Do You Hold It Steady?'}</h2>
            <p className="text-[13px] font-bold text-blue-100 mt-1">{GEAR[part]}</p>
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
          {back && (back.part ?? 'mobility') === part && (
            <button type="button" onClick={() => (setR(back.r), setThrows(back.throws), setI(back.i), setBack(null))} className={`${btn} bg-[#ffd447] text-[#0b1c4d]`}>
              Resume at Test {SHOTS[back.i].n + 1}
            </button>
          )}
          <button type="button" disabled={!throws} onClick={() => (setR({ v: {}, hurt: [] }), setI(0))} className={`${btn} bg-[#1746b8] text-white disabled:opacity-40`}>
            {back && (back.part ?? 'mobility') === part ? 'Start Over' : 'Start'}
          </button>
          <p className="text-center text-xs font-bold text-slate-500">{part === 'mobility' ? 'Screen before you warm up, with the same helper each time.' : 'Warm up first. It doesn’t have to be the same day as Mobility.'}</p>
        </div>
      ) : (
        <div className="max-w-xl mx-auto p-4 pb-[calc(env(safe-area-inset-bottom)+24px)] space-y-3">
          <div className="flex gap-1.5" aria-hidden="true">
            {TESTS.map((t, n) => (
              <i key={t.key} className={`flex-1 h-1.5 rounded-full ${n < cur.n ? 'bg-emerald-500' : n === cur.n ? 'bg-[#1746b8]' : 'bg-slate-300'}`} />
            ))}
          </div>
          {(() => {
            const p = { shot: cur.shot, fresh: i === 0 || SHOTS[i - 1].n !== cur.n || cur.shot.m === 'back', onSave: (v: number) => next({ v: { ...r.v, [cur.slot]: v }, hurt: r.hurt.filter((h) => h !== cur.slot) }) }
            switch (cur.test.tool) {
              case 'pain':
                return <PainCheck key={cur.slot} {...p} onPain={hurts} />
              case 'touches':
                return <Touches key={cur.slot} {...p} />
              case 'timer':
                return <HoldTimer key={cur.slot} {...p} />
              default:
                return <Reading key={cur.slot} {...p} tool={cur.test.tool} />
            }
          })()}
          <div className={`grid gap-2.5 ${cur.test.tool === 'pain' ? '' : 'grid-cols-2'}`}>
            <button type="button" disabled={i === 0} onClick={goBack} className="min-h-12 rounded-2xl bg-white border border-slate-200 text-slate-700 text-sm font-extrabold cursor-pointer disabled:opacity-40">
              Go Back
            </button>
            {cur.test.tool !== 'pain' && (
            <button type="button" onClick={hurts} className="min-h-12 rounded-2xl bg-white border border-red-200 text-red-600 text-sm font-extrabold cursor-pointer">
              It Hurts · Skip
            </button>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}

/** Good, close, limited: the range he's in lights up once there's a number */
function Zones({ m, v }: { m: Shot['m']; v: number | null }) {
  if (m.startsWith('tx_')) return <div className="text-[13px] font-extrabold text-blue-100 mt-2">Tracked over time, not graded</div>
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

type Stage = 'ready' | 'count' | 'move' | 'got'
/** One reading: tap, get set, move, hold still. The phone locks the number by itself, so nobody has to reach for it. */
function Reading({ shot, tool, fresh, onSave }: { shot: Shot; tool: Test['tool']; /** first look at this test: open on how to set up */ fresh: boolean; onSave: (v: number) => void }) {
  const tape = tool === 'tape'
  const step = tape ? 0.5 : 1
  const [stage, setStage] = useState<Stage>('ready')
  const [setup, setSetup] = useState(fresh)
  const [typed, setTyped] = useState(tape)
  const [v, setV] = useState<number>(tape ? startAt(shot.m) : 0)
  const [left, setLeft] = useState(4)
  const [note, setNote] = useState('')
  const now = useRef<Pose | null>(null)
  const live = useRef(0)
  const { wake, beep } = useBeep()

  const typeIt = useCallback(() => {
    setV(startAt(shot.m))
    setTyped(true)
  }, [shot.m])
  const start = async () => {
    setNote('')
    // the tap has to ask first: iPhones only listen inside it
    const ok = await askMotion()
    wake()
    if (!ok) {
      typeIt()
      setNote('No motion sensor here. Type the number instead.')
      return
    }
    now.current = null
    setLeft(4)
    setV(0)
    setStage('count')
  }

  const listening = stage === 'count' || stage === 'move'
  useAwake(listening)
  /** the lower back moves very little, so a small number still counts */
  const small = shot.m.startsWith('tx_')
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
        typeIt()
        setNote('No reading from this phone. Type the number instead.')
        return
      }
      if (tool === 'level' && !kneeUp(now.current)) {
        setStage('ready')
        setNote('Start with your knee hugged up to your chest, then try again.')
        return
      }
      beep(880, 220)
      setStage('move')
    }, 1000)
    return () => clearTimeout(t)
  }, [stage, left, beep, typeIt, tool])

  useEffect(() => {
    if (stage !== 'move' || !now.current) return
    const zero = now.current
    let recent: { t: number; v: number }[] = []
    const id = setInterval(() => {
      if (!now.current) return
      const a = tool === 'level' ? level(zero, now.current) : (tool === 'turn' ? turn : tool === 'roll' ? roll : swing)(zero, now.current)
      const t = Date.now()
      live.current = a
      setV(a)
      recent = [...recent.filter((x) => t - x.t < HOLD_MS), { t, v: a }]
      const moved = tool === 'level' ? swing(zero, now.current) > 30 : a > (small ? 3 : 8)
      const h = moved ? held(recent) : null
      if (h == null) return
      live.current = h
      setV(h)
      beep(1175, 320)
      navigator.vibrate?.(120)
      setStage('got')
    }, 60)
    return () => clearInterval(id)
  }, [stage, tool, small, beep])

  const num = Math.round(v / step) * step
  const nudge = (d: number) => setV(Math.max(shot.m === 'stride' ? -30 : tool === 'level' ? -40 : 0, Math.min(tape ? 30 : tool === 'level' ? 40 : 200, num + d)))
  const tabs = <Tabs setup={setup} onPick={setSetup} off={listening} />
  const where = <Where shot={shot} tape={tape} />
  if (setup)
    return (
      <>
        {tabs}
        <SetUp shot={shot} where={tape ? undefined : where} onReady={() => setSetup(false)} />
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
            <div role="status" className="min-w-[128px] text-6xl font-black tabular-nums tracking-tight">{shot.m === 'stride' ? `${Math.abs(num)} in` : tool === 'level' ? `${Math.abs(num)}°` : show(shot.m, num)}</div>
            <button type="button" aria-label={shot.m === 'stride' ? 'Farther' : 'More'} onClick={() => nudge(step)} className="w-14 h-14 shrink-0 rounded-2xl bg-white/15 flex items-center justify-center cursor-pointer">
              <Plus className="w-7 h-7" />
            </button>
          </div>
        ) : stage === 'ready' ? null : (
          <div role="status" className="text-7xl font-black tabular-nums tracking-tight leading-none py-1">{stage === 'count' ? left : tool === 'level' ? `${Math.abs(num)}°` : show(shot.m, num)}</div>
        )}
        {tool === 'level' && (typed || stage === 'move' || stage === 'got') && <div className={`text-lg font-black ${num < 0 ? 'text-[#ffd447]' : 'text-emerald-300'}`}>{num === 0 ? 'Level' : num > 0 ? 'Below level' : 'Above level'}</div>}
        {shot.m === 'stride' && <div className={`text-lg font-black ${num < 0 ? 'text-[#ffd447]' : 'text-emerald-300'}`}>{pastBall(num)}</div>}
        {typed && !tape && (
          <input type="range" min={tool === 'level' ? -40 : 0} max={tool === 'level' ? 40 : small ? 90 : 200} value={num} onChange={(e) => setV(Number(e.target.value))} aria-label="Degrees" className="w-full mt-3 accent-[#ffd447]" />
        )}
        {listening ? <div className="min-h-[52px] flex items-center justify-center text-base font-extrabold text-blue-100 mt-1.5">{stage === 'count' ? 'Hold still at the start' : 'Move, then hold the end'}</div> : <Zones m={shot.m} v={stage === 'got' || (typed && (tape || num > 0 || tool === 'level')) ? num : null} />}
      </section>
      {where}
      <How shot={shot} note={note} />
      {typed || stage === 'got' ? (
        <button type="button" disabled={!tape && num === 0 && shot.m !== 'tx_lo' && tool !== 'level'} onClick={() => onSave(num)} className={`${btn} bg-[#1746b8] text-white disabled:opacity-40`}>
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
            } else if (stage === 'ready') typeIt()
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
