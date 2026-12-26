'use client'

import { slideTab } from '@/lib/tabSlide'
import RsvpsTab from '@/components/office/RsvpsTab'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useProfile, useSubnav } from '@/components/shell/AppShell'
import { EmptyState, PageTitle } from '@/components/ui'
import WorkoutsTab from '@/components/office/WorkoutsTab'
import RosterArea from '@/components/office/roster/RosterArea'
import PlayerPlansTab from '@/components/office/plans/PlayerPlansTab'
import DrillLibrary from '@/components/library/DrillLibrary'
import AttendanceTab from '@/components/office/AttendanceTab'
import ThoughtTab from '@/components/office/ThoughtTab'
import GraphicsTab from '@/components/office/graphics/GraphicsTab'
import GameStatsImport from '@/components/office/GameStatsImport'
import RapsodoImport from '@/components/office/RapsodoImport'
import PracticePlansTab from '@/components/office/PracticePlansTab'
import ScheduleTab from '@/components/office/ScheduleTab'
import PlayerDataTab from '@/components/office/PlayerDataTab'
import AssignmentsTab from '@/components/office/AssignmentsTab'
import TemplatesTab from '@/components/library/TemplatesTab'
import { SubTabs } from '@/components/office/roster/shared'
import { PROFILE_FIELDS, type Exercise, type Group, type Profile } from '@/lib/training'
import NotificationsTab from '@/components/office/NotificationsTab'
import ScoutingData from '@/components/office/scouting/ScoutingData'
import { part } from '@/lib/part'

const ReportBuilder = part(() => import('@/components/office/scouting/report/ReportBuilder').then((m) => m.default), { inline: true })

const SECTIONS = [
  {
    key: 'schedule',
    label: 'Schedule',
    subs: [
      { key: 'schedule', label: 'Calendar' },
      { key: 'practices', label: 'Practice Plans' },
      { key: 'attendance', label: 'Attendance' },
      { key: 'rsvps', label: 'RSVPs' },
    ],
  },
  {
    key: 'training',
    label: 'Training',
    subs: [
      { key: 'assignments', label: 'Assignments' },
      { key: 'programs', label: 'Programs' },
      { key: 'templates', label: 'Workouts' },
      { key: 'progressions', label: 'Progressions' },
      { key: 'drills', label: 'Drills' },
      { key: 'workouts', label: 'Daily' },
    ],
  },
  {
    key: 'players',
    label: 'Players',
    subs: [
      { key: 'roster', label: 'Roster' },
      { key: 'plans', label: 'Player Plans' },
      { key: 'data', label: 'Player Data' },
      { key: 'gamestats', label: 'Game Stats' },
      { key: 'rapsodo', label: 'Rapsodo' },
    ],
  },
  {
    key: 'scouting',
    label: 'Scouting',
    subs: [
      { key: 'scout_offense', label: 'Offensive Scouting' },
      { key: 'scout_defense', label: 'Defensive Positioning' },
      { key: 'scout_pitching', label: 'Pitching Scouting' },
      { key: 'scout_data', label: 'Data' },
    ],
  },
  {
    key: 'content',
    label: 'Content',
    subs: [
      { key: 'dow', label: 'Drill of the Week' },
      { key: 'thought', label: 'Thought of the Week' },
      { key: 'graphics', label: 'Graphics' },
      { key: 'notifications', label: 'Notifications' },
      { key: 'import', label: 'Videos & Import' },
    ],
  },
] as const
type TabKey = (typeof SECTIONS)[number]['subs'][number]['key']
const ALL_KEYS = SECTIONS.flatMap((s) => s.subs.map((x) => x.key as string))
const sectionOf = (k: TabKey) => SECTIONS.find((s) => s.subs.some((x) => x.key === k))!
const MAIN = SECTIONS.map((s) => ({ key: s.key, label: s.label }))
/** Hick's law: Training shows 3 everyday tabs + Library; the library pieces sit one level down */
const LIBRARY: TabKey[] = ['progressions', 'drills', 'workouts']
const LIB_LABEL: Record<string, string> = { progressions: 'Progressions', drills: 'Drills', workouts: 'Daily' }
/** Last Office tab this browser session, so coming back (e.g. from a print view) lands where you were */
const TAB_KEY = 'generals.officeTab'

