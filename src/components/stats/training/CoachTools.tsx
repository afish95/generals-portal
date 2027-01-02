'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BellRing, CalendarPlus, Check, ChevronDown, ChevronRight, Play, Trash2, Users, X } from 'lucide-react'
import { BullpenReportSheet, JumpTest, MechanicsCheck, MechViewer, MovementScreen, MovementViewer, SwingDesign } from '@/components/parts'
import LogOpener from '@/components/training/LogOpener'
import MechCard from '@/components/training/MechCard'
import JumpCard from '@/components/jump/JumpCard'
import MovementCard from '@/components/movement/MovementCard'
import ToolSections, { ToolArt } from '@/components/training/ToolTile'
import ToolRunnerSheet from '@/components/training/ToolRunnerSheet'
import { CloseX } from '@/components/ui'
import type { GameKey } from '@/lib/bullpenGames'
import { GUEST, testFirst } from '@/lib/guest'
import { loadLogs, type LogRow } from '@/lib/logFeed'
import { notifyPlayers } from '@/lib/notify'
import { useNotifyDefault } from '@/lib/notifyDefaults'
import { createClient } from '@/lib/supabase'
import { localDate, prettyDate, timeAgo } from '@/lib/training'
import { usePageLock } from '@/lib/usePageLock'
import { useCohorts, type CPlayer } from './useCohorts'

type Pen = { total_pitches: number; strikes_count: number; intended_hits_count: number; batters_faced: number | null; aheads_count: number | null }
type ToolPlayer = Pen & { athlete_id: string; full_name: string; session_id: number | null }
const pct = (n: number, d: number | null | undefined) => (d ? Math.round((100 * n) / d) : 0)
/** Headline numbers for a finished bullpen: strike % + hit-zone % (or ahead % for at-bat games). */
const penLine = (s: Pen) =>
  s.batters_faced ? `${pct(s.aheads_count ?? 0, s.batters_faced)}% Ahead · ${s.total_pitches}P` : `${pct(s.strikes_count, s.total_pitches)}% K · ${pct(s.intended_hits_count, s.total_pitches)}% Zone · ${s.total_pitches}P`
