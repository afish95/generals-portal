'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronRight, Folder as FolderIcon, Layers, PlayCircle, Search, Target } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { CloseX } from '@/components/ui'
import type { Folder } from '@/lib/library'
import { FOLDER_COLORS } from './LibraryTree'
import VideoEmbed, { VideoThumb } from './VideoEmbed'

export type PickKind = 'drill' | 'progression' | 'workout'
export type Picked = { kind: 'exercise' | 'script' | 'progression' | 'workout'; id: number; name: string }
type Item = { kind: Picked['kind']; id: number; name: string; folder: string; sub: string; video?: string | null; notes?: string | null }

const TITLE: Record<PickKind, string> = { drill: 'Pin Drills', progression: 'Pin Progressions', workout: 'Pin Workouts' }
const NOUN: Record<PickKind, string> = { drill: 'Drill', progression: 'Progression', workout: 'Workout' }
const KIND_FOLDER: Record<string, string> = { throwing: 'Throwing Workouts', hitting: 'Hitting Workouts', catching: 'Catching Workouts', lifting: 'Lifting Workouts', general: 'General Workouts' }

/**
 * Full-screen library picker with the folder tree, search and video previews (drills).
 * Tap a row to select it; ▶ previews the drill's video in place. Bullpen tools sit in their own folder in the drill picker.
 */
