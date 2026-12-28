'use client'

import { useEffect, useState } from 'react'
import { ChevronRight, Layers } from 'lucide-react'
import { SectionLabel } from '@/components/ui'
import { folderPath, type Folder } from '@/lib/library'
import { createClient } from '@/lib/supabase'

type Prog = { id: number; name: string; folder_id: number | null; is_active: boolean }
type Row = Prog & { times: number }

/** Every progression this drill is in. Tap one to open it. */
export default function DrillProgressions({ drillId, folders, onOpen, version }: { drillId: number; folders: Folder[]; onOpen?: (id: number) => void; version?: number }) {
  const [rows, setRows] = useState<Row[] | 'error' | null>(null)
  useEffect(() => {
    let off = false
    createClient()
      .from('progression_items')
      .select('progressions(id, name, folder_id, is_active)')
      .eq('exercise_id', drillId)
      .then(({ data, error }) => {
        if (off) return
        if (error || !data) return setRows('error')
        const by = new Map<number, Row>()
        for (const { progressions: p } of data as unknown as { progressions: Prog | null }[]) if (p) by.set(p.id, { ...p, times: (by.get(p.id)?.times ?? 0) + 1 })
        setRows([...by.values()].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name)))
      })
    return () => {
      off = true
    }
  }, [drillId, version])
  const n = Array.isArray(rows) ? rows.length : 0
  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-5">
      <SectionLabel>{n ? `In ${n} Progression${n === 1 ? '' : 's'}` : 'Progressions'}</SectionLabel>
      {!Array.isArray(rows) || !rows.length ? (
        <p className="mt-1.5 text-sm font-semibold text-slate-500">{rows === null ? 'Loading…' : rows === 'error' ? 'Couldn’t load. Check your connection.' : 'Not in any progression yet.'}</p>
      ) : (
        <ul className="mt-1 divide-y divide-slate-100">
          {rows.map((r) => {
            const sub = [folderPath(folders, r.folder_id), r.times > 1 && `${r.times} times`, !r.is_active && 'Archived'].filter(Boolean).join(' · ')
            return (
              <li key={r.id}>
                <button type="button" disabled={!onOpen} onClick={() => onOpen?.(r.id)} className="w-full min-h-12 py-2 flex items-center gap-3 text-left cursor-pointer disabled:cursor-default">
                  <Layers className="w-5 h-5 text-[#1746b8] shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-extrabold text-slate-900 leading-tight break-words">{r.name}</span>
                    {sub && <span className="block text-xs font-semibold text-slate-500">{sub}</span>}
                  </span>
                  {onOpen && <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
