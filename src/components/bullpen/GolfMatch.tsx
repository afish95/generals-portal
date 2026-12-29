'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, Flag, Play, RotateCcw, Save, Undo2 } from 'lucide-react'
import { CloseX } from '@/components/ui'
import GuestNote from '@/components/GuestNote'
import { buzz } from '@/components/points/PointBurst'
import { HIT_TARGET_IN, fmt1, makePitch, missDir, summarize } from '@/lib/bullpen'
import { GAMES, deliveryFor, workOn, type DeliveryMode, type GPitch, type GameResult, type Tone } from '@/lib/bullpenGames'
import { golfMatch, golfMatchResult, holeAt, holeNo, isAce, nine, parText, pinName, shotOf, shotText, sideOf, standing, toPar, type Format, type MPitch, type Match, type Side } from '@/lib/golf'
import type { BallAt } from '@/lib/golfFx'
import { isGuest, testFirst } from '@/lib/guest'
import { clientKey } from '@/lib/offline'
import { createClient } from '@/lib/supabase'
import { localDate, prettyDate } from '@/lib/training'
import { Pick } from './BullpenGame'
import BullpenReport from './BullpenReport'
import GameReport from './GameReport'
import { GolfCall, Score, Scorecard } from './GolfParts'
import GolfScene from './GolfScene'
import PitchLine from './PitchLine'
import { TEAM } from './ScoreBug'
import ZoneCanvas from './ZoneCanvas'

type XY = { x: number; y: number }
type Mate = { id: string; full_name: string }
type Guy = { id: string | null; name: string }
const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const first = (n: string) => (/^Guest/.test(n) ? n : n.split(' ')[0])
/** First names. Two of the same get a last initial, and guests get a number */
const shorten = (all: Guy[]): string[] => {
  const guests = all.filter((a) => !a.id).length
  let g = 0
  return all.map((a, i) => (!a.id ? (guests > 1 ? `Guest ${++g}` : 'Guest') : all.some((b, j) => j !== i && b.id && first(b.name) === first(a.name)) ? `${first(a.name)} ${a.name.split(' ')[1]?.[0] ?? ''}`.trim() : first(a.name)))
}
const RULES: Record<Format, (two: boolean) => string[]> = {
  match: (two) => [two ? 'All 4 throw. Closest ball wins the hole.' : 'Same pin. Closest ball wins the hole.', 'Win a hole, throw first on the next.', 'Win the most holes.'],
  stroke: (two) => [two ? 'All 4 throw. Each team counts its best ball.' : 'Same pin. Everybody keeps his own score.', 'On the green: par or better.', 'Lowest total wins.'],
}

/** Front, back and total for both sides: strokes against par, or holes won */
function useTable(m: Match, format: Format, n: number) {
  return ([0, 1] as const).map((s) => {
    if (format === 'match') {
      const w = (a: number, b: number) => m.holes.filter((x) => x.i >= a && x.i < b && x.won === s).length
      return n > 9 ? [String(w(0, 9)), m.holes.length > 9 ? String(w(9, 18)) : '–', String(w(0, n))] : [String(w(0, n))]
    }
    const [f, b, t] = [nine(m.marks[s].slice(0, 9)), nine(m.marks[s].slice(9)), nine(m.marks[s])]
    return n > 9 ? [f.n ? parText(f.s) : '–', b.n ? parText(b.s) : '–', t.n ? parText(t.s) : 'E'] : [t.n ? parText(t.s) : 'E']
  })
}

