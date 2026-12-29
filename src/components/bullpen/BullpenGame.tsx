'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Flag, Play, RotateCcw, Save, Trophy, Undo2 } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { buzz } from '@/components/points/PointBurst'
import { HIT_TARGET_IN, PITCH_TYPES, fmt1, makePitch, missDir, pitchColor, pitchName, summarize } from '@/lib/bullpen'
import { GAMES, atBats, deliveryFor, finishGame, type DeliveryMode, type GPitch, type GameResult, type SoloKey, type Opts, type Tone } from '@/lib/bullpenGames'
import { golfNext, holeAt, isAce, marksOf, nine, parText, shotOf, toPar } from '@/lib/golf'
import { isGuest } from '@/lib/guest'
import { clientKey } from '@/lib/offline'
import { createClient } from '@/lib/supabase'
import { localDate, prettyDate } from '@/lib/training'
import BullpenReport, { PitchLog } from './BullpenReport'
import { loadZonePitches } from './BullpenReportSheet'
import GuestNote from '@/components/GuestNote'
import GameReport from './GameReport'
import { GolfBar, GolfCall, Scorecard } from './GolfParts'
import GolfScene from './GolfScene'
import { ClimbBar, ClimbCall } from './KeizerClimb'
import KeizerScene from './KeizerScene'
import PitchLine from './PitchLine'
import ZoneCanvas from './ZoneCanvas'
import { MatchCall } from './MatchParts'
import { XOBoard } from './XO'
import { callSquare, squareArea, squareName } from '@/lib/ticTacToe'

type Past = { id: number; session_date: string; total_pitches: number; avg_miss: number | null; game: GameResult }
type Board = { athlete_id: string; full_name: string; value: number }

const chip = (on: boolean) => `px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${on ? 'bg-[#1746b8] text-white border-[#1746b8]' : 'bg-white text-slate-700 border-slate-200'}`
const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const EV: Record<Tone, string> = { gold: 'bg-[#ffd447] text-[#1a1a1a]', good: 'bg-emerald-600 text-white', ok: 'bg-slate-700 text-white', bad: 'bg-red-600 text-white' }
/** What he picked last time, so setup is one tap */
const KEY = 'generals.gameSetup'
type Kept = { types?: string[]; hand?: 'R' | 'L'; delivery?: DeliveryMode; holds?: boolean; keizer?: string[] }

