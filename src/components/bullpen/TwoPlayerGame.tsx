'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, Flag, Play, RotateCcw, Save, Undo2 } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { buzz } from '@/components/points/PointBurst'
import { HIT_TARGET_IN, PITCH_TYPES, fmt1, makePitch, missDir, pitchColor, pitchName, summarize } from '@/lib/bullpen'
import { GAMES, atBats, deliveryFor, type DeliveryMode, type GPitch, type GameResult, type Opts, type Tone } from '@/lib/bullpenGames'
import { HCALLS, HORSE, SPOT_IN, WORDS, hArea, hMitt, hName, horseResult, playHorse, type HCall, type HPitch } from '@/lib/horse'
import { choices } from '@/lib/ninePocket'
import { clientKey } from '@/lib/offline'
import { createClient } from '@/lib/supabase'
import { localDate, prettyDate } from '@/lib/training'
import { VS, sideOf, versus, versusResult, type Side, type VKey, type VPitch } from '@/lib/versus'
import { Pick } from './BullpenGame'
import BullpenReport from './BullpenReport'
import GameReport from './GameReport'
import { MatchBar, MatchCall } from './MatchParts'
import { TEAM } from './ScoreBug'
import ZoneCanvas from './ZoneCanvas'

type XY = { x: number; y: number }
type Mate = { id: string; full_name: string }
type Pair<T> = [T, T]
type MPitch = GPitch & { side: Side; call?: HCall }
const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const TONE: Record<Tone, string> = { gold: 'bg-[#ffd447] text-[#1a1a1a]', good: 'bg-emerald-600 text-white', ok: 'bg-slate-700 text-white', bad: 'bg-red-600 text-white' }
const first = (n: string) => n.split(' ')[0]
/** First names, plus a last initial when both share one */
const shorten = ([a, b]: Pair<string>): Pair<string> => (first(a) === first(b) ? ([a, b].map((n) => `${first(n)} ${n.split(' ')[1]?.[0] ?? ''}`.trim()) as Pair<string>) : [first(a), first(b)])
const setAt = <T,>(p: Pair<T>, k: Side, v: T): Pair<T> => (k === 0 ? [v, p[1]] : [p[0], v])
const HORSE_RULES = ['Call your pitch and your spot, then hit it.', 'He throws the same pitch to the same spot, or he gets a letter.', 'Miss your own call and he calls the next one.']
const SELECT = 'w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-base font-extrabold text-slate-900'