function MatchTable({ teams, rows, up, big = false, title }: { teams: [string, string]; rows: string[][]; up?: Side | null; big?: boolean; title?: ReactNode }) {
  const heads = rows[0].length > 1 ? ['Front', 'Back', 'Total'] : ['Total']
  return (
    <div className={big ? 'overflow-hidden rounded-xl bg-[#0b4424] text-white text-base' : 'h-full flex flex-col bg-[#0b4424] text-white text-[clamp(13px,1.9dvh,18px)]'}>
      <div className={`flex items-end text-[10px] font-extrabold leading-none ${big ? 'pt-1' : 'flex-1 pb-1 pt-1.5'}`}>
        <span className="flex-1 min-w-0">{title}</span>
        {heads.map((x) => (
          <span key={x} className={`text-center ${big ? 'w-16' : 'w-[clamp(29px,8vw,56px)]'}`}>{x}</span>
        ))}
      </div>
      {([0, 1] as const).map((s) => (
        <div key={s} className={`flex items-center font-black ${big ? 'h-11' : 'flex-1'}`}>
          <span className={`flex-1 min-w-0 self-stretch flex items-center ${big ? 'pl-3' : 'pl-1.5'}`} style={{ background: TEAM[s] }}>
            {up !== undefined && <span className={`w-1.5 h-1.5 mr-1 shrink-0 rounded-full ${up === s ? 'bg-[#ffd447]' : ''}`} />}
            <span className="truncate pr-1">{teams[s]}</span>
          </span>
          {rows[s].map((v, i) => (
            <span key={i} className={`text-center tabular-nums self-stretch flex items-center justify-center ${big ? 'w-16 text-xl' : 'w-[clamp(29px,8vw,56px)]'} ${i === rows[s].length - 1 ? 'bg-[#ffd447] text-[#1a1a1a]' : ''}`}>{v}</span>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Bullpen Golf against somebody: 1 on 1 or 2 on 2, match play or stroke play, on one phone. Everybody gets his own saved report. */
export default function GolfMatch({ playerId, workoutId, top, onSaved, onDone }: { scriptId: number; playerId: string; workoutId?: number; top?: ReactNode; onSaved?: (sessionId: number) => void; onDone?: () => void }) {
  const [phase, setPhase] = useState<'setup' | 'live' | 'report'>('setup')
  // setup
  const [mates, setMates] = useState<Mate[]>([])
  const [me, setMe] = useState('You')
  const [per, setPer] = useState<1 | 2>(1)
  const [format, setFormat] = useState<Format>('match')
  /** partner, opponent, opponent 2 */
  const [slots, setSlots] = useState<string[]>(['guest', 'guest', 'guest'])
  const [up, setUp] = useState<'me' | 'vs'>('me')
  const [n, setN] = useState(9)
  const [own, setOwn] = useState(false)
  const [delivery, setDelivery] = useState<DeliveryMode>('off')
  const [holds, setHolds] = useState(false)
  const [seed, setSeed] = useState(1)
  // live
  const [pitches, setPitches] = useState<MPitch[]>([])
  const [picked, setPicked] = useState<XY | null>(null)
  const [landed, setLanded] = useState<XY | null>(null)
  const [types, setTypes] = useState<string[]>(['FB', 'FB', 'FB', 'FB'])
  const [velo, setVelo] = useState('')
  const [flash, setFlash] = useState<{ text: string; tone: Tone } | null>(null)
  const [show, setShow] = useState<('shot' | 'turn' | 'end')[]>([])
  const [saving, setSaving] = useState(false)
  // report
  const [tab, setTab] = useState(0)
  const [note, setNote] = useState<'unsaved' | 'queued' | null>(null)
  const timer = useRef(0)

  useEffect(() => {
    let off = false
    createClient().from('profiles').select('id, full_name, is_alumni').eq('role', 'player').eq('is_active', true).order('full_name').then(({ data }) => {
      if (off) return
      const all = (data as (Mate & { is_alumni?: boolean })[]) || []
      const mine = all.find((m) => m.id === playerId)
      // alumni and the team don't share games. An alum plays a guest
      setMates(mine?.is_alumni ? [] : all.filter((m) => m.id !== playerId && !m.is_alumni))
      if (mine) setMe(mine.full_name)
    })
    return () => {
      off = true
      clearTimeout(timer.current)
    }
  }, [playerId])

  const guys = useMemo<Guy[]>(() => {
    const guy = (id: string): Guy => (id === 'guest' ? { id: null, name: 'Guest' } : { id, name: mates.find((m) => m.id === id)?.full_name || 'Guest' })
    const mine: Guy[] = [isGuest(playerId) ? { id: null, name: 'Guest' } : { id: playerId, name: me }, ...(per === 2 ? [guy(slots[0])] : [])]
    const theirs = [guy(slots[1]), ...(per === 2 ? [guy(slots[2])] : [])]
    return up === 'me' ? [...mine, ...theirs] : [...theirs, ...mine]
  }, [playerId, me, per, slots, mates, up])
  const names = useMemo(() => shorten(guys), [guys])
  const full = guys.map((g, i) => (g.id ? g.name : names[i]))
  const myAt = up === 'me' ? 0 : per
  const teamName = (s: Side) => names.slice(s * per, (s + 1) * per).join(' & ')
  const teams: [string, string] = [teamName(0), teamName(1)]

  const m = useMemo(() => golfMatch(pitches, per, format, n), [pitches, per, format, n])
  const table = useTable(m, format, n)
  const side = sideOf(m.turn, per)
  const hole = holeAt(holeNo(m.hole, n))
  const type = types[m.turn]
  const target: XY | null = m.done ? null : own ? (m.shots[0] ? { x: m.shots[0].target_x, y: m.shots[0].target_y } : picked) : hole.pin
  const mine = (who: number) => pitches.filter((p) => p.who === who)
  const from = deliveryFor(delivery, holds, seed + m.turn * 500, mine(m.turn).length)
  const lead = format === 'match' ? m.won[0] - m.won[1] : m.score[1] - m.score[0]
  const say = m.done ? (m.winner == null ? 'Final' : m.margin === 'Playoff' ? 'Won in a Playoff' : `Won ${m.margin.replace('By', 'by')}`) : m.playoff ? 'Playoff' : lead === 0 ? 'All Square' : `${teams[lead > 0 ? 0 : 1]} ${format === 'match' ? standing(m, lead > 0 ? 0 : 1) : `up ${Math.abs(lead)}`}`

  // the picture: everybody's ball on this hole. While the shot is on, stay on the hole it was hit on
  const each = per * 2
  const at = flash && pitches.length ? Math.floor((pitches.length - 1) / each) : m.hole
  const balls: BallAt[] = pitches.slice(at * each, (at + 1) * each).map((p) => ({ ...shotOf(p), miss: p.miss_in, color: TEAM[sideOf(p.who, per)] }))
  const last = pitches[pitches.length - 1]

  const reset = () => {
    setPicked(null)
    setLanded(null)
  }
  const start = () => {
    setSeed(Math.floor(Math.random() * 1e9))
    setPitches([])
    setVelo('')
    setFlash(null)
    setShow([])
    setNote(null)
    reset()
    setPhase('live')
  }
  const tap = (p: XY) => {
    if (m.done || saving) return
    clearTimeout(timer.current)
    setFlash(null)
    if (target) setLanded(p)
    else setPicked(p)
  }
  const savePitch = () => {
    if (!target || !landed || m.done) return
    const v = parseFloat(velo)
    const p: MPitch = { ...makePitch(pitches.length + 1, type, target, landed, v > 0 && v < 120 ? Math.round(v * 10) / 10 : null), delivery: from.delivery, hold_s: from.hold, who: m.turn }
    const next = [...pitches, p]
    const now = golfMatch(next, per, format, n)
    const i = holeNo(m.hole, n)
    const shot = shotText(i, p)
    const ended = now.holes.length > m.holes.length ? now.holes[now.holes.length - 1] : null
    const winner = ended && (format === 'match' || m.playoff) ? ended.won : null
    setPitches(next)
    reset()
    setVelo('')
    setFlash(winner != null ? { text: `${teams[winner]} ${per === 2 ? 'win' : 'wins'} ${m.playoff ? 'the playoff' : 'the hole'}`, tone: 'gold' } : { text: `${names[m.turn]}: ${shot.text}`, tone: shot.tone })
    if (shot.tone === 'gold' || shot.tone === 'good' || winner != null) buzz()
    setShow([...(toPar(p.miss_in, holeAt(i).par) === -2 ? (['shot'] as const) : []), ...(now.done ? (['end'] as const) : ended && n === 18 && now.holes.length === 9 ? (['turn'] as const) : [])])
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setFlash(null), 3000)
  }
  const undo = () => {
    setPitches((p) => p.slice(0, -1))
    setFlash(null)
    setShow([])
    reset()
  }
  const nextCall = () => {
    setShow((x) => x.slice(1))
    setFlash(null)
  }

  const clean = (who: number) => mine(who).map(({ who: _w, ...p }, i): GPitch => ({ ...p, pitch_number: i + 1 }))
  const resultFor = (who: number): GameResult => {
    const ps = clean(who)
    return { key: 'golf', ...golfMatchResult(pitches, m, who, per, format, n, full), next: workOn(GAMES.golf, ps, { n, hand: 'R', seed }), board: n === 18 && ps.length >= 18 }
  }
  const finish = async () => {
    if (!pitches.length) return setPhase('setup')
    setSaving(true)
    const games = guys
      .map((g, who) => ({ g, who, ps: clean(who) }))
      .filter((x) => x.g.id && x.ps.length)
      .map(({ g, who, ps }) => {
        const sum = summarize(ps, 'Total')
        const velos = ps.map((p) => p.velocity_mph).filter((v): v is number => v != null)
        return {
          session: {
            player_id: g.id,
            workout_id: g.id === playerId ? (workoutId ?? null) : null,
            session_date: localDate(),
            total_pitches: ps.length,
            strikes_count: ps.filter((p) => p.is_strike).length,
            intended_hits_count: ps.filter((p) => p.miss_in <= HIT_TARGET_IN).length,
            avg_velo: velos.length ? Math.round((10 * velos.reduce((a, b) => a + b, 0)) / velos.length) / 10 : null,
            max_velo: velos.length ? Math.max(...velos) : null,
            batters_faced: null,
            aheads_count: null,
            mode: 'game',
            pitch_limit: n,
            pitch_types: [...new Set(ps.map((p) => p.pitch_type))],
            avg_miss: sum.avgMiss == null ? null : Math.round(sum.avgMiss * 10) / 10,
            bullpen_score: sum.score == null ? null : Math.round(sum.score * 10) / 10,
            game: resultFor(who),
          },
          pitches: ps.map((p) => ({ ...p, prompt_label: GAMES.golf.title, is_intended_hit: p.miss_in <= HIT_TARGET_IN, at_bat: null })),
        }
      })
    const { data, error } = games.length ? await createClient().rpc('save_match', { p_key: clientKey(), p_games: games }) : { data: null, error: null }
    setSaving(false)
    setNote(error ? 'unsaved' : games.length && data == null ? 'queued' : null)
    setTab(myAt)
    setShow([])
    setFlash(null)
    setPhase('report')
    if (!error && data != null) onSaved?.(data as number)
  }

  const rows = ([0, 1] as const).map((s) => ({ name: teams[s], color: TEAM[s], marks: m.marks[s], won: format === 'match' ? m.marks[s].map((_, i) => m.holes[i]?.won === s) : undefined }))
  const result = m.done ? (m.winner == null ? 'Tie' : `${teams[m.winner]} ${per === 2 ? 'win' : 'wins'} ${m.margin === 'Playoff' ? 'in a playoff' : m.margin.replace('By', 'by')}`) : 'Stopped early'

  const leaveGame = () => (pitches.length && !confirm('Leave this match? It won’t be saved.') ? null : setPhase('setup'))
  useBackClose(leaveGame, phase === 'live')

  // ---------- Report ----------
  if (phase === 'report') {
    const ps = clean(tab)
    return (
      <div className="space-y-4">
        {note === 'queued' && <div className="rounded-2xl bg-blue-50 border border-blue-100 text-[#1746b8] text-xs font-bold px-3 py-2.5">Saved on this phone. It uploads when you&apos;re back online.</div>}
        {note === 'unsaved' && <div className="rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-2.5">Not saved. Player View is read-only, or the connection dropped.</div>}
        <section className={`${card} !p-3 space-y-3`}>
          <div className="text-center">
            <div className={h}>{format === 'match' ? 'Match Play' : 'Stroke Play'}{per === 2 ? ' · Best Ball' : ''}</div>
            <div className="text-xl font-black leading-tight mt-0.5">{result}</div>
          </div>
          <MatchTable teams={teams} rows={table} big />
          <Scorecard rows={rows} totals={false} />
        </section>
        <div className="grid grid-cols-2 gap-2">
          {guys.map((g, i) => {
            const c = TEAM[sideOf(i, per)]
            // each team keeps its own column
            return (
              <button key={i} type="button" aria-pressed={tab === i} onClick={() => setTab(i)} className="py-2.5 rounded-2xl text-sm font-extrabold border truncate px-2 cursor-pointer" style={{ gridColumn: sideOf(i, per) + 1, gridRow: (i % per) + 1, ...(tab === i ? { background: c, borderColor: c, color: '#fff' } : { background: '#fff', borderColor: '#e2e8f0', color: c }) }}>
                {g.id ? g.name : names[i]}
              </button>
            )
          })}
        </div>
        {!guys[tab].id && <GuestNote />}
        {ps.length > 0 && <GameReport r={resultFor(tab)} ps={ps} />}
        {ps.length > 0 && <BullpenReport ps={ps} title={GAMES.golf.title} date={prettyDate(localDate(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} />}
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
    const pickFor = (i: number, label: string) => {
      const taken = slots.filter((x, j) => j !== i && x !== 'guest' && (per === 2 || j === 1))
      const free = testFirst(mates.filter((x) => !taken.includes(x.id)))
      return (
        <label key={label} className="block">
          <span className={h}>{label}</span>
          <select value={slots[i]} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? e.target.value : x === e.target.value && x !== 'guest' ? 'guest' : x)))} className="mt-1.5 w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-base font-extrabold text-slate-900">
            <option value="guest">Guest (not saved)</option>
            {free.test && <option value={free.test.id}>Test Player (only you see it)</option>}
            {free.rest.map((x) => (
              <option key={x.id} value={x.id}>
                {x.full_name}
              </option>
            ))}
          </select>
        </label>
      )
    }
    const mySide: Side = up === 'me' ? 0 : 1
    return (
      <div className="space-y-4">
        {top}
        <section className="relative overflow-hidden rounded-3xl p-5 text-white bg-gradient-to-br from-[#178048] to-[#0b4424]">
          <div className="relative -mx-5 -mt-5 mb-4 h-36 sm:h-56">
            <GolfScene still hole={8} mid={0.56} />
            <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#157040] to-transparent" />
          </div>
          <h2 className="text-2xl font-black leading-tight">Bullpen Golf</h2>
          <ol className="mt-3 space-y-1.5">
            {RULES[format](per === 2).map((r, i) => (
              <li key={r} className="flex gap-2.5 text-[13px] font-semibold">
                <span className="w-5 h-5 shrink-0 rounded-full bg-white/15 text-[11px] font-black flex items-center justify-center">{i + 1}</span>
                {r}
              </li>
            ))}
          </ol>
        </section>
        <section className={`${card} space-y-3`}>
          <Pick label="Format" options={[['match', 'Match Play'], ['stroke', 'Stroke Play']]} value={format} onPick={setFormat} />
          <Pick label="Teams" options={[[1, '1 vs. 1'], [2, '2 vs. 2']] as [1 | 2, string][]} value={per} onPick={setPer} />
          {per === 2 && pickFor(0, `${first(isGuest(playerId) ? 'Guest' : me)}’s Partner`)}
          {pickFor(1, per === 2 ? 'Opponent 1' : 'Opponent')}
          {per === 2 && pickFor(2, 'Opponent 2')}
          <Pick label="Tee Off First" options={[['me', teams[mySide]], ['vs', teams[1 - mySide]]]} value={up} onPick={setUp} />
          <Pick label="Holes" options={[[9, '9'], [18, '18']]} value={n} onPick={setN} />
          <Pick label="Pins" options={[[false, 'Play the Course'], [true, 'Winner Calls It']]} value={own} onPick={setOwn} />
          <Pick label="Throw From" options={[['off', 'Any'], ['Windup', 'Windup'], ['Stretch', 'Stretch'], ['mix', 'Mix It Up']]} value={delivery} onPick={setDelivery} />
          {(delivery === 'Stretch' || delivery === 'mix') && <Pick label="Hold Times" options={[[false, 'Off'], [true, 'Random 1–5 s']]} value={holds} onPick={setHolds} />}
        </section>
        <button type="button" onClick={start} className="w-full py-3.5 rounded-2xl bg-[#1746b8] text-white text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer">
          <Play className="w-4 h-4" /> Play
        </button>
      </div>
    )
  }

  // ---------- Live ----------
  const preview = target && landed ? makePitch(0, type, target, landed, null) : null
  const no = holeNo(at, n)
  // a playoff is on 18, but the strip stays on the nine they played
  const on = n > 9 && no >= 9 ? 9 : 0
  const goal = m.beat != null && (format === 'match' || m.playoff) ? `Beat ${fmt1(m.beat, '″')}` : own ? (target ? 'Same Pin' : 'Call the pin') : `Pin ${pinName(hole.pin)}`
  const call = show[0]
  return (
    <div className="gen-play space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={leaveGame} className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer" aria-label="Back to setup">
          <ChevronLeft className="w-4 h-4 text-slate-600" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-extrabold text-slate-600 truncate">{say}</div>
          <div key={m.turn} className="text-base font-black text-slate-900 truncate animate-gen-pop origin-left" style={m.done ? undefined : { color: TEAM[side] }}>
            {m.done ? (m.winner == null ? 'Tie' : teams[m.winner]) : `${names[m.turn]} is up`}
          </div>
        </div>
        <button type="button" onClick={undo} disabled={!pitches.length} aria-label="Undo last pitch" className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer disabled:opacity-40">
          <Undo2 className="w-4 h-4 text-slate-600" />
        </button>
        <button type="button" onClick={finish} disabled={saving} className="h-9 px-3 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50 bg-white border border-slate-200 text-slate-700">
          <Flag className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'End Match'}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl bg-[#0f5a30] text-white">
        <div className="grid grid-cols-[42fr_58fr] h-[clamp(72px,14.6dvh,190px)]">
          <div className="relative">
            <GolfScene key={`${at}:${balls.length}`} strip hole={no} balls={balls} rest={!flash} mid={0.58} />
          </div>
          <MatchTable
            teams={teams}
            rows={table}
            up={m.done ? null : side}
            title={
              <span className="block pl-2 truncate">
                <span className="text-[clamp(14px,2dvh,20px)] font-black">{at >= n ? 'Playoff' : `Hole ${no + 1}`}</span>
                <span className="text-[11px] text-[#c9f2b8] ml-1.5">Par {holeAt(no).par}</span>
              </span>
            }
          />
        </div>
        <div className="grid grid-cols-9 bg-[#0b4424]">
          {Array.from({ length: 9 }, (_, j) => {
            const i = on + j
            const w = m.holes[i]
            return (
              <div key={i} className={`flex flex-col items-center justify-center ${format === 'match' ? 'h-6' : 'h-[42px]'} ${i === at && !m.done ? 'bg-white/20' : ''}`} style={w && format === 'match' && w.won != null ? { background: TEAM[w.won] } : undefined}>
                {!w || format === 'match' ? <span className={`text-[11px] font-bold ${w ? 'text-white' : 'text-white/55'}`}>{i + 1}</span> : ([0, 1] as const).map((s) => <span key={s} className="flex rounded-sm" style={{ background: `${TEAM[s]}cc` }}><Score m={m.marks[s][i]} dark /></span>)}
              </div>
            )
          })}
        </div>
      </div>

      <PitchLine type={type} onType={m.done ? undefined : (v) => setTypes(types.map((t, i) => (i === m.turn ? v : t)))} text={m.done ? 'Match Over' : goal} event={flash} from={m.done ? null : from} velo={velo} onVelo={setVelo} />

      <section className="gen-play-zone bg-slate-900 rounded-3xl px-2 pt-2 pb-1.5 transition-shadow" style={m.done ? undefined : { boxShadow: `0 0 0 3px ${TEAM[side]}` }}>
        <div className="text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-300 h-4 mb-1 truncate px-2">
          {preview ? (
            <span>
              <span className="text-white">{fmt1(preview.miss_in, '″')} miss</span> · {missDir(preview.miss_x, preview.miss_y)} · <span className={preview.is_strike ? 'text-emerald-400' : 'text-slate-400'}>{preview.is_strike ? 'Strike' : 'Ball'}</span>
            </span>
          ) : m.done ? (
            ' '
          ) : target ? (
            'Tap where the pitch landed'
          ) : (
            'Tap to place the pin'
          )}
        </div>
        <ZoneCanvas target={target} landed={landed} onTap={tap} history={mine(m.turn)} ring={12} green />
        <div className="text-center text-[10px] font-bold text-slate-400 mt-0.5">Pitcher&apos;s view</div>
      </section>

      {m.done ? (
        <button type="button" onClick={finish} disabled={saving} data-play-end className="gen-play-end w-full h-12 rounded-2xl bg-emerald-600 text-white text-base font-extrabold cursor-pointer disabled:opacity-50">
          {saving ? 'Saving…' : 'Save & See Report'}
        </button>
      ) : (
        <div data-play-end className="gen-play-end grid grid-cols-[1fr_2fr] gap-2">
          <button type="button" onClick={reset} className="h-12 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer">
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
          <button type="button" disabled={!landed || !target} onClick={savePitch} className="h-12 rounded-2xl text-white text-base font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer" style={{ background: TEAM[side] }}>
            <Save className="w-4 h-4" /> Save Pitch
          </button>
        </div>
      )}

      {call === 'shot' && last && (
        <GolfCall
          key={`s${pitches.length}`}
          hole={holeNo(Math.floor((pitches.length - 1) / each), n)}
          ball={{ ...shotOf(last), miss: last.miss_in, color: '#ffd447' }}
          gold
          party={isAce(holeAt(holeNo(Math.floor((pitches.length - 1) / each), n)), -2)}
          kick={names[last.who]}
          big={isAce(holeAt(holeNo(Math.floor((pitches.length - 1) / each), n)), -2) ? 'Hole in One!' : 'Eagle!'}
          onClose={nextCall}
        />
      )}
      {call === 'turn' && (
        <GolfCall key="turn" wait hole={8} kick="The Turn" big={lead === 0 ? 'All Square' : teams[lead > 0 ? 0 : 1]} sub={lead === 0 ? undefined : format === 'match' ? standing(m, lead > 0 ? 0 : 1) : `Up by ${Math.abs(lead)}`} go="Start the Back 9" onClose={nextCall}>
          <Scorecard rows={rows.map((r) => ({ ...r, marks: r.marks.slice(0, 9), won: r.won?.slice(0, 9) }))} />
        </GolfCall>
      )}
      {call === 'end' && (
        <GolfCall key="end" wait hole={17} party={m.winner != null} gold={m.winner != null} kick={m.winner == null ? 'All Even' : per === 2 ? 'Winners' : 'Winner'} big={m.winner == null ? 'Tie' : teams[m.winner]} sub={m.winner == null ? undefined : m.margin === 'Playoff' ? 'Won in a Playoff' : `Won ${m.margin.replace('By', 'by')}`} go="See the Card" onClose={nextCall}>
          <MatchTable teams={teams} rows={table} big />
        </GolfCall>
      )}
    </div>
  )
}