const pretty = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00`)
  x.setDate(x.getDate() + n)
  return localDate(x)
}

/** What was tapped, waiting on who it's for */
type Ask = { do: 'run' | 'schedule' | 'check' | 'reports' | 'screen' | 'screens' | 'jump' | 'swing'; script?: Script }

/** Stats → Training → Training Tools (coaches): every tool first, then who it's for. What's scheduled and the full log sit below. */
export default function CoachTools({ initialPlayer = '' }: { initialPlayer?: string }) {
  const { players } = useCohorts()
  const [scripts, setScripts] = useState<Script[] | null>(null)
  const [groups, setGroups] = useState<Grp[]>([])
  const [logs, setLogs] = useState<LogRow[] | null>(null)
  const [names, setNames] = useState<Map<string, string>>(new Map())
  const [key, setKey] = useState(0)
  const [ask, setAsk] = useState<Ask | null>(null)
  /** The tile that was tapped */
  const [tool, setTool] = useState<Script | null>(null)
  /** From a Player Card link: every tool here is for him until it's cleared */
  const [forId, setForId] = useState(initialPlayer)
  const [go, setGo] = useState<{ ask: Ask; player?: CPlayer } | null>(null)
  /** Everybody's latest Movement Screen */
  const [screens, setScreens] = useState<Map<string, string> | null>(null)
  /** Mechanics Check for the player this page is set to: pitching or hitting? */
  const [side, setSide] = useState(false)
  const refresh = () => setKey((k) => k + 1)

  useEffect(() => {
    const sb = createClient()
    let off = false
    Promise.all([
      sb.from('bullpen_scripts').select('id, title, category, pitch_count, description, game').eq('is_active', true).order('sort_order'),
      sb.from('team_groups').select('id, name, category, sort_order').in('category', GROUP_CATS).not('name', 'ilike', 'alumni').order('sort_order'),
      sb.from('group_members').select('group_id, athlete_id'),
      sb.from('profiles').select('id, full_name, is_active, role').eq('is_alumni', false),
    ]).then(([sc, g, m, p]) => {
      if (off) return
      const all = (p.data as { id: string; full_name: string; is_active: boolean; role: string }[]) || []
      const active = new Set(all.filter((x) => x.role === 'player' && x.is_active).map((x) => x.id))
      const mem = ((m.data as { group_id: number; athlete_id: string }[]) || []).filter((x) => active.has(x.athlete_id))
      setNames(new Map(all.map((x) => [x.id, x.full_name])))
      setGroups(
        ((g.data as { id: number; name: string; category: string }[]) || [])
          .map((x) => {
            const ids = mem.filter((y) => y.group_id === x.id).map((y) => y.athlete_id)
            return { ...x, ids, n: ids.length }
          })
          .filter((x) => x.n > 0)
      )
      setScripts((sc.data as Script[]) || [])
    })
    return () => {
      off = true
    }
  }, [])
  useEffect(() => {
    let off = false
    createClient()
      .from('movement_screens')
      .select('athlete_id, created_at')
      .order('created_at', { ascending: true })
      .limit(1000)
      .then(({ data }) => !off && setScreens(new Map(((data as { athlete_id: string; created_at: string }[]) || []).map((s) => [s.athlete_id, s.created_at]))))
    loadLogs({ only: ['pen', 'mech'], all: true }).then((r) => !off && setLogs(r))
    return () => {
      off = true
    }
  }, [key])

  const him = players.find((p) => p.id === forId)
  /** current players only: alumni keep their screens to themselves */
  const screened = players.filter((p) => screens?.has(p.id)).length
  const start = (a: Ask) => (him ? setGo({ ask: a, player: him }) : setAsk(a))
  const used = (tool: string) => {
    const mine = (logs || []).filter((r) => r.tool === tool && names.has(r.athlete) && (!him || r.athlete === him.id))
    return !logs ? ' ' : mine.length ? `${mine.length} session${mine.length === 1 ? '' : 's'} · last ${timeAgo(mine[0].at)}` : 'Not used yet'
  }
  const done = () => setGo(null)

  return (
    <div className="space-y-3">
      {him && (
        <div className="flex items-center gap-2 rounded-2xl bg-blue-50 border border-blue-100 pl-4 pr-2 py-2">
          <div className="flex-1 text-sm font-extrabold text-[#113694]">For {him.full_name}</div>
          <CloseX onClick={() => setForId('')} label="Show everyone" />
        </div>
      )}
      <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-3">
      <MechCard line={used('mech')} reports="Reports" onStart={() => (him ? setSide(true) : setAsk({ do: 'check' }))} onReports={() => start({ do: 'reports' })} />
      <div className="grid grid-cols-2 gap-3">
      <MovementCard
        tile
        line={him ? (screens?.get(him.id) ? `Last screen ${timeAgo(screens.get(him.id)!)}` : 'Not screened yet') : !screens ? ' ' : screened ? `${screened} player${screened === 1 ? '' : 's'} screened` : 'Not used yet'}
        reports="Reports"
        onStart={() => start({ do: 'screen' })}
        onReports={() => start({ do: 'screens' })}
      />
      <JumpCard onStart={() => start({ do: 'jump' })} />
      </div>
      </div>
      {scripts === null ? (
        <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
      ) : (
        <ToolSections tools={scripts} line={(t) => used(String(t.id))} onOpen={setTool} />
      )}

      <ScheduledTools key={`s${key}`} />
      <ToolLog rows={logs && logs.filter((r) => names.has(r.athlete) && (!him || r.athlete === him.id))} scripts={scripts || []} names={names} onDeleted={refresh} />

      {tool && (
        <ToolActions
          tool={tool}
          onRun={() => (setTool(null), start({ do: 'run', script: tool }))}
          onSchedule={() => (setTool(null), start({ do: 'schedule', script: tool }))}
          onClose={() => setTool(null)}
        />
      )}
      {ask && (
        <PickPlayer
          title={ask.script?.title ?? (ask.do === 'jump' ? 'Jump Test' : ask.do === 'swing' ? 'Swing Design' : ask.do === 'screen' || ask.do === 'screens' ? 'Movement Screen' : 'Mechanics Check')}
          players={players}
          last={(id) => ask.do === 'jump' || ask.do === 'swing' ? undefined : ask.do === 'screen' || ask.do === 'screens' ? screens?.get(id) : (logs || []).find((r) => r.athlete === id && r.tool === (ask.script ? String(ask.script.id) : 'mech'))?.at}
          key={ask.do === 'swing' ? 'check' : ask.do}
          hitters={ask.do === 'swing'}
          onSide={ask.do === 'check' || ask.do === 'swing' ? (hit) => setAsk({ do: hit ? 'swing' : 'check' }) : undefined}
          onlyUsed={ask.do === 'reports' || ask.do === 'screens'}
          guest={ask.do === 'run' || ask.do === 'check' || ask.do === 'screen' || ask.do === 'jump' || ask.do === 'swing'}
          onGroup={ask.do === 'schedule' ? () => (setGo({ ask }), setAsk(null)) : undefined}
          onPick={(player) => (setGo({ ask, player }), setAsk(null))}
          onClose={() => setAsk(null)}
        />
      )}
      {side && him && (
        <PickSide
          name={him.full_name}
          onPick={(hit) => (setSide(false), setGo({ ask: { do: hit ? 'swing' : 'check' }, player: him }))}
          onClose={() => setSide(false)}
        />
      )}
      {go?.player && go.ask.do === 'check' && <MechanicsCheck athleteId={go.player.id} athleteName={go.player.full_name} onClose={done} onSaved={refresh} />}
      {go?.player && go.ask.do === 'swing' && <SwingDesign athleteId={go.player.id} athleteName={go.player.full_name} onClose={done} />}
      {go?.player && go.ask.do === 'jump' && <JumpTest athleteId={go.player.id} athleteName={go.player.full_name} onClose={done} />}
      {go?.player && go.ask.do === 'reports' && <MechViewer athleteId={go.player.id} athleteName={go.player.full_name} onClose={done} />}
      {go?.player && go.ask.do === 'screen' && <MovementScreen athleteId={go.player.id} athleteName={go.player.full_name} onClose={done} onSaved={refresh} />}
      {go?.player && go.ask.do === 'screens' && <MovementViewer coach athleteId={go.player.id} athleteName={go.player.full_name} onClose={done} />}
      {go?.player && go.ask.do === 'run' && go.ask.script && <ToolRunnerSheet playerId={go.player.id} scriptId={go.ask.script.id} title={`${go.ask.script.title} · ${go.player.full_name}`} onClose={done} onSaved={refresh} />}
      {go?.ask.do === 'schedule' && go.ask.script && (
        <AssignSheet
          name={go.player?.full_name ?? ''}
          title={go.ask.script.title}
          groups={go.player ? undefined : groups}
          onClose={done}
          onSave={async (date, notes, notify, groupIds) => {
            const s = go.ask.script!
            const sb = createClient()
            const { error } = go.player
              ? await sb.rpc('assign_training_tool', { p_athlete: go.player.id, p_script: s.id, p_date: date, p_notes: notes || null })
              : await sb.rpc('assign_training_tool_groups', { p_groups: groupIds, p_script: s.id, p_date: date, p_notes: notes || null })
            if (error) return error.message
            if (notify) {
              const ids = go.player ? [go.player.id] : [...new Set(groups.filter((g) => groupIds.includes(g.id)).flatMap((g) => g.ids))]
              await notifyPlayers({ title: s.title, body: `${pretty(date)}${notes ? ` · ${notes}` : ''}`, url: '/training', recipientIds: ids, kind: 'workout' }).catch(() => null)
            }
            done()
            refresh()
            return null
          }}
        />
      )}
    </div>
  )
}

/** A tapped tile: what it is, then run it now or put it on the schedule */
function ToolActions({ tool, onRun, onSchedule, onClose }: { tool: Script; onRun: () => void; onSchedule: () => void; onClose: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page, { hideApp: false })
  useBackClose(onClose)
  return createPortal(
    <div ref={page} className="gen-page gen-dim-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={tool.title} onClick={(e) => e.stopPropagation()} className="gen-wipe-up w-full max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-4">
        <div className="flex items-start gap-3">
          <ToolArt game={tool.game} className="w-20 h-16 shrink-0 rounded-2xl overflow-hidden" />
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-black leading-tight">{tool.title}</h2>
            {tool.description && <p className="text-xs font-semibold text-slate-600 mt-1">{tool.description}</p>}
          </div>
          <CloseX onClick={onClose} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onRun} className="h-12 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
            <Play className="w-4 h-4" /> Start Live
          </button>
          <button type="button" onClick={onSchedule} className="h-12 rounded-2xl bg-white border border-slate-300 text-slate-700 text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
            <CalendarPlus className="w-4 h-4" /> Schedule
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** Mechanics Check when the player is already picked: pitching or hitting */
function PickSide({ name, onPick, onClose }: { name: string; onPick: (hitting: boolean) => void; onClose: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page, { hideApp: false })
  useBackClose(onClose)
  const btn = 'h-12 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer'
  return createPortal(
    <div ref={page} className="gen-page gen-dim-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Mechanics Check for ${name}`} onClick={(e) => e.stopPropagation()} className="gen-wipe-up w-full max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-black leading-tight">Mechanics Check</h2>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">{name}</p>
          </div>
          <CloseX onClick={onClose} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onPick(false)} className={btn}>Pitching</button>
          <button type="button" onClick={() => onPick(true)} className={btn}>Hitting</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** After a tool is tapped: who it's for. Pitchers first. */