export default function LibraryPicker({
  kind,
  selected,
  tools = [],
  onDone,
  onClose,
}: {
  kind: PickKind
  selected: Picked[]
  /** Bullpen tools to offer in the drill picker */
  tools?: { id: number; name: string }[]
  onDone: (picked: Picked[]) => void
  onClose: () => void
}) {
  useBackClose(onClose)
  const [items, setItems] = useState<Item[] | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [preview, setPreview] = useState<string | null>(null)
  const [sel, setSel] = useState<Map<string, Picked>>(() => new Map(selected.map((p) => [`${p.kind}|${p.id}`, p])))

  useEffect(() => {
    const sb = createClient()
    let live = true
    ;(async () => {
      if (kind === 'workout') {
        const { data } = await sb.from('workout_templates').select('id, name, kind, intent').order('name')
        if (!live) return
        setItems(((data as { id: number; name: string; kind: string; intent: string | null }[]) || []).map((w) => ({ kind: 'workout', id: w.id, name: w.name, folder: KIND_FOLDER[w.kind] || 'Workouts', sub: w.intent ? `${w.intent[0].toUpperCase()}${w.intent.slice(1)} intent` : '' })))
        return
      }
      const fk = kind === 'drill' ? 'drill' : 'progression'
      const [f, rows] = await Promise.all([
        sb.from('library_folders').select('*').eq('kind', fk).order('sort_order'),
        kind === 'drill'
          ? sb.from('exercises').select('id, name, folder_id, is_active, video_url, notes, tags').eq('is_active', true).order('name')
          : sb.from('progressions').select('id, name, folder_id, is_active, tags, progression_items(count)').eq('is_active', true).order('name'),
      ])
      if (!live) return
      const fl = (f.data as Folder[]) || []
      setFolders(fl)
      const byId = new Map(fl.map((x) => [x.id, x]))
      const path = (id: number | null) => {
        const parts: string[] = []
        let cur = id != null ? byId.get(id) : undefined
        for (let g = 0; cur && g < 10; g++) {
          parts.unshift(cur.name)
          cur = cur.parent_id != null ? byId.get(cur.parent_id) : undefined
        }
        return parts.join(' / ') || 'Unfiled'
      }
      const list: Item[] = ((rows.data as Record<string, unknown>[]) || []).map((r) => ({
        kind: kind === 'drill' ? 'exercise' : 'progression',
        id: r.id as number,
        name: r.name as string,
        folder: path((r.folder_id as number | null) ?? null),
        sub: kind === 'drill' ? ((r.tags as string[] | null) || []).slice(0, 3).join(' · ') : `${(r.progression_items as { count: number }[] | null)?.[0]?.count ?? 0} drills${(r.tags as string[] | null)?.length ? ` · ${(r.tags as string[]).slice(0, 2).join(' · ')}` : ''}`,
        video: (r.video_url as string | null) ?? null,
        notes: (r.notes as string | null) ?? null,
      }))
      if (kind === 'drill' && tools.length) list.unshift(...tools.map((t) => ({ kind: 'script' as const, id: t.id, name: t.name, folder: 'Bullpen Tools', sub: 'Guided bullpen' })))
      setItems(list)
    })()
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind])

  const colorOf = useMemo(() => {
    const top = new Map<string, string>()
    folders.filter((f) => f.parent_id == null).forEach((f, i) => top.set(f.name, f.color || ['red', 'teal', 'pink', 'amber', 'blue', 'violet', 'green', 'gray'][i % 8]))
    return (path: string) => FOLDER_COLORS.find((c) => c.key === top.get(path.split(' / ')[0]))?.text || 'text-amber-500'
  }, [folders])

  const groups = useMemo(() => {
    const m = new Map<string, Item[]>()
    for (const it of items || []) m.set(it.folder, [...(m.get(it.folder) || []), it])
    return [...m.entries()].sort((a, b) => (a[0] === 'Bullpen Tools' ? -1 : b[0] === 'Bullpen Tools' ? 1 : a[0] === 'Unfiled' ? 1 : b[0] === 'Unfiled' ? -1 : a[0].localeCompare(b[0])))
  }, [items])
  const needle = q.trim().toLowerCase()
  const hits = needle ? (items || []).filter((i) => i.name.toLowerCase().includes(needle) || i.sub.toLowerCase().includes(needle) || i.folder.toLowerCase().includes(needle)) : null

  const toggle = (it: Item) =>
    setSel((cur) => {
      const n = new Map(cur)
      const k = `${it.kind}|${it.id}`
      if (n.has(k)) n.delete(k)
      else n.set(k, { kind: it.kind, id: it.id, name: it.name })
      return n
    })

  const row = (it: Item, showFolder: boolean) => {
    const k = `${it.kind}|${it.id}`
    const on = sel.has(k)
    return (
      <li key={k}>
        <div className={`flex items-center gap-2.5 px-3 py-2 ${on ? 'bg-blue-50' : ''}`}>
          <button type="button" onClick={() => toggle(it)} className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer" aria-pressed={on}>
            <span className={`w-6 h-6 shrink-0 rounded-full border-2 flex items-center justify-center ${on ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'border-slate-300'}`}>{on && <Check className="w-3.5 h-3.5" strokeWidth={3} />}</span>
            {it.kind === 'exercise' ? (
              <VideoThumb url={it.video} className="w-16 h-10" />
            ) : (
              <span className="w-16 h-10 shrink-0 rounded-md bg-slate-100 flex items-center justify-center text-[#1746b8]">
                {it.kind === 'progression' ? <Layers className="w-4 h-4" /> : <Target className="w-4 h-4" />}
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-sm font-bold text-slate-900 truncate">{it.name}</span>
              <span className="block text-[11px] font-semibold text-slate-400 truncate">{showFolder ? it.folder : it.sub || ' '}</span>
            </span>
          </button>
          {it.kind === 'exercise' && it.video && (
            <button type="button" onClick={() => setPreview(preview === k ? null : k)} aria-label={`Preview ${it.name}`} className="gen-hit p-1.5 rounded-lg text-[#1746b8] cursor-pointer">
              <PlayCircle className="w-5 h-5" />
            </button>
          )}
        </div>
        {preview === k && (
          <div className="px-3 pb-3 space-y-1.5">
            <VideoEmbed url={it.video} title={it.name} />
            {it.notes && <p className="text-xs font-medium text-slate-600 whitespace-pre-line">{it.notes}</p>}
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="gen-wipe-up fixed inset-0 lg:left-[var(--side-w,220px)] z-[60] bg-[#f3f5f9] flex flex-col">
      <div className="bg-white border-b border-slate-200" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="max-w-2xl mx-auto px-4 py-2 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-[17px] font-bold text-slate-900">{TITLE[kind]}</div>
            <div className="text-[13px] font-medium text-slate-500">{sel.size} selected</div>
          </div>
          <CloseX onClick={onClose} />
        </div>
        <div className="max-w-2xl mx-auto px-4 pb-2.5">
          <label className="flex items-center gap-2 h-10 px-3 rounded-xl bg-slate-100">
            <Search className="w-4 h-4 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${NOUN[kind].toLowerCase()}s, tags, folders…`} className="flex-1 min-w-0 bg-transparent text-sm font-semibold outline-none" />
          </label>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-3 py-3 pb-32">
          {items === null ? (
            <div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-12 rounded-xl bg-white/70 animate-pulse" />)}</div>
          ) : hits ? (
            <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
              <div className="px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{hits.length} result{hits.length === 1 ? '' : 's'}</div>
              <ul className="divide-y divide-slate-100">{hits.slice(0, 120).map((it) => row(it, true))}</ul>
            </section>
          ) : (
            <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden divide-y divide-slate-100">
              {groups.map(([name, list]) => {
                const isOpen = open.has(name)
                const picked = list.filter((it) => sel.has(`${it.kind}|${it.id}`)).length
                return (
                  <div key={name}>
                    <button
                      type="button"
                      onClick={() => setOpen((cur) => { const n = new Set(cur); if (n.has(name)) n.delete(name); else n.add(name); return n })}
                      className="w-full flex items-center gap-2 px-3 py-3 text-left cursor-pointer"
                      aria-expanded={isOpen}
                    >
                      <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                      <FolderIcon className={`w-5 h-5 ${name === 'Bullpen Tools' ? 'text-[#1746b8]' : colorOf(name)}`} fill="currentColor" fillOpacity={0.2} />
                      <span className="flex-1 min-w-0 text-sm font-extrabold text-slate-800 truncate">{name}</span>
                      {picked > 0 && <span className="px-1.5 rounded-full bg-[#1746b8] text-white text-[10px] font-black">{picked}</span>}
                      <span className="text-[11px] font-bold text-slate-400">{list.length}</span>
                    </button>
                    {isOpen && <ul className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/40">{list.map((it) => row(it, false))}</ul>}
                  </div>
                )
              })}
              {!groups.length && <p className="p-4 text-sm text-slate-500">Nothing in the library yet.</p>}
            </section>
          )}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-white/95 backdrop-blur border-t border-slate-200" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}>
        <div className="max-w-2xl mx-auto px-4 pt-3">
          <button type="button" onClick={() => onDone([...sel.values()])} className="w-full h-12 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">
            Save {sel.size} {NOUN[kind]}{sel.size === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  )
}