/** Bullpen Games: the Intended Zones screen with a goal. Set up, play, get the same full report. */
export default function BullpenGame({ game, scriptId, playerId, workoutId, top, onSaved, onDone }: { game: SoloKey; scriptId: number; playerId: string; workoutId?: number; /** the 1 or 2 player switch */ top?: ReactNode; onSaved?: (sessionId: number) => void; onDone?: () => void }) {
  const g = GAMES[game]
  const [phase, setPhase] = useState<'setup' | 'live' | 'report'>('setup')
  // setup
  const [n, setN] = useState(g.pick.start)
  const [types, setTypes] = useState<string[]>(['FB'])
  const [three, setThree] = useState<string[]>(['FB', 'CH', 'CB'])
  const [hand, setHand] = useState<'R' | 'L'>('R')
  const [delivery, setDelivery] = useState<DeliveryMode>('off')
  const [holds, setHolds] = useState(false)
  const [penalty, setPenalty] = useState<string | null>(null)
  /** Bullpen Golf: he calls his own pins */
  const [own, setOwn] = useState(false)
  const [seed, setSeed] = useState(1)
  const [past, setPast] = useState<Past[]>([])
  const [board, setBoard] = useState<Board[]>([])
  // live
  const [pitches, setPitches] = useState<GPitch[]>([])
  const [picked, setPicked] = useState<{ x: number; y: number } | null>(null)
  const [landed, setLanded] = useState<{ x: number; y: number } | null>(null)
  const [chosen, setType] = useState('FB')
  const [velo, setVelo] = useState('')
  const [flash, setFlash] = useState(false)
  const [task, setTask] = useState<string | null>(null)
  /** Keizer Pen: the full-screen call */
  const [call, setCall] = useState(false)
  /** Bullpen Golf: a big shot first, then the card */
  const [full, setFull] = useState<'shot' | 'card'>('card')
  const [saving, setSaving] = useState(false)
  const timer = useRef(0)
  // report
  const [report, setReport] = useState<{ ps: GPitch[]; r: GameResult; date: string; best?: boolean; id?: number; note?: 'unsaved' | 'queued' | 'guest' } | null>(null)
  const [again, setAgain] = useState(0)

  useEffect(() => {
    const sb = createClient()
    let off = false
    let kept: Kept = {}
    try {
      kept = JSON.parse(localStorage.getItem(`${KEY}.${playerId}`) || '{}')
    } catch {}
    if (kept.types?.length) setTypes(kept.types)
    if (kept.delivery) setDelivery(kept.delivery)
    if (kept.holds) setHolds(true)
    if (kept.keizer?.length === 3) setThree(kept.keizer)
    if (kept.hand) setHand(kept.hand)
    else
      sb.from('mechanics_checks').select('throws').eq('athlete_id', playerId).order('created_at', { ascending: false }).limit(1).maybeSingle().then(({ data }) => {
        if (!off && (data as { throws: string } | null)?.throws === 'L') setHand('L')
      })
    return () => {
      off = true
      clearTimeout(timer.current)
    }
  }, [playerId])
  useEffect(() => {
    const sb = createClient()
    let off = false
    sb.from('bullpen_sessions').select('id, session_date, total_pitches, avg_miss, game').eq('player_id', playerId).eq('script_id', scriptId).not('game', 'is', null).order('created_at', { ascending: false }).limit(200).then(({ data }) => !off && setPast(((data as Past[]) || []).filter((x) => x.game)))
    sb.rpc('bullpen_game_board', { p_game: game, p_low: g.better === 'low' }).then(({ data }) => !off && setBoard((data as Board[]) || []))
    return () => {
      off = true
    }
  }, [playerId, scriptId, game, g.better, again])

  const o: Opts = useMemo(() => ({ n, hand, seed, penalty, types: three, own }), [n, hand, seed, penalty, three, own])
  const live = useMemo(() => g.live(pitches, o, chosen), [g, pitches, o, chosen])
  // Keizer Pen calls the pitch
  const type = live.type ?? chosen
  const better = (a: number, b: number) => (g.better === 'low' ? a < b : a > b)
  const mine = past.filter((p) => p.game.board).map((p) => Number(p.game.value))
  const best = mine.length ? (g.better === 'low' ? Math.min(...mine) : Math.max(...mine)) : null
  /** Bullpen Golf: what he usually shoots, his last 5 full rounds */
  const handicap = game === 'golf' && mine.length >= 3 ? parText(Math.round(mine.slice(0, 5).reduce((a, b) => a + b, 0) / Math.min(5, mine.length))) : null
  const target = live.target ?? picked
  const from = deliveryFor(delivery, holds, seed, pitches.length)

  const start = () => {
    try {
      localStorage.setItem(`${KEY}.${playerId}`, JSON.stringify({ types, hand, delivery, holds, keizer: three } satisfies Kept))
    } catch {}
    setSeed(Math.floor(Math.random() * 1e9))
    setPitches([])
    setPicked(null)
    setLanded(null)
    setVelo('')
    setFlash(false)
    setTask(null)
    setCall(false)
    setType(types[0])
    setPhase('live')
  }
  const tap = (p: { x: number; y: number }) => {
    if (live.done || saving) return
    clearTimeout(timer.current)
    setFlash(false)
    if (target) return setLanded(p)
    if (live.spots) {
      const open = live.spots.filter((s) => !s.done)
      if (!open.length) return
      const s = open.reduce((a, b) => (Math.hypot(a.x - p.x, a.y - p.y) <= Math.hypot(b.x - p.x, b.y - p.y) ? a : b))
      return setPicked({ x: s.x, y: s.y })
    }
    // a square somebody owns can't be called
    setPicked(live.ttt ? callSquare(live.ttt.marks, p) : p)
  }
  const reset = () => {
    setPicked(null)
    setLanded(null)
  }
  const savePitch = () => {
    if (!target || !landed) return
    const v = parseFloat(velo)
    const next: GPitch[] = [...pitches, { ...makePitch(pitches.length + 1, type, target, landed, v > 0 && v < 120 ? Math.round(v * 10) / 10 : null), delivery: from.delivery, hold_s: from.hold }]
    setPitches(next)
    reset()
    setVelo('')
    const now = g.live(next, o, type)
    if (now.golf) {
      const i = next.length - 1
      const big = toPar(next[i].miss_in, holeAt(i).par) === -2
      setCall(big || now.done || (n === 18 && next.length === 9))
      setFull(big ? 'shot' : 'card')
    }
    if (now.climb && live.climb) setCall(now.done || next.length % 5 === 0 || now.climb.rank !== live.climb.rank)
    if (now.ttt?.winner != null) setCall(true)
    const ev = now.event
    if (ev) {
      setFlash(true)
      if (ev.tone === 'gold' || ev.tone === 'good') buzz()
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setFlash(false), now.golf ? 3000 : 2200)
      if (ev.task) setTask(ev.task)
    }
  }
  const undo = () => {
    setPitches((p) => p.slice(0, -1))
    setFlash(false)
    setTask(null)
    setCall(false)
    reset()
  }

  const finish = async () => {
    if (!pitches.length) return setPhase('setup')
    setSaving(true)
    const r = finishGame(g, pitches, o)
    const s = summarize(pitches, 'Total')
    const velos = pitches.map((p) => p.velocity_mph).filter((v): v is number => v != null)
    const abs = atBats(game, pitches, o)
    const label = (p: GPitch) => (game === 'tictactoe' ? squareName({ x: p.target_x, y: p.target_y }) : g.title)
    const { data: sid, error } = await createClient().rpc('save_bullpen', {
      p_key: clientKey(),
      p_session: {
        player_id: playerId,
        script_id: scriptId,
        workout_id: workoutId ?? null,
        session_title: g.title,
        session_date: localDate(),
        total_pitches: pitches.length,
        strikes_count: pitches.filter((p) => p.is_strike).length,
        intended_hits_count: pitches.filter((p) => p.miss_in <= HIT_TARGET_IN).length,
        avg_velo: velos.length ? Math.round((10 * velos.reduce((a, b) => a + b, 0)) / velos.length) / 10 : null,
        max_velo: velos.length ? Math.max(...velos) : null,
        batters_faced: game === 'race2k' ? (r.card?.length ?? 0) : null,
        aheads_count: game === 'race2k' ? (r.card?.filter((c) => c.t === 'good').length ?? 0) : null,
        mode: 'game',
        pitch_limit: n,
        pitch_types: [...new Set(pitches.map((p) => p.pitch_type))],
        avg_miss: s.avgMiss == null ? null : Math.round(s.avgMiss * 10) / 10,
        bullpen_score: s.score == null ? null : Math.round(s.score * 10) / 10,
        game: r,
      },
      p_pitches: pitches.map((p, i) => ({ ...p, prompt_label: label(p), is_intended_hit: p.miss_in <= HIT_TARGET_IN, at_bat: abs[i] })),
    })
    setSaving(false)
    setReport({ ps: pitches, r, date: prettyDate(localDate(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }), best: r.board && best != null && better(r.value, best), id: (sid as number) ?? undefined, note: isGuest(playerId) ? 'guest' : error ? 'unsaved' : sid == null ? 'queued' : undefined })
    setPhase('report')
    if (!error && sid != null) onSaved?.(sid as number)
  }
  const openPast = async (p: Past) => {
    setReport({ ps: (await loadZonePitches(p.id)) as GPitch[], r: p.game, date: prettyDate(p.session_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }), id: p.id })
    setPhase('report')
  }

  const golf = live.golf
  const say = live.ttt && target ? squareName(target) : live.call
  const lastOne = pitches[pitches.length - 1]
  const ball = golf && lastOne ? { ...shotOf(lastOne), miss: lastOne.miss_in, color: '#ffd447' } : null

  const leaveGame = () => (pitches.length && !confirm('Leave this game? It won’t be saved.') ? null : setPhase('setup'))
  useBackClose(leaveGame, phase === 'live')

  // ---------- Report ----------
  if (phase === 'report' && report)
    return (
      <div className="space-y-4">
        {report.note === 'guest' && <GuestNote />}
        {report.note === 'queued' && <div className="rounded-2xl bg-blue-50 border border-blue-100 text-[#1746b8] text-xs font-bold px-3 py-2.5">Saved on this phone. It uploads when you&apos;re back online.</div>}
        {report.note === 'unsaved' && <div className="rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-2.5">Not saved. Player View is read-only, or the connection dropped.</div>}
        <GameReport r={report.r} ps={report.ps} best={report.best} />
        <BullpenReport ps={report.ps} title={g.title} date={report.date} onPrint={report.id ? () => window.open(`/bullpen-print?session=${report.id}`, '_blank') : undefined} />
        <div className="flex gap-2">
          <button type="button" onClick={() => (setAgain((k) => k + 1), setPhase('setup'))} className="flex-1 py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">
            Play Again
          </button>
          <CloseX onClick={() => (onDone ? onDone() : setPhase('setup'))} label="Close report" className="!w-12 !h-12 !rounded-2xl" />
        </div>
      </div>
    )

  // ---------- Setup ----------
  if (phase === 'setup')
    return (
      <div className="space-y-4">
        {top}
        <section className={`relative overflow-hidden rounded-3xl p-5 text-white bg-gradient-to-br ${game === 'golf' ? 'from-[#178048] to-[#0b4424]' : 'from-[#1746b8] to-[#0b1c4d]'}`}>
          {game === 'keizer' && (
            <div className="relative -mx-5 -mt-5 mb-4 h-44 sm:h-64">
              <KeizerScene slip={0} mid={0.52} />
              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#1540a8] to-transparent" />
            </div>
          )}
          {game === 'golf' && (
            <div className="relative -mx-5 -mt-5 mb-4 h-44 sm:h-64">
              <GolfScene still hole={17} mid={0.56} />
              <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#157040] to-transparent" />
            </div>
          )}
          <h2 className="text-2xl font-black leading-tight">{g.title}</h2>
          <p className="text-sm font-bold text-white/85 mt-1">{g.goal}</p>
          <ol className="mt-3 space-y-1.5">
            {g.rules.map((r, i) => (
              <li key={r} className="flex gap-2.5 text-[13px] font-semibold">
                <span className="w-5 h-5 shrink-0 rounded-full bg-white/15 text-[11px] font-black flex items-center justify-center">{i + 1}</span>
                {r.replace('{n}', String(n))}
              </li>
            ))}
          </ol>
          {best != null && (
            <div className="mt-4 pt-3 border-t border-white/20 flex items-center gap-2 text-sm font-extrabold">
              <Trophy className="w-4 h-4 text-[#ffd447]" /> Your Best: {g.show(best)}
              {handicap != null && <span className="ml-auto">Handicap: {handicap}</span>}
            </div>
          )}
        </section>

        <section className={`${card} space-y-2`}>
          <div className={h}>Pitches You’ll Throw</div>
          {game === 'keizer' ? (
            <div className="space-y-2">
              {['Fastball', '2nd Pitch', '3rd Pitch'].map((l, i) => (
                <label key={l} className="flex items-center gap-3 text-sm font-bold text-slate-600">
                  <span className="flex-1">{l}</span>
                  <select value={three[i]} onChange={(e) => setThree(three.map((t, k) => (k === i ? e.target.value : t)))} className="w-40 h-10 px-3 rounded-xl border border-slate-200 bg-white text-base font-extrabold text-slate-900">
                    {PITCH_TYPES.filter((p) => (i === 0 ? ['FB', 'SI'].includes(p.code) : p.code !== 'FB')).map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          ) : (
          <div className="grid grid-cols-4 gap-2">
            {PITCH_TYPES.map((p) => {
              const on = types.includes(p.code)
              return (
                <button key={p.code} type="button" aria-pressed={on} onClick={() => setTypes(PITCH_TYPES.map((q) => q.code as string).filter((c) => (c === p.code ? !on : types.includes(c))))} className={`py-2 rounded-xl text-[11px] font-extrabold border cursor-pointer ${on ? 'text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`} style={on ? { background: pitchColor(p.code) } : undefined}>
                  {p.name}
                </button>
              )
            })}
          </div>
          )}
        </section>

        <section className={`${card} space-y-3`}>
          {g.pick.options.length > 1 && <Pick label={g.pick.label} options={g.pick.options.map((x) => [x, String(x)])} value={n} onPick={setN} />}
          {g.penalty && <Pick label="Pressure Mode · Lose a Hitter" options={[[null, 'Off'], ...g.penalty.map((x) => [x, x] as [string, string])]} value={penalty} onPick={setPenalty} />}
          {game === 'golf' && <Pick label="Pins" options={[[false, 'Play the Course'], [true, 'Call My Own']]} value={own} onPick={setOwn} />}
          <Pick label="Throw From" options={[['off', 'Any'], ['Windup', 'Windup'], ['Stretch', 'Stretch'], ['mix', 'Mix It Up']]} value={delivery} onPick={setDelivery} />
          {(delivery === 'Stretch' || delivery === 'mix') && <Pick label="Hold Times" options={[[false, 'Off'], [true, 'Random 1–5 s']]} value={holds} onPick={setHolds} />}
          {(game === 'putaway' || game === 'keizer') && <Pick label="Throws" options={[['R', 'Right'], ['L', 'Left']]} value={hand} onPick={setHand} />}
        </section>

        <button type="button" disabled={!types.length} onClick={start} className="w-full py-3.5 rounded-2xl bg-[#1746b8] text-white text-base font-extrabold flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer">
          <Play className="w-4 h-4" /> Play
        </button>

        {board.length > 0 && (
          <section className={card}>
            <div className={h}>{game === 'golf' ? 'Clubhouse Leaders' : 'Team Best'}</div>
            <ol className="divide-y divide-slate-100">
              {board.slice(0, 5).map((b, i) => (
                <li key={b.athlete_id} className={`flex items-center gap-3 py-2 text-sm ${b.athlete_id === playerId ? 'text-[#1746b8]' : ''}`}>
                  <span className="w-5 font-black tabular-nums text-slate-500">{i + 1}</span>
                  <span className="flex-1 min-w-0 truncate font-extrabold">{b.full_name}</span>
                  <span className="font-black tabular-nums">{g.show(Number(b.value))}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {past.length > 0 && (
          <section className={card}>
            <div className={h}>Recent Games</div>
            <ul className="divide-y divide-slate-100">
              {past.slice(0, 5).map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => openPast(p)} className="w-full flex items-center gap-3 py-2.5 text-left cursor-pointer">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-extrabold">{prettyDate(p.session_date)}</div>
                      <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {p.total_pitches} pitches · {fmt1(p.avg_miss, '″')} avg miss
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
  const preview = target && landed ? makePitch(0, type, target, landed, null) : null
  const ev = live.event
  return (
    <div className="gen-play space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={leaveGame} className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer" aria-label="Back to setup">
          <ChevronLeft className="w-4 h-4 text-slate-600" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-red-600">Live</div>
          <div className="text-sm font-black text-slate-900 truncate">{g.title.split(' (')[0].split(' - ').pop()}</div>
        </div>
        <button type="button" onClick={undo} disabled={!pitches.length} aria-label="Undo last pitch" className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer disabled:opacity-40">
          <Undo2 className="w-4 h-4 text-slate-600" />
        </button>
        <button type="button" onClick={finish} disabled={saving} className="h-9 px-3 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50 bg-white border border-slate-200 text-slate-700">
          <Flag className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'End Game'}
        </button>
      </div>

      {golf ? <GolfBar g={golf} balls={flash && ball ? [ball] : null} /> : live.climb ? <ClimbBar c={live.climb} /> : <div className="grid grid-cols-5 gap-1.5 text-center">
        {live.tiles.map(([l, v]) => (
          <div key={l} className="rounded-xl bg-white border border-slate-200 py-1.5">
            <div className="text-[15px] font-black text-slate-900 tabular-nums leading-tight">{v}</div>
            <div className="text-[10px] font-bold text-slate-500 truncate px-0.5">{l}</div>
          </div>
        ))}
        <div className="rounded-xl bg-slate-900 py-1.5">
          <div className="text-[15px] font-black tabular-nums leading-tight text-[#ffd447]">{live.big[1]}</div>
          <div className="text-[10px] font-bold text-slate-300">{live.big[0]}</div>
        </div>
      </div>}

      {live.type || types.length === 1 ? (
        <PitchLine type={type} text={live.done ? 'Game Over' : live.type ? live.call.replace(/^[^·]+· /, '') : say} event={flash ? ev : null} from={live.done ? null : from} velo={velo} onVelo={setVelo} />
      ) : (
        <>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto no-scrollbar">
              {types.map((c) => (
                <button key={c} type="button" onClick={() => setType(c)} className={`shrink-0 h-9 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${type === c ? 'text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`} style={type === c ? { background: pitchColor(c) } : undefined}>
                  {pitchName(c)}
                </button>
              ))}
            </div>
            <input inputMode="decimal" value={velo} onChange={(e) => setVelo(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} placeholder="Velo" aria-label="Velo (mph)" className="w-[72px] h-9 px-2 rounded-xl border border-slate-300 text-sm font-bold text-center shrink-0" />
          </div>

          {/* one bar, always the same height: what just happened, then what's next */}
          <div role="status" className={`h-10 rounded-xl px-3 flex items-center gap-2 text-sm font-black ${flash && ev ? `${EV[ev.tone]} animate-gen-pop` : 'bg-[#0b1c4d] text-white'}`}>
            {flash && ev ? (
              <span className="flex-1 text-center truncate">{ev.text}</span>
            ) : (
              <>
                <span className="flex-1 min-w-0 truncate">{live.done ? 'Game Over' : say}</span>
                {!live.done && from.delivery && (
                  <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#ffd447] text-[#1a1a1a] text-xs">
                    {from.delivery}
                    {from.hold ? ` · Hold ${from.hold} s` : ''}
                  </span>
                )}
              </>
            )}
          </div>
        </>
      )}

      <section className="gen-play-zone bg-slate-900 rounded-3xl px-2 pt-2 pb-1.5">
        <div className="text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-300 h-4 mb-1 truncate px-2">
          {preview ? (
            <span>
              <span className="text-white">{preview.miss_in.toFixed(1)}″ miss</span> · {missDir(preview.miss_x, preview.miss_y)} · <span className={preview.is_strike ? 'text-emerald-400' : 'text-slate-400'}>{preview.is_strike ? 'Strike' : 'Ball'}</span>
            </span>
          ) : live.done ? (
            ' '
          ) : target ? (
            'Tap where the pitch landed'
          ) : live.spots ? (
            game === 'keizer' ? 'Pick a side' : 'Tap a corner'
          ) : (
            live.ttt ? 'Tap an open square' : golf ? 'Tap to place your pin' : 'Tap to place your target'
          )}
        </div>
        <ZoneCanvas target={live.done ? null : target} landed={landed} onTap={tap} history={pitches} showHistory={!live.ttt} xo={live.ttt} ring={live.ring} green={!!golf} spots={live.spots} areas={live.ttt && target ? [squareArea(target)] : live.areas} disc={live.disc} />
        <div className="text-center text-[10px] font-bold text-slate-400 mt-0.5">Pitcher&apos;s view</div>
      </section>

      {live.done ? (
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

      {pitches.length > 0 && (
        <section className={`${card} gen-play-more`}>
          <div className={`${h} mb-1`}>This Game</div>
          <PitchLog ps={pitches} />
        </section>
      )}

      {call && golf && ball && full === 'shot' && (
        <GolfCall
          key={`s${pitches.length}`}
          hole={pitches.length - 1}
          ball={ball}
          gold
          party={isAce(holeAt(pitches.length - 1), -2)}
          kick={`Hole ${pitches.length}`}
          big={isAce(holeAt(pitches.length - 1), -2) ? 'Hole in One!' : 'Eagle!'}
          onClose={() => (setFlash(false), golf.done || (n === 18 && pitches.length === 9) ? setFull('card') : setCall(false))}
        />
      )}
      {call && golf && full === 'card' && <CardCall key={`c${pitches.length}`} pitches={pitches} n={n} onClose={() => (setFlash(false), setCall(false))} />}
      {call && live.ttt?.winner != null && (
        <MatchCall win={live.ttt.winner === 0} side={live.ttt.winner} kick={live.ttt.row ? '3 in a Row' : 'Most Squares'} big={live.ttt.winner === 0 ? 'You Win' : 'Hitter Wins'} sub={`${pitches.length} pitches`} art={<XOBoard marks={live.ttt.marks} row={live.ttt.row} className="h-[34dvh] max-w-[80vw]" />} onClose={() => setCall(false)} />
      )}
      {call && live.climb && <ClimbCall key={pitches.length} c={live.climb} onClose={() => setCall(false)} />}
      {task && (
        <div role="dialog" aria-modal="true" aria-label={task} className="gen-dim-in fixed inset-0 z-[70] bg-red-600 text-white flex flex-col items-center justify-center p-8 text-center">
          <div className="text-sm font-black uppercase tracking-widest text-red-100">Pressure</div>
          <div className="text-5xl font-black leading-tight mt-2">{task}!</div>
          <div className="text-base font-bold text-red-100 mt-3">Then get right back on the mound.</div>
          <button type="button" onClick={() => setTask(null)} className="mt-10 w-full max-w-xs h-14 rounded-2xl bg-white text-red-700 text-lg font-black cursor-pointer">
            Back to Work
          </button>
        </div>
      )}
    </div>
  )
}

/** The turn after 9, and the signed card after the last hole */
function CardCall({ pitches, n, onClose }: { pitches: GPitch[]; n: number; onClose: () => void }) {
  const m = marksOf(pitches, n)
  const t = nine(m)
  const end = pitches.length >= n
  const low = end && t.s < 0
  const dir = summarize(pitches, 'All').commonMiss
  const same = pitches.filter((p) => missDir(p.miss_x, p.miss_y) === dir).length
  // the caddie only speaks up when there's a pattern
  const tip = end ? golfNext(pitches) : dir && dir !== 'On Target' && same >= 3 ? `Your miss is ${dir}: ${same} of ${pitches.length}.` : null
  return (
    <GolfCall wait hole={end ? 17 : 8} party={low} gold={low} kick={end ? (low ? 'Under Par' : 'Final Score') : 'The Turn'} big={parText(t.s) === 'E' ? 'Even' : parText(t.s)} sub={`${t.par + t.s} strokes`} go={end ? 'Sign Your Card' : 'Start the Back 9'} onClose={onClose}>
      <Scorecard rows={[{ marks: end ? m : m.slice(0, 9) }]} />
      {tip && (
        <div className="rounded-2xl bg-white text-[#0b4424] px-4 py-2.5 text-[15px] font-extrabold leading-snug">
          <span className="text-[#157040] font-black">Caddie: </span>
          {tip}
        </div>
      )}
    </GolfCall>
  )
}

export function Pick<T extends string | number | boolean | null>({ label, options, value, onPick }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div>
      <div className={`${h} mb-1.5`}>{label}</div>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, name]) => (
          <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onPick(v)} className={chip(value === v)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}
