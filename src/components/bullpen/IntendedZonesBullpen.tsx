'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Crosshair, Flag, Play, RotateCcw, Save, Undo2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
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
  zoneCenter,
  type ZPitch,
} from '@/lib/bullpen'
import ZoneCanvas from './ZoneCanvas'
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
  const [scripts, setScripts] = useState<Script[]>([])
  const [scriptId, setScriptId] = useState<number | null>(null)
  const [countChoice, setCountChoice] = useState<'free' | 15 | 20 | 25 | 'custom'>('free')
  const [customCount, setCustomCount] = useState('')
  const [types, setTypes] = useState<string[]>(['FB'])
  const [past, setPast] = useState<Past[]>([])

  // live
  const [pitches, setPitches] = useState<ZPitch[]>([])
  const [target, setTarget] = useState<{ x: number; y: number } | null>(null)
  const [landed, setLanded] = useState<{ x: number; y: number } | null>(null)
  const [moveTarget, setMoveTarget] = useState(false)
  const [type, setType] = useState('FB')
  const [velo, setVelo] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // report
  const [report, setReport] = useState<{ ps: ZPitch[]; title: string; date: string } | null>(null)

  useEffect(() => {
    supabase
      .from('bullpen_scripts')
      .select('id, title, pitch_count, description, steps')
      .eq('is_active', true)
      .is('ab_pitches', null)
      .neq('id', INTENDED_ZONES_SCRIPT_ID)
      .order('sort_order')
      .then(({ data }) => setScripts(((data as Script[]) || []).filter((s) => Array.isArray(s.steps) && s.steps.length > 0)))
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
    setTarget(zoneCenter(p.zone))
  }

  const start = () => {
    setPitches([])
    setLanded(null)
    setMoveTarget(false)
    setVelo('')
    setError(null)
    if (mode === 'scripted') {
      setTarget(zoneCenter(prompts[0].zone))
      setType(prompts[0].pitch)
    } else {
      setTarget(null)
      setType(types[0])
    }
    setPhase('live')
  }

  const tap = (p: { x: number; y: number }) => {
    if (!target || moveTarget) {
      setTarget(p)
      setMoveTarget(false)
      setLanded(null)
    } else setLanded(p)
  }

  const savePitch = () => {
    if (!target || !landed) return
    const v = parseFloat(velo)
    const next = [...pitches, makePitch(pitches.length + 1, type, target, landed, v > 0 && v < 120 ? Math.round(v * 10) / 10 : null)]
    setPitches(next)
    setLanded(null)
    setVelo('')
    if (mode === 'scripted') applyPrompt(next.length)
  }

  const undo = () => {
    if (!pitches.length) return
    const next = pitches.slice(0, -1)
    setPitches(next)
    setLanded(null)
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
    const { data: row, error: e1 } = await supabase
      .from('bullpen_sessions')
      .insert({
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
      })
      .select('id')
      .single()
    if (e1 || !row) {
      setSaving(false)
      setError('Could not save the session. Check your connection and try again.')
      return
    }
    const { error: e2 } = await supabase.from('bullpen_pitches').insert(
      pitches.map((p, i) => ({
        session_id: row.id,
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
      }))
    )
    setSaving(false)
    if (e2) {
      setError('Session saved, but some pitches did not. Try again.')
      return
    }
    setReport({ ps: pitches, title, date: prettyDate(localDate(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) })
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
    setReport({ ps, title: p.session_title, date: prettyDate(p.session_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) })
    setPhase('report')
  }

  // ---------- Report ----------
  if (phase === 'report' && report) {
    return (
      <div className="space-y-4">
        <BullpenReport ps={report.ps} title={report.title} date={report.date} />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setPhase('setup')} className="py-3 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 cursor-pointer">
            New Session
          </button>
          <button type="button" onClick={() => (onDone ? onDone() : setPhase('setup'))} className="py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">
            Done
          </button>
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
          <p className="text-xs font-semibold text-slate-500">Set an exact target, mark where it landed, and beat par: a 20″ average miss.</p>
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
  const step = !target || moveTarget ? 'Tap to place your target' : !landed ? 'Now tap where the pitch landed' : null

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => (pitches.length && !confirm('Leave this session? Pitches not saved will be lost.') ? null : setPhase('setup'))} className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer" aria-label="Back to setup">
          <ChevronLeft className="w-4 h-4 text-slate-600" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-red-600">Live · {mode === 'scripted' ? 'Scripted' : 'Free'}</div>
          <div className="text-sm font-black text-slate-900 truncate">{mode === 'scripted' && script ? script.title : TITLE}</div>
        </div>
        <button type="button" onClick={finish} disabled={saving} className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${done ? 'bg-[#1746b8] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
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
          <div key={l} className="rounded-xl bg-white border border-slate-200 py-2">
            <div className="text-base font-black text-slate-900 tabular-nums leading-tight">{v}</div>
            <div className="text-[9px] font-bold text-slate-500">{l}</div>
          </div>
        ))}
        <div className="rounded-xl bg-slate-900 py-2">
          <div className={`text-base font-black tabular-nums leading-tight ${s.score == null ? 'text-slate-400' : s.score < 0 ? 'text-emerald-400' : s.score > 0 ? 'text-red-400' : 'text-white'}`}>{fmtScore(s.score)}</div>
          <div className="text-[9px] font-bold text-slate-400">Score</div>
        </div>
      </div>

      {done && <div className="rounded-2xl bg-emerald-600 text-white text-xs font-extrabold text-center py-2.5">Pitch count reached. End the session to see your report.</div>}

      {prompt && (
        <div className="rounded-2xl bg-slate-900 text-white px-4 py-2.5 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-300">
              Pitch {pitches.length + 1} of {prompts.length}
            </div>
            <div className="text-sm font-extrabold truncate">{prompt.target}</div>
          </div>
          <span className="px-2.5 py-1 rounded-lg text-xs font-black" style={{ background: pitchColor(prompt.pitch) }}>
            {pitchName(prompt.pitch)}
          </span>
        </div>
      )}

      <section className="bg-slate-900 rounded-3xl p-3 space-y-2">
        <div className="text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-300 h-4">
          {step ? (
            step
          ) : preview ? (
            <span>
              <span className="text-white">{preview.miss_in.toFixed(1)}″ miss</span> · {missDir(preview.miss_x, preview.miss_y)} ·{' '}
              <span className={preview.is_strike ? 'text-emerald-400' : 'text-slate-400'}>{preview.is_strike ? 'Strike' : 'Ball'}</span>
            </span>
          ) : null}
        </div>
        <ZoneCanvas target={target} landed={landed} onTap={tap} history={pitches} />
        <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 px-1">
          <span>Catcher&apos;s view · ring = 12″ target</span>
          {target && (
            <button type="button" onClick={() => setMoveTarget((m) => !m)} className={`px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer ${moveTarget ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-200'}`}>
              <Crosshair className="w-3 h-3" /> {moveTarget ? 'Tap New Target' : 'Move Target'}
            </button>
          )}
        </div>
      </section>

      <section className={`${card} space-y-3`}>
        <div>
          <div className={`${h} mb-1.5`}>Pitch Type</div>
          <div className="flex flex-wrap gap-1.5">
            {[...new Set([...sessionTypes, type])].map((c) => (
              <button key={c} type="button" onClick={() => setType(c)} className={`px-3 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${type === c ? 'text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`} style={type === c ? { background: pitchColor(c) } : undefined}>
                {pitchName(c)}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-end gap-2">
          <label className="flex-1">
            <span className={`${h} block mb-1.5`}>Velo (mph)</span>
            <input inputMode="decimal" value={velo} onChange={(e) => setVelo(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} placeholder="Optional" className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold" />
          </label>
          <button type="button" onClick={() => (landed ? setLanded(null) : setTarget(null))} className="h-11 px-3 rounded-xl bg-white border border-slate-200 text-xs font-extrabold text-slate-700 flex items-center gap-1 cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button type="button" disabled={!landed || !target} onClick={savePitch} className="h-11 px-4 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer">
            <Save className="w-4 h-4" /> Save Pitch
          </button>
        </div>
        {error && <p className="text-xs font-bold text-red-600">{error}</p>}
      </section>

      {pitches.length > 0 && (
        <section className={card}>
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
