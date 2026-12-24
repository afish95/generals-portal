'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Flag, Play, RotateCcw, Save, Undo2 } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { buzz } from '@/components/points/PointBurst'
import { HIT_TARGET_IN, PITCH_TYPES, fmt1, makePitch, pitchColor, summarize } from '@/lib/bullpen'
import { deliveryFor, type DeliveryMode, type GPitch, type GameResult } from '@/lib/bullpenGames'
import { CALLS, INNINGS, NINE, callArea, callName, mittFor, nineResult, playNine, type Call, type NPitch, type NState } from '@/lib/ninePocket'
import { clientKey } from '@/lib/offline'
import { createClient } from '@/lib/supabase'
import { localDate, prettyDate } from '@/lib/training'
import { Pick } from './BullpenGame'
import BullpenReport from './BullpenReport'
import { loadZonePitches } from './BullpenReportSheet'
import GameReport from './GameReport'
import ZoneCanvas from './ZoneCanvas'

type Mate = { id: string; full_name: string }
type Past = { id: number; session_date: string; total_pitches: number; avg_miss: number | null; game: GameResult }
const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const TONE = { gold: 'bg-[#ffd447] text-[#1a1a1a]', good: 'bg-emerald-600 text-white', bad: 'bg-red-600 text-white' }
const first = (n: string) => n.split(' ')[0]
const RULES = ['Call your hit, then throw it.', 'Single: any pocket. Double: a row or column. Homer: one pocket.', 'Miss and it’s an out. 3 outs, switch.', 'Out of pitches and you’re done hitting.']

