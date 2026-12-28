'use client'

import { useScreen } from '@/lib/backNav'
import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { PROFILE_FIELDS, type Group, type Profile } from '@/lib/training'
import { SubTabs, type Member } from './shared'
import PeoplePanel from './PeoplePanel'
import GroupsPanel from './GroupsPanel'
import SandboxPanel from './SandboxPanel'
import ImportExportPanel from './ImportExportPanel'
import LoginsPanel from './LoginsPanel'
import AllSignIns from './AllSignIns'
import ParentAccountsPanel from './ParentAccountsPanel'

type Sub = 'players' | 'coaches' | 'parents' | 'groups' | 'sandbox' | 'transfer' | 'logins'

/** Coach Office → Roster: players, coaches, groups & tags, and the sandbox roster builder. */
export default function RosterArea({ initial = 'players', onChanged }: { initial?: Sub; onChanged: () => void }) {
  const [sub, setSub] = useScreen<Sub>('office.roster', initial)
  const [people, setPeople] = useState<Profile[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [loaded, setLoaded] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (initial !== 'players') setSub(initial, { replace: true })
  }, [initial, setSub])

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    Promise.all([
      supabase.from('profiles').select(PROFILE_FIELDS).in('role', ['player', 'coach']).order('full_name'),
      supabase.from('team_groups').select('*').order('sort_order').order('name'),
      supabase.from('group_members').select('group_id, athlete_id'),
    ]).then(([p, g, m]) => {
      if (cancelled) return
      setPeople((p.data as Profile[]) || [])
      setGroups((g.data as Group[]) || [])
      setMembers((m.data as Member[]) || [])
      setLoaded(true)
    })
    return () => {
      cancelled = true
    }
  }, [version])

  const reload = useCallback(() => {
    setVersion((v) => v + 1)
    onChanged()
  }, [onChanged])

  const players = people.filter((p) => p.role === 'player')
  const coaches = people.filter((p) => p.role === 'coach')

  return (
    <div>
      <SubTabs<Sub>
        tabs={[
          { key: 'players', label: 'Players', count: players.filter((p) => p.is_active && !p.is_demo).length },
          { key: 'coaches', label: 'Coaches', count: coaches.length },
          { key: 'parents', label: 'Parents' },
          { key: 'groups', label: 'Groups & Tags', count: groups.length },
          { key: 'sandbox', label: 'Sandbox' },
          { key: 'logins', label: 'Logins', count: people.filter((p) => p.is_active && !p.is_demo && p.has_login === false).length },
          { key: 'transfer', label: 'Import / Export' },
        ]}
        active={sub}
        onChange={setSub}
      />
      {!loaded ? (
        <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />
      ) : sub === 'players' ? (
        <PeoplePanel role="player" people={players} groups={groups} members={members} onChanged={reload} />
      ) : sub === 'coaches' ? (
        <PeoplePanel role="coach" people={coaches} groups={groups} members={members} onChanged={reload} />
      ) : sub === 'parents' ? (
        <ParentAccountsPanel players={players} />
      ) : sub === 'groups' ? (
        <GroupsPanel people={people} groups={groups} members={members} onChanged={reload} />
      ) : sub === 'logins' ? (
        <>
          <LoginsPanel people={people} onChanged={reload} />
          <AllSignIns people={people} />
        </>
      ) : sub === 'transfer' ? (
        <ImportExportPanel people={people} groups={groups} members={members} onChanged={reload} />
      ) : (
        <SandboxPanel people={players} groups={groups} members={members} onChanged={reload} />
      )}
    </div>
  )
}
