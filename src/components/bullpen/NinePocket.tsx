'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Flag, Play, RotateCcw, Save, Undo2 } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { buzz } from '@/components/points/PointBurst'
import { HIT_TARGET_IN, fmt1, makePitch, summarize } from '@/lib/bullpen'
import { deliveryFor, type DeliveryMode, type GPitch, type GameResult } from '@/lib/bullpenGames'
import { CALLS, INNINGS, NINE, SWAP, armFor, callArea, choices, callName, mittFor, nineResult, playNine, type Call, type Limit, type NPitch, type NState, type Swap } from '@/lib/ninePocket'
import { isGuest, testFirst } from '@/lib/guest'
import { clientKey } from '@/lib/offline'
import { createClient } from '@/lib/supabase'
import { localDate, prettyDate } from '@/lib/training'
import { Pick } from './BullpenGame'
import BullpenReport from './BullpenReport'
import { loadZonePitches } from './BullpenReportSheet'
import GuestNote from '@/components/GuestNote'
import GameReport from './GameReport'
import Lineup, { type Arm } from './Lineup'
import PitchLine from './PitchLine'
import PlayFx from './PlayFx'
import ScoreBug, { TEAM, type Bug } from './ScoreBug'
import ZoneCanvas from './ZoneCanvas'
import type { Play as FxPlay } from '@/lib/ballparkFx'

type Mate = { id: string; full_name: string }
type Past = { id: number; session_date: string; total_pitches: number; avg_miss: number | null; game: GameResult }
const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const first = (n: string) => n.split(' ')[0]
/** 'Guest 1' stays whole */
const tag = (n: string) => (/^Guest/.test(n) ? n : first(n))
/** First names, plus a last initial when both share one */
const shorten = ([a, b]: [string, string]): [string, string] => (first(a) === first(b) ? [a, b].map((n) => `${first(n)} ${n.split(' ')[1]?.[0] ?? ''}`.trim()) as [string, string] : [first(a), first(b)])
/** First names for the scoreboard. Anybody sharing one gets a last initial, guests get a number */
const boardNames = (arms: Arm[]): Map<string, string> => {
  const guests = arms.filter((a) => !a.id)
  return new Map(arms.map((a) => {
    const twin = arms.some((b) => b.key !== a.key && b.id && first(b.name) === first(a.name))
    return [a.key, !a.id ? (guests.length > 1 ? `Guest ${guests.indexOf(a) + 1}` : 'Guest') : twin ? `${first(a.name)} ${a.name.split(' ')[1]?.[0] ?? ''}`.trim() : first(a.name)]
  }))
}
const RULES = ['Call your hit, then throw it.', 'Single: any pocket. Double: a row or column. Homer: one pocket.', 'Miss and it’s an out. 3 outs, switch.', 'Out of pitches and you’re done hitting.']