/** 9-Pocket Baseball: two pitchers trade half-innings on one phone. Each one gets his own saved report. */
export default function NinePocket({ scriptId, playerId, workoutId, onSaved, onDone }: { scriptId: number; playerId: string; workoutId?: number; onSaved?: (sessionId: number) => void; onDone?: () => void }) {
  const [phase, setPhase] = useState<'setup' | 'live' | 'report'>('setup')
  const [mates, setMates] = useState<Mate[]>([])
  const [me, setMe] = useState('You')
  const [vs, setVs] = useState('guest')
  const [up, setUp] = useState<'me' | 'vs'>('me')
  const [limit, setLimit] = useState(NINE.pick.start)
  const [delivery, setDelivery] = useState<DeliveryMode>('off')
  const [holds, setHolds] = useState(false)
  const [seed, setSeed] = useState(1)
  const [past, setPast] = useState<Past[]>([])
  const [pitches, setPitches] = useState<NPitch[]>([])
  const [call, setCall] = useState<Call>('1B')
  const [aim, setAim] = useState<{ x: number; y: number } | null>(null)
  const [landed, setLanded] = useState<{ x: number; y: number } | null>(null)
  const [type, setType] = useState<[string, string]>(['FB', 'FB'])
  const [velo, setVelo] = useState('')
  const [flash, setFlash] = useState(false)
  const [saving, setSaving] = useState(false)
  const [show, setShow] = useState<0 | 1>(0)
  const [note, setNote] = useState<'unsaved' | 'queued' | null>(null)
  const [old, setOld] = useState<{ ps: GPitch[]; r: GameResult; date: string; id: number } | null>(null)
  const [again, setAgain] = useState(0)
  const timer = useRef(0)

  useEffect(() => {
    const sb = createClient()
    let off = false
    sb.from('profiles').select('id, full_name').eq('role', 'player').eq('is_active', true).order('full_name').then(({ data }) => {
      if (off) return
      const all = (data as Mate[]) || []
      setMates(all.filter((m) => m.id !== playerId))
      const mine = all.find((m) => m.id === playerId)
      if (mine) setMe(mine.full_name)
    })
    return () => {
      off = true
      clearTimeout(timer.current)
    }
  }, [playerId])
  useEffect(() => {
    let off = false
    createClient().from('bullpen_sessions').select('id, session_date, total_pitches, avg_miss, game').eq('player_id', playerId).eq('script_id', scriptId).not('game', 'is', null).order('created_at', { ascending: false }).limit(20).then(({ data }) => !off && setPast((data as Past[]) || []))
    return () => {
      off = true
    }
  }, [playerId, scriptId, again])

  const them = vs === 'guest' ? 'Guest' : mates.find((m) => m.id === vs)?.full_name || 'Guest'
  const names: [string, string] = up === 'me' ? [me, them] : [them, me]
  const ids: [string | null, string | null] = up === 'me' ? [playerId, vs === 'guest' ? null : vs] : [vs === 'guest' ? null : vs, playerId]
  const s = useMemo(() => playNine(pitches, limit), [pitches, limit])
  const k = s.side
  const target = aim && mittFor(call, aim)
  // each pitcher runs through his own windup and stretch calls
  const from = deliveryFor(delivery, holds, seed + k * 500, s.thrown[k])

  const reset = () => {
    setAim(null)
    setLanded(null)
  }
  const start = () => {
    setSeed(Math.floor(Math.random() * 1e9))
    setPitches([])
    setCall('1B')
    setVelo('')
    setFlash(false)
    setNote(null)
    reset()
    setPhase('live')
  }
  const savePitch = () => {
    if (!target || !landed || s.done) return
    const v = parseFloat(velo)
    const next: NPitch[] = [...pitches, { ...makePitch(pitches.length + 1, type[k], target, landed, v > 0 && v < 120 ? Math.round(v * 10) / 10 : null), delivery: from.delivery, hold_s: from.hold, side: k, call }]
    setPitches(next)
    reset()
    setVelo('')
    if (playNine(next, limit).last?.tone !== 'bad') buzz()
    setFlash(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setFlash(false), 2200)
  }
  const mine = (side: 0 | 1) => pitches.filter((p) => p.side === side).map((p, i) => ({ ...p, pitch_number: i + 1 }))

  const finish = async () => {
    if (!pitches.length) return setPhase('setup')
    setSaving(true)
    const games = ([0, 1] as const)
      .filter((side) => ids[side] && mine(side).length)
      .map((side) => {
        const ps = mine(side)
        const inn = s.innings.filter((_, i) => pitches[i].side === side)
        const sum = summarize(ps, 'Total')
        const velos = ps.map((p) => p.velocity_mph).filter((v): v is number => v != null)
        return {
          session: {
            player_id: ids[side],
            script_id: scriptId,
            workout_id: ids[side] === playerId ? (workoutId ?? null) : null,
            session_title: NINE.title,
            session_date: localDate(),
            total_pitches: ps.length,
            strikes_count: ps.filter((p) => p.is_strike).length,
            intended_hits_count: ps.filter((p) => p.miss_in <= HIT_TARGET_IN).length,
            avg_velo: velos.length ? Math.round((10 * velos.reduce((a, b) => a + b, 0)) / velos.length) / 10 : null,
            max_velo: velos.length ? Math.max(...velos) : null,
            mode: 'game',
            pitch_limit: limit,
            pitch_types: [...new Set(ps.map((p) => p.pitch_type))],
            avg_miss: sum.avgMiss == null ? null : Math.round(sum.avgMiss * 10) / 10,
            bullpen_score: sum.score == null ? null : Math.round(sum.score * 10) / 10,
            game: nineResult(pitches, limit, side, names),
          },
          pitches: ps.map(({ side: _s, call: c, ...p }, i) => ({ ...p, prompt_label: callName(c, { x: p.target_x, y: p.target_y }), is_intended_hit: p.miss_in <= HIT_TARGET_IN, at_bat: inn[i] })),
        }
      })
    const { data, error } = await createClient().rpc('save_nine_pocket', { p_key: clientKey(), p_games: games })
    setSaving(false)
    setNote(error ? 'unsaved' : data == null ? 'queued' : null)
    setShow(up === 'me' ? 0 : 1)
    setPhase('report')
    if (!error && data != null) onSaved?.(data as number)
  }

  // ---------- Report ----------
  if (phase === 'report') {
    const ps = old ? old.ps : (mine(show) as GPitch[])
    const date = old?.date ?? prettyDate(localDate(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    const leave = () => {
      setOld(null)
      setAgain((x) => x + 1)
      setPhase('setup')
    }
    return (
      <div className="space-y-4">
        {note === 'queued' && !old && <div className="rounded-2xl bg-blue-50 border border-blue-100 text-[#1746b8] text-xs font-bold px-3 py-2.5">Saved on this phone. It uploads when you&apos;re back online.</div>}
        {note === 'unsaved' && !old && <div className="rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-2.5">Not saved. Player View is read-only, or the connection dropped.</div>}
        {!old && (
          <>
            <Box s={s} names={names} />
            <div className="grid grid-cols-2 gap-2">
              {([0, 1] as const).map((i) => (
                <button key={i} type="button" aria-pressed={show === i} onClick={() => setShow(i)} className={`py-2.5 rounded-2xl text-sm font-extrabold border truncate px-2 cursor-pointer ${show === i ? 'bg-[#1746b8] text-white border-[#1746b8]' : 'bg-white text-slate-700 border-slate-200'}`}>
                  {names[i]}
                </button>
              ))}
            </div>
          </>
        )}
        {ps.length > 0 && <GameReport r={old ? old.r : nineResult(pitches, limit, show, names)} ps={ps} />}
        {ps.length > 0 && <BullpenReport ps={ps} title={NINE.title} date={date} onPrint={old ? () => window.open(`/bullpen-print?session=${old.id}`, '_blank') : undefined} />}
        <div className="flex gap-2">
          <button type="button" onClick={leave} className="flex-1 py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">
            Play Again
          </button>
          <CloseX onClick={() => (onDone ? onDone() : leave())} label="Close report" className="!w-12 !h-12 !rounded-2xl" />
        </div>
      </div>
    )
  }

  // ---------- Setup ----------
  if (phase === 'setup')
    return (
      <div className="space-y-4">
        <section className="rounded-3xl p-5 text-white bg-gradient-to-br from-[#1746b8] to-[#0b1c4d]">
          <h2 className="text-2xl font-black leading-tight">{NINE.title}</h2>
          <p className="text-sm font-bold text-blue-100 mt-1">2 pitchers. {INNINGS} innings. 1 phone.</p>
          <ol className="mt-3 space-y-1.5">
            {RULES.map((r, i) => (
              <li key={r} className="flex gap-2.5 text-[13px] font-semibold">
                <span className="w-5 h-5 shrink-0 rounded-full bg-white/15 text-[11px] font-black flex items-center justify-center">{i + 1}</span>
                {r}
              </li>
            ))}
          </ol>
        </section>
        <section className={`${card} space-y-3`}>
          <label className="block">
            <span className={h}>Opponent</span>
            <select value={vs} onChange={(e) => setVs(e.target.value)} className="mt-1.5 w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-base font-extrabold text-slate-900">
              <option value="guest">Guest (not saved)</option>
              {mates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>
          </label>
          <Pick label="Up First" options={[['me', first(me)], ['vs', first(them)]]} value={up} onPick={setUp} />
          <Pick label={NINE.pick.label} options={NINE.pick.options.map((x) => [x, String(x)])} value={limit} onPick={setLimit} />
          <Pick label="Throw From" options={[['off', 'Any'], ['Windup', 'Windup'], ['Stretch', 'Stretch'], ['mix', 'Mix It Up']]} value={delivery} onPick={setDelivery} />
          {(delivery === 'Stretch' || delivery === 'mix') && <Pick label="Hold Times" options={[[false, 'Off'], [true, 'Random 1–5 s']]} value={holds} onPick={setHolds} />}
        </section>
        <button type="button" onClick={start} className="w-full py-3.5 rounded-2xl bg-[#1746b8] text-white text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer">
          <Play className="w-4 h-4" /> Play Ball
        </button>
        {past.length > 0 && (
          <section className={card}>
            <div className={h}>Recent Games</div>
            <ul className="divide-y divide-slate-100">
              {past.slice(0, 5).map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={async () => {
                      setOld({ id: p.id, r: p.game, ps: (await loadZonePitches(p.id)) as GPitch[], date: prettyDate(p.session_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) })
                      setPhase('report')
                    }}
                    className="w-full flex items-center gap-3 py-2.5 text-left cursor-pointer"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-extrabold truncate">{p.game.label}</div>
                      <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {prettyDate(p.session_date)} · {fmt1(p.avg_miss, '″')} avg miss
                      </div>
                    </div>
                    <span className={`text-lg font-black tabular-nums ${p.game.won ? 'text-emerald-600' : 'text-slate-700'}`}>{p.game.big}</span>
                    <ChevronRight className="w-4 h-4 text-slate-300" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    )

  // ---------- Live ----------
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => (pitches.length && !confirm('Leave this game? It won’t be saved.') ? null : setPhase('setup'))} className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer" aria-label="Back to setup">
          <ChevronLeft className="w-4 h-4 text-slate-600" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-red-600">{s.done ? 'Final' : `${k === 0 ? 'Top' : 'Bottom'} ${s.inning}`}</div>
          <div className="text-sm font-black text-slate-900 truncate">{s.done ? 'Game Over' : `${names[k]} is up`}</div>
        </div>
        <button
          type="button"
          onClick={() => {
            setPitches((p) => p.slice(0, -1))
            setFlash(false)
            reset()
          }}
          disabled={!pitches.length}
          aria-label="Undo last pitch"
          className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer disabled:opacity-40"
        >
          <Undo2 className="w-4 h-4 text-slate-600" />
        </button>
        <button type="button" onClick={finish} disabled={saving} className="h-9 px-3 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50 bg-white border border-slate-200 text-slate-700">
          <Flag className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'End Game'}
        </button>
      </div>

      <div className="rounded-xl bg-slate-900 text-white flex items-center px-3 py-1.5 gap-3">
        <div className="flex-1 min-w-0">
          {([0, 1] as const).map((i) => (
            <div key={i} className={`flex items-center gap-2 text-[13px] leading-[18px] font-extrabold ${!s.done && i === k ? 'text-[#ffd447]' : 'text-slate-300'}`}>
              <span className="flex-1 min-w-0 truncate">{first(names[i])}</span>
              <span className="text-[10px] font-bold text-slate-400 tabular-nums">{limit - s.thrown[i]} left</span>
              <span className="w-6 text-right text-[15px] font-black tabular-nums">{s.runs[i]}</span>
            </div>
          ))}
        </div>
        <Bases on={s.bases} />
        <div className="w-12 text-center" aria-label={`${s.outs} outs`}>
          <div className="flex justify-center gap-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className={`w-2.5 h-2.5 rounded-full border ${i < s.outs ? 'bg-red-500 border-red-500' : 'border-slate-500'}`} />
            ))}
          </div>
          <div className="text-[10px] font-bold text-slate-300 mt-0.5">Outs</div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Call your hit">
        {CALLS.map((c) => (
          <button
            key={c.call}
            type="button"
            role="radio"
            aria-checked={call === c.call}
            aria-label={`${c.name}, ${c.how}`}
            onClick={() => {
              setCall(c.call)
              setLanded(null)
            }}
            className={`h-10 rounded-xl border cursor-pointer leading-tight ${call === c.call ? 'bg-[#ffd447] border-[#ffd447] text-[#1a1a1a]' : 'bg-white border-slate-200 text-slate-700'}`}
          >
            <span className="block text-[13px] font-black">{c.name}</span>
            <span className="block text-[10px] font-bold opacity-75">{c.call === '1B' ? 'Any Pocket' : c.call === 'Row' ? 'Row' : c.call === 'Col' ? 'Column' : '1 Pocket'}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto no-scrollbar">
          {PITCH_TYPES.map((c) => (
            <button key={c.code} type="button" aria-pressed={type[k] === c.code} onClick={() => setType(k === 0 ? [c.code, type[1]] : [type[0], c.code])} className={`shrink-0 h-9 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${type[k] === c.code ? 'text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`} style={type[k] === c.code ? { background: pitchColor(c.code) } : undefined}>
              {c.name}
            </button>
          ))}
        </div>
        <input inputMode="decimal" value={velo} onChange={(e) => setVelo(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} placeholder="Velo" aria-label="Velo (mph)" className="w-[72px] h-9 px-2 rounded-xl border border-slate-300 text-sm font-bold text-center shrink-0" />
      </div>

      <div role="status" className={`h-9 rounded-xl px-3 flex items-center gap-2 text-sm font-black ${flash && s.last ? `${TONE[s.last.tone]} animate-gen-pop` : 'bg-[#0b1c4d] text-white'}`}>
        {flash && s.last ? (
          <span className="flex-1 text-center truncate">{s.last.flip && !s.done && s.last.tone === 'bad' ? `${s.last.text} ${first(names[k])} is up` : s.last.text}</span>
        ) : (
          <>
            <span className="flex-1 min-w-0 truncate">{s.done ? score(s, names) : landed ? 'Save it' : target ? callName(call, target) : call === '1B' ? 'Tap your target' : call === 'Row' ? 'Tap a row' : call === 'Col' ? 'Tap a column' : 'Tap your pocket'}</span>
            {!s.done && from.delivery && (
              <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#ffd447] text-[#1a1a1a] text-xs">
                {from.delivery}
                {from.hold ? ` · Hold ${from.hold} s` : ''}
              </span>
            )}
          </>
        )}
      </div>

      <section className="bg-slate-900 rounded-3xl px-2 pt-2 pb-1.5">
        <ZoneCanvas
          target={s.done ? null : target}
          landed={landed}
          onTap={(p) => {
            if (s.done || saving) return
            clearTimeout(timer.current)
            setFlash(false)
            if (aim) setLanded(p)
            else setAim(p)
          }}
          history={pitches.filter((p) => p.side === k)}
          areas={!s.done && target ? [callArea(call, target)] : undefined}
          room={500}
        />
        <div className="text-center text-[10px] font-bold text-slate-400 mt-0.5">{target && !landed ? 'Tap where the pitch landed' : 'Catcher’s view'}</div>
      </section>

      {s.done ? (
        <button type="button" onClick={finish} disabled={saving} className="w-full h-12 rounded-2xl bg-emerald-600 text-white text-base font-extrabold cursor-pointer disabled:opacity-50">
          {saving ? 'Saving…' : 'Save & See Report'}
        </button>
      ) : (
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <button type="button" onClick={reset} className="h-12 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer">
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
          <button type="button" disabled={!landed || !target} onClick={savePitch} className="h-12 rounded-2xl bg-[#1746b8] text-white text-base font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer">
            <Save className="w-4 h-4" /> Save Pitch
          </button>
        </div>
      )}
      {pitches.length > 0 && <Box s={s} names={names} />}
    </div>
  )
}

const score = (s: NState, n: [string, string]) => (s.runs[0] === s.runs[1] ? `Tie game, ${s.runs[0]}–${s.runs[1]}` : `${first(n[s.runs[0] > s.runs[1] ? 0 : 1])} wins ${Math.max(...s.runs)}–${Math.min(...s.runs)}`)

function Bases({ on }: { on: [boolean, boolean, boolean] }) {
  const f = (b: boolean) => ({ fill: b ? '#ffd447' : 'none', stroke: b ? '#ffd447' : '#64748b', strokeWidth: 1.6 })
  return (
    <svg viewBox="0 0 40 28" className="w-12 h-9" role="img" aria-label={`Runners on: ${on.map((b, i) => (b ? ['first', 'second', 'third'][i] : '')).filter(Boolean).join(', ') || 'none'}`}>
      <rect x="-5" y="-5" width="10" height="10" transform="translate(31 19) rotate(45)" {...f(on[0])} />
      <rect x="-5" y="-5" width="10" height="10" transform="translate(20 8) rotate(45)" {...f(on[1])} />
      <rect x="-5" y="-5" width="10" height="10" transform="translate(9 19) rotate(45)" {...f(on[2])} />
    </svg>
  )
}

/** The line score */
function Box({ s, names }: { s: NState; names: [string, string] }) {
  return (
    <section className={card}>
      <table className="w-full table-fixed text-sm tabular-nums text-center">
        <thead>
          <tr className="text-[11px] font-bold text-slate-500">
            <th className="text-left font-bold">{s.done ? 'Final' : ''}</th>
            {s.line[0].map((_, i) => (
              <th key={i} className="font-bold w-[8.5%]">
                {i + 1}
              </th>
            ))}
            <th className="font-black w-[9%] text-slate-900">R</th>
            <th className="font-black w-[9%] text-slate-900">H</th>
          </tr>
        </thead>
        <tbody>
          {([0, 1] as const).map((k) => (
            <tr key={k} className="border-t border-slate-100 font-semibold text-slate-600">
              <td className="text-left py-2 font-extrabold text-slate-900 truncate">{first(names[k])}</td>
              {s.line[k].map((r, i) => (
                <td key={i}>{r ?? '–'}</td>
              ))}
              <td className="font-black text-slate-900">{s.runs[k]}</td>
              <td className="font-black text-slate-900">{s.hits[k]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