export default function CoachOfficePage() {
  const { isCoach } = useProfile()
  const [tab, setTabRaw] = useState<TabKey>('assignments')
  const lastSub = useRef<Record<string, TabKey>>({})
  const lastLib = useRef<TabKey>('progressions')
  const setTab = (k: TabKey) => {
    lastSub.current[sectionOf(k).key] = k
    if (LIBRARY.includes(k)) lastLib.current = k
    setTabRaw(k)
    try {
      sessionStorage.setItem(TAB_KEY, k)
    } catch {}
  }
  const section = sectionOf(tab)
  const pickTab = (k: TabKey) => {
    setDeep({})
    setOpenEventId(null)
    setTab(k)
  }
  const goSection = (key: string) => {
    setDeep({})
    setOpenEventId(null)
    const sec = SECTIONS.find((s) => s.key === key)!
    setTab(lastSub.current[key] || (sec.subs[0].key as TabKey))
  }
  const [groups, setGroups] = useState<Group[]>([])
  const [players, setPlayers] = useState<Profile[]>([])
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [reload, setReload] = useState(0)
  const refresh = useCallback(() => setReload((n) => n + 1), [])
  const [openEventId, setOpenEventId] = useState<number | null>(null)
  const [planPlayer, setPlanPlayer] = useState<string | null>(null)
  const [deep, setDeep] = useState<{ sub?: string; workout?: number; date?: string; program?: number }>({})
  const [rosterSub, setRosterSub] = useState<'players' | 'coaches' | 'groups' | 'sandbox' | 'transfer'>('players')
  useSubnav(MAIN, section.key, goSection)

  // Deep links, e.g. /office?tab=practices&event=12 from the Day plan
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const t = q.get('tab')
    if (t === 'groups' || t === 'sandbox' || t === 'coaches' || t === 'transfer') {
      setTab('roster')
      setRosterSub(t)
    } else if (t === 'drills' && ['progressions', 'programs', 'dow', 'import'].includes(q.get('sub') || '')) setTab(q.get('sub') as TabKey)
    else if (t && ALL_KEYS.includes(t)) setTab(t as TabKey)
    else if (!t) {
      try {
        const last = sessionStorage.getItem(TAB_KEY)
        if (last && ALL_KEYS.includes(last)) setTab(last as TabKey)
      } catch {}
    }
    const pl = q.get('player')
    if (pl) setPlanPlayer(pl)
    const ev = Number(q.get('event'))
    if (ev) setOpenEventId(ev)
    setDeep({ sub: q.get('sub') || undefined, workout: Number(q.get('workout')) || undefined, date: q.get('date') || undefined, program: Number(q.get('program')) || undefined })
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  useEffect(() => {
    if (!isCoach) return
    const supabase = createClient()
    let cancelled = false
    Promise.all([
      supabase.from('team_groups').select('*').order('sort_order').order('name'),
      supabase.from('profiles').select(PROFILE_FIELDS).eq('role', 'player').order('full_name'),
      supabase.from('exercises').select('*').order('name'),
    ]).then(([g, p, e]) => {
      if (cancelled) return
      setGroups((g.data as Group[]) || [])
      setPlayers((p.data as Profile[]) || [])
      setExercises((e.data as Exercise[]) || [])
    })
    return () => {
      cancelled = true
    }
  }, [isCoach, reload])

  if (!isCoach) return <EmptyState title="Coaches only" />

  return (
    <div>
      <div className="lg:hidden">
        <PageTitle title="Coach Office" subtitle="Build the program. You’re in control." />
      </div>
      <div data-still className="grid grid-cols-5 gap-1 p-1 rounded-2xl bg-slate-100 mb-3 lg:hidden">
        {MAIN.map((t) => (
          <button key={t.key} type="button" onClick={() => slideTab(MAIN.map((m) => m.key), section.key, t.key, goSection)} className={`min-h-11 rounded-xl text-[11px] font-extrabold cursor-pointer ${section.key === t.key ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {section.key === 'training' ? (
        <>
          <SubTabs<TabKey | 'library'>
            tabs={[...section.subs.filter((x) => !LIBRARY.includes(x.key as TabKey)).map((x) => ({ key: x.key as TabKey, label: x.label })), { key: 'library', label: 'Library' }]}
            active={LIBRARY.includes(tab) ? 'library' : tab}
            onChange={(k) => pickTab(k === 'library' ? (LIBRARY.includes(lastLib.current) ? lastLib.current : 'progressions') : k)}
          />
          {LIBRARY.includes(tab) && (
            <div data-still className="-mt-2 mb-4 inline-flex rounded-full bg-slate-100 p-1 gap-1">
              {LIBRARY.map((k) => (
                <button key={k} type="button" onClick={() => slideTab(LIBRARY, tab, k, pickTab)} className={`min-h-9 px-3.5 rounded-full text-xs font-extrabold cursor-pointer ${tab === k ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
                  {LIB_LABEL[k]}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <SubTabs<TabKey> tabs={section.subs.map((x) => ({ key: x.key as TabKey, label: x.label }))} active={tab} onChange={pickTab} />
      )}
      {tab === 'schedule' && <ScheduleTab groups={groups} openEventId={openEventId} />}
      {tab === 'rsvps' && <RsvpsTab groups={groups} />}
      {tab === 'assignments' && (
        <AssignmentsTab exercises={exercises} onOpenLibrary={(s) => pickTab(s)} />
      )}
      {tab === 'workouts' && <WorkoutsTab groups={groups} exercises={exercises} openWorkoutId={deep.workout} openDate={deep.date} key={`w${deep.workout || ''}`} />}
      {tab === 'plans' && <PlayerPlansTab initialPlayer={planPlayer} />}
      {tab === 'practices' && <PracticePlansTab openEventId={openEventId} />}
      {tab === 'notifications' && <NotificationsTab />}
      {tab === 'attendance' && <AttendanceTab players={players} groups={groups} />}
      {tab === 'roster' && <RosterArea initial={rosterSub} onChanged={refresh} />}
      {tab === 'data' && <PlayerDataTab players={players} initialPlayer={planPlayer} initialSub={deep.sub} key={`p${planPlayer || ''}`} />}
      {(tab === 'drills' || tab === 'progressions' || tab === 'programs' || tab === 'dow' || tab === 'import') && <DrillLibrary onChanged={refresh} only={tab} key={`${tab}${deep.program || ''}`} openProgramId={deep.program} />}
      {tab === 'templates' && <TemplatesTab />}
      {tab === 'thought' && <ThoughtTab />}
      {tab === 'graphics' && <GraphicsTab />}
      {tab === 'gamestats' && <GameStatsImport players={players} />}
      {tab === 'rapsodo' && <RapsodoImport />}
      {tab === 'scout_data' && <ScoutingData />}
      {tab === 'scout_offense' && <ReportBuilder kind="offense" key="offense" />}
      {tab === 'scout_defense' && <ReportBuilder kind="defense" key="defense" />}
      {tab === 'scout_pitching' && <EmptyState title="Coming next" body="Pitching Scouting charts are next." />}
    </div>
  )
}
