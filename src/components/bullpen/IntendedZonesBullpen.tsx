'use client'

import { useBackClose } from '@/lib/backNav'
import { CloseX } from '@/components/ui'
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Flag, Play, RotateCcw, Save, Undo2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { clientKey } from '@/lib/offline'
import { localDate, prettyDate } from '@/lib/training'
import {
  HIT_TARGET_IN,
  PITCH_TYPES,
  fmt1,
  fmtPct,
  fmtScore,
  makePitch,
  missDir,
  pitchCode,
  pitchColor,
  pitchName,
  scoreColor,
  summarize,
  type ZPitch,
} from '@/lib/bullpen'
import GuestNote from '@/components/GuestNote'
import { isGuest } from '@/lib/guest'
import PitchLine from './PitchLine'
import ZoneCanvas from './ZoneCanvas'
import { ZONE_SCRIPTS } from './zoneScripts'
import BullpenReport, { PitchLog } from './BullpenReport'

export const INTENDED_ZONES_SCRIPT_ID = 1
const TITLE = 'Intended Zones Bullpen'

type Script = { id: number; title: string; pitch_count: number; description: string | null; steps: { pitch: string; target: string; zone: number; reps: number }[] }
type Prompt = { pitch: string; target: string; zone: number }
type Past = { id: number; session_title: string; session_date: string; total_pitches: number; avg_miss: number | null; bullpen_score: number | null; strikes_count: number }

const chip = (on: boolean) =>
  `px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${on ? 'bg-[#1746b8] text-white border-[#1746b8]' : 'bg-white text-slate-700 border-slate-200'}`
const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'

