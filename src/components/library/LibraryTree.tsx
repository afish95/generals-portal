'use client'

import { CloseX } from '@/components/ui'
import { useMemo, useState } from 'react'
import { Copy as CopyIcon, EyeOff, Archive, ArchiveRestore, ChevronDown, ChevronRight, Folder as FolderIcon, FolderInput, FolderPlus, Inbox, Layers, Move, Pencil, PlayCircle, Plus, Search, Trash2, VideoOff } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { inputClass } from '@/components/ui'
import { folderPath, subtree, type Folder, type FolderKind } from '@/lib/library'
import ActionSheet from './ActionSheet'

export type TreeItem = { id: number; name: string; folder_id: number | null; is_active: boolean; sub: string; video?: boolean; tags?: string[]; /** a drill (not a scored test like Mound Velo) with no video */ needsVideo?: boolean; /** progressions using it */ used?: number }

/** Folder colors coaches can pick (stored by key in library_folders.color) */
export const FOLDER_COLORS: { key: string; label: string; text: string; bg: string }[] = [
  { key: 'red', label: 'Red', text: 'text-red-500', bg: 'bg-red-500' },
  { key: 'orange', label: 'Orange', text: 'text-orange-500', bg: 'bg-orange-500' },
  { key: 'amber', label: 'Yellow', text: 'text-amber-500', bg: 'bg-amber-500' },
  { key: 'green', label: 'Green', text: 'text-emerald-500', bg: 'bg-emerald-500' },
  { key: 'teal', label: 'Teal', text: 'text-teal-500', bg: 'bg-teal-500' },
  { key: 'blue', label: 'Blue', text: 'text-blue-500', bg: 'bg-blue-500' },
  { key: 'indigo', label: 'Indigo', text: 'text-indigo-600', bg: 'bg-indigo-600' },
  { key: 'violet', label: 'Purple', text: 'text-violet-500', bg: 'bg-violet-500' },
  { key: 'pink', label: 'Pink', text: 'text-pink-500', bg: 'bg-pink-500' },
  { key: 'gray', label: 'Gray', text: 'text-slate-400', bg: 'bg-slate-400' },
]
const AUTO = ['red', 'teal', 'pink', 'amber', 'blue', 'violet', 'green', 'gray']

/**
 * VeloBeam-style library list: folders with a chevron to open them in place and a ⋯ menu
 * (Add, New Subfolder, Edit, Move, Delete); every drill/progression has its own ⋯ (Edit, Move to Folder, Archive).
 */
