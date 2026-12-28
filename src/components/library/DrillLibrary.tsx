'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { SubTabs } from '@/components/office/roster/shared'
import type { Drill, Folder, Progression } from '@/lib/library'
import { duplicateDrill, duplicateProgression } from '@/lib/duplicate'
import LibraryTree, { type TreeItem } from './LibraryTree'
import DrillSheet from './DrillSheet'
import ProgressionSheet from './ProgressionSheet'
import ImportPanel from './ImportPanel'
import ProgramsPanel from './ProgramsPanel'
import DrillOfWeekPanel from './DrillOfWeekPanel'

export type LibrarySub = 'drills' | 'progressions' | 'programs' | 'dow' | 'import'
type Sub = LibrarySub

/** Coach Office → Drills: folder-based drill and progression library with in-app videos. */
export default function DrillLibrary({ onChanged, initialSub, only, openProgramId }: { onChanged: () => void; initialSub?: string; only?: Sub; openProgramId?: number }) {
  const [subState, setSub] = useState<Sub>((['drills', 'progressions', 'programs', 'dow', 'import'] as string[]).includes(initialSub || '') ? (initialSub as Sub) : 'drills')
  const sub = only || subState
  const [folders, setFolders] = useState<Folder[]>([])
  const [drills, setDrills] = useState<Drill[]>([])
  const [progs, setProgs] = useState<(Progression & { n: number })[]>([])
  const [newFolderId, setNewFolderId] = useState<number | null>(null)
  const [startEdit, setStartEdit] = useState(false)
  const [openDrill, setOpenDrill] = useState<Drill | 'new' | null>(null)
  const [openProg, setOpenProg] = useState<Progression | 'new' | null>(null)
  const [version, setVersion] = useState(0)
  const [loaded, setLoaded] = useState(false)
  /** how many progressions use each drill that has no video, so the most used get fixed first */
  const [usedIn, setUsedIn] = useState<Map<number, number>>(new Map())

  useEffect(() => {
    const sb = createClient()
    let cancelled = false
    Promise.all([
      sb.from('library_folders').select('*').order('sort_order'),
      sb.from('exercises').select('*').order('name'),
      // one player's own throwing list lives on the Throwing Board, not here
      sb.from('progressions').select('*, progression_items(count)').or('source.is.null,source.neq.throwing_own').order('name'),
    ]).then(([f, d, p]) => {
      if (cancelled) return
      setFolders((f.data as Folder[]) || [])
      setDrills(((d.data as Drill[]) || []).map((x) => ({ ...x, tags: x.tags || [] })))
      setProgs(((p.data as (Progression & { progression_items: { count: number }[] })[]) || []).map((x) => ({ ...x, n: x.progression_items?.[0]?.count ?? 0 })))
      setLoaded(true)
    })
    sb.from('exercises').select('id, progression_items(count)').is('video_url', null).then(({ data }) => {
      if (!cancelled && data) setUsedIn(new Map((data as unknown as { id: number; progression_items: { count: number }[] }[]).map((x) => [x.id, x.progression_items?.[0]?.count ?? 0])))
    })
    return () => {
      cancelled = true
    }
  }, [version])

  const refresh = useCallback(() => {
    setVersion((v) => v + 1)
    onChanged()
  }, [onChanged])


  const kind = sub === 'progressions' ? 'progression' : 'drill'
  const treeItems: TreeItem[] = kind === 'drill'
    ? drills.map((d) => ({ id: d.id, name: d.name, folder_id: d.folder_id, is_active: d.is_active !== false, sub: d.tags.slice(0, 3).join(', '), video: !!d.video_url, tags: d.tags, needsVideo: !d.video_url && !d.metric_key, used: usedIn.get(d.id) || 0 }))
    : progs.map((p) => ({ id: p.id, name: p.name, folder_id: p.folder_id, is_active: p.is_active, sub: [`${p.n} drills`, ...(p.tags || []).slice(0, 3)].join(' · '), tags: p.tags || [] }))

  return (
    <div>
      {!only && <SubTabs<Sub>
        tabs={[
          { key: 'drills', label: 'Drills', count: drills.filter((d) => d.is_active).length },
          { key: 'progressions', label: 'Progressions', count: progs.filter((p) => p.is_active).length },
          { key: 'programs', label: 'Programs' },
          { key: 'dow', label: 'Drill of the Week' },
          { key: 'import', label: 'Import & Videos' },
        ]}
        active={sub}
        onChange={setSub}
      />}
      {!loaded ? (
        <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />
      ) : sub === 'dow' ? (
        <DrillOfWeekPanel drills={drills.filter((d) => d.is_active !== false).map((d) => ({ id: d.id, name: d.name }))} />
      ) : sub === 'programs' ? (
        <ProgramsPanel progressions={progs.filter((p) => p.is_active).map((p) => ({ id: p.id, name: p.name }))} onChanged={refresh} openProgramId={openProgramId} />
      ) : sub === 'import' ? (
        <ImportPanel drills={drills} onChanged={refresh} />
      ) : (
        <LibraryTree
          key={kind}
          kind={kind}
          folders={folders}
          items={treeItems}
          onOpen={(id, edit) => {
            setStartEdit(edit)
            if (kind === 'drill') setOpenDrill(drills.find((d) => d.id === id) || null)
            else setOpenProg(progs.find((p) => p.id === id) || null)
          }}
          onNew={(folderId) => {
            setNewFolderId(folderId)
            setStartEdit(true)
            if (kind === 'drill') setOpenDrill('new')
            else setOpenProg('new')
          }}
          onFoldersChanged={refresh}
          onItemsChanged={refresh}
          onDuplicate={async (id) => {
            try {
              if (kind === 'drill') {
                const c = (await duplicateDrill(id)) as unknown as Drill
                setStartEdit(true)
                setOpenDrill({ ...c, tags: c.tags || [] })
              } else {
                const c = (await duplicateProgression(id)) as unknown as Progression
                setStartEdit(true)
                setOpenProg({ ...c, tags: c.tags || [] } as typeof progs[number])
              }
              refresh()
            } catch (e) {
              window.alert((e as Error).message)
            }
          }}
        />
      )}

      {openDrill && <DrillSheet key={openDrill === 'new' ? 'new' : openDrill.id} drill={openDrill === 'new' ? null : openDrill} defaultFolder={newFolderId} startEditing={startEdit} folders={folders} onClose={() => setOpenDrill(null)} onChanged={refresh} onDuplicated={(c) => (setStartEdit(true), setOpenDrill(c))} version={version} onOpenProgression={(id) => { const p = progs.find((x) => x.id === id); if (p) { setStartEdit(false); setOpenProg(p) } }} />}
      {openProg && <ProgressionSheet key={openProg === 'new' ? 'new' : openProg.id} progression={openProg === 'new' ? null : openProg} defaultFolder={newFolderId} startEditing={startEdit} drills={drills} folders={folders} onClose={() => setOpenProg(null)} onChanged={refresh} onDuplicated={(c) => (setStartEdit(true), setOpenProg(c as typeof progs[number]))} />}
    </div>
  )
}