/** 9-Pocket Baseball: two pitchers, or two teams of any size, trade half-innings on one phone. Everybody gets his own saved report. */
export default function NinePocket({ scriptId, playerId, workoutId, onSaved, onDone }: { scriptId: number; playerId: string; workoutId?: number; onSaved?: (sessionId: number) => void; onDone?: () => void }) {
  const [phase, setPhase] = useState<'setup' | 'live' | 'report'>('setup')
  const [mates, setMates] = useState<Mate[]>([])
  const [me, setMe] = useState('You')
  const [mode, setMode] = useState<'players' | 'teams'>('players')
  const [teams, setTeams] = useState<[string, string]>(['Team 1', 'Team 2'])
  /** team games: who's pitching, in order, and when the next guy comes in */
  const [lineups, setLineups] = useState<[Arm[], Arm[]]>(isGuest(playerId) ? [[{ key: 'g0', id: null, name: 'Guest' }], []] : [[], []])
  const [swap, setSwap] = useState<Swap>('inning')
  const [each, setEach] = useState(SWAP.inning.start)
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
  /** what each guy is throwing */
  const [types, setTypes] = useState<Record<string, string>>({})
  const [velo, setVelo] = useState('')
  const [flash, setFlash] = useState(false)
  const [fx, setFx] = useState<{ play: FxPlay; before: Bug; after: Bug; notes?: [string, string] } | null>(null)
  const [saving, setSaving] = useState(false)
  const [show, setShow] = useState<0 | 1>(0)
  /** team report: whose */
  const [arm, setArm] = useState('')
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
      if (mine) {
        setMe(mine.full_name)
        setLineups((x) => (x[0].length || x[1].length ? x : [[{ key: mine.id, id: mine.id, name: mine.full_name }], []]))
      }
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
  const tm = mode === 'teams'
  /** a guest on either side throws, but nothing saves for him */
  const self = isGuest(playerId) ? null : playerId
  const mine0 = self ? me : vs === 'guest' ? 'Guest 1' : 'Guest'
  const them0 = !self && vs === 'guest' ? 'Guest 2' : them
  const names: [string, string] = tm ? [teams[0].trim() || 'Team 1', teams[1].trim() || 'Team 2'] : up === 'me' ? [mine0, them0] : [them0, mine0]
  const short = tm ? names : shorten(names)
  const ids: [string | null, string | null] = tm ? [null, null] : up === 'me' ? [self, vs === 'guest' ? null : vs] : [vs === 'guest' ? null : vs, self]
  const rules: Limit = useMemo(() => (!tm ? limit : swap === 'inning' ? { sides: [Infinity, Infinity], half: each } : { sides: [each * lineups[0].length, each * lineups[1].length] }), [tm, limit, swap, each, lineups])
  const s = useMemo(() => playNine(pitches, rules), [pitches, rules])
  const k = s.side
  // ---------- Team games: who's on the mound ----------
  const tags = useMemo(() => boardNames([...lineups[0], ...lineups[1]]), [lineups])
  const armOn = (x: Pick<NState, 'inning' | 'thrown'>, side: 0 | 1): Arm | undefined => (tm ? lineups[side][armFor(swap, each, lineups[side].length, x.inning, x.thrown[side])] : undefined)
  const now = armOn(s, k)
  const upName = now ? tags.get(now.key)! : short[k]
  const who = now?.key ?? String(k)
  const type = types[who] ?? 'FB'
  /** pitches he has left before the next guy: this inning, or his count */
  const leftFor = (x: NState, ps: NPitch[], side: 0 | 1) => (swap === 'inning' ? each - (side === x.side ? ps.filter((p, i) => p.side === side && x.innings[i] === x.inning).length : 0) : each - (x.thrown[side] - each * lineups[side].indexOf(armOn(x, side)!)))
  const notesFor = (x: NState, ps: NPitch[]): [string, string] | undefined => {
    if (!tm) return undefined
    return [0, 1].map((side) => {
      const a = armOn(x, side as 0 | 1)
      return a ? `${tags.get(a.key)} · ${Math.max(0, leftFor(x, ps, side as 0 | 1))} left` : ''
    }) as [string, string]
  }
  const notes = notesFor(s, pitches)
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
    const next: NPitch[] = [...pitches, { ...makePitch(pitches.length + 1, type, target, landed, v > 0 && v < 120 ? Math.round(v * 10) / 10 : null), delivery: from.delivery, hold_s: from.hold, side: k, call, ...(now ? { who: now.key } : {}) }]
    setPitches(next)
    reset()
    setVelo('')
    const n = playNine(next, rules)
    const then = armOn(n, n.side)
    const fresh = then && !n.done && then.key !== now?.key ? { name: tags.get(then.key)!, team: short[n.side], mid: !n.last!.flip } : undefined
    if (n.last!.tone !== 'bad') buzz()
    setFx({ play: toPlay(s, n, call, landed.x, seed + next.length, short, fresh), before: s, after: n.last!.after, notes })
    setFlash(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setFlash(false), 2200)
  }
  const mine = (side: 0 | 1, by?: string) => pitches.filter((p) => p.side === side && (by == null || p.who === by)).map((p, i) => ({ ...p, pitch_number: i + 1 }))
  /** Everybody who threw: one a side, or the whole lineup */
  const threw = (tm ? ([0, 1] as const).flatMap((side) => lineups[side].map((a) => ({ side, id: a.id, by: a.key as string | undefined, name: a.name }))) : ([0, 1] as const).map((side) => ({ side, id: ids[side], by: undefined as string | undefined, name: names[side] }))).filter((g) => mine(g.side, g.by).length)

  const finish = async () => {
    if (!pitches.length) return setPhase('setup')
    setSaving(true)
    const games = threw
      .filter((g) => g.id)
      .map(({ side, id, by }) => {
        const ps = mine(side, by)
        const inn = s.innings.filter((_, i) => pitches[i].side === side && (by == null || pitches[i].who === by))
        const sum = summarize(ps, 'Total')
        const velos = ps.map((p) => p.velocity_mph).filter((v): v is number => v != null)
        return {
          session: {
            player_id: id,
            script_id: scriptId,
            workout_id: id === playerId ? (workoutId ?? null) : null,
            session_title: NINE.title,
            session_date: localDate(),
            total_pitches: ps.length,
            strikes_count: ps.filter((p) => p.is_strike).length,
            intended_hits_count: ps.filter((p) => p.miss_in <= HIT_TARGET_IN).length,
            avg_velo: velos.length ? Math.round((10 * velos.reduce((a, b) => a + b, 0)) / velos.length) / 10 : null,
            max_velo: velos.length ? Math.max(...velos) : null,
            mode: 'game',
            pitch_limit: tm ? each : limit,
            pitch_types: [...new Set(ps.map((p) => p.pitch_type))],
            avg_miss: sum.avgMiss == null ? null : Math.round(sum.avgMiss * 10) / 10,
            bullpen_score: sum.score == null ? null : Math.round(sum.score * 10) / 10,
            game: nineResult(pitches, rules, side, names, by),
          },
          pitches: ps.map(({ side: _s, call: c, who: _w, ...p }, i) => ({ ...p, prompt_label: callName(c, { x: p.target_x, y: p.target_y }), is_intended_hit: p.miss_in <= HIT_TARGET_IN, at_bat: inn[i] })),
        }
      })
    // guests throw, but nothing saves for them
    const { data, error } = games.length ? await createClient().rpc('save_nine_pocket', { p_key: clientKey(), p_games: games }) : { data: null, error: null }
    setSaving(false)
    setNote(error ? 'unsaved' : games.length && data == null ? 'queued' : null)
    setShow(tm || up === 'me' ? 0 : 1)
    setArm((threw.find((g) => g.id === playerId) ?? threw[0])?.by ?? '')
    setPhase('report')
    if (!error && data != null) onSaved?.(data as number)
  }

  const leaveGame = () => (pitches.length && !confirm('Leave this game? It won’t be saved.') ? null : setPhase('setup'))
  useBackClose(leaveGame, phase === 'live')

  // ---------- Report ----------
  if (phase === 'report') {
    const him = tm ? threw.find((g) => g.by === arm) : undefined
    const side = him?.side ?? show
    const ps = old ? old.ps : (mine(side, him?.by) as GPitch[])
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
            <Box s={s} names={short} />
            {tm && (
              <div className={`${card} space-y-3`}>
                {([0, 1] as const).map((i) => (
                  <table key={i} className="w-full table-fixed text-sm tabular-nums text-center">
                    <thead>
                      <tr className="text-[11px] font-bold text-slate-500">
                        <th className="text-left font-black italic uppercase" style={{ color: TEAM[i] }}>{names[i]}</th>
                        <th className="w-[17%] font-bold">Pitches</th>
                        <th className="w-[15%] font-bold">Hits</th>
                        <th className="w-[15%] font-bold">Runs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {threw.filter((g) => g.side === i).map((g) => {
                        const r = nineResult(pitches, rules, i, names, g.by)
                        const on = g.by === arm
                        return (
                          <tr key={g.by} onClick={() => setArm(g.by!)} className={`border-t border-slate-100 font-semibold cursor-pointer ${on ? 'bg-blue-50 text-[#1746b8]' : 'text-slate-700'}`}>
                            <td className="text-left font-extrabold truncate py-0">
                              <button type="button" aria-pressed={on} className="w-full min-h-11 pl-2 text-left truncate cursor-pointer">
                                {g.id ? g.name : tags.get(g.by!)}
                              </button>
                            </td>
                            <td>{mine(i, g.by).length}</td>
                            <td>{r.lines[0][1].split(' ')[0]}</td>
                            <td className="font-black">{r.value}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                ))}
              </div>
            )}
            <div className={tm ? 'hidden' : 'grid grid-cols-2 gap-2'}>
              {([0, 1] as const).map((i) => (
                <button key={i} type="button" aria-pressed={show === i} onClick={() => setShow(i)} className={`py-2.5 rounded-2xl text-sm font-extrabold border truncate px-2 cursor-pointer ${show === i ? 'bg-[#1746b8] text-white border-[#1746b8]' : 'bg-white text-slate-700 border-slate-200'}`}>
                  {names[i]}
                </button>
              ))}
            </div>
          </>
        )}
        {!old && (tm ? him && !him.id : !ids[show]) && <GuestNote />}
        {ps.length > 0 && <GameReport r={old ? old.r : nineResult(pitches, rules, side, names, him?.by)} ps={ps} />}
        {ps.length > 0 && <BullpenReport ps={ps} title={NINE.title} date={date} player={him?.id ? him.name : undefined} onPrint={old ? () => window.open(`/bullpen-print?session=${old.id}`, '_blank') : undefined} />}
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
          <p className="text-sm font-bold text-blue-100 mt-1">{INNINGS} innings. 1 phone.</p>
          <ol className="mt-3 space-y-1.5">
            {(tm ? [...RULES.slice(0, 3), swap === 'inning' ? 'New pitcher every inning, in lineup order.' : 'Hit your count and the next guy comes in.'] : RULES).map((r, i) => (
              <li key={r} className="flex gap-2.5 text-[13px] font-semibold">
                <span className="w-5 h-5 shrink-0 rounded-full bg-white/15 text-[11px] font-black flex items-center justify-center">{i + 1}</span>
                {r}
              </li>
            ))}
          </ol>
        </section>
        <section className={`${card} space-y-3`}>
          <Pick
            label="Who’s Playing"
            options={[['players', 'Player vs. Player'], ['teams', 'Team vs. Team']]}
            value={mode}
            onPick={setMode}
          />
          {tm ? (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                {([0, 1] as const).map((i) => (
                  <Lineup
                    key={i}
                    side={i}
                    name={teams[i]}
                    onName={(v) => setTeams(i === 0 ? [v, teams[1]] : [teams[0], v])}
                    arms={lineups[i]}
                    onArms={(a) => setLineups(i === 0 ? [a, lineups[1]] : [lineups[0], a])}
                    free={[...mates, ...(self ? [{ id: self, full_name: me }] : [])].filter((m) => !lineups.some((l) => l.some((a) => a.id === m.id))).sort((a, b) => a.full_name.localeCompare(b.full_name))}
                  />
                ))}
              </div>
              <Pick
                label="New Pitcher"
                options={[['inning', 'Every Inning'], ['count', 'By Pitch Count']]}
                value={swap}
                onPick={(v) => {
                  setSwap(v)
                  setEach(SWAP[v].start)
                }}
              />
              <Pick label={SWAP[swap].label} options={SWAP[swap].options.map((x) => [x, String(x)])} value={each} onPick={setEach} />
              {swap === 'count' && lineups[0].length > 0 && lineups[1].length > 0 && lineups[0].length !== lineups[1].length && (
                <p className="text-[12px] font-bold text-amber-700">
                  {names[0]} gets {each * lineups[0].length} pitches, {names[1]} gets {each * lineups[1].length}.
                </p>
              )}
            </>
          ) : (
            <>
          <label className="block">
            <span className={h}>Opponent</span>
            <select value={vs} onChange={(e) => setVs(e.target.value)} className="mt-1.5 w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-base font-extrabold text-slate-900">
              <option value="guest">Guest (not saved)</option>
              {testFirst(mates).test && <option value={testFirst(mates).test!.id}>Test Player (only you see it)</option>}
                  {testFirst(mates).rest.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>
          </label>
          <Pick label="Up First" options={[['me', tag(mine0)], ['vs', tag(them0)]]} value={up} onPick={setUp} />
            </>
          )}
          {!tm && <Pick label={NINE.pick.label} options={NINE.pick.options.map((x) => [x, String(x)])} value={limit} onPick={setLimit} />}
          <Pick label="Throw From" options={[['off', 'Any'], ['Windup', 'Windup'], ['Stretch', 'Stretch'], ['mix', 'Mix It Up']]} value={delivery} onPick={setDelivery} />
          {(delivery === 'Stretch' || delivery === 'mix') && <Pick label="Hold Times" options={[[false, 'Off'], [true, 'Random 1–5 s']]} value={holds} onPick={setHolds} />}
        </section>
        <button type="button" onClick={start} disabled={tm && lineups.some((l) => !l.length)} className="w-full py-3.5 rounded-2xl bg-[#1746b8] text-white text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40">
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
    <div className="gen-play space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={leaveGame} className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer" aria-label="Back to setup">
          <ChevronLeft className="w-4 h-4 text-slate-600" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-red-600">{s.done ? 'Final' : `${k === 0 ? 'Top' : 'Bottom'} ${s.inning}${tm ? ` · ${short[k]}` : ''}`}</div>
          <div className="text-sm font-black text-slate-900 truncate">{s.done ? 'Game Over' : `${upName} is up`}</div>
        </div>
        <button
          type="button"
          onClick={() => {
            setPitches((p) => p.slice(0, -1))
            setFx(null)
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

      <ScoreBug s={s} names={short} limit={limit} notes={notes} done={s.done} />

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

      <PitchLine
        type={type}
        onType={s.done ? undefined : (v) => setTypes((x) => ({ ...x, [who]: v }))}
        text={s.done ? score(s, short) : landed ? 'Save it' : target ? callName(call, target) : call === '1B' ? 'Tap your target' : call === 'Row' ? 'Tap a row' : call === 'Col' ? 'Tap a column' : 'Tap your pocket'}
        event={flash && s.last ? { tone: s.last.tone, text: s.last.flip && !s.done && s.last.tone === 'bad' ? `${s.last.text} ${upName} is up` : s.last.text } : null}
        from={s.done ? null : from}
        velo={velo}
        onVelo={setVelo}
      />

      <section className="gen-play-zone bg-slate-900 rounded-3xl px-2 pt-2 pb-1.5">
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
          history={pitches.filter((p) => p.side === k && (!now || p.who === now.key))}
          areas={s.done ? undefined : target ? [callArea(call, target)] : choices(call).map((c) => callArea(call, c))}
        />
        <div className="text-center text-[10px] font-bold text-slate-400 mt-0.5">{target && !landed ? 'Tap where the pitch landed' : 'Pitcher’s view'}</div>
      </section>

      {s.done ? (
        <button type="button" onClick={finish} disabled={saving} data-play-end className="gen-play-end w-full h-12 rounded-2xl bg-emerald-600 text-white text-base font-extrabold cursor-pointer disabled:opacity-50">
          {saving ? 'Saving…' : 'Save & See Report'}
        </button>
      ) : (
        <div data-play-end className="gen-play-end grid grid-cols-[1fr_2fr] gap-2">
          <button type="button" onClick={reset} className="h-12 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer">
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
          <button type="button" disabled={!landed || !target} onClick={savePitch} className="h-12 rounded-2xl bg-[#1746b8] text-white text-base font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer">
            <Save className="w-4 h-4" /> Save Pitch
          </button>
        </div>
      )}
      {pitches.length > 0 && <div className="gen-play-more"><Box s={s} names={short} /></div>}
      {fx && <PlayFx play={fx.play} before={fx.before} after={fx.after} names={short} limit={limit} notes={fx.notes} onDone={() => setFx(null)} />}
    </div>
  )
}

const score = (s: NState, n: [string, string]) => (s.runs[0] === s.runs[1] ? `Tie game, ${s.runs[0]}–${s.runs[1]}` : `${n[s.runs[0] > s.runs[1] ? 0 : 1]} wins ${Math.max(...s.runs)}–${Math.min(...s.runs)}`)

/** What the animation needs to know about the pitch that was just saved */
function toPlay(b: NState, a: NState, call: Call, x: number, seed: number, names: [string, string], fresh?: { name: string; team: string; mid: boolean }): FxPlay {
  const last = a.last!
  const hit = last.tone !== 'bad'
  const n = call === '1B' ? 1 : call === 'HR' ? 4 : 2
  const on = b.bases.flatMap((v, i) => (v ? [i + 1] : []))
  const won = a.done && a.runs[0] !== a.runs[1]
  const w = a.runs[0] > a.runs[1] ? 0 : 1
  return {
    kind: !hit ? 'OUT' : call === '1B' ? '1B' : call === 'HR' ? 'HR' : '2B',
    moves: hit ? [...on.map((f) => [f, Math.min(4, f + n)] as [number, number]), [0, n]] : on.map((f) => [f, f] as [number, number]),
    runs: last.runs,
    outs: last.after.outs,
    dir: Math.max(-1, Math.min(1, x / 9)),
    seed,
    color: TEAM[b.side],
    walkoff: hit && won && b.side === 1 && w === 1 && b.runs[1] <= b.runs[0],
    next: fresh ? { top: fresh.mid ? `${fresh.team.toUpperCase()} NEW PITCHER` : `${a.side ? 'BOTTOM' : 'TOP'} ${a.inning} · ${fresh.team.toUpperCase()}`, big: `${fresh.name.toUpperCase()} IS UP` } : !a.done && last.flip ? { top: `${a.side ? 'BOTTOM' : 'TOP'} ${a.inning}`, big: `${names[a.side].toUpperCase()} IS UP` } : undefined,
    final: a.done ? { big: won ? `${names[w].toUpperCase()} WINS!` : 'TIE GAME', sub: `${Math.max(...a.runs)}–${Math.min(...a.runs)}` } : undefined,
  }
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
              <td className="text-left py-2 font-extrabold text-slate-900 truncate">{names[k]}</td>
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