export default function LibraryTree({
  kind,
  folders,
  items,
  onOpen,
  onNew,
  onFoldersChanged,
  onItemsChanged,
  onDuplicate,
}: {
  /** ⋮ → Duplicate */
  onDuplicate?: (id: number) => void
  kind: FolderKind
  folders: Folder[]
  items: TreeItem[]
  onOpen: (id: number, edit: boolean) => void
  onNew: (folderId: number | null) => void
  onFoldersChanged: () => void
  onItemsChanged: () => void
}) {
  const noun = kind === 'drill' ? 'Drill' : 'Progression'
  const table = kind === 'drill' ? 'exercises' : 'progressions'
  const [query, setQuery] = useState('')
  const [archived, setArchived] = useState(false)
  const [tagSel, setTagSel] = useState<Set<string>>(new Set())
  const [allTags, setAllTags] = useState(false)
  /** only drills with no video, most used first */
  const [noVideo, setNoVideo] = useState(false)
  const [sort, setSort] = useState<'folder' | 'name' | 'recent'>('folder')
  const [open, setOpen] = useState<Set<number>>(new Set())
  const [folderMenu, setFolderMenu] = useState<Folder | null>(null)
  const [itemMenu, setItemMenu] = useState<TreeItem | null>(null)
  const [moving, setMoving] = useState<{ type: 'folder'; f: Folder } | { type: 'item'; it: TreeItem } | null>(null)
  const [overId, setOverId] = useState<number | null>(null)
  // Folder name + color form (new folder, new subfolder, or edit)
  const [form, setForm] = useState<{ id: number | null; parent: number | null; name: string; color: string } | null>(null)
  const sb = () => createClient()

  const mine = useMemo(() => folders.filter((f) => f.kind === kind), [folders, kind])
  const kids = (pid: number | null) => mine.filter((f) => f.parent_id === pid).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
  const active = items.filter((x) => x.is_active)
  const countIn = (id: number) => {
    const ids = subtree(mine, id)
    return active.filter((x) => x.folder_id != null && ids.has(x.folder_id)).length
  }
  // A folder's own color, else its parent's, else an automatic one for top-level folders
  const colorKey = (f: Folder): string => {
    let cur: Folder | undefined = f
    for (let g = 0; cur && g < 20; g++) {
      if (cur.color) return cur.color
      if (cur.parent_id == null) break
      cur = mine.find((x) => x.id === cur!.parent_id)
    }
    const i = kids(null).findIndex((x) => x.id === (cur || f).id)
    return AUTO[(i < 0 ? 7 : i) % AUTO.length]
  }
  const topColor = (f: Folder) => (FOLDER_COLORS.find((c) => c.key === colorKey(f)) || FOLDER_COLORS[9]).text
  const toggle = (id: number) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const expand = (id: number | null) => {
    if (id == null) return
    setOpen((s) => {
      const n = new Set(s)
      let cur: Folder | undefined = mine.find((f) => f.id === id)
      for (let g = 0; cur && g < 20; g++) (n.add(cur.id), (cur = mine.find((f) => f.id === cur!.parent_id)))
      return n
    })
  }

  // ----- Folder actions -----
  const newFolder = (parent: number | null) => {
    const p = parent != null ? mine.find((f) => f.id === parent) : null
    setForm({ id: null, parent, name: '', color: p ? colorKey(p) : AUTO[kids(null).length % AUTO.length] })
  }
  const renameFolder = (f: Folder) => setForm({ id: f.id, parent: f.parent_id, name: f.name, color: colorKey(f) })
  const saveForm = async () => {
    if (!form || !form.name.trim()) return
    const name = form.name.trim()
    if (form.id == null) {
      const { data, error } = await sb().from('library_folders').insert({ kind, parent_id: form.parent, name, color: form.color, sort_order: kids(form.parent).length }).select('id').single()
      if (error) return window.alert(error.message)
      expand(form.parent)
      if (data) setOpen((s) => new Set([...s, (data as { id: number }).id]))
    } else {
      const { error } = await sb().from('library_folders').update({ name, color: form.color }).eq('id', form.id)
      if (error) return window.alert(error.message)
    }
    setForm(null)
    onFoldersChanged()
  }
  const deleteFolder = async (f: Folder) => {
    if (!window.confirm(`Delete "${f.name}"? Its ${noun.toLowerCase()}s and subfolders move up one level. Nothing else is deleted.`)) return
    await sb().from('library_folders').update({ parent_id: f.parent_id }).eq('parent_id', f.id)
    await sb().from(table).update({ folder_id: f.parent_id }).eq('folder_id', f.id)
    await sb().from('library_folders').delete().eq('id', f.id)
    onFoldersChanged()
    onItemsChanged()
  }
  // ----- Item actions -----
  const moveItemTo = async (id: number, folderId: number | null) => {
    await sb().from(table).update({ folder_id: folderId }).eq('id', id)
    expand(folderId)
    onItemsChanged()
  }
  const setItemActive = async (it: TreeItem, on: boolean) => {
    await sb().from(table).update({ is_active: on }).eq('id', it.id)
    onItemsChanged()
  }
  const pickMove = async (dest: number | null) => {
    if (!moving) return
    if (moving.type === 'folder') {
      await sb().from('library_folders').update({ parent_id: dest }).eq('id', moving.f.id)
      expand(dest)
      onFoldersChanged()
    } else await moveItemTo(moving.it.id, dest)
    setMoving(null)
  }

  const q = query.trim().toLowerCase()
  const itemRow = (it: TreeItem, depth: number, showPath = false) => (
    <div
      key={`i${it.id}`}
      draggable
      onDragStart={(e) => e.dataTransfer.setData('text/plain', String(it.id))}
      className={`flex items-center gap-2 pr-1 hover:bg-slate-50 ${it.is_active ? '' : 'opacity-60'}`}
      style={{ paddingLeft: 12 + depth * 18 }}
    >
      <button type="button" onClick={() => onOpen(it.id, noVideo)} className="flex-1 min-w-0 flex items-center gap-2.5 py-1.5 text-left cursor-pointer">
        {kind === 'drill' ? (
          <PlayCircle className={`w-5 h-5 shrink-0 ${it.video ? 'text-[#1746b8]' : 'text-slate-200'}`} aria-label={it.video ? 'Has video' : 'No video'} />
        ) : (
          <Layers className="w-5 h-5 shrink-0 text-[#1746b8]" />
        )}
        <div className="min-w-0">
          <div className="text-sm font-bold text-slate-900 truncate">{it.name}</div>
          <div className="text-[11px] font-semibold text-slate-400 truncate">{[showPath ? folderPath(folders, it.folder_id) || 'Unfiled' : null, noVideo ? (it.used ? `In ${it.used} progression${it.used === 1 ? '' : 's'}` : 'Not in a progression') : it.sub].filter(Boolean).join(' · ')}</div>
        </div>
      </button>
      {it.needsVideo && (noVideo ? <span className="shrink-0 text-xs font-extrabold text-[#1746b8]">Add</span> : <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-[10px] font-extrabold text-amber-900 whitespace-nowrap">No Video</span>)}
      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
      <button type="button" onClick={() => setItemMenu(it)} aria-label={`${it.name} options`} className="gen-hit w-9 h-9 shrink-0 rounded-full text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer text-lg font-black leading-none">
        ⋮
      </button>
    </div>
  )
  const folderRow = (f: Folder, depth: number): React.ReactNode => {
    const isOpen = open.has(f.id)
    const inside = active.filter((x) => x.folder_id === f.id)
    return (
      <div key={`f${f.id}`}>
        <div
          onDragOver={(e) => (e.preventDefault(), setOverId(f.id))}
          onDragLeave={() => setOverId(null)}
          onDrop={(e) => {
            setOverId(null)
            const id = Number(e.dataTransfer.getData('text/plain'))
            if (id) moveItemTo(id, f.id)
          }}
          className={`flex items-center gap-1 pr-1 ${overId === f.id ? 'bg-blue-50' : 'hover:bg-slate-50'}`}
          style={{ paddingLeft: 4 + depth * 18 }}
        >
          <button type="button" onClick={() => toggle(f.id)} className="flex-1 min-w-0 flex items-center gap-2 py-2.5 text-left cursor-pointer">
            {isOpen ? <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />}
            <FolderIcon className={`w-5 h-5 shrink-0 ${topColor(f)}`} />
            <span className="min-w-0 truncate text-sm font-extrabold text-slate-900">
              {f.name} <span className="font-bold text-slate-400">({countIn(f.id)})</span>
            </span>
          </button>
          <button type="button" onClick={() => setFolderMenu(f)} aria-label={`${f.name} options`} className="gen-hit w-9 h-9 shrink-0 rounded-full text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer text-lg font-black leading-none">
            ⋮
          </button>
        </div>
        {isOpen && (
          <div className="border-l border-slate-100" style={{ marginLeft: 14 + depth * 18 }}>
            {kids(f.id).map((c) => folderRow(c, 0))}
            <div className="gen-cols2">{inside.map((it) => itemRow(it, 0))}</div>
            {kids(f.id).length === 0 && inside.length === 0 && <p className="px-3 py-2 text-xs font-semibold text-slate-400">Empty folder</p>}
          </div>
        )}
      </div>
    )
  }

  // Folder picker for Move (a folder can't go inside itself)
  const blocked = moving?.type === 'folder' ? subtree(mine, moving.f.id) : new Set<number>()
  const pickRow = (f: Folder, depth: number): React.ReactNode =>
    blocked.has(f.id) ? null : (
      <div key={`p${f.id}`}>
        <button type="button" onClick={() => pickMove(f.id)} className="w-full flex items-center gap-2 py-2 pr-3 text-left text-sm font-bold text-slate-800 hover:bg-white cursor-pointer" style={{ paddingLeft: 12 + depth * 16 }}>
          <FolderIcon className={`w-4 h-4 shrink-0 ${topColor(f)}`} /> <span className="truncate">{f.name}</span>
        </button>
        {kids(f.id).map((c) => pickRow(c, depth + 1))}
      </div>
    )

  const unfiled = active.filter((x) => x.folder_id == null)
  const archivedList = items.filter((x) => !x.is_active)
  // Tag chips (most used first) + sort. Any search, tag or non-folder sort shows a flat list.
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const it of items) if (it.is_active) for (const t of it.tags || []) m.set(t, (m.get(t) || 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [items])
  const missing = active.filter((x) => x.needsVideo).length
  const flat = !!q || tagSel.size > 0 || sort !== 'folder' || noVideo
  const results = flat
    ? (archived ? archivedList : active)
        .filter((x) => !q || x.name.toLowerCase().includes(q) || x.sub.toLowerCase().includes(q))
        .filter((x) => [...tagSel].every((t) => (x.tags || []).includes(t)))
        .filter((x) => !noVideo || x.needsVideo)
        .sort((a, b) => (noVideo && sort === 'folder' ? (b.used || 0) - (a.used || 0) || a.name.localeCompare(b.name) : sort === 'recent' ? b.id - a.id : sort === 'folder' ? (folderPath(folders, a.folder_id) || '~').localeCompare(folderPath(folders, b.folder_id) || '~') || a.name.localeCompare(b.name) : a.name.localeCompare(b.name)))
    : []
  const clearFilters = () => (setQuery(''), setTagSel(new Set()), setSort('folder'), setNoVideo(false))

  const iconBtn = (on = false) => `w-11 h-11 shrink-0 rounded-xl border flex items-center justify-center cursor-pointer ${on ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-0 basis-full sm:basis-0 sm:flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${noun.toLowerCase()}s…`} className={`${inputClass} pl-9 pr-9`} />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer">×</button>
          )}
        </div>
        <button type="button" onClick={() => setArchived((a) => !a)} aria-label="Hidden" title="Hidden" className={iconBtn(archived)}>
          <Archive className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => newFolder(null)} aria-label="New Folder" title="New Folder" className={iconBtn()}>
          <FolderPlus className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => onNew(null)} className="min-h-11 flex-1 sm:flex-none px-4 rounded-full bg-[#1746b8] text-white text-[15px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
          <Plus className="w-4 h-4" /> New {noun}
        </button>
      </div>

      {tagCounts.length > 0 && (
        <div className="flex items-start gap-2">
          <div className={`flex-1 min-w-0 flex gap-1.5 ${allTags ? 'flex-wrap' : 'overflow-x-auto lg:flex-wrap'} pb-0.5`}>
            {kind === 'drill' && (missing > 0 || noVideo) && (
              <button type="button" aria-pressed={noVideo} onClick={() => setNoVideo(!noVideo)} className={`shrink-0 min-h-9 px-3 rounded-full text-xs font-extrabold border flex items-center gap-1.5 cursor-pointer ${noVideo ? 'bg-amber-500 border-amber-500 text-slate-950' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
                <VideoOff className="w-3.5 h-3.5" aria-hidden="true" /> No Video <span className="tabular-nums">{missing}</span>
              </button>
            )}
            <button type="button" onClick={() => (setTagSel(new Set()), setNoVideo(false))} className={`shrink-0 min-h-9 px-3 rounded-full text-xs font-extrabold border cursor-pointer ${tagSel.size === 0 && !noVideo ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`}>All</button>
            {(allTags ? tagCounts : tagCounts.slice(0, 14)).map(([t, n]) => {
              const on = tagSel.has(t)
              return (
                <button key={t} type="button" onClick={() => setTagSel((s) => { const x = new Set(s); if (on) x.delete(t); else x.add(t); return x })} className={`shrink-0 min-h-9 px-3 rounded-full text-xs font-extrabold border cursor-pointer ${on ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
                  {t} <span className={on ? 'text-white/70' : 'text-slate-400'}>{n}</span>
                </button>
              )
            })}
            {tagCounts.length > 14 && (
              <button type="button" onClick={() => setAllTags((v) => !v)} className="shrink-0 min-h-9 px-3 rounded-full text-xs font-extrabold text-[#1746b8] cursor-pointer">{allTags ? 'Fewer' : `All ${tagCounts.length} Tags`}</button>
            )}
          </div>
          <label className="shrink-0 flex flex-col lg:flex-row lg:items-center lg:gap-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            <span className="sr-only sm:not-sr-only">Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="mt-0.5 min-h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 normal-case tracking-normal">
              <option value="folder">Folder</option>
              <option value="name">Name A–Z</option>
              <option value="recent">Recently added</option>
            </select>
          </label>
        </div>
      )}

      {archived && (
        <div className="flex items-center justify-between px-1 text-xs font-extrabold text-slate-500">
          <span>Hidden {noun}s · {archivedList.length}</span>
          <CloseX onClick={() => setArchived(false)} label="Close hidden items" />
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
        {flat ? (
          <>
            <div className="px-3 py-1.5 bg-slate-50 text-[11px] font-extrabold text-slate-500 flex items-center gap-2">
              <span className="flex-1">{results.length} {noun.toLowerCase()}{results.length === 1 ? '' : 's'}{tagSel.size ? ` · ${[...tagSel].join(' + ')}` : ''}</span>
              <button type="button" onClick={clearFilters} className="text-[#1746b8] cursor-pointer">Clear</button>
            </div>
            <div className="divide-y divide-slate-100 gen-cols2">{results.slice(0, 400).map((it) => itemRow(it, 0, true))}</div>
            {results.length === 0 && (
              <p className="px-4 py-6 text-center text-xs font-semibold text-slate-500">
                No {noun.toLowerCase()}s match. <button type="button" onClick={clearFilters} className="text-[#1746b8] font-extrabold cursor-pointer">Clear filters</button>
              </p>
            )}
          </>
        ) : archived ? (
          <>
            <div className="divide-y divide-slate-100 gen-cols2">{archivedList.map((it) => itemRow(it, 0, true))}</div>
            {archivedList.length === 0 && <p className="px-4 py-6 text-center text-xs font-semibold text-slate-500">Nothing hidden.</p>}
          </>
        ) : (
          <>
            {kids(null).map((f) => folderRow(f, 0))}
            {unfiled.length > 0 && (
              <div>
                <div className="px-3 pt-3 pb-1 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 bg-slate-50">
                  <Inbox className="w-3.5 h-3.5" /> Unfiled
                </div>
                <div className="gen-cols2">{unfiled.map((it) => itemRow(it, 0))}</div>
              </div>
            )}
            {kids(null).length === 0 && unfiled.length === 0 && <p className="px-4 py-6 text-center text-xs font-semibold text-slate-500">No {noun.toLowerCase()}s yet.</p>}
          </>
        )}
      </div>

      {!flat && !archived && kids(null).length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] font-semibold text-slate-500" aria-label="Folder colors">
          <span className="font-extrabold text-slate-400">Folder colors:</span>
          {kids(null).map((f) => (
            <span key={f.id} className="flex items-center gap-1"><FolderIcon className={`w-3.5 h-3.5 ${topColor(f)}`} />{f.name}</span>
          ))}
        </div>
      )}

      {folderMenu && (
        <ActionSheet
          title={folderMenu.name}
          onClose={() => setFolderMenu(null)}
          actions={[
            { label: `Add ${noun}`, icon: Plus, onClick: () => (expand(folderMenu.id), onNew(folderMenu.id)) },
            { label: 'New Subfolder', icon: FolderPlus, onClick: () => newFolder(folderMenu.id) },
            { label: 'Edit Folder', icon: Pencil, onClick: () => renameFolder(folderMenu) },
            { label: 'Move Folder', icon: Move, onClick: () => setMoving({ type: 'folder', f: folderMenu }) },
            { label: 'Delete Folder', icon: Trash2, danger: true, onClick: () => deleteFolder(folderMenu) },
          ]}
        />
      )}
      {itemMenu && (
        <ActionSheet
          title={itemMenu.name}
          onClose={() => setItemMenu(null)}
          actions={[
            { label: 'Edit', icon: Pencil, onClick: () => onOpen(itemMenu.id, true) },
            ...(onDuplicate ? [{ label: 'Duplicate', icon: CopyIcon, onClick: () => onDuplicate(itemMenu.id) }] : []),
            { label: 'Move to Folder', icon: FolderInput, onClick: () => setMoving({ type: 'item', it: itemMenu }) },
            itemMenu.is_active
              ? { label: `Hide ${noun}`, icon: EyeOff, onClick: () => setItemActive(itemMenu, false) }
              : { label: `Unhide ${noun}`, icon: ArchiveRestore, onClick: () => setItemActive(itemMenu, true) },
          ]}
        />
      )}
      {form && (
        <ActionSheet title={form.id == null ? (form.parent != null ? 'New Subfolder' : 'New Folder') : 'Edit Folder'} onClose={() => setForm(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              saveForm()
            }}
            className="space-y-3"
          >
            <div className="flex items-center gap-2">
              <FolderIcon className={`w-7 h-7 shrink-0 ${(FOLDER_COLORS.find((c) => c.key === form.color) || FOLDER_COLORS[9]).text}`} />
              <input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Folder name" className={inputClass} />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">Color</div>
              <div className="grid grid-cols-5 gap-2">
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setForm({ ...form, color: c.key })}
                    aria-label={c.label}
                    aria-pressed={form.color === c.key}
                    className={`h-10 rounded-xl ${c.bg} cursor-pointer ring-offset-2 ${form.color === c.key ? 'ring-2 ring-slate-900' : ''}`}
                  />
                ))}
              </div>
            </div>
            <button type="submit" disabled={!form.name.trim()} className="w-full py-2.5 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold disabled:opacity-40 cursor-pointer">
              {form.id == null ? 'Create Folder' : 'Save'}
            </button>
          </form>
        </ActionSheet>
      )}
      {moving && (
        <ActionSheet title={`Move “${moving.type === 'folder' ? moving.f.name : moving.it.name}” to…`} onClose={() => setMoving(null)}>
          <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden py-1">
            <button type="button" onClick={() => pickMove(null)} className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm font-extrabold text-slate-800 hover:bg-white cursor-pointer">
              <Inbox className="w-4 h-4 text-slate-400" /> {moving.type === 'folder' ? 'Top Level' : 'Unfiled'}
            </button>
            {kids(null).map((f) => pickRow(f, 0))}
          </div>
        </ActionSheet>
      )}
    </div>
  )
}