export default function IntendedZonesBullpen({
  playerId,
  workoutId,
  onSaved,
  onDone,
}: {
  playerId: string
  workoutId?: number
  onSaved?: (sessionId: number) => void
  onDone?: () => void
}) {
  const supabase = createClient()
  const [phase, setPhase] = useState<'setup' | 'live' | 'report'>('setup')

  // setup
  const [mode, setMode] = useState<'free' | 'scripted'>('free')
  const scripts: Script[] = ZONE_SCRIPTS
  const [scriptId, setScriptId] = useState<number | null>(null)
  const [countChoice, setCountChoice] = useState<'free' | 15 | 20 | 25 | 'custom'>('free')
  const [customCount, setCustomCount] = useState('')
  const [types, setTypes] = useState<string[]>(['FB'])
  const [past, setPast] = useState<Past[]>([])

  // live
  const [pitches, setPitches] = useState<ZPitch[]>([])
  const [target, setTarget] = useState<{ x: number; y: number } | null>(null)
  const [landed, setLanded] = useState<{ x: number; y: number } | null>(null)
  const [type, setType] = useState('FB')
  const [velo, setVelo] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // report
  const [report, setReport] = useState<{ ps: ZPitch[]; title: string; date: string; unsaved?: boolean; queued?: boolean; guest?: boolean; id?: number } | null>(null)

  useEffect(() => {
    supabase
      .from('bullpen_sessions')
      .select('id, session_title, session_date, total_pitches, avg_miss, bullpen_score, strikes_count')
      .eq('player_id', playerId)
      .not('avg_miss', 'is', null)
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data }) => setPast((data as Past[]) || []))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerId])

  const script = scripts.find((s) => s.id === scriptId) || null
  const prompts: Prompt[] = useMemo(() => {
    if (mode !== 'scripted' || !script) return []
    return script.steps.flatMap((s) => Array.from({ length: s.reps || 1 }, () => ({ pitch: pitchCode(s.pitch), target: s.target, zone: s.zone })))
  }, [mode, script])

  const limit = mode === 'scripted' ? prompts.length || null : countChoice === 'free' ? null : countChoice === 'custom' ? Number(customCount) || null : countChoice
  const sessionTypes = mode === 'scripted' ? [...new Set(prompts.map((p) => p.pitch))] : types
  const canStart = mode === 'scripted' ? !!script : types.length > 0 && (countChoice !== 'custom' || Number(customCount) > 0)

  const applyPrompt = (i: number) => {
    const p = prompts[i]
    if (!p) return
    setType(p.pitch)
  }

  const start = () => {
    setPitches([])
    setLanded(null)
    setVelo('')
    setError(null)
    if (mode === 'scripted') {
      setTarget(null)
      setType(prompts[0].pitch)
    } else {
      setTarget(null)
      setType(types[0])
    }
    setPhase('live')
  }

  const tap = (p: { x: number; y: number }) => {
    if (!target) setTarget(p)
    else setLanded(p)
  }

  /** Clear the target and the ball so the next tap places a new target. */
  const resetGrid = () => {
    setTarget(null)
    setLanded(null)
  }

  const savePitch = () => {
    if (!target || !landed) return
    const v = parseFloat(velo)
    const next = [...pitches, makePitch(pitches.length + 1, type, target, landed, v > 0 && v < 120 ? Math.round(v * 10) / 10 : null)]
    setPitches(next)
    resetGrid()
    setVelo('')
    if (mode === 'scripted') applyPrompt(next.length)
  }

  const undo = () => {
    if (!pitches.length) return
    const next = pitches.slice(0, -1)
    setPitches(next)
    resetGrid()
    if (mode === 'scripted') applyPrompt(next.length)
  }

  const finish = async () => {
    if (!pitches.length) {
      setPhase('setup')
      return
    }
    setSaving(true)
    setError(null)
    const s = summarize(pitches, 'Total')
    const velos = pitches.map((p) => p.velocity_mph).filter((v): v is number => v != null)
    const title = mode === 'scripted' && script ? `${TITLE} · ${script.title}` : TITLE
    const date = prettyDate(localDate(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    // One call saves the session and every pitch; with no connection it waits on this device and uploads later (the key stops double saves)
    const { data: sid, error: e1 } = await supabase.rpc('save_bullpen', {
      p_key: clientKey(),
      p_session: {
        player_id: playerId,
        script_id: INTENDED_ZONES_SCRIPT_ID,
        workout_id: workoutId ?? null,
        session_title: title,
        session_date: localDate(),
        total_pitches: pitches.length,
        strikes_count: pitches.filter((p) => p.is_strike).length,
        intended_hits_count: pitches.filter((p) => p.miss_in <= HIT_TARGET_IN).length,
        avg_velo: velos.length ? Math.round((10 * velos.reduce((a, b) => a + b, 0)) / velos.length) / 10 : null,
        max_velo: velos.length ? Math.max(...velos) : null,
        mode,
        pitch_limit: limit,
        pitch_types: sessionTypes,
        avg_miss: s.avgMiss == null ? null : Math.round(s.avgMiss * 10) / 10,
        bullpen_score: s.score == null ? null : Math.round(s.score * 10) / 10,
      },
      p_pitches: pitches.map((p, i) => ({
        pitch_number: p.pitch_number,
        pitch_type: p.pitch_type,
        prompt_label: prompts[i]?.target ?? `Target ${p.target_x}, ${p.target_y}`,
        intended_zone: p.intended_zone,
        actual_zone: p.actual_zone,
        is_strike: p.is_strike,
        is_intended_hit: p.miss_in <= HIT_TARGET_IN,
        velocity_mph: p.velocity_mph,
        target_x: p.target_x,
        target_y: p.target_y,
        actual_x: p.actual_x,
        actual_y: p.actual_y,
        miss_in: p.miss_in,
        miss_x: p.miss_x,
        miss_y: p.miss_y,
      })),
    })
    setSaving(false)
    if (e1) {
      // Player View is read-only (or the save failed): still show the report, marked as not saved
      setReport({ ps: pitches, title, date, unsaved: true })
      setPhase('report')
      return
    }
    if (sid == null) {
      // Offline: saved on this device, uploads when the connection is back
      setReport({ ps: pitches, title, date, ...(isGuest(playerId) ? { guest: true } : { queued: true }) })
      setPhase('report')
      return
    }
    const row = { id: sid as number }
    setReport({ ps: pitches, title, date: prettyDate(localDate(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }), id: row.id })
    setPhase('report')
    onSaved?.(row.id)
  }

  const openPast = async (p: Past) => {
    const { data } = await supabase
      .from('bullpen_pitches')
      .select('pitch_number, pitch_type, target_x, target_y, actual_x, actual_y, miss_in, miss_x, miss_y, is_strike, velocity_mph, intended_zone, actual_zone')
      .eq('session_id', p.id)
      .order('pitch_number')
    const ps = ((data as ZPitch[]) || []).filter((x) => x.miss_in != null).map((x) => ({ ...x, velocity_mph: x.velocity_mph == null ? null : Number(x.velocity_mph), miss_in: Number(x.miss_in), miss_x: Number(x.miss_x), miss_y: Number(x.miss_y), actual_x: Number(x.actual_x), actual_y: Number(x.actual_y), target_x: Number(x.target_x), target_y: Number(x.target_y) }))
    setReport({ ps, title: p.session_title, date: prettyDate(p.session_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }), id: p.id })
    setPhase('report')
  }

  const leaveGame = () => (pitches.length && !confirm('Leave this session? Pitches not saved will be lost.') ? null : setPhase('setup'))
  useBackClose(leaveGame, phase === 'live')

  // ---------- Report ----------
  if (phase === 'report' && report) {
    return (
      <div className="space-y-4">
        {report.guest && <GuestNote />}
        {report.queued && <div className="rounded-2xl bg-blue-50 border border-blue-100 text-[#1746b8] text-xs font-bold px-3 py-2.5">Saved on this device. It uploads to the player&apos;s profile automatically when you&apos;re back online.</div>}
        {report.unsaved && <div className="rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-3 py-2.5">Not saved. Player View is read-only, or the connection dropped. Sign in as the player to save sessions.</div>}
        <BullpenReport ps={report.ps} title={report.title} date={report.date} onPrint={report.id ? () => window.open(`/bullpen-print?session=${report.id}`, '_blank') : undefined} />
        <div className="flex gap-2">
          <button type="button" onClick={() => setPhase('setup')} className="flex-1 py-3 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 cursor-pointer">
            New Session
          </button>
          <CloseX onClick={() => (onDone ? onDone() : setPhase('setup'))} label="Close report" className="!w-12 !h-12 !rounded-2xl" />
        </div>
      </div>
    )
  }

  // ---------- Setup ----------
  if (phase === 'setup') {
    return (
      <div className="space-y-4">
        <div className="px-1">
          <div className="text-lg font-black text-slate-900">{TITLE}</div>
          <p className="text-xs font-semibold text-slate-500">Set an exact target, mark where it landed, and beat par: a 12″ average miss.</p>
        </div>

        <section className={`${card} space-y-2`}>
          <div className={h}>Session Type</div>
          <div className="grid grid-cols-2 gap-2">
            {(['free', 'scripted'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={chip(mode === m)}>
                {m === 'free' ? 'Free' : 'Scripted'}
              </button>
            ))}
          </div>
          {mode === 'scripted' && (
            <div className="space-y-1.5 pt-1">
              {scripts.map((s) => (
                <button key={s.id} type="button" onClick={() => setScriptId(s.id)} className={`w-full text-left rounded-2xl border p-3 cursor-pointer ${scriptId === s.id ? 'border-[#1746b8] bg-blue-50' : 'border-slate-200 bg-white'}`}>
                  <div className="text-sm font-extrabold text-slate-900">{s.title}</div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {s.pitch_count} pitches · {[...new Set(s.steps.map((x) => pitchName(x.pitch)))].join(', ')}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {mode === 'free' && (
          <>
            <section className={`${card} space-y-2`}>
              <div className={h}>Pitch Count</div>
              <div className="flex flex-wrap gap-2">
                {(['free', 15, 20, 25, 'custom'] as const).map((c) => (
                  <button key={String(c)} type="button" onClick={() => setCountChoice(c)} className={chip(countChoice === c)}>
                    {c === 'free' ? 'Free' : c === 'custom' ? 'Custom' : c}
                  </button>
                ))}
              </div>
              {countChoice === 'custom' && (
                <input
                  inputMode="numeric"
                  value={customCount}
                  onChange={(e) => setCustomCount(e.target.value.replace(/\D/g, '').slice(0, 3))}
                  placeholder="Number of pitches"
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold"
                />
              )}
            </section>

            <section className={`${card} space-y-2`}>
              <div className={h}>Pitch Types</div>
              <div className="grid grid-cols-4 gap-2">
                {PITCH_TYPES.map((p) => {
                  const on = types.includes(p.code)
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => setTypes((t) => (on ? t.filter((x) => x !== p.code) : [...t, p.code].sort((a, b) => PITCH_TYPES.findIndex((q) => q.code === a) - PITCH_TYPES.findIndex((q) => q.code === b))))}
                      className={`py-2 rounded-xl text-[11px] font-extrabold border cursor-pointer ${on ? 'text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`}
                      style={on ? { background: pitchColor(p.code) } : undefined}
                    >
                      {p.name}
                    </button>
                  )
                })}
              </div>
            </section>
          </>
        )}

        <button type="button" disabled={!canStart} onClick={start} className="w-full py-3.5 rounded-2xl bg-[#1746b8] text-white text-base font-extrabold flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer">
          <Play className="w-4 h-4" /> Start Session
        </button>

        {past.length > 0 && (
          <section className={card}>
            <div className={`${h} mb-2`}>Recent Sessions</div>
            <ul className="divide-y divide-slate-100">
              {past.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => openPast(p)} className="w-full flex items-center gap-3 py-2.5 text-left cursor-pointer">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 truncate">{prettyDate(p.session_date)}</div>
                      <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {p.total_pitches} pitches · {fmtPct(p.total_pitches ? (100 * p.strikes_count) / p.total_pitches : null)} strikes · {fmt1(p.avg_miss, '″')} avg miss
                      </div>
                    </div>
                    <span className={`text-lg font-black tabular-nums ${scoreColor(p.bullpen_score == null ? null : Number(p.bullpen_score))}`}>{fmtScore(p.bullpen_score == null ? null : Number(p.bullpen_score))}</span>
                    <ChevronRight className="w-4 h-4 text-slate-300" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    )
  }

  // ---------- Live ----------
  const s = summarize(pitches, 'Total')
  const prompt = mode === 'scripted' ? prompts[pitches.length] : null
  const remaining = limit == null ? null : Math.max(0, limit - pitches.length)
  const done = limit != null && pitches.length >= limit
  const preview = target && landed ? makePitch(0, type, target, landed, null) : null
  const hint = !target ? 'Tap to place your target' : !landed ? 'Now tap where the pitch landed' : null

  return (
    <div className="gen-play space-y-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={leaveGame} className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer" aria-label="Back to setup">
          <ChevronLeft className="w-4 h-4 text-slate-600" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-red-600">Live · {mode === 'scripted' ? 'Scripted' : 'Free'}</div>
          <div className="text-sm font-black text-slate-900 truncate">{mode === 'scripted' && script ? script.title : 'Intended Zones'}</div>
        </div>
        <button type="button" onClick={finish} disabled={saving} className={`h-9 px-3 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${done ? 'bg-[#1746b8] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
          <Flag className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'End Session'}
        </button>
      </div>

      <div className="grid grid-cols-5 gap-1.5 text-center">
        {[
          ['Thrown', String(pitches.length)],
          ['Left', remaining == null ? '–' : String(remaining)],
          ['Strike %', fmtPct(s.strikePct)],
          ['Avg Miss', fmt1(s.avgMiss, '″')],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-white border border-slate-200 py-1.5">
            <div className="text-[15px] font-black text-slate-900 tabular-nums leading-tight">{v}</div>
            <div className="text-[9px] font-bold text-slate-500">{l}</div>
          </div>
        ))}
        <div className="rounded-xl bg-slate-900 py-1.5">
          <div className={`text-[15px] font-black tabular-nums leading-tight ${s.score == null ? 'text-slate-400' : s.score < 0 ? 'text-emerald-400' : s.score > 0 ? 'text-red-400' : 'text-white'}`}>{fmtScore(s.score)}</div>
          <div className="text-[9px] font-bold text-slate-400">Score</div>
        </div>
      </div>

      {prompt ? (
        <PitchLine type={type} onType={setType} text={prompt.target.replace(/ \(Zone \d+\)$/, '')} velo={velo} onVelo={setVelo} />
      ) : (
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0 flex gap-1.5 overflow-x-auto no-scrollbar">
            {[...new Set([...sessionTypes, type])].map((c) => (
              <button key={c} type="button" onClick={() => setType(c)} className={`shrink-0 h-9 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${type === c ? 'text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`} style={type === c ? { background: pitchColor(c) } : undefined}>
                {pitchName(c)}
              </button>
            ))}
          </div>
          <input inputMode="decimal" value={velo} onChange={(e) => setVelo(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} placeholder="Velo" aria-label="Velo (mph)" className="w-[72px] h-9 px-2 rounded-xl border border-slate-300 text-sm font-bold text-center shrink-0" />
        </div>
      )}

      {error && <p className="text-xs font-bold text-red-600 text-center">{error}</p>}
      {done && <div className="rounded-xl bg-emerald-600 text-white text-xs font-extrabold text-center py-1.5">Pitch count reached · tap End Session for your report</div>}

      <section className="gen-play-zone bg-slate-900 rounded-3xl px-2 pt-2 pb-1.5">
        <div className="text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-300 h-4 mb-1 truncate px-2">
          {hint ? (
            hint
          ) : preview ? (
            <span>
              <span className="text-white">{preview.miss_in.toFixed(1)}″ miss</span> · {missDir(preview.miss_x, preview.miss_y)} ·{' '}
              <span className={preview.is_strike ? 'text-emerald-400' : 'text-slate-400'}>{preview.is_strike ? 'Strike' : 'Ball'}</span>
            </span>
          ) : null}
        </div>
        <ZoneCanvas target={target} landed={landed} onTap={tap} history={pitches} hintZone={prompt && !target ? prompt.zone : null} />
        <div className="text-center text-[9px] font-bold text-slate-500 mt-0.5">Pitcher&apos;s view · ring = 8″ target</div>
      </section>

      <div data-play-end className="gen-play-end grid grid-cols-[1fr_2fr] gap-2">
        <button type="button" onClick={resetGrid} className="h-12 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer">
          <RotateCcw className="w-4 h-4" /> Reset
        </button>
        <button type="button" disabled={!landed || !target} onClick={savePitch} className="h-12 rounded-2xl bg-[#1746b8] text-white text-base font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer">
          <Save className="w-4 h-4" /> Save Pitch
        </button>
      </div>

      {pitches.length > 0 && (
        <section className={`${card} gen-play-more`}>
          <div className="flex items-center justify-between mb-1">
            <div className={h}>This Session</div>
            <button type="button" onClick={undo} className="text-[11px] font-extrabold text-slate-500 flex items-center gap-1 cursor-pointer">
              <Undo2 className="w-3.5 h-3.5" /> Undo Last
            </button>
          </div>
          <PitchLog ps={pitches} />
        </section>
      )}
    </div>
  )
}