function PickPlayer({ title, players, last, hitters, onSide, onlyUsed, guest, onGroup, onPick, onClose }: { /** somebody off the roster: runs, saves nothing */ guest?: boolean; title: string; players: CPlayer[]; /** pitchers go last, not first */ hitters?: boolean; /** Mechanics Check: the Pitchers / Hitters switch */ onSide?: (hitters: boolean) => void; last: (id: string) => string | undefined; /** Reports: only players who have one */ onlyUsed?: boolean; onGroup?: () => void; onPick: (p: CPlayer) => void; onClose: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page, { hideApp: false })
  useBackClose(onClose)
  const [q, setQ] = useState('')
  const pitches = (p: CPlayer) => ['pitcher', 'two_way'].includes(p.position_group ?? '')
  const { test, rest } = testFirst(players)
  const find = q.trim().toLowerCase()
  const list = rest
    .filter((p) => p.full_name.toLowerCase().includes(find) && (!onlyUsed || last(p.id)))
    .sort((a, b) => (hitters ? Number(a.position_group === 'pitcher') - Number(b.position_group === 'pitcher') : Number(!pitches(a)) - Number(!pitches(b))) || a.full_name.localeCompare(b.full_name))
  return createPortal(
    <div ref={page} className="gen-page gen-dim-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Pick a player for ${title}`} onClick={(e) => e.stopPropagation()} className="gen-wipe-up w-full max-w-md h-[85dvh] bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl flex flex-col">
        <div className="p-5 pb-3 space-y-3">
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-black leading-tight">Pick a Player</h2>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">{title}</p>
            </div>
            <CloseX onClick={onClose} />
          </div>
          {onSide && (
            <div role="radiogroup" aria-label="Pitchers or hitters" className="flex p-1 rounded-2xl bg-slate-100">
              {([['Pitchers', false], ['Hitters', true]] as const).map(([label, hit]) => (
                <button key={label} type="button" role="radio" aria-checked={!!hitters === hit} onClick={() => onSide(hit)} className={`flex-1 h-11 rounded-xl text-sm font-extrabold cursor-pointer ${!!hitters === hit ? 'bg-[#1746b8] text-white' : 'text-slate-600'}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {onGroup && (
            <button type="button" onClick={onGroup} className="w-full h-11 rounded-2xl bg-blue-50 border border-blue-100 text-[#1746b8] text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
              <Users className="w-4 h-4" /> Schedule for a Group
            </button>
          )}
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search players" className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-base gen-field" />
        </div>
        {!find && (
          <div className="px-5 pb-2 grid grid-cols-2 gap-2">
            {guest && (
              <button type="button" onClick={() => onPick(GUEST)} className="min-h-14 px-3 rounded-2xl bg-slate-100 text-left cursor-pointer">
                <span className="block text-sm font-extrabold">Guest</span>
                <span className="block text-[11px] font-semibold text-slate-500">Not saved</span>
              </button>
            )}
            {test && (!onlyUsed || last(test.id)) && (
              <button type="button" onClick={() => onPick(test)} className="min-h-14 px-3 rounded-2xl bg-slate-100 text-left cursor-pointer">
                <span className="block text-sm font-extrabold">Test Player</span>
                <span className="block text-[11px] font-semibold text-slate-500">Only you see it</span>
              </button>
            )}
          </div>
        )}
        <ul className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] divide-y divide-slate-100">
          {list.map((p) => {
            const at = last(p.id)
            return (
              <li key={p.id}>
                <button type="button" onClick={() => onPick(p)} className="w-full min-h-12 py-2 flex items-center gap-3 text-left cursor-pointer">
                  <span className="flex-1 min-w-0 truncate text-sm font-extrabold">
                    {p.full_name}
                    {p.grad_year && <span className="ml-1.5 text-xs font-bold text-slate-400">’{String(p.grad_year).slice(2)}</span>}
                  </span>
                  {at && <span className="text-[11px] font-semibold text-slate-500">Last {timeAgo(at)}</span>}
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </button>
              </li>
            )
          })}
          {!list.length && (!!find || !test || (onlyUsed && !last(test.id))) && <li className="py-6 text-center text-sm font-semibold text-slate-500">{onlyUsed && !q ? 'No reports yet' : 'No players found'}</li>}
        </ul>
      </div>
    </div>,
    document.body,
  )
}

const LOG_STEP = 20

/** Erases logs for good. A bullpen's pitches go with it. Returns an error to show, or null. */
async function deleteLogs(rows: LogRow[]): Promise<string | null> {
  const sb = createClient()
  const ids = (kind: 'pen' | 'mech') => rows.flatMap((r) => (r.opens?.kind === kind ? [r.opens.id] : []))
  for (const [table, list] of [['bullpen_sessions', ids('pen')], ['mechanics_checks', ids('mech')]] as const) {
    if (!list.length) continue
    const { data, error } = await sb.from(table).delete().in('id', list).select('id')
    if (error) return error.message
    if ((data || []).length < list.length) return 'Not deleted. Only coaches can delete logs, and Player View is read-only.'
  }
  return null
}

function DeleteLogs({ rows, names, onClose, onDone }: { rows: LogRow[]; names: Map<string, string>; onClose: () => void; onDone: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page, { hideApp: false })
  useBackClose(onClose)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const what = rows.length === 1 ? 'Log' : `${rows.length} Logs`
  return createPortal(
    <div ref={page} className="gen-page gen-dim-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Delete ${what}`} onClick={(e) => e.stopPropagation()} className="gen-wipe-up w-full max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-black leading-tight">Delete {what}?</h2>
            <p className="text-xs font-semibold text-slate-600 mt-1">The report, pitches and scores are erased for the player too. This can’t be undone.</p>
          </div>
          <CloseX onClick={onClose} />
        </div>
        <ul className="max-h-[36dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-50 px-4 divide-y divide-slate-200/70">
          {rows.map((r) => (
            <li key={r.key} className="py-2.5 flex items-center gap-3">
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-extrabold truncate">{names.get(r.athlete)}</span>
                <span className="block text-[11px] font-semibold text-slate-500 truncate">{r.title}</span>
              </span>
              <span className="text-[11px] font-bold text-slate-500">{prettyDate(r.day, { month: 'short', day: 'numeric' })}</span>
            </li>
          ))}
        </ul>
        {err && <p className="text-xs font-bold text-red-600">{err}</p>}
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setErr(null)
            const e = await deleteLogs(rows)
            setBusy(false)
            if (e) setErr(e)
            else onDone()
          }}
          className="w-full h-12 rounded-2xl bg-red-600 text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Trash2 className="w-4 h-4" /> {busy ? 'Deleting…' : `Delete ${what}`}
        </button>
      </div>
    </div>,
    document.body,
  )
}

/** Every time a training tool was used, newest first. Tap one for its report, or Edit to delete. */
function ToolLog({ rows, scripts, names, onDeleted }: { rows: LogRow[] | null; scripts: Script[]; names: Map<string, string>; onDeleted: () => void }) {
  /** Edit: the logs picked to delete. null = not editing */
  const [picked, setPicked] = useState<string[] | null>(null)
  const [ask, setAsk] = useState(false)
  const chosen = (rows || []).filter((r) => picked?.includes(r.key))
  const [tool, setTool] = useState('all')
  const [n, setN] = useState(LOG_STEP)
  const [open, setOpen] = useState<LogRow | null>(null)
  const count = (t: string) => (rows || []).filter((r) => r.tool === t).length
  // a tool that was retired still has its history
  const retired = [...new Map((rows || []).filter((r) => r.tool && r.tool !== 'mech' && !scripts.some((s) => String(s.id) === r.tool)).map((r) => [r.tool!, r.title]))]
  const shown = (rows || []).filter((r) => tool === 'all' || r.tool === tool)
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between min-h-8">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Tool Log</div>
        {picked ? (
          <CloseX onClick={() => setPicked(null)} label="Stop editing" />
        ) : (
          !!shown.length && (
            <button type="button" onClick={() => setPicked([])} className="gen-hit h-8 px-3 rounded-lg bg-slate-100 text-slate-700 text-xs font-extrabold cursor-pointer">
              Edit
            </button>
          )
        )}
      </div>
      <select aria-label="Filter by tool" value={tool} onChange={(e) => (setTool(e.target.value), setN(LOG_STEP), setPicked((p) => p && []))} className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold bg-white">
        <option value="all">All Tools ({(rows || []).length})</option>
        <option value="mech">Mechanics Check ({count('mech')})</option>
        {scripts.map((s) => (
          <option key={s.id} value={String(s.id)}>
            {s.title} ({count(String(s.id))})
          </option>
        ))}
        {retired.map(([id, title]) => (
          <option key={id} value={id}>
            {title} ({count(id)})
          </option>
        ))}
      </select>
      {rows === null ? (
        <div className="h-24 rounded-2xl bg-slate-50 animate-pulse" />
      ) : !shown.length ? (
        <p className="text-xs font-semibold text-slate-500">Not used yet</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {shown.slice(0, n).map((r) => (
              <li key={r.key}>
                <button type="button" aria-pressed={picked ? picked.includes(r.key) : undefined} onClick={() => (picked ? setPicked(picked.includes(r.key) ? picked.filter((k) => k !== r.key) : [...picked, r.key]) : setOpen(r))} className="w-full flex items-center gap-3 py-2.5 text-left cursor-pointer">
                  {picked && (
                    <span className={`w-6 h-6 shrink-0 rounded-full border-2 flex items-center justify-center ${picked.includes(r.key) ? 'bg-red-600 border-red-600 text-white' : 'border-slate-300'}`}>{picked.includes(r.key) && <Check className="w-3.5 h-3.5" strokeWidth={3.5} />}</span>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 truncate">{names.get(r.athlete)}</div>
                    {tool === 'all' && <div className="text-xs font-bold text-slate-600 truncate">{r.title}</div>}
                    <div className="text-[11px] font-semibold text-slate-500 truncate tabular-nums">{r.line}</div>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1">
                    <span className="text-[11px] font-bold text-slate-500">{prettyDate(r.day, { month: 'short', day: 'numeric' })}</span>
                    {!picked && (
                      <span className="h-7 pl-2.5 pr-1.5 rounded-lg bg-blue-50 border border-blue-100 text-[#1746b8] text-[11px] font-extrabold flex items-center gap-0.5">
                        Report <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {shown.length > n && (
            <button type="button" onClick={() => setN((x) => x + LOG_STEP)} className="w-full py-2 rounded-xl bg-slate-50 text-xs font-extrabold text-[#1746b8] cursor-pointer">
              Show More
            </button>
          )}
        </>
      )}
      {chosen.length > 0 && (
        <button type="button" onClick={() => setAsk(true)} className="sticky bottom-[calc(env(safe-area-inset-bottom)+104px)] z-10 w-full h-12 rounded-2xl bg-red-600 text-white text-sm font-extrabold shadow-lg flex items-center justify-center gap-1.5 cursor-pointer">
          <Trash2 className="w-4 h-4" /> Delete {chosen.length === 1 ? 'Log' : `${chosen.length} Logs`}
        </button>
      )}
      {ask && chosen.length > 0 && <DeleteLogs rows={chosen} names={names} onClose={() => setAsk(false)} onDone={() => (setAsk(false), setPicked(null), onDeleted())} />}
      {open && <LogOpener row={open} name={names.get(open.athlete)} onClose={() => setOpen(null)} />}
    </section>
  )
}

function AssignSheet({ name, title, onClose, onSave, groups }: { name: string; title: string; onClose: () => void; onSave: (date: string, notes: string, notify: boolean, groupIds: number[]) => Promise<string | null>; /** Group mode: pick one or more groups */ groups?: Grp[] }) {
  useBackClose(onClose)
  const [picked, setPicked] = useState<number[]>([])
  const today = localDate()
  const [date, setDate] = useState(addDays(today, 1))
  const [notes, setNotes] = useState('')
  const [notify, setNotify] = useNotifyDefault('tools', true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const quick = [
    { label: 'Today', d: today },
    { label: 'Tomorrow', d: addDays(today, 1) },
    { label: new Date(`${addDays(today, 2)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' }), d: addDays(today, 2) },
  ]
  return (
    <div className="gen-dim-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div className="gen-wipe-up w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{name ? `Schedule for ${name}` : 'Schedule for a Group'}</div>
            <div className="text-base font-black text-slate-900">{title}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="gen-hit w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        {groups && (
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Groups</div>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {groups.map((g) => {
                const on = picked.includes(g.id)
                return (
                  <button key={g.id} type="button" onClick={() => setPicked(on ? picked.filter((x) => x !== g.id) : [...picked, g.id])} className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                    {g.name} <span className={on ? 'text-blue-200' : 'text-slate-400'}>{g.n}</span>
                  </button>
                )
              })}
            </div>
            {picked.length > 0 && <p className="text-[11px] font-semibold text-slate-500 mt-1">{picked.length === 1 ? 'Follows the group: players added later get it too.' : `${new Set(groups.filter((g) => picked.includes(g.id)).flatMap((g) => g.ids)).size} players, each gets it once.`}</p>}
          </div>
        )}
        <div className="flex gap-1.5">
          {quick.map((q) => (
            <button key={q.d} type="button" onClick={() => setDate(q.d)} className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${date === q.d ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>{q.label}</button>
          ))}
        </div>
        <label className="block">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Day</span>
          <input type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold gen-field" />
        </label>
        <label className="block">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Note (optional)</span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="FB only, 25 pitches" className="mt-1 w-full h-11 px-3 rounded-xl border border-slate-300 text-sm gen-field" />
        </label>
        <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Send Notification
        </label>
        {err && <p className="text-xs font-bold text-red-600">{err}</p>}
        <button
          type="button"
          disabled={busy || !date || (!!groups && !picked.length)}
          onClick={async () => {
            setBusy(true)
            setErr(null)
            if (groups && !picked.length) return setErr('Pick a group')
            const e = await onSave(date, notes.trim(), notify, picked)
            setBusy(false)
            if (e) setErr(e)
          }}
          className="w-full h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60"
        >
          {busy ? 'Saving…' : `Schedule for ${pretty(date)}${groups && picked.length ? ` · ${new Set(groups.filter((g) => picked.includes(g.id)).flatMap((g) => g.ids)).size} players` : ''}`}
        </button>
      </div>
    </div>
  )
}

type Grp = { id: number; name: string; category: string; n: number; ids: string[] }
type TeamSched = { workout_id: number; workout_date: string; title: string; notes: string | null; group_name: string; group_category: string; players: number; done: number }
type Script = { id: number; title: string; category: string; pitch_count: number; description: string | null; game: GameKey | null }
const GROUP_CATS = ['Team', 'Position', 'Trip', 'Status', 'Custom']
/** Workout groups made for one-off picks are named "<tool> · <who> · <time>": show just who */
const who = (r: TeamSched) => (r.group_category === 'Workout' ? r.group_name.split(' · ')[1] ?? r.group_name : r.group_name)

/** Everything scheduled, for one player or a group, with done counts. Tap one to see who's done. */
function ScheduledTools() {
  const [rows, setRows] = useState<TeamSched[] | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [more, setMore] = useState(false)
  const [key, setKey] = useState(0)
  useEffect(() => {
    let off = false
    createClient()
      .rpc('scheduled_tools')
      .then(({ data }) => !off && setRows((data as TeamSched[]) || []))
    return () => {
      off = true
    }
  }, [key])
  const today = localDate()
  const list = [...(rows || []).filter((r) => r.workout_date >= today), ...(rows || []).filter((r) => r.workout_date < today).reverse()]
  const remove = async (id: number) => {
    await createClient().from('workouts').delete().eq('id', id)
    setKey((k) => k + 1)
  }
  if (!list.length) return null
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Scheduled</div>
      <ul className="divide-y divide-slate-100">
        {list.slice(0, more ? undefined : 4).map((r) => {
          const past = r.workout_date < today
          const all = r.players > 0 && r.done >= r.players
          return (
            <li key={r.workout_id} className="py-2">
              <div className="flex items-center gap-2.5">
              <button type="button" onClick={() => setOpen(open === r.workout_id ? null : r.workout_id)} className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer">
              <div className={`w-9 h-9 rounded-xl flex flex-col items-center justify-center shrink-0 leading-none ${all ? 'bg-emerald-100 text-emerald-700' : past ? 'bg-slate-100 text-slate-500' : 'bg-amber-100 text-amber-700'}`}>
                <span className="text-[9px] font-extrabold uppercase">{new Date(`${r.workout_date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <span className="text-xs font-black">{Number(r.workout_date.slice(8))}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-extrabold text-slate-900 truncate">{r.title}</div>
                <div className="text-[11px] font-semibold text-slate-500 truncate">{who(r)}{r.notes ? ` · ${r.notes}` : ''}</div>
              </div>
              <div className={`shrink-0 text-right text-xs font-black tabular-nums ${all ? 'text-emerald-600' : 'text-slate-700'}`}>
                {r.done}/{r.players}
                <div className="text-[9px] font-bold text-slate-400">Done</div>
              </div>
              <ChevronDown className={`w-4 h-4 shrink-0 text-slate-300 transition-transform ${open === r.workout_id ? 'rotate-180' : ''}`} />
              </button>
              {!past && r.done === 0 && (
                <button type="button" onClick={() => remove(r.workout_id)} aria-label="Remove" className="gen-hit w-8 h-8 rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              </div>
              {open === r.workout_id && <ToolPlayers workoutId={r.workout_id} title={r.title} canNudge={r.workout_date === today} />}
            </li>
          )
        })}
      </ul>
      {!more && list.length > 4 && (
        <button type="button" onClick={() => setMore(true)} className="w-full py-2 rounded-xl bg-slate-50 text-xs font-extrabold text-[#1746b8] cursor-pointer">
          Show All {list.length}
        </button>
      )}
    </section>
  )
}

/** Who has / hasn't finished a scheduled tool. Done players open their bullpen report; Not Yet can be nudged. */
function ToolPlayers({ workoutId, title, canNudge }: { workoutId: number; title: string; canNudge: boolean }) {
  const [list, setList] = useState<ToolPlayer[] | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const [report, setReport] = useState<number | null>(null)
  useEffect(() => {
    createClient()
      .rpc('scheduled_tool_players', { p_workout: workoutId })
      .then(({ data }) => setList((data as ToolPlayer[]) || []))
  }, [workoutId])
  if (!list) return <div className="mt-2 h-16 rounded-xl bg-slate-50 animate-pulse" />
  const done = list.filter((p) => p.session_id != null)
  const notYet = list.filter((p) => p.session_id == null)
  const nudge = async () => {
    if (!window.confirm(`Remind ${notYet.length} player${notYet.length === 1 ? '' : 's'} to finish ${title}?`)) return
    const res = await notifyPlayers({ title, body: 'Still on your plan for today. Knock it out!', url: '/', recipientIds: notYet.map((p) => p.athlete_id) })
    setSent(res.ok ? `Reminder sent to ${notYet.length}` : res.error || 'Could not send')
  }
  return (
    <div className="mt-2 ml-11 space-y-2.5">
      {report != null && <BullpenReportSheet sessionId={report} onClose={() => setReport(null)} />}
      <div>
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Done · {done.length}</div>
        {done.length === 0 ? (
          <p className="text-xs text-slate-500">Nobody yet.</p>
        ) : (
          <ul className="space-y-1">
            {done.map((p) => (
              <li key={p.athlete_id}>
                <button type="button" onClick={() => setReport(p.session_id!)} className="w-full text-left cursor-pointer flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="flex-1 min-w-0 truncate text-xs font-extrabold text-slate-900">{p.full_name}</span>
                  <span className="text-[11px] font-bold text-emerald-700 tabular-nums">{penLine(p)}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-emerald-600" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {notYet.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="flex-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Not Yet · {notYet.length}</div>
            {canNudge && !sent && (
              <button type="button" onClick={nudge} className="px-2 py-0.5 rounded-lg bg-[#1746b8] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer">
                <BellRing className="w-3 h-3" /> Nudge
              </button>
            )}
            {sent && <span className="text-[11px] font-bold text-emerald-700">{sent}</span>}
          </div>
          <div className="flex flex-wrap gap-1">
            {notYet.map((p) => (
              <span key={p.athlete_id} className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-slate-700">{p.full_name}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