/** Two pitchers taking turns on one phone. Each one gets his own saved report. */
export default function TwoPlayerGame({ game, scriptId, playerId, workoutId, top, onSaved, onDone }: { game: VKey | 'horse'; scriptId: number; playerId: string; workoutId?: number; /** the 1 or 2 player switch */ top?: ReactNode; onSaved?: (sessionId: number) => void; onDone?: () => void }) {
  const horse = game === 'horse'
  const title = horse ? HORSE.title : GAMES[game].title.split(' (')[0]
  const pick = horse ? HORSE.pick : VS[game].pick
  const [phase, setPhase] = useState<'setup' | 'live' | 'report'>('setup')
  // setup
  const [mates, setMates] = useState<Mate[]>([])
  const [me, setMe] = useState('You')
  const [mode, setMode] = useState<'players' | 'teams'>('players')
  const [teams, setTeams] = useState<Pair<string>>(['Team 1', 'Team 2'])
  const [vs, setVs] = useState('guest')
  const [up, setUp] = useState<'me' | 'vs'>('me')
  const [n, setN] = useState(pick?.start ?? 10)
  const [word, setWord] = useState('HORSE')
  const [delivery, setDelivery] = useState<DeliveryMode>('off')
  const [holds, setHolds] = useState(false)
  /** his own settings, by person: 0 = me, 1 = the other guy */
  const [hands, setHands] = useState<Pair<'R' | 'L'>>(['R', 'R'])
  const [threes, setThrees] = useState<Pair<string[]>>([['FB', 'CH', 'CB'], ['FB', 'CH', 'CB']])
  const [seed, setSeed] = useState(1)
  // live
  const [pitches, setPitches] = useState<MPitch[]>([])
  const [picked, setPicked] = useState<XY | null>(null)
  const [landed, setLanded] = useState<XY | null>(null)
  const [types, setTypes] = useState<Pair<string>>(['FB', 'FB'])
  const [call, setCall] = useState<HCall>('Zone')
  const [velo, setVelo] = useState('')
  const [flash, setFlash] = useState(false)
  const [show, setShow] = useState<'letter' | 'win' | null>(null)
  const [saving, setSaving] = useState(false)
  // report
  const [tab, setTab] = useState<Side>(0)
  const [note, setNote] = useState<'unsaved' | 'queued' | null>(null)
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
    sb.from('mechanics_checks').select('throws').eq('athlete_id', playerId).order('created_at', { ascending: false }).limit(1).maybeSingle().then(({ data }) => {
      if (!off && (data as { throws: string } | null)?.throws === 'L') setHands((x) => ['L', x[1]])
    })
    return () => {
      off = true
      clearTimeout(timer.current)
    }
  }, [playerId])

  const them = vs === 'guest' ? 'Guest' : mates.find((m) => m.id === vs)?.full_name || 'Guest'
  const tm = horse && mode === 'teams'
  const meUp = up === 'me'
  const names: Pair<string> = tm ? [teams[0].trim() || 'Team 1', teams[1].trim() || 'Team 2'] : meUp ? [me, them] : [them, me]
  const [na, nb] = tm ? names : shorten(names)
  const foe = vs === 'guest' ? null : vs
  const ids: Pair<string | null> = tm ? [null, null] : meUp ? [playerId, foe] : [foe, playerId]
  const opts = useMemo(() => {
    // the same seed on both sides: the same hitters, the same counts
    const o = (who: Side): Opts => ({ n, hand: hands[who], seed, types: threes[who] })
    return (meUp ? [o(0), o(1)] : [o(1), o(0)]) as Pair<Opts>
  }, [n, hands, seed, threes, meUp])

  // ---------- Where the match stands ----------
  const hs = useMemo(() => (horse ? playHorse(pitches as HPitch[], n, word, [na, nb]) : null), [horse, pitches, n, word, na, nb])
  const s = useMemo(() => (horse ? null : versus(game as VKey, pitches as VPitch[], opts, [na, nb], types)), [horse, game, pitches, opts, na, nb, types])
  const short: Pair<string> = [na, nb]
  const st = (hs ?? s)!
  const k = st.turn
  const done = st.done
  const last = st.last
  const type = hs?.match?.type ?? s?.live.type ?? types[k]
  const locked = !!hs?.match || !!s?.live.type
  const theCall = hs?.match?.call ?? call
  const target: XY | null = hs ? (hs.match ? hs.match.target : picked && hMitt(call, picked)) : (s!.spot ?? s!.live.target ?? picked)
  const from = deliveryFor(delivery, holds, seed + k * 500, sideOf(pitches as VPitch[], k).length)
  const area = hs && target ? hArea(theCall, target) : null
  const areas = hs ? (target ? (area ? [area] : undefined) : call === 'Spot' ? undefined : choices(call === 'Zone' ? '1B' : call).map((c) => hArea(call, c)!)) : s!.live.areas
  const line = done
    ? st.winner == null
      ? 'Tie match'
      : `${short[st.winner]} wins`
    : hs
      ? hs.match
        ? `Match it: ${pitchName(type)}, ${hName(theCall, target!)}`
        : target
          ? `${pitchName(type)}, ${hName(call, target)}`
          : call === 'Zone' ? 'Tap your target' : call === 'Row' ? 'Tap a row' : call === 'Col' ? 'Tap a column' : 'Put the mitt anywhere'
      : s!.live.call

  const reset = () => {
    setPicked(null)
    setLanded(null)
  }
  const start = () => {
    setSeed(Math.floor(Math.random() * 1e9))
    setPitches([])
    setVelo('')
    setFlash(false)
    setShow(null)
    setNote(null)
    reset()
    setPhase('live')
  }
  const tap = (p: XY) => {
    if (done || saving) return
    clearTimeout(timer.current)
    setFlash(false)
    if (target) return setLanded(p)
    const open = s?.live.spots?.filter((q) => !q.done)
    if (open?.length) {
      const q = open.reduce((a, b) => (Math.hypot(a.x - p.x, a.y - p.y) <= Math.hypot(b.x - p.x, b.y - p.y) ? a : b))
      return setPicked({ x: q.x, y: q.y })
    }
    setPicked(p)
  }
  const savePitch = () => {
    if (!target || !landed || done) return
    const v = parseFloat(velo)
    const next: MPitch[] = [...pitches, { ...makePitch(pitches.length + 1, type, target, landed, v > 0 && v < 120 ? Math.round(v * 10) / 10 : null), delivery: from.delivery, hold_s: from.hold, side: k, ...(horse ? { call: theCall } : {}) }]
    setPitches(next)
    reset()
    setVelo('')
    const after = horse ? playHorse(next as HPitch[], n, word, short) : versus(game as VKey, next as VPitch[], opts, short, types)
    if (after.last && (after.last.tone === 'gold' || after.last.tone === 'good')) buzz()
    setShow(after.done ? 'win' : after.last && 'letter' in after.last && after.last.letter != null ? 'letter' : null)
    setFlash(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setFlash(false), 2400)
  }
  const mine = (side: Side) => sideOf(pitches as VPitch[], side).map((p, i) => ({ ...p, pitch_number: i + 1 })) as MPitch[]
  const resultFor = (side: Side): GameResult => (horse ? horseResult(pitches as HPitch[], n, word, side, names) : versusResult(game as VKey, pitches as VPitch[], opts, names, types, side))

  const finish = async () => {
    if (!pitches.length) return setPhase('setup')
    setSaving(true)
    const games = ([0, 1] as const)
      .filter((side) => ids[side] && mine(side).length)
      .map((side) => {
        const ps = mine(side)
        const sum = summarize(ps, 'Total')
        const velos = ps.map((p) => p.velocity_mph).filter((v): v is number => v != null)
        const abs = atBats(game, ps, opts[side])
        const r = resultFor(side)
        return {
          session: {
            player_id: ids[side],
            workout_id: ids[side] === playerId ? (workoutId ?? null) : null,
            session_date: localDate(),
            total_pitches: ps.length,
            strikes_count: ps.filter((p) => p.is_strike).length,
            intended_hits_count: ps.filter((p) => p.miss_in <= HIT_TARGET_IN).length,
            avg_velo: velos.length ? Math.round((10 * velos.reduce((a, b) => a + b, 0)) / velos.length) / 10 : null,
            max_velo: velos.length ? Math.max(...velos) : null,
            batters_faced: game === 'race2k' ? (r.card?.length ?? 0) : null,
            aheads_count: game === 'race2k' ? (r.card?.filter((c) => c.t === 'good').length ?? 0) : null,
            mode: 'game',
            pitch_limit: n,
            pitch_types: [...new Set(ps.map((p) => p.pitch_type))],
            avg_miss: sum.avgMiss == null ? null : Math.round(sum.avgMiss * 10) / 10,
            bullpen_score: sum.score == null ? null : Math.round(sum.score * 10) / 10,
            game: r,
          },
          pitches: ps.map(({ side: _s, call: c, ...p }, i) => ({ ...p, prompt_label: c ? hName(c, { x: p.target_x, y: p.target_y }) : title, is_intended_hit: p.miss_in <= HIT_TARGET_IN, at_bat: abs[i] })),
        }
      })
    // a team match isn't one pitcher's work, so it doesn't go on anybody's record
    const { data, error } = games.length ? await createClient().rpc('save_match', { p_key: clientKey(), p_games: games }) : { data: null, error: null }
    setSaving(false)
    setNote(error ? 'unsaved' : games.length && data == null ? 'queued' : null)
    setTab(tm || meUp ? 0 : 1)
    setPhase('report')
    if (!error && data != null) onSaved?.(data as number)
  }

  const bar = (
    <MatchBar
      names={short}
      turn={k}
      done={done}
      score={s?.score}
      sub={hs ? ([0, 1].map((i) => `${Math.max(0, n - hs.thrown[i])} left`) as Pair<string>) : s!.sub}
      round={hs ? (hs.match ? 'Match It' : 'Call It') : s!.round}
      word={hs ? word : undefined}
      letters={hs?.letters}
    />
  )

  // ---------- Report ----------
  if (phase === 'report') {
    const ps = mine(tab)
    return (
      <div className="space-y-4">
        {note === 'queued' && <div className="rounded-2xl bg-blue-50 border border-blue-100 text-[#1746b8] text-xs font-bold px-3 py-2.5">Saved on this phone. It uploads when you&apos;re back online.</div>}
        {note === 'unsaved' && <div className="rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-2.5">Not saved. Player View is read-only, or the connection dropped.</div>}
        {bar}
        <div className="grid grid-cols-2 gap-2">
          {([0, 1] as const).map((i) => (
            <button key={i} type="button" aria-pressed={tab === i} onClick={() => setTab(i)} className="py-2.5 rounded-2xl text-sm font-extrabold border truncate px-2 cursor-pointer" style={tab === i ? { background: TEAM[i], borderColor: TEAM[i], color: '#fff' } : { background: '#fff', borderColor: '#e2e8f0', color: '#334155' }}>
              {names[i]}
            </button>
          ))}
        </div>
        {ps.length > 0 && <GameReport r={resultFor(tab)} ps={ps} />}
        {ps.length > 0 && <BullpenReport ps={ps} title={title} date={prettyDate(localDate(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} />}
        <div className="flex gap-2">
          <button type="button" onClick={start} className="flex-1 py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">
            Rematch
          </button>
          <button type="button" onClick={() => setPhase('setup')} className="flex-1 py-3 rounded-2xl bg-white border border-slate-200 text-slate-700 text-sm font-extrabold cursor-pointer">
            New Match
          </button>
          <CloseX onClick={() => (onDone ? onDone() : setPhase('setup'))} label="Close report" className="!w-12 !h-12 !rounded-2xl" />
        </div>
      </div>
    )
  }

  // ---------- Setup ----------
  if (phase === 'setup') {
    const perGuy = game === 'keizer' || game === 'putaway'
    return (
      <div className="space-y-4">
        {top}
        <section className="rounded-3xl p-5 text-white bg-gradient-to-br from-[#c81e1e] to-[#0b1c4d]">
          <h2 className="text-2xl font-black leading-tight">{title}</h2>
          <p className="text-sm font-bold text-red-100 mt-1">{horse ? 'Don’t spell the word.' : '1 on 1. 1 phone.'}</p>
          <ol className="mt-3 space-y-1.5">
            {(horse ? HORSE_RULES : VS[game as VKey].rules).map((r, i) => (
              <li key={r} className="flex gap-2.5 text-[13px] font-semibold">
                <span className="w-5 h-5 shrink-0 rounded-full bg-white/15 text-[11px] font-black flex items-center justify-center">{i + 1}</span>
                {r}
              </li>
            ))}
          </ol>
        </section>
        <section className={`${card} space-y-3`}>
          {horse && <Pick label="Who’s Playing" options={[['players', 'Player vs. Player'], ['teams', 'Team vs. Team']]} value={mode} onPick={setMode} />}
          {tm ? (
            <div>
              <div className="grid grid-cols-2 gap-2">
                {([0, 1] as const).map((i) => (
                  <input key={i} value={teams[i]} maxLength={12} onFocus={(e) => e.target.select()} onChange={(e) => setTeams(setAt(teams, i, e.target.value))} aria-label={`Team ${i + 1} name`} className="h-11 min-w-0 px-3 rounded-xl border border-slate-200 text-base font-extrabold text-slate-900" />
                ))}
              </div>
              <p className="text-[11px] font-semibold text-slate-500 mt-1.5">Team games don’t save to player reports.</p>
            </div>
          ) : (
            <>
              <label className="block">
                <span className={h}>Opponent</span>
                <select value={vs} onChange={(e) => setVs(e.target.value)} className={`mt-1.5 ${SELECT}`}>
                  <option value="guest">Guest (not saved)</option>
                  {mates.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name}
                    </option>
                  ))}
                </select>
              </label>
              <Pick label="Up First" options={[['me', first(me)], ['vs', first(them)]]} value={up} onPick={setUp} />
            </>
          )}
          {horse && <Pick label="Play To" options={WORDS.map((w) => [w, w])} value={word} onPick={setWord} />}
          {pick && <Pick label={pick.label} options={pick.options.map((x) => [x, String(x)])} value={n} onPick={setN} />}
          <Pick label="Throw From" options={[['off', 'Any'], ['Windup', 'Windup'], ['Stretch', 'Stretch'], ['mix', 'Mix It Up']]} value={delivery} onPick={setDelivery} />
          {(delivery === 'Stretch' || delivery === 'mix') && <Pick label="Hold Times" options={[[false, 'Off'], [true, 'Random 1–5 s']]} value={holds} onPick={setHolds} />}
        </section>
        {perGuy &&
          ([0, 1] as const).map((i) => (
            <section key={i} className={`${card} space-y-3`}>
              <Pick label={`${first(i ? them : me)} Throws`} options={[['R', 'Right'], ['L', 'Left']]} value={hands[i]} onPick={(v) => setHands(setAt(hands, i, v))} />
              {game === 'keizer' && (
                <div className="space-y-2">
                  {['Fastball', '2nd Pitch', '3rd Pitch'].map((l, j) => (
                    <label key={l} className="flex items-center gap-3 text-sm font-bold text-slate-600">
                      <span className="flex-1">{l}</span>
                      <select value={threes[i][j]} onChange={(e) => setThrees(setAt(threes, i, threes[i].map((t, q) => (q === j ? e.target.value : t))))} className="w-40 h-10 px-3 rounded-xl border border-slate-200 bg-white text-base font-extrabold text-slate-900">
                        {PITCH_TYPES.filter((p) => (j === 0 ? ['FB', 'SI'].includes(p.code) : p.code !== 'FB')).map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              )}
            </section>
          ))}
        <button type="button" onClick={start} className="w-full py-3.5 rounded-2xl bg-[#1746b8] text-white text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer">
          <Play className="w-4 h-4" /> Play
        </button>
      </div>
    )
  }

  // ---------- Live ----------
  const preview = target && landed ? makePitch(0, type, target, landed, null) : null
  return (
    <div className="gen-play space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => (pitches.length && !confirm('Leave this match? It won’t be saved.') ? null : setPhase('setup'))} className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer" aria-label="Back to setup">
          <ChevronLeft className="w-4 h-4 text-slate-600" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-red-600">{title}</div>
          <div key={k} className="text-base font-black text-slate-900 truncate animate-gen-pop origin-left" style={done ? undefined : { color: TEAM[k] }}>
            {done ? 'Final' : `${short[k]} is up`}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setPitches((p) => p.slice(0, -1))
            setFlash(false)
            setShow(null)
            reset()
          }}
          disabled={!pitches.length}
          aria-label="Undo last pitch"
          className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer disabled:opacity-40"
        >
          <Undo2 className="w-4 h-4 text-slate-600" />
        </button>
        <button type="button" onClick={finish} disabled={saving} className="h-9 px-3 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50 bg-white border border-slate-200 text-slate-700">
          <Flag className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'End Match'}
        </button>
      </div>

      {bar}

      {hs && (
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Call your spot">
          {HCALLS.map((c) => {
            const on = theCall === c.call
            return (
              <button
                key={c.call}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!!hs.match || done}
                onClick={() => {
                  setCall(c.call)
                  reset()
                }}
                className={`h-10 rounded-xl border cursor-pointer leading-tight ${on ? 'bg-[#ffd447] border-[#ffd447] text-[#1a1a1a]' : 'bg-white border-slate-200 text-slate-700 disabled:opacity-40'}`}
              >
                <span className="block text-[13px] font-black">{c.name}</span>
                <span className="block text-[10px] font-bold opacity-75 truncate px-0.5">{c.how}</span>
              </button>
            )
          })}
        </div>
      )}

      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto no-scrollbar">
          {PITCH_TYPES.filter((c) => !locked || c.code === type).map((c) => (
            <button key={c.code} type="button" aria-pressed={type === c.code} onClick={() => !locked && setTypes(setAt(types, k, c.code))} className={`shrink-0 h-9 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${type === c.code ? 'text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`} style={type === c.code ? { background: pitchColor(c.code) } : undefined}>
              {c.name}
            </button>
          ))}
        </div>
        <input inputMode="decimal" value={velo} onChange={(e) => setVelo(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} placeholder="Velo" aria-label="Velo (mph)" className="w-[72px] h-9 px-2 rounded-xl border border-slate-300 text-sm font-bold text-center shrink-0" />
      </div>

      <div role="status" className={`h-10 rounded-xl px-3 flex items-center gap-2 text-sm font-black ${flash && last ? `${TONE[last.tone]} animate-gen-pop` : 'bg-[#0b1c4d] text-white'}`}>
        {flash && last ? (
          <span className="flex-1 text-center truncate">{last.text}</span>
        ) : (
          <>
            <span className="flex-1 min-w-0 truncate">{line}</span>
            {!done && from.delivery && (
              <span className="shrink-0 px-2 py-0.5 rounded-lg bg-[#ffd447] text-[#1a1a1a] text-xs">
                {from.delivery}
                {from.hold ? ` · Hold ${from.hold} s` : ''}
              </span>
            )}
          </>
        )}
      </div>

      <section className="gen-play-zone bg-slate-900 rounded-3xl px-2 pt-2 pb-1.5 transition-shadow" style={done ? undefined : { boxShadow: `0 0 0 3px ${TEAM[k]}` }}>
        <div className="text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-300 h-4 mb-1 truncate px-2">
          {preview ? (
            <span>
              <span className="text-white">{fmt1(preview.miss_in, '″')} miss</span> · {missDir(preview.miss_x, preview.miss_y)} · <span className={preview.is_strike ? 'text-emerald-400' : 'text-slate-400'}>{preview.is_strike ? 'Strike' : 'Ball'}</span>
            </span>
          ) : done ? (
            ' '
          ) : target ? (
            'Tap where the pitch landed'
          ) : s?.live.spots ? (
            game === 'keizer' ? 'Pick a side' : 'Tap a corner'
          ) : (
            'Tap to place your target'
          )}
        </div>
        <ZoneCanvas target={done ? null : target} landed={landed} onTap={tap} history={sideOf(pitches as VPitch[], k)} ring={hs ? (theCall === 'Spot' ? SPOT_IN : 4) : s!.live.ring} spots={done ? undefined : s?.live.spots} areas={done ? undefined : areas} disc={done ? undefined : s?.live.disc} />
        <div className="text-center text-[10px] font-bold text-slate-400 mt-0.5">Pitcher&apos;s view</div>
      </section>

      {done ? (
        <button type="button" onClick={finish} disabled={saving} data-play-end className="gen-play-end w-full h-12 rounded-2xl bg-emerald-600 text-white text-base font-extrabold cursor-pointer disabled:opacity-50">
          {saving ? 'Saving…' : 'Save & See Report'}
        </button>
      ) : (
        <div data-play-end className="gen-play-end grid grid-cols-[1fr_2fr] gap-2">
          <button type="button" onClick={reset} className="h-12 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer">
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
          <button type="button" disabled={!landed || !target} onClick={savePitch} className="h-12 rounded-2xl text-white text-base font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer" style={{ background: TEAM[k] }}>
            <Save className="w-4 h-4" /> Save Pitch
          </button>
        </div>
      )}

      {show === 'letter' && hs?.last?.letter != null && (
        <MatchCall key={pitches.length} side={hs.last.letter} kick={`${short[hs.last.letter]} gets`} big={`${/[AEFHILMNORSX]/.test(word[hs.letters[hs.last.letter] - 1]) ? 'An' : 'A'} ${word[hs.letters[hs.last.letter] - 1]}`} word={word} letters={hs.letters[hs.last.letter]} onClose={() => setShow(null)} />
      )}
      {show === 'win' && done && (
        <MatchCall
          key="win"
          win
          side={st.winner ?? 0}
          keizer={game === 'keizer' && st.winner != null && s!.score[st.winner] === '✓'}
          kick={st.winner == null ? 'All even' : game === 'keizer' && s!.score[st.winner] === '✓' ? 'State Champ' : 'Winner'}
          big={st.winner == null ? 'Tie' : short[st.winner]}
          sub={hs ? (st.winner == null ? undefined : hs.letters[st.winner === 0 ? 1 : 0] >= word.length ? `${short[st.winner === 0 ? 1 : 0]} is a ${word}` : 'Fewer letters') : game === 'keizer' ? `${st.winner == null ? '' : `Beat ${short[st.winner === 0 ? 1 : 0]} in ${mine(st.winner).length} pitches`}` || undefined : `${s!.score[0]} – ${s!.score[1]}`}
          word={hs && st.winner != null ? word : undefined}
          letters={hs && st.winner != null ? hs.letters[st.winner === 0 ? 1 : 0] : undefined}
          onClose={() => setShow(null)}
        />
      )}
    </div>
  )
}
