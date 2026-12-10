'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarPlus, Copy, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { inputSm as inputClass, SectionLabel } from '@/components/ui'
import { SheetFrame } from '@/components/office/roster/shared'
import type { Group } from '@/lib/training'
import { DOW_SHORT, INTENT_LABEL, INTENT_STYLE, INTENTS, KIND_INFO, PROGRAM_KINDS, type Intent, type ProgramKind, type Program, type ProgramAddon, type ProgramDay } from '@/lib/programs'
import ProgramAssign from './ProgramAssign'
import { duplicateProgram } from '@/lib/duplicate'
import { TemplateSheet, type TemplateItem, type WorkoutTemplate } from './WorkoutTemplates'

type Opt = { id: number; name: string }
const blankDay = (week: number, dow: number, intent: Intent): ProgramDay => ({
  week,
  dow,
  intent,
  pre_progression_id: null,
  throw_progression_id: null,
  post_progression_id: null,
  throw_note: null,
  script_id: null,
  template_id: null,
})

/** One program (throwing, hitting or catching): a week-by-week layout of Low / Med / High days, each with before, main and after progressions. */
export default function ProgramSheet({ program, progressions, onClose, onChanged, onDuplicated }: { program: Program | null; progressions: Opt[]; onClose: () => void; onChanged: () => void; /** opens the new copy (Duplicate) */ onDuplicated?: (p: Program) => void }) {
  const isNew = !program
  const [name, setName] = useState(program?.name || '')
  const [kind, setKind] = useState<ProgramKind>(program?.kind || 'throwing')
  const K = KIND_INFO[kind]
  const [desc, setDesc] = useState(program?.description || '')
  const [weeks, setWeeks] = useState(program?.weeks || 1)
  const [phase, setPhase] = useState(program?.phase || '')
  const [goals, setGoals] = useState((program?.weekly_goals || []).join('\n'))
  const [focusIntents, setFocusIntents] = useState<Intent[]>(program?.focus_intents || ['low', 'med'])
  const [days, setDays] = useState<ProgramDay[] | null>(isNew ? [] : null)
  const [addons, setAddons] = useState<ProgramAddon[]>([])
  const [scripts, setScripts] = useState<{ id: number; title: string }[]>([])
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([])
  const [tItems, setTItems] = useState<TemplateItem[]>([])
  const [editTemplate, setEditTemplate] = useState<{ t: WorkoutTemplate | null; dow: number } | null>(null)
  const [tVersion, setTVersion] = useState(0)
  const [focusGroups, setFocusGroups] = useState<(Group & { n: number })[]>([])
  const [week, setWeek] = useState(1)
  const [openDow, setOpenDow] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [savedId, setSavedId] = useState<number | null>(program?.id ?? null)
  const [assigning, setAssigning] = useState(false)
  const [loaded, setLoaded] = useState(isNew)
  const [base, setBase] = useState<string | null>(null) // snapshot of the last saved state: opening Assign never saves an unchanged program

  useEffect(() => {
    const sb = createClient()
    Promise.all([
      sb.from('bullpen_scripts').select('id, title').eq('is_active', true).order('sort_order'),
      sb.from('team_groups').select('*, group_members(count)').eq('category', 'Focus').order('name'),
      program ? sb.from('program_days').select('*').eq('program_id', program.id) : Promise.resolve({ data: [] }),
      program ? sb.from('program_addons').select('*').eq('program_id', program.id) : Promise.resolve({ data: [] }),
    ]).then(([s, g, d, a]) => {
      setScripts((s.data as { id: number; title: string }[]) || [])
      setFocusGroups((((g.data as (Group & { group_members: { count: number }[] })[]) || []).map((x) => ({ ...x, n: x.group_members?.[0]?.count ?? 0 }))))
      if (program) setDays((d.data as ProgramDay[]) || [])
      setAddons((a.data as ProgramAddon[]) || [])
      setLoaded(true)
    })
  }, [program])

  useEffect(() => {
    const sb = createClient()
    Promise.all([sb.from('workout_templates').select('*').eq('is_active', true).order('name'), sb.from('workout_template_items').select('*').order('position')]).then(([t, i]) => {
      setTemplates((t.data as WorkoutTemplate[]) || [])
      setTItems((i.data as TemplateItem[]) || [])
    })
  }, [tVersion])

  const progName = useMemo(() => new Map(progressions.map((p) => [p.id, p.name])), [progressions])
  const FW = useMemo(() => {
    const find = (re: RegExp) => progressions.find((p) => re.test(p.name))?.id ?? null
    return { activation: find(/pre.?throw activation/i), low: find(/recovery\s*\/\s*mobility/i), med: find(/scap emphasis/i), high: find(/full armor/i) }
  }, [progressions])
  const fwPost = useMemo(() => new Set([FW.low, FW.med, FW.high].filter((x): x is number => x != null)), [FW])
  const dayOf = (dow: number) => days?.find((d) => d.week === week && d.dow === dow) || null
  const setIntent = (dow: number, intent: Intent | null) =>
    setDays((ds) => {
      const rest = (ds || []).filter((d) => !(d.week === week && d.dow === dow))
      if (!intent) return rest
      const cur = (ds || []).find((d) => d.week === week && d.dow === dow)
      const next = cur ? { ...cur, intent } : blankDay(week, dow, intent)
      // Arm Health + Gas framework (Coach, Nov 27): Activation before every throw; post-throw by intent.
      // Prefer a saved Workout of this kind and intent (W1 on odd weeks, W2 on even weeks when both exist).
      const cands = templates.filter((t) => t.kind === kind && t.intent === intent)
      const wv = `W${((week - 1) % 2) + 1}`
      const pick = cands.find((t) => t.name.includes(wv)) || cands[0]
      if (pick && (next.template_id == null || templates.find((t) => t.id === next.template_id)?.intent !== intent)) next.template_id = pick.id
      if (kind === 'throwing') {
        if (next.pre_progression_id == null) next.pre_progression_id = FW.activation
        if (next.post_progression_id == null || fwPost.has(next.post_progression_id)) next.post_progression_id = FW[intent]
      }
      return [...rest, next]
    })
  const patchDay = (dow: number, p: Partial<ProgramDay>) => setDays((ds) => (ds || []).map((d) => (d.week === week && d.dow === dow ? { ...d, ...p } : d)))
  const copyWeekToAll = () => {
    if (!days) return
    const src = days.filter((d) => d.week === week)
    const out: ProgramDay[] = []
    for (let w = 1; w <= weeks; w++) out.push(...src.map((d) => ({ ...d, id: undefined, week: w })))
    setDays(out)
    setMsg(`Week ${week} copied to all ${weeks} weeks.`)
  }
  const setAddon = (groupId: number, p: Partial<ProgramAddon>) =>
    setAddons((as) => {
      const cur = as.find((a) => a.group_id === groupId) || { group_id: groupId, progression_id: null, script_id: null }
      const next = { ...cur, ...p }
      const rest = as.filter((a) => a.group_id !== groupId)
      return next.progression_id || next.script_id ? [...rest, next] : rest
    })

  const sig = useMemo(
    () =>
      JSON.stringify({
        name: name.trim(), kind, desc: desc.trim(), weeks, phase: phase.trim(), goals: goals.trim(), focusIntents: [...focusIntents].sort(),
        days: (days || []).filter((d) => d.week <= weeks).map(({ id: _i, program_id: _p, ...d }) => d).sort((a, b) => a.week - b.week || a.dow - b.dow),
        addons: addons.map(({ id: _i, program_id: _p, ...a }) => a).sort((a, b) => a.group_id - b.group_id),
      }),
    [name, kind, desc, weeks, phase, goals, focusIntents, days, addons]
  )
  useEffect(() => {
    if (base === null && loaded && savedId && days !== null) setBase(sig)
  }, [base, loaded, savedId, days, sig])
  const dirty = !savedId || base === null || sig !== base

  // Goal check: read the program's own weekly goals and warn when a week's grid breaks them
  const rules = useMemo(() => goalRules(goals), [goals])
  const weekIssues = (w: number) => checkWeek(rules, (days || []).filter((d) => d.week === w), K.days)

  const save = async () => {
    if (!name.trim()) return setError('Name the program.')
    setBusy(true)
    setError(null)
    const sb = createClient()
    const row = { name: name.trim(), kind, description: desc.trim() || null, weeks, focus_intents: focusIntents, phase: phase.trim() || null, weekly_goals: goals.split('\n').map((g) => g.trim()).filter(Boolean), updated_at: new Date().toISOString() }
    let id = savedId
    if (!id) {
      const { data, error: e } = await sb.from('programs').insert(row).select('id').single()
      if (e || !data) {
        setBusy(false)
        return setError(e?.message || 'Could not save')
      }
      id = data.id as number
      setSavedId(id)
    } else {
      const { error: e } = await sb.from('programs').update(row).eq('id', id)
      if (e) {
        setBusy(false)
        return setError(e.message)
      }
    }
    const keep = (days || []).filter((d) => d.week <= weeks)
    await sb.from('program_days').delete().eq('program_id', id)
    if (keep.length) {
      const { error: e } = await sb.from('program_days').insert(keep.map(({ id: _i, ...d }) => ({ ...d, program_id: id, throw_note: d.throw_note?.trim() || null })))
      if (e) {
        setBusy(false)
        return setError(e.message)
      }
    }
    await sb.from('program_addons').delete().eq('program_id', id)
    if (addons.length) await sb.from('program_addons').insert(addons.map(({ id: _i, ...a }) => ({ ...a, program_id: id })))
    // Push the change to everyone's upcoming days (logged days are kept)
    const { data: active } = await sb.from('program_assignments').select('id').eq('program_id', id).eq('status', 'active')
    for (const a of (active as { id: number }[]) || []) await sb.rpc('refresh_program_assignment', { p_assignment: a.id })
    setBusy(false)
    setBase(sig)
    setMsg((active || []).length ? 'Saved and updated on players’ upcoming days.' : 'Saved.')
    onChanged()
  }

  const remove = async () => {
    if (!savedId || !window.confirm(`Delete "${name}"? Days already on players' calendars stay.`)) return
    await createClient().from('programs').delete().eq('id', savedId)
    onChanged()
    onClose()
  }

  const throwDays = (w: number) => (days || []).filter((d) => d.week === w).length
  const sel = (value: number | null, onChange: (v: number | null) => void, placeholder: string) => (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={inputClass}>
      <option value="">{placeholder}</option>
      {progressions.map((p) => (
        <option key={p.id} value={p.id}>{p.name}</option>
      ))}
    </select>
  )

  return (
    <SheetFrame title={name || 'New Program'} subtitle={`${K.label} · ${weeks} week${weeks === 1 ? '' : 's'} · ${throwDays(1)} ${K.days} in week 1`} onClose={onClose}>
      <section className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100">
          {PROGRAM_KINDS.map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`py-1.5 rounded-md text-xs font-extrabold cursor-pointer ${kind === k ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
              {KIND_INFO[k].label}
            </button>
          ))}
        </div>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Program name (e.g. Winter ${K.label} – Phase 1)`} className={inputClass} />
        <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Short note (optional)" className={inputClass} />
        <input value={phase} onChange={(e) => setPhase(e.target.value)} placeholder="Phase (e.g. Velocity, Build-Up, In-Season)" className={inputClass} />
        <textarea value={goals} onChange={(e) => setGoals(e.target.value)} rows={3} placeholder={'Weekly goals, one per line (e.g. Complete 1 velo session / Hit 5x / Throw 5x)'} className={inputClass} />
        <p className="text-[10px] font-semibold text-slate-400">Players see the phase and goals on My Training. Day counts are added automatically.</p>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-500">
          Cycle
          <select value={weeks} onChange={(e) => { const w = Number(e.target.value); setWeeks(w); if (week > w) setWeek(1) }} className={`${inputClass} w-auto`}>
            {[...new Set([...CYCLE_WEEKS, weeks])].sort((a, b) => a - b).map((w) => (
              <option key={w} value={w}>{w} week{w === 1 ? '' : 's'}</option>
            ))}
          </select>
          <span className="font-semibold text-slate-400">{weeks === 1 ? 'Repeats every week for as long as it’s assigned' : `Repeats every ${weeks} weeks for as long as it’s assigned`}</span>
        </label>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <SectionLabel>Week Layout</SectionLabel>
          {weeks > 1 && (
            <button type="button" onClick={copyWeekToAll} className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-[11px] font-extrabold text-slate-700 flex items-center gap-1 cursor-pointer">
              <Copy className="w-3 h-3" /> Copy week {week} to all
            </button>
          )}
        </div>
        {weeks > 1 && (
          <div className="flex gap-1 p-1 rounded-xl bg-slate-100 overflow-x-auto">
            {Array.from({ length: weeks }, (_, i) => i + 1).map((w) => (
              <button key={w} type="button" onClick={() => setWeek(w)} className={`relative min-h-11 px-3 rounded-lg text-xs font-extrabold shrink-0 cursor-pointer ${week === w ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
                Wk {w}
                {weekIssues(w).length > 0 && <span className="absolute top-1.5 right-1 w-1.5 h-1.5 rounded-full bg-amber-500" aria-label="Breaks a goal" />}
              </button>
            ))}
          </div>
        )}
        {days !== null && weekIssues(week).length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
            <div className="text-xs font-extrabold text-amber-900">Week {week} breaks this program’s goals</div>
            <ul className="mt-0.5 space-y-0.5">
              {weekIssues(week).map((t) => (
                <li key={t} className="text-[11px] font-semibold text-amber-800">• {t}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex items-center gap-2.5 text-[10px] font-bold text-slate-500" aria-label="Intensity colors">
          <span className="font-extrabold text-slate-400">Intensity:</span>
          {INTENTS.map((it) => (
            <span key={it} className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded-sm ${INTENT_STYLE[it].dot}`} />{INTENT_LABEL[it]}</span>
          ))}
          <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-slate-200" />Off</span>
        </div>
        {days === null ? (
          <div className="h-40 rounded-2xl bg-slate-50 animate-pulse" />
        ) : (
          <div className="space-y-1">
            {[1, 2, 3, 4, 5, 6, 7].map((dow) => {
              const d = dayOf(dow)
              const open = openDow === dow && d
              return (
                <div key={dow} className={`rounded-xl border border-slate-200 border-l-4 ${d ? INTENT_STYLE[d.intent].stripe : 'border-l-slate-200'}`}>
                  <div className="flex items-center gap-1.5 px-2.5 py-1">
                    <button type="button" onClick={() => d && setOpenDow(open ? null : dow)} className="w-8 text-left text-xs font-extrabold text-slate-900 cursor-pointer">{DOW_SHORT[dow]}</button>
                    <div className="flex gap-1">
                      {INTENTS.map((it) => (
                        <button key={it} type="button" onClick={() => { setIntent(dow, d?.intent === it ? null : it); if (d?.intent !== it) setOpenDow(dow) }} className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border cursor-pointer ${d?.intent === it ? INTENT_STYLE[it].solid + ' border-transparent' : 'bg-white text-slate-400 border-slate-200'}`}>
                          {INTENT_LABEL[it]}
                        </button>
                      ))}
                    </div>
                    <button type="button" onClick={() => d && setOpenDow(open ? null : dow)} className="flex-1 min-w-0 text-right text-[11px] font-semibold text-slate-400 truncate cursor-pointer">
                      {d ? (d.template_id ? templates.find((t) => t.id === d.template_id)?.name || 'Workout' : [d.pre_progression_id && K.pre, d.throw_progression_id && K.main, d.post_progression_id && K.post, kind === 'throwing' && d.script_id && 'Bullpen'].filter(Boolean).join(' · ') || 'Tap to pick a workout') : 'Off'}
                    </button>
                  </div>
                  {open && d && (
                    <div className="px-2.5 pb-2 space-y-1.5">
                      <label className="block text-[11px] font-bold text-slate-500">
                        Workout
                        <select
                          value={d.template_id ?? ''}
                          onChange={(e) => {
                            if (e.target.value === 'new') return setEditTemplate({ t: null, dow })
                            patchDay(dow, { template_id: e.target.value ? Number(e.target.value) : null })
                          }}
                          className={inputClass}
                        >
                          <option value="">Custom (pick progressions below)</option>
                          {templates.filter((t) => t.kind === kind || t.kind === 'general').map((t) => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                          <option value="new">+ New Workout…</option>
                        </select>
                      </label>
                      {d.template_id ? (
                        <div className="rounded-lg bg-slate-50 px-2 py-1.5 space-y-0.5">
                          {tItems.filter((i) => i.template_id === d.template_id).map((i) => (
                            <div key={i.id} className="text-[11px] leading-4 font-semibold text-slate-700 truncate">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mr-1.5">{i.label || 'Workout'}</span>
                              {progName.get(i.progression_id) || 'Progression'}
                            </div>
                          ))}
                          <button type="button" onClick={() => setEditTemplate({ t: templates.find((t) => t.id === d.template_id) || null, dow })} className="text-[11px] font-extrabold text-[#1746b8] cursor-pointer">
                            Edit Workout
                          </button>
                        </div>
                      ) : null}
                      {d.template_id ? (
                        <input value={d.throw_note || ''} onChange={(e) => patchDay(dow, { throw_note: e.target.value })} placeholder={K.note} className={inputClass} />
                      ) : (
                      <>
                      <label className="block text-[11px] font-bold text-slate-500">{K.pre}{sel(d.pre_progression_id, (v) => patchDay(dow, { pre_progression_id: v }), 'None')}</label>
                      <label className="block text-[11px] font-bold text-slate-500">{K.main}{sel(d.throw_progression_id, (v) => patchDay(dow, { throw_progression_id: v }), 'None')}</label>
                      <input value={d.throw_note || ''} onChange={(e) => patchDay(dow, { throw_note: e.target.value })} placeholder={K.note} className={inputClass} />
                      <label className="block text-[11px] font-bold text-slate-500">{K.post}{sel(d.post_progression_id, (v) => patchDay(dow, { post_progression_id: v }), 'None')}</label>
                      </>
                      )}
                      {kind === 'throwing' && (
                      <label className="block text-[11px] font-bold text-slate-500">
                        Bullpen
                        <select value={d.script_id ?? ''} onChange={(e) => patchDay(dow, { script_id: e.target.value ? Number(e.target.value) : null })} className={inputClass}>
                          <option value="">None</option>
                          {scripts.map((s) => (
                            <option key={s.id} value={s.id}>{s.title}</option>
                          ))}
                        </select>
                      </label>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
        <SectionLabel>Player Plan Work</SectionLabel>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-slate-500">Add each player’s plan drills on</span>
          {INTENTS.map((it) => (
            <button key={it} type="button" onClick={() => setFocusIntents((f) => (f.includes(it) ? f.filter((x) => x !== it) : [...f, it]))} className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${focusIntents.includes(it) ? INTENT_STYLE[it].solid + ' border-transparent' : 'bg-white text-slate-400 border-slate-200'}`}>
              {INTENT_LABEL[it]}
            </button>
          ))}
        </div>
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">Focus Groups</div>
          {focusGroups.length === 0 ? (
            <p className="text-xs font-semibold text-slate-400">Focus groups appear once players have published plans.</p>
          ) : (
            <div className="space-y-1.5">
              {focusGroups.map((g) => {
                const a = addons.find((x) => x.group_id === g.id)
                return (
                  <div key={g.id} className="rounded-xl border border-violet-200 bg-violet-50/40 p-2 space-y-1">
                    <div className="text-xs font-extrabold text-violet-800">{g.name.replace('Focus · ', '')} <span className="font-semibold text-violet-500">· {g.n}</span></div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {sel(a?.progression_id ?? null, (v) => setAddon(g.id, { progression_id: v }), 'No Extra Drills')}
                      <select value={a?.script_id ?? ''} onChange={(e) => setAddon(g.id, { script_id: e.target.value ? Number(e.target.value) : null })} className={inputClass}>
                        <option value="">No Bullpen</option>
                        {scripts.map((s) => (
                          <option key={s.id} value={s.id}>{s.title}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>

      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={busy || !name.trim() || (!!savedId && !dirty)} className="flex-1 py-2.5 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold disabled:opacity-40 cursor-pointer">
          {busy ? 'Saving…' : savedId && !dirty ? 'Saved' : 'Save Program'}
        </button>
        {savedId && (
          <button
            type="button"
            onClick={async () => {
              if (assigning) return setAssigning(false)
              // Opening Assign is read-only. Only unsaved edits ask first.
              if (dirty && base !== null && window.confirm('You have unsaved changes. Save them before assigning?')) await save()
              setAssigning(true)
            }}
            className="px-4 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" /> Assign
          </button>
        )}
        {savedId && onDuplicated && (
          <button
            type="button"
            onClick={async () => {
              if (dirty && base !== null && !window.confirm('The copy is made from the last saved version. Duplicate anyway?')) return
              try {
                const copy = (await duplicateProgram(savedId)) as unknown as Program
                onChanged()
                onDuplicated(copy)
              } catch (e) {
                setError((e as Error).message)
              }
            }}
            className="px-3 rounded-xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-4 h-4" /> Duplicate
          </button>
        )}
        {savedId && (
          <button type="button" onClick={remove} aria-label="Delete Program" className="px-3 rounded-xl bg-red-50 text-red-700 cursor-pointer">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
      {msg && <p className="text-xs font-extrabold text-emerald-700">{msg}</p>}
      {error && <p className="text-xs font-bold text-red-600">{error}</p>}
      {savedId && assigning && <ProgramAssign programId={savedId} programName={name} programWeeks={weeks} />}
      {editTemplate && (
        <TemplateSheet
          template={editTemplate.t}
          initialItems={editTemplate.t ? tItems.filter((i) => i.template_id === editTemplate.t!.id) : []}
          progressions={progressions}
          defaultKind={kind}
          onClose={(changed, id) => {
            if (changed && id && !editTemplate.t) patchDay(editTemplate.dow, { template_id: id })
            setEditTemplate(null)
            if (changed) setTVersion((v) => v + 1)
          }}
        />
      )}
      {progName.size === 0 && <p className="text-xs font-semibold text-slate-400">Build progressions first, then pick them here.</p>}
    </SheetFrame>
  )
}

/** Assignment / cycle lengths: the same list everywhere (guidebook §2). */
export const CYCLE_WEEKS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24]

type GoalRules = { minDays?: number; maxDays?: number; minOff?: number; maxHigh?: number; minHigh?: number }
/** Read limits from the program's own weekly goals, e.g. "5–6 throwing days (minimum 5)", "At least 1 off day", "No more than 1 High day". */
export function goalRules(text: string): GoalRules {
  const r: GoalRules = {}
  for (const raw of text.split('\n')) {
    const l = raw.toLowerCase()
    const range = l.match(/(\d+)\s*(?:–|-|to)\s*(\d+)\s*(?:throwing|hitting|catching|lift\w*|training|cage)?\s*days?/)
    if (range && !/off/.test(l)) {
      r.minDays = Number(range[1])
      r.maxDays = Number(range[2])
    }
    const minD = l.match(/(?:minimum|min\.?|at least)\s*(\d+)(?!\s*off)/)
    if (minD && !/off|high/.test(l)) r.minDays = Number(minD[1])
    const exact = !range && !minD && l.match(/^\D*?(\d+)\s*(?:throwing|hitting|catching|cage|training)\s*days?/)
    if (exact && !/off|high|no more/.test(l)) r.minDays = Number(exact[1])
    const off = l.match(/(?:at least|min(?:imum)?\.?)\s*(\d+)\s*off\s*day/) || l.match(/(\d+)\s*\+?\s*off\s*days?\s*(?:minimum|min)/)
    if (off) r.minOff = Number(off[1])
    const hi = l.match(/(?:no more than|max(?:imum)?\.?|at most|up to)\s*(\d+)\s*high/)
    if (hi) r.maxHigh = Number(hi[1])
    const hiMin = l.match(/(?:at least|min(?:imum)?\.?)\s*(\d+)\s*high/)
    if (hiMin) r.minHigh = Number(hiMin[1])
  }
  return r
}

export function checkWeek(r: GoalRules, wk: { intent: string }[], daysWord: string): string[] {
  const n = wk.length
  const off = 7 - n
  const high = wk.filter((d) => d.intent === 'high').length
  const out: string[] = []
  if (r.minDays != null && n < r.minDays) out.push(`${n} ${daysWord}; the goal is at least ${r.minDays}`)
  if (r.maxDays != null && n > r.maxDays) out.push(`${n} ${daysWord}; the goal is no more than ${r.maxDays}`)
  if (r.minOff != null && off < r.minOff) out.push(`${off} off day${off === 1 ? '' : 's'}; the goal is at least ${r.minOff}`)
  if (r.maxHigh != null && high > r.maxHigh) out.push(`${high} High days; the goal is no more than ${r.maxHigh}`)
  if (r.minHigh != null && high < r.minHigh) out.push(`${high} High day${high === 1 ? '' : 's'}; the goal is at least ${r.minHigh}`)
  return out
}
