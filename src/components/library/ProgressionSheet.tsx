'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, CalendarPlus, Copy, Eye, EyeOff, GripVertical, Pencil, Plus, StickyNote, Trash2, X } from 'lucide-react'
import { duplicateProgression } from '@/lib/duplicate'
import { createClient } from '@/lib/supabase'
import { inputClass, SectionLabel } from '@/components/ui'
import { SheetFrame } from '@/components/office/roster/shared'
import { folderPath, prescription, type Drill, type Folder, type Progression, type ProgressionItem } from '@/lib/library'
import VideoEmbed, { DrillReveal, VideoThumb } from './VideoEmbed'
import AssignPanel from './AssignPanel'
import DrillSheet from './DrillSheet'

type Slot = Omit<ProgressionItem, 'id' | 'progression_id'> & { key: string; noteOpen?: boolean }
type Block = { key: string; title: string; items: Slot[] }
type Drop = { block: string; index: number } | { block: 'new'; index: 0 }
let seq = 0
const nk = (p: string) => `${p}${++seq}`
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const letterOf = (i: number) => (i < 26 ? LETTERS[i] : `${LETTERS[Math.floor(i / 26) - 1]}${LETTERS[i % 26]}`)

/** Split saved rows into blocks: consecutive items sharing a block letter (A1, A2 …) form one block; its name is the text after the code. */
function toBlocks(items: ProgressionItem[]): Block[] {
  const out: Block[] = []
  let last = ''
  for (const it of items) {
    const raw = (it.block || '').trim()
    const m = raw.match(/^([A-Za-z]{1,2})\d+(?:\s+(.*))?$/) || raw.match(/^([A-Za-z])(?:\s+(.*))?$/)
    const group = m ? m[1].toUpperCase() : raw.toLowerCase() // "A1 PlyoCare" → A; plain text like "Warmup" groups by its text
    const title = m ? m[2]?.trim() || '' : raw
    const slot: Slot = { ...it, key: nk('s') }
    if (group && group === last && out.length) out[out.length - 1].items.push(slot)
    else out.push({ key: nk('b'), title, items: [slot] })
    last = group
  }
  return out
}

/** One progression: blocks of drills (drag a drill between blocks), tap a drill to watch it, and editing. */
export default function ProgressionSheet({
  progression,
  drills,
  folders,
  onClose,
  onChanged,
  defaultFolder = null,
  startEditing = false,
  onDuplicated,
  quiet = false,
}: {
  /** opens the new copy (Duplicate) */
  onDuplicated?: (p: Progression) => void
  defaultFolder?: number | null
  startEditing?: boolean
  progression: Progression | null
  drills: Drill[]
  folders: Folder[]
  onClose: () => void
  /** days = upcoming player days the save updated */
  onChanged: (days?: number) => void
  /** the screen behind shows its own Saved note */
  quiet?: boolean
}) {
  const isNew = !progression
  const [updated, setUpdated] = useState(0)
  const [blocks, setBlocks] = useState<Block[] | null>(isNew ? [{ key: nk('b'), title: '', items: [] }] : null)
  const [name, setName] = useState(progression?.name || '')
  const [desc, setDesc] = useState(progression?.description || '')
  const [tags, setTags] = useState((progression?.tags || []).join(', '))
  const [folderId, setFolderId] = useState<number | null>(progression ? progression.folder_id ?? null : defaultFolder)
  const [editing, setEditing] = useState(isNew || startEditing)
  const [assigning, setAssigning] = useState(false)
  const [adding, setAdding] = useState<string | null>(null) // block key whose drill search is open
  const [find, setFind] = useState('')
  const [preview, setPreview] = useState<number | null>(null) // drill whose video is open in search
  const [drillSheet, setDrillSheet] = useState<{ drill: Drill | null; slot?: string; block?: string } | null>(null)
  const [extra, setExtra] = useState<Drill[]>([]) // drills created/edited here, before the library reloads
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const byId = useMemo(() => {
    const m = new Map(drills.map((d) => [d.id, d]))
    for (const d of extra) m.set(d.id, d)
    return m
  }, [drills, extra])

  useEffect(() => {
    if (!progression) return
    createClient()
      .from('progression_items')
      .select('*')
      .eq('progression_id', progression.id)
      .order('position')
      .then(({ data }) => {
        const b = toBlocks((data as ProgressionItem[]) || [])
        setBlocks(b.length ? b : [{ key: nk('b'), title: '', items: [] }])
      })
  }, [progression])

  const nDrills = blocks?.reduce((a, b) => a + b.items.length, 0) ?? 0
  const setB = (fn: (b: Block[]) => Block[]) => setBlocks((b) => (b ? fn(b) : b))
  const patchSlot = (key: string, p: Partial<Slot>) => setB((bs) => bs.map((b) => ({ ...b, items: b.items.map((x) => (x.key === key ? { ...x, ...p } : x)) })))
  const removeSlot = (key: string) => setB((bs) => bs.map((b) => ({ ...b, items: b.items.filter((x) => x.key !== key) })))
  const moveBlock = (i: number, d: -1 | 1) =>
    setB((bs) => {
      const j = i + d
      if (j < 0 || j >= bs.length) return bs
      const n = [...bs]
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
  const addBlock = () => setB((bs) => [...bs, { key: nk('b'), title: '', items: [] }])
  const removeBlock = (key: string) => {
    const b = blocks?.find((x) => x.key === key)
    if (b?.items.length && !window.confirm(`Remove this block and its ${b.items.length} drill${b.items.length === 1 ? '' : 's'}?`)) return
    setB((bs) => bs.filter((x) => x.key !== key))
  }
  const slotFor = (d: Drill): Slot => ({ key: nk('s'), position: 0, block: null, exercise_id: d.id, label: d.name, sets: d.default_sets, reps: d.default_reps, seconds: d.default_seconds, notes: null })
  const addDrill = (blockKey: string, d: Drill) => {
    setB((bs) => bs.map((b) => (b.key === blockKey ? { ...b, items: [...b.items, slotFor(d)] } : b)))
    setFind('')
  }

  // ------------------------------------------------ drag a drill to another spot or block (pointer events: mouse and touch)
  const [drag, setDrag] = useState<{ key: string; x: number; y: number; label: string } | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const findDrop = (x: number, y: number): Drop | null => {
    const els = document.elementsFromPoint(x, y)
    for (const el of els) {
      const e = el as HTMLElement
      if (e.dataset.dropNew) return { block: 'new', index: 0 }
      if (e.dataset.row && e.dataset.rowBlock) {
        const r = e.getBoundingClientRect()
        const idx = Number(e.dataset.rowIndex)
        return { block: e.dataset.rowBlock, index: y < r.top + r.height / 2 ? idx : idx + 1 }
      }
      if (e.dataset.dropBlock) return { block: e.dataset.dropBlock, index: Number(e.dataset.dropEnd) }
    }
    return null
  }
  const startDrag = (e: React.PointerEvent, s: Slot) => {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    setDrag({ key: s.key, x: e.clientX, y: e.clientY, label: byId.get(s.exercise_id ?? -1)?.name || s.label || 'Drill' })
  }
  const moveDrag = (e: React.PointerEvent) => {
    if (!drag) return
    setDrag({ ...drag, x: e.clientX, y: e.clientY })
    setDrop(findDrop(e.clientX, e.clientY))
    // scroll the sheet when dragging near the top or bottom edge
    const sc = listRef.current?.closest('.overflow-y-auto') as HTMLElement | null
    if (sc) {
      if (e.clientY < 110) sc.scrollTop -= 12
      else if (e.clientY > window.innerHeight - 70) sc.scrollTop += 12
    }
  }
  const endDrag = () => {
    if (drag && drop) {
      const key = drag.key
      setB((bs) => {
        let moved: Slot | undefined
        let fromBlock = ''
        let fromIndex = -1
        const without = bs.map((b) => {
          const i = b.items.findIndex((x) => x.key === key)
          if (i < 0) return b
          moved = b.items[i]
          fromBlock = b.key
          fromIndex = i
          return { ...b, items: b.items.filter((x) => x.key !== key) }
        })
        if (!moved) return bs
        if (drop.block === 'new') return [...without, { key: nk('b'), title: '', items: [moved] }]
        return without.map((b) => {
          if (b.key !== drop.block) return b
          const at = b.key === fromBlock && fromIndex < drop.index ? drop.index - 1 : drop.index
          const items = [...b.items]
          items.splice(Math.max(0, Math.min(at, items.length)), 0, moved!)
          return { ...b, items }
        })
      })
    }
    setDrag(null)
    setDrop(null)
  }

  const save = async () => {
    if (!name.trim()) return setError('Name the progression.')
    setBusy(true)
    setError(null)
    const sb = createClient()
    const row = {
      name: name.trim(),
      description: desc.trim() || null,
      folder_id: folderId,
      tags: [...new Set(tags.split(',').map((t) => t.trim()).filter(Boolean))],
      updated_at: new Date().toISOString(),
    }
    let id = progression?.id
    if (isNew) {
      const { data, error: e } = await sb.from('progressions').insert(row).select('id').single()
      if (e || !data) {
        setBusy(false)
        return setError(e?.message || 'Could not save')
      }
      id = data.id
    } else {
      const { error: e } = await sb.from('progressions').update(row).eq('id', id!)
      if (e) {
        setBusy(false)
        return setError(e.message)
      }
      await sb.from('progression_items').delete().eq('progression_id', id!)
    }
    // Blocks become letters (A, B, C…) and each drill a number inside its block: A1, A2 … plus the block name
    let pos = 0
    const items = (blocks || [])
      .filter((b) => b.items.length)
      .flatMap((b, bi) =>
        b.items.map((s, ii) => ({
          progression_id: id,
          position: ++pos,
          block: `${letterOf(bi)}${ii + 1}${b.title.trim() ? ` ${b.title.trim()}` : ''}`,
          exercise_id: s.exercise_id,
          label: s.label,
          sets: s.sets?.trim() || null,
          reps: s.reps?.trim() || null,
          seconds: s.seconds?.trim() || null,
          notes: s.notes?.trim() || null,
        }))
      )
    if (items.length) {
      const { error: e } = await sb.from('progression_items').insert(items)
      if (e) {
        setBusy(false)
        return setError(e.message)
      }
    }
    // Everyone on it gets the new list: programs, assignments and the Throwing Board. Days already used are kept.
    let days = 0
    if (!isNew) {
      const { data, error: e } = await sb.rpc('refresh_progression', { p_progression: id })
      if (e) {
        setBusy(false)
        return setError('Saved, but players’ upcoming days didn’t update. Tap Save Progression again.')
      }
      days = Number(data) || 0
    }
    setBusy(false)
    onChanged(days)
    if (days && !quiet) {
      setUpdated(days)
      setEditing(false)
      return
    }
    onClose()
  }

  const toggleHidden = async () => {
    if (!progression) return
    await createClient().from('progressions').update({ is_active: !progression.is_active }).eq('id', progression.id)
    onChanged()
    onClose()
  }
  const remove = async () => {
    if (!progression || !window.confirm(`Delete the progression "${progression.name}"? The drills stay in the library.`)) return
    await createClient().from('progressions').delete().eq('id', progression.id)
    onChanged()
    onClose()
  }

  const all = useMemo(() => [...byId.values()], [byId])
  const matches = find.trim().length > 1 ? all.filter((d) => d.is_active !== false && (d.name.toLowerCase().includes(find.toLowerCase()) || d.tags?.some((t) => t.toLowerCase().includes(find.toLowerCase())))).slice(0, 12) : []
  const progFolders = folders.filter((x) => x.kind === 'progression').map((x) => ({ id: x.id, label: folderPath(folders, x.id) })).sort((a, b) => a.label.localeCompare(b.label))
  const tagList = editing ? [] : progression?.tags || []
  const visibleBlocks = (blocks || []).filter((b) => editing || b.items.length)
  const line = (b: string, i: number) => drop && drop.block === b && drop.index === i

  return (
    <SheetFrame title={isNew ? 'New Progression' : updated ? name.trim() : progression!.name} subtitle={`${folderPath(folders, folderId) || 'Unfiled'}${blocks ? ` · ${nDrills} drills` : ''}`} onClose={onClose}>
      {!editing && updated > 0 && (
        <p role="status" className="px-3 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-extrabold text-emerald-800">Saved. {updated} upcoming day{updated === 1 ? '' : 's'} updated for players.</p>
      )}
      {!editing && progression && (
        <button type="button" onClick={() => setAssigning((a) => !a)} className="w-full py-2.5 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
          <CalendarPlus className="w-4 h-4" /> {assigning ? 'Hide Assigning' : 'Assign to players or a group'}
        </button>
      )}
      {!editing && progression && assigning && <AssignPanel progressionId={progression.id} progressionName={progression.name} />}
      {!editing && ((updated ? desc.trim() : progression?.description) || tagList.length > 0) && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
          {tagList.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tagList.map((t) => (
                <span key={t} className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{t}</span>
              ))}
            </div>
          )}
          {(updated ? desc.trim() : progression?.description) && <p className="text-sm text-slate-700 whitespace-pre-line">{updated ? desc.trim() : progression?.description}</p>}
        </div>
      )}

      {editing && (
        <section className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
          <SectionLabel>Progression</SectionLabel>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (e.g. Catcher Daily - Throwing)" className={inputClass} />
          <select value={folderId ?? ''} onChange={(e) => setFolderId(e.target.value ? Number(e.target.value) : null)} className={inputClass} aria-label="Folder">
            <option value="">Unfiled</option>
            {progFolders.map((x) => (
              <option key={x.id} value={x.id}>{x.label}</option>
            ))}
          </select>
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags, separated by commas (e.g. Arm Care, Catchers, Low Intent)" className={inputClass} aria-label="Tags" />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} placeholder="Description or coaching notes" className={inputClass} />
        </section>
      )}

      {editing && <p className="text-[11px] font-semibold text-slate-500 px-1">Drag the ⋮⋮ handle to move a drill to another spot or block. Drills in the same block are done together (A1, A2…).</p>}

      <div ref={listRef} className="space-y-2.5">
        {blocks === null && <div className="h-24 rounded-2xl animate-pulse bg-white" />}
        {visibleBlocks.map((b, bi) => (
          <section key={b.key} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border-b border-slate-100">
              <span className="shrink-0 w-7 h-7 rounded-lg bg-[#1746b8] text-white text-xs font-black flex items-center justify-center">{letterOf(bi)}</span>
              {editing ? (
                <>
                  <input value={b.title} onChange={(e) => setB((bs) => bs.map((x) => (x.key === b.key ? { ...x, title: e.target.value } : x)))} placeholder="Block name (optional, e.g. PlyoCare)" className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold" aria-label="Block name" />
                  <button type="button" onClick={() => moveBlock(bi, -1)} aria-label="Move block up" className="p-1.5 rounded-lg bg-white border border-slate-200 cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => moveBlock(bi, 1)} aria-label="Move block down" className="p-1.5 rounded-lg bg-white border border-slate-200 cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => removeBlock(b.key)} aria-label="Remove block" className="p-1.5 rounded-lg bg-white border border-slate-200 text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </>
              ) : (
                <span className="flex-1 text-xs font-extrabold uppercase tracking-wider text-slate-600">{b.title || `Block ${letterOf(bi)}`}</span>
              )}
            </div>
            <div data-drop-block={b.key} data-drop-end={b.items.length} className={`divide-y divide-slate-100 ${editing && !b.items.length ? 'min-h-12' : ''}`}>
              {b.items.map((s, i) => {
                const d = s.exercise_id ? byId.get(s.exercise_id) : undefined
                const dragging = drag?.key === s.key
                return (
                  <div key={s.key} data-row="1" data-row-block={b.key} data-row-index={i} className={`relative px-2.5 py-2 ${dragging ? 'opacity-40' : ''}`}>
                    {line(b.key, i) && <div className="absolute -top-px left-2 right-2 h-0.5 bg-[#1746b8] rounded" />}
                    {line(b.key, i + 1) && i === b.items.length - 1 && <div className="absolute -bottom-px left-2 right-2 h-0.5 bg-[#1746b8] rounded" />}
                    <div className="flex items-start gap-2">
                      {editing && (
                        <button type="button" onPointerDown={(e) => startDrag(e, s)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} aria-label="Drag to move" className="shrink-0 self-center w-7 h-10 -ml-1 rounded-lg text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none">
                          <GripVertical className="w-4 h-4" />
                        </button>
                      )}
                      <span className="shrink-0 mt-0.5 min-w-7 h-6 px-1 rounded-md bg-[#1746b8]/10 text-[#1746b8] text-[10px] font-black flex items-center justify-center">
                        {letterOf(bi)}
                        {i + 1}
                      </span>
                      <VideoThumb url={d?.video_url} className="w-16 h-10 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <DrillReveal compact name={d?.name || s.label || 'Drill'} videoUrl={d?.video_url} notes={d?.notes} meta={[prescription(s), !d ? 'Not in the drill library' : null].filter(Boolean).join(' · ')} />
                        {!editing && s.notes && <p className="mt-0.5 text-[11px] font-semibold text-amber-800 bg-amber-50 rounded-md px-2 py-1 whitespace-pre-line">{s.notes}</p>}
                        {editing && (
                          <div className="mt-1 space-y-1">
                            <div className="grid grid-cols-[1fr_1fr_1fr_auto_auto_auto] gap-1 items-center">
                              {(['sets', 'reps', 'seconds'] as const).map((k) => (
                                <input key={k} value={s[k] || ''} onChange={(e) => patchSlot(s.key, { [k]: e.target.value })} placeholder={k === 'seconds' ? 'Secs' : k === 'sets' ? 'Sets' : 'Reps'} className="w-full min-w-0 px-2 py-1 rounded-md border border-slate-200 text-xs" aria-label={k} />
                              ))}
                              <button type="button" onClick={() => patchSlot(s.key, { noteOpen: !s.noteOpen })} aria-label="Notes" title="Notes" className={`p-1.5 rounded-lg cursor-pointer ${s.notes || s.noteOpen ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'}`}>
                                <StickyNote className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" onClick={() => setDrillSheet({ drill: d ?? null, slot: s.key })} aria-label="Edit drill" title={d ? 'Edit this drill' : 'Make it a library drill'} className="p-1.5 rounded-lg bg-slate-100 text-slate-600 cursor-pointer">
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" onClick={() => removeSlot(s.key)} aria-label="Delete drill from progression" title="Delete from progression" className="p-1.5 rounded-lg bg-red-50 text-red-600 cursor-pointer">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {(s.noteOpen || s.notes) && (
                              <textarea value={s.notes || ''} onChange={(e) => patchSlot(s.key, { notes: e.target.value })} rows={2} placeholder="Notes for this drill (optional): cues, weight, ball color, intent…" className="w-full px-2 py-1.5 rounded-md border border-amber-200 bg-amber-50/40 text-xs" aria-label="Drill notes" />
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
              {editing && !b.items.length && (
                <div className={`px-3 py-3 text-center text-[11px] font-semibold ${drop?.block === b.key ? 'text-[#1746b8] bg-blue-50' : 'text-slate-400'}`}>Drop a drill here, or add one below</div>
              )}
            </div>
            {editing && (
              <div className="border-t border-slate-100 p-2">
                {adding === b.key ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Plus className="w-4 h-4 text-[#1746b8]" />
                      <input autoFocus value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search drills by name or tag" className="flex-1 px-2 py-1.5 text-sm outline-none" />
                      <button type="button" onClick={() => (setAdding(null), setFind(''))} aria-label="Close" className="p-1 text-slate-400 cursor-pointer"><X className="w-4 h-4" /></button>
                    </div>
                    {matches.length > 0 && (
                      <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-72 overflow-y-auto">
                        {matches.map((d) => (
                          <div key={d.id}>
                            <div className="flex items-center gap-1 pr-1.5">
                              <button type="button" onClick={() => addDrill(b.key, d)} className="flex-1 min-w-0 text-left px-2 py-1.5 flex items-center gap-2 hover:bg-slate-50 cursor-pointer">
                                <VideoThumb url={d.video_url} className="w-12 h-8" />
                                <span className="min-w-0">
                                  <span className="block text-sm font-bold text-slate-800 truncate">{d.name}</span>
                                  <span className="block text-[10px] text-slate-400 font-semibold truncate">{folderPath(folders, d.folder_id)}</span>
                                </span>
                              </button>
                              {d.video_url && (
                                <button type="button" onClick={() => setPreview(preview === d.id ? null : d.id)} className={`shrink-0 px-2 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${preview === d.id ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-[#1746b8]'}`}>
                                  {preview === d.id ? 'Hide' : '▶ Video'}
                                </button>
                              )}
                              <button type="button" onClick={() => addDrill(b.key, d)} aria-label={`Add ${d.name}`} className="shrink-0 p-1.5 rounded-lg bg-[#1746b8]/10 text-[#1746b8] cursor-pointer">
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {preview === d.id && (
                              <div className="px-2 pb-2 space-y-1.5">
                                <VideoEmbed url={d.video_url} title={d.name} />
                                {d.notes && <p className="text-[11px] text-slate-600 whitespace-pre-line line-clamp-4">{d.notes}</p>}
                                <button type="button" onClick={() => (addDrill(b.key, d), setPreview(null))} className="w-full py-1.5 rounded-lg bg-[#1746b8] text-white text-xs font-extrabold cursor-pointer">Add to Block {letterOf(bi)}</button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    <button type="button" onClick={() => setDrillSheet({ drill: null, block: b.key })} className="w-full py-2 rounded-lg border border-dashed border-slate-300 text-xs font-extrabold text-slate-600 cursor-pointer">
                      + Create a New Drill{find.trim() ? ` “${find.trim()}”` : ''}
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => (setAdding(b.key), setFind(''))} className="w-full py-1.5 rounded-lg text-xs font-extrabold text-[#1746b8] flex items-center justify-center gap-1 cursor-pointer">
                    <Plus className="w-3.5 h-3.5" /> Add Drill to Block {letterOf(bi)}
                  </button>
                )}
              </div>
            )}
          </section>
        ))}
        {editing && (
          <button type="button" data-drop-new="1" onClick={addBlock} className={`w-full py-3 rounded-2xl border-2 border-dashed text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${drop?.block === 'new' ? 'border-[#1746b8] bg-blue-50 text-[#1746b8]' : 'border-slate-300 text-slate-500'}`}>
            <Plus className="w-4 h-4" /> {drag ? 'Drop Here for a New Block' : 'New Block'}
          </button>
        )}
        {!editing && nDrills === 0 && blocks && <p className="px-4 py-6 text-center text-xs font-semibold text-slate-500 bg-white rounded-2xl border border-slate-200">No drills yet.</p>}
      </div>

      {drag && (
        <div className="fixed z-[70] pointer-events-none px-3 py-1.5 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold shadow-xl" style={{ left: drag.x + 12, top: drag.y - 14 }}>
          {drag.label}
        </div>
      )}

      {error && <p className="text-xs font-bold text-red-600">{error}</p>}
      {editing ? (
        <button type="button" onClick={save} disabled={busy} className="w-full py-3 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold disabled:opacity-50 cursor-pointer">
          {busy ? 'Saving…' : isNew ? 'Create Progression' : 'Save Progression'}
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setEditing(true)} className="min-h-11 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"><Pencil className="w-4 h-4" /> Edit</button>
          <button
            type="button"
            onClick={async () => {
              if (!progression) return
              try {
                const copy = (await duplicateProgression(progression.id)) as unknown as Progression
                onChanged()
                onDuplicated?.({ ...copy, tags: copy.tags || [] })
              } catch (e) {
                setError((e as Error).message)
              }
            }}
            className="min-h-11 rounded-xl bg-white border border-slate-200 text-sm font-extrabold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-4 h-4" /> Duplicate
          </button>
        </div>
      )}
      {progression && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={toggleHidden} className="py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-extrabold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer">
            {progression.is_active ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />} {progression.is_active ? 'Hide' : 'Show'}
          </button>
          <button type="button" onClick={remove} className="py-2.5 rounded-xl bg-red-50 text-xs font-extrabold text-red-700 flex items-center justify-center gap-1.5 cursor-pointer">
            <Trash2 className="w-4 h-4" /> Delete
          </button>
        </div>
      )}

      {drillSheet && (
        <DrillSheet
          drill={drillSheet.drill}
          folders={folders}
          startEditing
          onClose={() => setDrillSheet(null)}
          onChanged={onChanged}
          onSaved={(saved) => {
            setExtra((x) => [...x.filter((y) => y.id !== saved.id), saved])
            if (drillSheet.block) addDrill(drillSheet.block, saved)
            if (drillSheet.slot) patchSlot(drillSheet.slot, { exercise_id: saved.id, label: saved.name })
          }}
        />
      )}
    </SheetFrame>
  )
}
