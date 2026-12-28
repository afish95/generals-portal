'use client'

import { useBackClose } from '@/lib/backNav'
import { CloseX } from '@/components/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpToLine, BoxSelect, Copy, CopyPlus, LayoutGrid, Maximize2, Minimize2, Plus, Printer, RotateCcw, Save, Trash2, Undo2, Users, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { GRANT_TEAM, POCKET_POS, SCENARIOS, type SGame } from '@/lib/scoutStats'
import { useOpponents } from '@/lib/opponents'
import { inputSm } from '@/components/ui'
import ReportPage, { pageFrame, type DropOut } from './ReportPage'
import ChartThumb from './ChartThumb'
import { ACCENTS, BGS, catalogOf, typesFor, colKeys, hiddenOf, METRICS, metricOf, pageInches, SIZES, type HeaderStyle, type Page, type PageSize, type ReportDoc, type Widget, type WType } from './widgets'
import { pocketSheets, PRINT_KEY, uid, useFilters, useReportDoc, useSavedLineups, useWidgetCtx, type Filters, type ReportKind } from './model'
import { arrange, bottomOf, placeOn } from './layout'

const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const btn = 'h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-40'
const panel = 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3'
const FS_KEY = 'generals.scout.fullscreen'

/** Coach Office → Scouting → a report tab: team/player filters, a multi-page canvas of charts, Chart + Format panels, Save, Print. */
/** Hick's law: the charts coaches reach for first; everything else sits behind More Charts */
const TOP_CHARTS: Record<'offense' | 'defense' | 'pitching', string[]> = {
  offense: ['title', 'lineup', 'spray', 'hittercard', 'text'],
  defense: ['posrow', 'posgrid', 'spray', 'pocketcard', 'text'],
  pitching: ['title', 'text'],
}

export default function ReportBuilder({ kind }: { kind: ReportKind }) {
  const opps = useOpponents()
  const [f, setF] = useFilters(kind)
  const { doc, update, save: saveDoc, state, revert } = useReportDoc(kind)
  const { ctx, hitters, loading, data } = useWidgetCtx(f, doc?.rowSort)
  const { saved: savedLineups, saveLineup } = useSavedLineups()
  // A team with no picks yet: its saved hitters, else its top 9 by plate appearances (so lineup-spot charts fill in)
  const filledFor = useRef<number | null>(null)
  useEffect(() => {
    if (f.opp == null || !hitters.length || savedLineups === null || filledFor.current === f.opp) return
    filledFor.current = f.opp
    if (!f.players.length) {
      const known = new Set(hitters.map((x) => x.name))
      const mine = (savedLineups[String(f.opp)] || []).filter((n) => known.has(n))
      setF({ players: mine.length ? mine : hitters.slice(0, 9).map((x) => x.name) })
    }
  }, [f.opp, hitters, f.players.length, setF, savedLineups])
  const lineupDirty = f.opp != null && savedLineups !== null && JSON.stringify(savedLineups[String(f.opp)] ?? null) !== JSON.stringify(f.players)
  /** Templates work for every team: hitter-specific charts are saved as lineup spots, not names. */
  const save = () => {
    if (f.opp != null && lineupDirty) saveLineup(f.opp, f.players)
    if (state === 'saved') return
    return saveDoc((d) => ({
      ...d,
      pages: d.pages.map((p) => ({
        ...p,
        widgets: p.widgets.map((w) => {
          if (!w.props.player || !catalogOf(w.type).perPlayer) return w
          const i = ctx.rowOrder.indexOf(w.props.player)
          return i < 0 ? w : { ...w, props: { ...w.props, player: '', slot: i + 1 } }
        }),
      })),
    }))
  }
  const [sel, setSel] = useState<{ page: string; ids: string[] } | null>(null)
  const [multi, setMulti] = useState(false)
  const [hoverPage, setHoverPage] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [moreCharts, setMoreCharts] = useState(false)
  const [pickPlayers, setPickPlayers] = useState(false)
  const [history, setHistory] = useState<ReportDoc[]>([])
  const [full, setFull] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(360)

  useEffect(() => {
    try {
      setFull(localStorage.getItem(FS_KEY) === '1')
    } catch {}
  }, [])
  const toggleFull = () =>
    setFull((v) => {
      try {
        localStorage.setItem(FS_KEY, v ? '0' : '1')
      } catch {}
      return !v
    })
  useBackClose(toggleFull, full)
  useEffect(() => {
    if (!full) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [full])

  const ready = doc != null
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [full, ready])

  const [withData, setWithData] = useState<Set<number>>(new Set())
  useEffect(() => {
    createClient()
      .from('scout_games')
      .select('opponent_id')
      .then(({ data }) => setWithData(new Set(((data as { opponent_id: number | null }[]) || []).map((x) => x.opponent_id).filter((x): x is number => x != null))))
  }, [])
  const teamList = useMemo(() => [...opps.values()].sort((a, b) => Number(withData.has(b.id)) - Number(withData.has(a.id)) || a.name.localeCompare(b.name)), [opps, withData])

  const snap = () => doc && setHistory((hst) => [...hst.slice(-40), doc])
  const change = (fn: (d: ReportDoc) => ReportDoc, snapshot = true) => {
    if (snapshot) snap()
    update(fn)
  }
  const undo = () => {
    const prev = history[history.length - 1]
    if (!prev) return
    setHistory((hst) => hst.slice(0, -1))
    update(() => prev)
  }
  const setPageWidgets = (pageId: string, ws: Widget[]) => change((d) => ({ pages: d.pages.map((p) => (p.id === pageId ? { ...p, widgets: ws } : p)) }), false)
  const setPage = (pageId: string, patch: Partial<Page>) => change((d) => ({ pages: d.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)) }))

  const targetPage = doc?.pages.find((p) => p.id === sel?.page) ?? doc?.pages[doc.pages.length - 1]
  const addWidget = (type: WType) => {
    if (!targetPage) return
    const c = catalogOf(type)
    const cols = pageInches(targetPage).w * 4
    const nw: Widget = { id: uid(), type, x: 0, y: bottomOf(targetPage.widgets), w: Math.min(c.w, cols), h: c.h, props: { border: type !== 'title', player: type === 'hittercard' ? ctx.selected[0] ?? '' : '' } }
    change((d) => ({ pages: d.pages.map((p) => (p.id === targetPage.id ? { ...p, widgets: [...p.widgets, nw] } : p)) }))
    setSel({ page: targetPage.id, ids: [nw.id] })
    setAdding(false)
  }
  /** One row chart per picked hitter on new pages: hitter cards (offense) or positioning rows (defense). */
  const addHitterCards = () => {
    setAdding(false)
    if (!ctx.selected.length) return setPickPlayers(true)
    const def = kind === 'defense'
    const link = uid()
    change((d) => {
      const pages = [...d.pages]
      for (let i = 0; i < ctx.selected.length; i += 4) {
        const chunk = ctx.selected.slice(i, i + 4).map((_, j) => i + j + 1) // lineup spots, so it works for any team
        pages.push({
          id: uid(),
          size: 'letter',
          landscape: def,
          widgets: [
            ...(def ? [{ id: uid(), type: 'legend' as const, x: 0, y: 0, w: 44, h: 2, props: { border: false } }] : []),
            ...chunk.map((slot, j) =>
              def
                ? { id: uid(), type: 'posrow' as const, x: 0, y: 2 + j * 8, w: 44, h: 8, props: { border: true, slot, link } }
                : { id: uid(), type: 'hittercard' as const, x: 0, y: j * 11, w: 34, h: 10, props: { border: true, slot, link } }
            ),
          ],
        })
      }
      return { pages }
    })
  }
  /**
   * Hitter rows in reading order across pages. A row = every hitter-specific chart on the same page and top line
   * (a Positioning Row, a Hitter Card, or a split row: Player Box + its sprays).
   */
  const ROW_TYPES = new Set(['posrow', 'hittercard', 'playerbox', 'spray', 'scorecards', 'swingmap'])
  const nameOf = (w: Widget) => w.props.player || (w.props.slot ? ctx.rowOrder[w.props.slot - 1] : '') || (w.type === 'hittercard' ? ctx.selected[0] : '') || ''
  const rowGroups = (d: ReportDoc) => {
    const out: { pi: number; y: number; ws: Widget[] }[] = []
    d.pages.forEach((p, pi) => {
      for (const w of p.widgets) {
        if (!ROW_TYPES.has(w.type) || !(w.props.player || w.props.slot || w.type === 'hittercard')) continue
        const g = out.find((r) => r.pi === pi && r.y === w.y)
        if (g) g.ws.push(w)
        else out.push({ pi, y: w.y, ws: [w] })
      }
    })
    return out.sort((a, b) => a.pi - b.pi || a.y - b.y)
  }
  const assign = (map: Map<string, string>) =>
    change((d) => ({ pages: d.pages.map((p) => ({ ...p, widgets: p.widgets.map((w) => (map.has(w.id) ? { ...w, props: { ...w.props, player: map.get(w.id) || '', slot: undefined } } : w)) })) }))
  /** Row order for the whole report (lineup / name / jersey): rows are renumbered as lineup spots 1, 2, 3… top to bottom and filled in that order, for any team. */
  const sortRows = (by: 'lineup' | 'name' | 'jersey') => {
    if (!doc) return
    const rows = rowGroups(doc).filter((r) => r.ws.every((w) => !w.props.player || ctx.selected.includes(w.props.player)))
    const map = new Map<string, number>()
    rows.forEach((r, i) => r.ws.forEach((w) => map.set(w.id, i + 1)))
    change((d) => ({ ...d, rowSort: by, pages: d.pages.map((p) => ({ ...p, widgets: p.widgets.map((w) => (map.has(w.id) ? { ...w, props: { ...w.props, player: '', slot: map.get(w.id) } } : w)) })) }))
  }
  /** Swap the selected chart's row of hitters with the row above/below. */
  const moveRow = (dir: -1 | 1) => {
    if (!doc || !selW) return
    const rows = rowGroups(doc)
    const i = rows.findIndex((r) => r.ws.some((w) => w.id === selW.id))
    const j = i + dir
    if (i < 0 || j < 0 || j >= rows.length) return
    const si = rows[i].ws[0].props.slot
    const sj = rows[j].ws[0].props.slot
    if (si && sj && !rows[i].ws[0].props.player && !rows[j].ws[0].props.player) {
      // lineup-spot rows: swap the spots (keeps the layout team-agnostic)
      const ids = new Map<string, number>()
      rows[i].ws.forEach((w) => ids.set(w.id, sj))
      rows[j].ws.forEach((w) => ids.set(w.id, si))
      change((d) => ({ pages: d.pages.map((p) => ({ ...p, widgets: p.widgets.map((w) => (ids.has(w.id) ? { ...w, props: { ...w.props, slot: ids.get(w.id) } } : w)) })) }))
    } else {
      const a = nameOf(rows[i].ws[0])
      const b = nameOf(rows[j].ws[0])
      const map = new Map<string, string>()
      rows[i].ws.forEach((w) => map.set(w.id, b))
      rows[j].ws.forEach((w) => map.set(w.id, a))
      assign(map)
    }
    const target = d2page(rows[j].pi)
    const same = rows[j].ws.find((w) => w.type === selW.type) ?? rows[j].ws[0]
    if (target) setSel({ page: target, ids: [same.id] })
  }
  /** Break a Positioning Row into a Player Box + one Spray Chart per situation, so each can be resized, swapped or deleted. */
  const splitRow = () => {
    if (!doc || !selPage || !selW || selW.type !== 'posrow') return
    const p = selW.props
    const hidden = hiddenOf(selW)
    const order = p.scen?.length ? [...p.scen, ...SCENARIOS.map((x) => x.key).filter((k) => !p.scen!.includes(k))] : SCENARIOS.map((x) => x.key)
    const scen = order.filter((k) => !hidden.includes(k))
    const boxW = hidden.includes('id') ? 0 : hidden.includes('cards') ? 7 : 10
    const base = p.link || uid()
    // every linked row splits the same way, and the pieces stay linked by kind
    const targets = new Set(doc.pages.flatMap((pg) => pg.widgets.filter((w) => w.id === selW.id || (p.link && w.type === 'posrow' && w.props.link === p.link)).map((w) => w.id)))
    const piecesOf = (row: Widget): Widget[] => {
      const who = { player: row.props.player, slot: row.props.slot }
      const each = Math.max(3, Math.floor((row.w - boxW) / Math.max(1, scen.length)))
      const parts: Widget[] = []
      if (boxW) parts.push({ id: uid(), type: 'playerbox', x: row.x, y: row.y, w: boxW, h: row.h, props: { ...who, link: `${base}:box`, border: false, accent: p.accent, hide: [hidden.includes('cards') && 'cards', hidden.includes('run') && 'run'].filter(Boolean) as string[] } })
      scen.forEach((k, i) =>
        parts.push({
          id: uid(),
          type: 'spray',
          x: row.x + boxW + i * each,
          y: row.y,
          w: i === scen.length - 1 ? row.x + row.w - (row.x + boxW + i * each) : each,
          h: row.h,
          props: { ...who, link: `${base}:${k}`, title: SCENARIOS.find((x) => x.key === k)?.label, scenario: k, dots: p.dots || 'result', border: false, headerStyle: 'bar', accent: '#334155', font: 0.8, hide: ['legend', 'bip'] },
        })
      )
      return parts
    }
    let mine: Widget[] = []
    change((d) => ({
      pages: d.pages.map((pg) => ({
        ...pg,
        widgets: pg.widgets.flatMap((w) => {
          if (!targets.has(w.id)) return [w]
          const parts = piecesOf(w)
          if (w.id === selW.id) mine = parts
          return parts
        }),
      })),
    }))
    setTimeout(() => setSel({ page: selPage.id, ids: mine.map((x) => x.id) }), 0)
  }
  const d2page = (pi: number) => doc?.pages[pi]?.id
  /** Back to the last saved version (throws away changes since the last Save). */
  const resetDefault = () => {
    if (state === 'saved') return
    if (!window.confirm('Go back to your last saved version? Changes since your last Save will be lost.')) return
    revert()
    setHistory([])
    setSel(null)
  }
  /** New blank page right after page i, same size and direction. */
  const addPageAfter = (i: number) =>
    change((d) => {
      const ref = d.pages[i] ?? d.pages[d.pages.length - 1]
      const pages = [...d.pages]
      pages.splice(i + 1, 0, { id: uid(), size: ref?.size ?? 'letter', landscape: ref?.landscape ?? false, widgets: [] })
      return { pages }
    })

  const selPage = doc?.pages.find((p) => p.id === sel?.page)
  const selIds = sel?.ids ?? []
  const selWs = selPage ? selPage.widgets.filter((w) => selIds.includes(w.id)) : []
  const selW = selWs.length === 1 ? selWs[0] : undefined
  const pick = (pageId: string, id: string | null, additive: boolean) => {
    if (!id) return setSel(null)
    if (!additive || sel?.page !== pageId) return setSel({ page: pageId, ids: [id] })
    const ids = selIds.includes(id) ? selIds.filter((x) => x !== id) : [...selIds, id]
    setSel(ids.length ? { page: pageId, ids } : null)
  }
  const setPageW = (pageId: string, fn: (ws: Widget[]) => Widget[]) => change((d) => ({ pages: d.pages.map((p) => (p.id === pageId ? { ...p, widgets: fn(p.widgets) } : p)) }))
  /** Change the selected chart; charts linked to it (copied across the lineup) get the same change, except who it's for and notes. */
  const setProps = (patch: Partial<Widget['props']>) => {
    if (!selPage || !selW) return
    const link = selW.props.link
    const shared = { ...patch }
    delete shared.player
    delete shared.slot
    delete shared.text
    delete shared.pos
    change((d) => ({
      pages: d.pages.map((p) => ({
        ...p,
        widgets: p.widgets.map((x) => (x.id === selW.id ? { ...x, props: { ...x.props, ...patch } } : link && x.props.link === link && x.type === selW.type ? { ...x, props: { ...x.props, ...shared } } : x)),
      })),
    }))
  }
  const linkedCount = (w?: Widget) => (w?.props.link && doc ? doc.pages.reduce((n, p) => n + p.widgets.filter((x) => x.props.link === w.props.link && x.type === w.type).length, 0) : 0)
  const removeSel = () => {
    if (!selPage || !selWs.length) return
    setPageW(selPage.id, (ws) => ws.filter((w) => !selIds.includes(w.id)))
    setSel(null)
  }
  /** Copy the selected chart(s) and put the copy right below, pushing the rest down. */
  const dupSel = () => {
    if (!selPage || !selWs.length) return
    const top = Math.min(...selWs.map((w) => w.y))
    const bottom = Math.max(...selWs.map((w) => w.y + w.h))
    const copies = selWs.map((w) => ({ ...w, id: uid(), y: w.y - top + bottom, props: { ...w.props } }))
    setPageW(selPage.id, (ws) => {
      let out = [...ws]
      for (const c of copies) out = arrange([...out, c], c, 'move')
      return out
    })
    setSel({ page: selPage.id, ids: copies.map((c) => c.id) })
  }
  const frontSel = () => selPage && selWs.length && setPageW(selPage.id, (ws) => [...ws.filter((w) => !selIds.includes(w.id)), ...selWs])
  /** The selected group of charts, copied once for every other picked hitter (stacked below, new pages as needed). */
  const groupPlayer = (() => {
    const n = new Map<string, number>()
    for (const w of selWs) {
      const nm = w.props.player || (w.props.slot ? ctx.rowOrder[w.props.slot - 1] : '')
      if (nm) n.set(nm, (n.get(nm) || 0) + 1)
    }
    return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  })()
  const forEveryHitter = () => {
    if (!doc || !selPage || !selWs.length) return
    const n = ctx.rowOrder.length
    if (!n) return setPickPlayers(true)
    const gSlot = groupPlayer ? ctx.rowOrder.indexOf(groupPlayer) + 1 : 0
    const others = Array.from({ length: n }, (_, i) => i + 1).filter((k) => k !== gSlot)
    if (!others.length) return setPickPlayers(true)
    if (!window.confirm(`Copy these ${selWs.length} chart${selWs.length === 1 ? '' : 's'} for ${others.length} more lineup spot${others.length === 1 ? '' : 's'}? They stay linked: turning something on or off in one changes them all.`)) return
    const top = Math.min(...selWs.map((w) => w.y))
    const blockH = Math.max(...selWs.map((w) => w.y + w.h)) - top + 1
    const rows = pageInches(selPage).h * 4
    const links = new Map(selWs.map((w) => [w.id, w.props.link || uid()]))
    const selSet = new Set(selIds)
    change((d) => {
      const pages = d.pages.map((p) => ({
        ...p,
        // the original group becomes lineup spot charts too, linked to its copies
        widgets: p.widgets.map((w) => (selSet.has(w.id) ? { ...w, props: { ...w.props, link: links.get(w.id), ...(catalogOf(w.type).perPlayer && gSlot ? { player: '', slot: gSlot } : {}) } } : w)),
      }))
      let pi = pages.findIndex((p) => p.id === selPage.id)
      let y = bottomOf(pages[pi].widgets) + 1
      for (const slot of others) {
        if (y + blockH - 1 > rows) {
          const np: Page = { id: uid(), size: selPage.size, landscape: selPage.landscape, widgets: [] }
          pages.splice(pi + 1, 0, np)
          pi++
          y = 0
        }
        for (const w of selWs) {
          const usesPlayer = catalogOf(w.type).perPlayer
          pages[pi].widgets.push({ ...w, id: uid(), y: w.y - top + y, props: { ...w.props, link: links.get(w.id), ...(usesPlayer ? { player: '', slot } : {}) } })
        }
        y += blockH
      }
      return { pages }
    })
    setSel(null)
  }

  /** Dragged off its page: drop onto whichever page is under the pointer. */
  const pageAt = (x: number, y: number) => {
    for (const el of document.elementsFromPoint(x, y)) {
      const id = (el as HTMLElement).dataset?.pageId
      if (id) return { id, rect: el.getBoundingClientRect() }
    }
    return null
  }
  const dropOut = (fromId: string, d: DropOut) => {
    const t = pageAt(d.clientX, d.clientY)
    if (!t || t.id === fromId || !doc) return false
    const target = doc.pages.find((p) => p.id === t.id)
    if (!target) return false
    const cols = pageInches(target).w * 4
    const w = Math.min(d.chart.w, cols)
    const fr = pageFrame(target, scale)
    const x = Math.max(0, Math.min(cols - w, Math.floor((d.clientX - t.rect.left - fr.pad) / fr.unit) - d.gx))
    const y = Math.max(0, Math.floor((d.clientY - t.rect.top - fr.pad) / fr.unit) - d.gy)
    const moved = { ...d.chart, x, y, w }
    update((doc2) => ({ pages: doc2.pages.map((p) => (p.id === fromId ? { ...p, widgets: d.rest } : p.id === t.id ? { ...p, widgets: placeOn(p.widgets, moved) } : p)) }))
    setSel({ page: t.id, ids: [moved.id] })
    return true
  }

  const print = () => {
    try {
      localStorage.setItem(PRINT_KEY, JSON.stringify({ kind, doc }))
    } catch {}
    const q = new URLSearchParams({ kind, opp: String(f.opp ?? ''), games: String(f.games), players: f.players.join('|'), source: f.source || 'all', exclude: (f.exclude || []).join('|') })
    window.open(`/scout-print?${q}`, '_blank')
  }

  if (!doc) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />

  const maxPageW = Math.max(...doc.pages.map((p) => pageInches(p).w))
  const scale = Math.min(full ? 1.6 : 1.25, (width - 2) / (maxPageW * 96))
  const cat = selW ? catalogOf(selW.type) : null

  const body = (
    <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-4 lg:space-y-0 lg:items-start">
      <div className="space-y-3 min-w-0">
        {/* Filters + actions */}
        <section className="bg-white rounded-3xl border border-slate-200/90 p-3 shadow-xs space-y-2">
          <div className="grid grid-cols-[1fr_110px] lg:grid-cols-[1fr_150px] gap-2">
            <select value={f.opp ?? ''} onChange={(e) => setF({ opp: e.target.value ? Number(e.target.value) : null, exclude: [] })} className={inputSm}>
              <option value="">Choose a team…</option>
              <option value={GRANT_TEAM}>Grant (Our Team) ●</option>
              {teamList.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {withData.has(o.id) ? ' ●' : ''}
                </option>
              ))}
            </select>
            <select value={String(f.games)} onChange={(e) => setF({ games: e.target.value === 'all' ? 'all' : (Number(e.target.value) as 5 | 10) })} className={inputSm}>
              <option value="all">All Games</option>
              <option value="5">Last 5</option>
              <option value="10">Last 10</option>
            </select>
          </div>
          {f.opp && <GamePicker own={f.opp === GRANT_TEAM} f={f} setF={setF} games={data?.allGames ?? []} used={new Set((data?.games ?? []).map((g) => g.id))} />}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button type="button" onClick={() => setAdding(!adding)} className={`${btn} !bg-[#1746b8] !text-white !border-[#1746b8]`}>
              <Plus className="w-3.5 h-3.5" /> Chart
            </button>
            {kind === 'defense' && (
              <button type="button" onClick={() => change((d) => ({ pages: [...d.pages, ...pocketSheets()] }))} className={btn} title="Add 2 letter sheets of 3×5 pocket cards, one per position">
                <Plus className="w-3.5 h-3.5" /> Pocket Cards
              </button>
            )}
            <button type="button" onClick={() => addPageAfter(doc.pages.length - 1)} className={btn}>
              <LayoutGrid className="w-3.5 h-3.5" /> + Page
            </button>
            <button type="button" onClick={resetDefault} disabled={state === 'saved'} className={btn} title="Throw away changes since your last Save">
              <RotateCcw className="w-3.5 h-3.5" /> Reset to Last Save
            </button>
            <button type="button" onClick={() => save()} disabled={(state === 'saved' && !lineupDirty) || state === 'saving'} className={`${btn} ${state === 'dirty' || state === 'error' || lineupDirty ? '!bg-[#1746b8] !text-white !border-[#1746b8]' : ''}`}>
              <Save className="w-3.5 h-3.5" /> {state === 'saving' ? 'Saving…' : state === 'saved' && !lineupDirty ? 'Saved' : state === 'error' ? 'Retry Save' : 'Save'}
            </button>
            <span className="w-px h-6 bg-slate-200 mx-0.5" />
            <button type="button" onClick={() => setPickPlayers(!pickPlayers)} className={btn} disabled={!f.opp}>
              <Users className="w-3.5 h-3.5" /> Hitters ({ctx.selected.length})
            </button>
            {kind !== 'pitching' && (
              <select
                value={doc.rowSort || 'lineup'}
                onChange={(e) => sortRows(e.target.value as 'lineup' | 'name' | 'jersey')}
                className="h-9 px-2 rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-700"
                aria-label="Row order"
              >
                <option value="lineup">Rows: Lineup Order</option>
                <option value="name">Rows: By Name</option>
                <option value="jersey">Rows: By Jersey #</option>
              </select>
            )}
            <button type="button" onClick={() => setMulti(!multi)} className={`${btn} ${multi ? '!bg-amber-500 !text-white !border-amber-500' : ''}`}>
              <BoxSelect className="w-3.5 h-3.5" /> {multi ? 'Selecting…' : 'Select Multiple'}
            </button>
            <button type="button" onClick={undo} disabled={!history.length} className={btn}>
              <Undo2 className="w-3.5 h-3.5" /> Undo
            </button>
            <button type="button" onClick={print} disabled={!f.opp} className={btn}>
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <button type="button" onClick={toggleFull} className={btn}>
              {full ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />} {full ? 'Exit Full Screen' : 'Full Screen'}
            </button>
            {loading && <span className="text-[11px] font-bold text-slate-400">Loading…</span>}
          </div>
          {adding && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-2 space-y-1">
              <div className="text-[11px] font-bold text-slate-500 px-1">Adds to page {doc.pages.findIndex((p) => p.id === targetPage?.id) + 1} (the selected chart’s page, or the last page)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1">
                {(moreCharts || kind === 'pitching' ? typesFor(kind) : typesFor(kind).filter((c) => TOP_CHARTS[kind].includes(c.type))).map((c) => (
                  <button key={c.type} type="button" onClick={() => addWidget(c.type)} className="text-left rounded-xl p-1.5 bg-white hover:bg-blue-50 border border-slate-100 cursor-pointer flex gap-2 items-start">
                    <ChartThumb type={c.type} ctx={ctx} />
                    <span className="min-w-0 pt-0.5">
                      <span className="block text-xs font-extrabold text-slate-900">{c.label}</span>
                      <span className="block text-[11px] text-slate-500 leading-snug">{c.blurb}</span>
                    </span>
                  </button>
                ))}
                {kind !== 'pitching' && typesFor(kind).length > TOP_CHARTS[kind].length && (
                  <button type="button" onClick={() => setMoreCharts(!moreCharts)} className="rounded-xl px-2.5 py-1.5 bg-white border border-dashed border-slate-300 text-xs font-extrabold text-[#1746b8] cursor-pointer min-h-11">
                    {moreCharts ? 'Fewer Charts' : `More Charts (${typesFor(kind).filter((c) => !TOP_CHARTS[kind].includes(c.type)).length})`}
                  </button>
                )}
                {kind !== 'pitching' && (
                  <button type="button" onClick={addHitterCards} className="text-left rounded-xl px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 cursor-pointer">
                    <div className="text-xs font-extrabold text-[#1746b8]">{kind === 'defense' ? 'Positioning Rows' : 'Hitter Cards'} for Every Picked Hitter</div>
                    <div className="text-[11px] text-slate-500">New pages, one per hitter, 4 per page</div>
                  </button>
                )}
              </div>
            </div>
          )}
          {pickPlayers && f.opp && (
            <div className="rounded-2xl bg-slate-50 p-2 space-y-1.5">
              <div className="flex items-center gap-2">
                <div className={`${h} flex-1`}>Tap in Lineup Order</div>
                <button type="button" onClick={() => setF({ players: hitters.slice(0, 9).map((x) => x.name) })} className="text-[11px] font-extrabold text-[#1746b8] cursor-pointer">Top 9 by PA</button>
                <button type="button" onClick={() => setF({ players: [] })} className="text-[11px] font-extrabold text-slate-500 cursor-pointer">Clear</button>
              </div>
              <div className="flex flex-wrap gap-1">
                {hitters.map((x) => {
                  const i = f.players.indexOf(x.name)
                  return (
                    <button
                      key={x.name}
                      type="button"
                      onClick={() => setF({ players: i >= 0 ? f.players.filter((n) => n !== x.name) : [...f.players, x.name] })}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${i >= 0 ? 'bg-[#1746b8] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}
                    >
                      {i >= 0 && <span className="font-black mr-1">{i + 1}.</span>}
                      {x.name} <span className={i >= 0 ? 'text-blue-200' : 'text-slate-400'}>{x.pa}</span>
                    </button>
                  )
                })}
                {!hitters.length && <p className="text-xs text-slate-500">No hitters for this team yet.</p>}
              </div>
            </div>
          )}
        </section>

        {/* Pages */}
        <div ref={wrap} className="space-y-4">
          {doc.pages.map((p, i) => (
            <div key={p.id} className="space-y-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-extrabold text-slate-500">Page {i + 1}</span>
                <select value={p.size} onChange={(e) => setPage(p.id, { size: e.target.value as PageSize })} className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-bold">
                  {Object.entries(SIZES).map(([k, s]) => (
                    <option key={k} value={k}>{s.label}</option>
                  ))}
                </select>
                <button type="button" onClick={() => setPage(p.id, { landscape: !p.landscape })} className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-bold cursor-pointer">
                  {p.landscape ? 'Landscape' : 'Portrait'}
                </button>
                <button type="button" onClick={() => addPageAfter(i)} className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-bold flex items-center gap-1 cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> Page Below
                </button>
                {doc.pages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => window.confirm(`Delete page ${i + 1}${p.widgets.length ? ` and its ${p.widgets.length} chart${p.widgets.length === 1 ? '' : 's'}` : ''}? Undo brings it back.`) && change((d) => ({ pages: d.pages.filter((x) => x.id !== p.id) }))}
                    className="h-8 px-2 rounded-lg border border-red-200 bg-white text-[11px] font-bold text-red-600 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Page
                  </button>
                )}
              </div>
              <div className="overflow-x-auto rounded-md bg-slate-200 p-px">
                <ReportPage
                  page={p}
                  ctx={ctx}
                  scale={scale}
                  editable
                  selectedIds={sel?.page === p.id ? sel.ids : []}
                  multi={multi}
                  highlight={hoverPage === p.id}
                  onSelect={(id, add) => pick(p.id, id, add)}
                  onChange={(ws) => setPageWidgets(p.id, ws)}
                  onBegin={snap}
                  onDragAt={(pt) => {
                    const t = pt ? pageAt(pt.x, pt.y) : null
                    setHoverPage(t && t.id !== p.id ? t.id : null)
                  }}
                  onDropOut={(d) => dropOut(p.id, d)}
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => change((d) => ({ pages: [...d.pages, { id: uid(), size: d.pages[d.pages.length - 1]?.size ?? 'letter', landscape: d.pages[d.pages.length - 1]?.landscape ?? false, widgets: [] }] }))}
            className="w-full py-3 rounded-2xl border-2 border-dashed border-slate-300 text-xs font-extrabold text-slate-500 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" /> Add Page
          </button>
        </div>
      </div>

      {/* Side panels */}
      <aside className={`space-y-3 ${full ? 'lg:sticky lg:top-3' : 'lg:sticky lg:top-20'}`}>
        {selWs.length > 1 && selPage ? (
          <section className={`${panel} fixed lg:static left-2 right-2 bottom-24 z-[70]`}>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <div className={h}>Group</div>
                <div className="text-sm font-extrabold text-slate-900">{selWs.length} Charts Selected</div>
                <div className="text-[11px] text-slate-500">{selWs.map((w) => catalogOf(w.type).label).join(', ')}</div>
              </div>
              <button type="button" onClick={() => setSel(null)} aria-label="Close" className="gen-hit w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <button type="button" onClick={forEveryHitter} className={`${btn} w-full justify-center !bg-[#1746b8] !text-white !border-[#1746b8]`}>
              <CopyPlus className="w-3.5 h-3.5" /> Copy for Every Picked Hitter
            </button>
            <p className="text-[11px] text-slate-500">
              {groupPlayer ? `Built for ${groupPlayer}. ` : ''}Makes one copy of this group for each of the {Math.max(0, ctx.selected.filter((n) => n !== groupPlayer).length)} other hitters picked in Hitters, swapping in their name. Copies stack below, adding pages as needed.
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              <button type="button" onClick={dupSel} className={btn}>
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
              <button type="button" onClick={frontSel} className={btn}>
                <ArrowUpToLine className="w-3.5 h-3.5" /> Front
              </button>
              <button type="button" onClick={removeSel} className={`${btn} !text-red-600`}>
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </section>
        ) : selW && selPage && cat ? (
          <div className="space-y-3 fixed lg:static left-2 right-2 bottom-24 z-[70] max-h-[55vh] overflow-y-auto lg:max-h-[calc(100vh-7rem)]">
            {/* Chart: what's in it */}
            <section className={panel}>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className={h}>Chart</div>
                  <div className="text-sm font-extrabold text-slate-900 truncate">{cat.label}</div>
                  {linkedCount(selW) > 1 && <div className="text-[11px] font-bold text-amber-600">Linked to {linkedCount(selW)} copies: changes apply to all</div>}
                  <div className="text-[11px] text-slate-500">{cat.blurb}</div>
                </div>
                <button type="button" onClick={() => setSel(null)} aria-label="Close" className="gen-hit w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {cat.perPlayer && (
                <label className="block">
                  <span className={h}>Hitter</span>
                  <select
                    value={selW.props.player ? selW.props.player : selW.props.slot ? `slot:${selW.props.slot}` : ''}
                    onChange={(e) => {
                      const v = e.target.value
                      if (v.startsWith('slot:')) setProps({ player: '', slot: Number(v.slice(5)) })
                      else setProps({ player: v, slot: undefined })
                    }}
                    className={`${inputSm} mt-1`}
                  >
                    {selW.type !== 'posrow' && <option value="">{selW.type === 'hittercard' ? 'First Picked Hitter' : 'Whole Team'}</option>}
                    {cat.slot && (
                      <optgroup label="Lineup Spot (follows the Hitters list)">
                        {Array.from({ length: 12 }, (_, i) => (
                          <option key={i} value={`slot:${i + 1}`}>
                            Spot {i + 1}
                            {ctx.selected[i] ? ` · ${ctx.selected[i]}` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Hitter">
                      {hitters.map((x) => (
                        <option key={x.name} value={x.name}>{x.name} ({x.pa} PA)</option>
                      ))}
                    </optgroup>
                  </select>
                </label>
              )}
              {(selW.type === 'posrow' || selW.type === 'hittercard' || ((selW.type === 'playerbox' || selW.type === 'spray') && (selW.props.player || selW.props.slot))) && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" onClick={() => moveRow(-1)} className={btn}>
                    <ArrowUp className="w-3.5 h-3.5" /> Row Up
                  </button>
                  <button type="button" onClick={() => moveRow(1)} className={btn}>
                    <ArrowDown className="w-3.5 h-3.5" /> Row Down
                  </button>
                </div>
              )}
              {cat.posPick && (
                <label className="block">
                  <span className={h}>Position</span>
                  <select value={selW.props.pos || 'SS'} onChange={(e) => setProps({ pos: e.target.value })} className={`${inputSm} mt-1`}>
                    {POCKET_POS.map((x) => (
                      <option key={x} value={x}>{x}</option>
                    ))}
                  </select>
                </label>
              )}
              {cat.scenOne && (
                <label className="block">
                  <span className={h}>Situation</span>
                  <select value={selW.props.scenario || 'all'} onChange={(e) => setProps({ scenario: e.target.value })} className={`${inputSm} mt-1`}>
                    {SCENARIOS.map((x) => (
                      <option key={x.key} value={x.key}>{x.label}</option>
                    ))}
                  </select>
                </label>
              )}
              {cat.order && (
                <div>
                  <span className={h}>Sprays · Order and On/Off</span>
                  <ul className="mt-1 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {(selW.props.scen?.length ? [...selW.props.scen, ...SCENARIOS.map((x) => x.key).filter((k) => !selW.props.scen!.includes(k))] : SCENARIOS.map((x) => x.key)).map((k, i, arr) => {
                      const hidden = hiddenOf(selW)
                      const isOn = !hidden.includes(k)
                      const mv = (d: -1 | 1) => {
                        const a = [...arr]
                        const j = i + d
                        if (j < 0 || j >= a.length) return
                        ;[a[i], a[j]] = [a[j], a[i]]
                        setProps({ scen: a })
                      }
                      return (
                        <li key={k} className="flex items-center gap-1 px-2 py-1">
                          <button type="button" onClick={() => setProps({ hide: isOn ? [...hidden, k] : hidden.filter((x) => x !== k) })} className={`flex-1 text-left text-xs font-bold cursor-pointer ${isOn ? 'text-slate-800' : 'text-slate-400 line-through'}`}>
                            {SCENARIOS.find((x) => x.key === k)?.label}
                          </button>
                          <button type="button" aria-label="Left" onClick={() => mv(-1)} className="gen-hit w-6 h-6 rounded text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer">
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" aria-label="Right" onClick={() => mv(1)} className="gen-hit w-6 h-6 rounded text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer">
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  <button type="button" onClick={splitRow} className={`${btn} w-full justify-center mt-1.5`}>
                    <LayoutGrid className="w-3.5 h-3.5" /> Split Into Separate Charts
                  </button>
                  <p className="text-[10px] text-slate-400 mt-1">Split turns this row into a Player Box + one spray per situation, so you can drag, resize, swap or delete each one. Then Select Multiple → Copy for Every Picked Hitter to repeat your custom row.</p>
                </div>
              )}
              {cat.dotPick && (
                <div>
                  <span className={h}>Dot Colors</span>
                  <div className="grid grid-cols-2 gap-1 mt-1">
                    {(['result', 'traj'] as const).map((m) => (
                      <button key={m} type="button" onClick={() => setProps({ dots: m })} className={`py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${(selW.props.dots || (selW.type === 'posrow' ? 'result' : 'traj')) === m ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                        {m === 'result' ? 'By Result' : 'GB / LD / FB'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {cat.scenPick && (
                <div>
                  <span className={h}>Situations (Columns per Position)</span>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {SCENARIOS.map((x) => {
                      const cur = selW.props.scen?.length ? selW.props.scen : ['all', 'k2']
                      const isOn = cur.includes(x.key)
                      return (
                        <button
                          key={x.key}
                          type="button"
                          onClick={() => setProps({ scen: SCENARIOS.map((y) => y.key).filter((k) => (k === x.key ? !isOn : cur.includes(k))) })}
                          className={`px-2 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${isOn ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-500'}`}
                        >
                          {x.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {cat.metricPick && (
                <div>
                  <span className={h}>Show</span>
                  <div className="grid grid-cols-2 gap-1 mt-1">
                    {(['swing', 'whiff'] as const).map((m) => (
                      <button key={m} type="button" onClick={() => setProps({ metric: m })} className={`py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${(selW.props.metric || 'swing') === m ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                        {m === 'swing' ? 'Swing %' : 'Whiff %'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {cat.sort && (
                <div>
                  <span className={h}>Sort By</span>
                  <div className="grid grid-cols-3 gap-1 mt-1">
                    {([['default', cat.sort], ['name', 'Name'], ['jersey', 'Jersey #']] as const).map(([k, l]) => (
                      <button key={k} type="button" onClick={() => setProps({ sort: k })} className={`py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${(selW.props.sort || 'default') === k ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {cat.count && (
                <label className="block">
                  <span className={h}>Last PAs Shown · {selW.props.count || 10}</span>
                  <input type="range" min={3} max={20} step={1} value={selW.props.count || 10} onChange={(e) => setProps({ count: Number(e.target.value) })} className="w-full" />
                </label>
              )}
              {cat.minPa && (
                <label className="block">
                  <span className={h}>Min PA · {selW.props.minPa ?? 3}</span>
                  <input type="range" min={1} max={15} step={1} value={selW.props.minPa ?? 3} onChange={(e) => setProps({ minPa: Number(e.target.value) })} className="w-full" />
                </label>
              )}
              {cat.elements.length > 0 && (
                <div>
                  <span className={h}>Elements</span>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {cat.elements.map((el) => {
                      const hidden = hiddenOf(selW)
                      const isOn = !hidden.includes(el.key)
                      return (
                        <button
                          key={el.key}
                          type="button"
                          onClick={() => setProps({ hide: isOn ? [...hidden, el.key] : hidden.filter((k) => k !== el.key) })}
                          className={`px-2 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${isOn ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-500 line-through'}`}
                        >
                          {el.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              {cat.cols && <ColumnPicker keys={colKeys(selW)} onChange={(cols) => setProps({ cols })} />}
              {cat.text && (
                <label className="block">
                  <span className={h}>{selW.type === 'text' ? 'Text' : 'Notes'}</span>
                  <textarea value={selW.props.text ?? ''} onChange={(e) => setProps({ text: e.target.value })} rows={4} className="mt-1 w-full px-2.5 py-2 rounded-lg border border-slate-200 text-sm" />
                </label>
              )}
            </section>

            {/* Format: how it looks */}
            <section className={panel}>
              <div className={h}>Format</div>
              <label className="block">
                <span className={h}>Title</span>
                <input value={selW.props.title ?? ''} onChange={(e) => setProps({ title: e.target.value })} placeholder="Default title" className={`${inputSm} mt-1`} />
              </label>
              <div>
                <span className={h}>Title Style</span>
                <div className="grid grid-cols-3 gap-1 mt-1">
                  {(['line', 'bar', 'none'] as HeaderStyle[]).map((s) => (
                    <button key={s} type="button" onClick={() => setProps({ headerStyle: s })} className={`py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${(selW.props.headerStyle || 'line') === s ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {s === 'line' ? 'Underline' : s === 'bar' ? 'Filled Bar' : 'None'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className={h}>Accent Color</span>
                <div className="flex gap-1.5 mt-1 flex-wrap">
                  {ACCENTS.map((c) => (
                    <button key={c} type="button" aria-label={c} onClick={() => setProps({ accent: c })} className={`gen-hit w-7 h-7 rounded-full cursor-pointer ${(selW.props.accent || '#1746b8') === c ? 'ring-2 ring-offset-2 ring-slate-900' : ''}`} style={{ background: c }} />
                  ))}
                </div>
              </div>
              <div>
                <span className={h}>Background</span>
                <div className="flex gap-1.5 mt-1 flex-wrap">
                  {BGS.map((c) => (
                    <button key={c} type="button" aria-label={c} onClick={() => setProps({ bg: c })} className={`gen-hit w-7 h-7 rounded-lg border border-slate-300 cursor-pointer ${(selW.props.bg || '#ffffff') === c ? 'ring-2 ring-offset-2 ring-slate-900' : ''}`} style={{ background: c }} />
                  ))}
                </div>
              </div>
              <label className="block">
                <span className={h}>Text Size · {Math.round((selW.props.font ?? 1) * 100)}%</span>
                <input type="range" min={0.6} max={2} step={0.05} value={selW.props.font ?? 1} onChange={(e) => setProps({ font: Number(e.target.value) })} className="w-full" />
              </label>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input type="checkbox" checked={!!selW.props.border} onChange={(e) => setProps({ border: e.target.checked })} /> Border
                </label>
                {(selW.type === 'title' || selW.type === 'text') && (
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <input type="checkbox" checked={selW.props.align === 'center'} onChange={(e) => setProps({ align: e.target.checked ? 'center' : 'left' })} /> Centered
                  </label>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button type="button" onClick={dupSel} className={btn}>
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
                <button type="button" onClick={frontSel} className={btn}>
                  <ArrowUpToLine className="w-3.5 h-3.5" /> Front
                </button>
                <button type="button" onClick={removeSel} className={`${btn} !text-red-600`}>
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
              <p className="text-[10px] text-slate-400">Drag to move (drop it on another page to move it there). Pull a corner to resize. Charts in the way slide down or narrow to make room. Shift/⌘-click or Select Multiple to pick a group.</p>
            </section>
          </div>
        ) : (
          <section className={`${panel} hidden lg:block`}>
            <div className={h}>How It Works</div>
            <p className="text-xs text-slate-600">Pick a team and hitters. Tap a chart: the Chart panel picks what it shows, the Format panel picks how it looks. Drag to move (even to another page), pull a corner to resize. Select Multiple to copy a group of charts for every hitter. Tap Save when you like it; every coach sees the saved layout.</p>
          </section>
        )}
      </aside>
    </div>
  )

  if (!full) return body
  return (
    <div className="fixed inset-0 z-[60] bg-[#eef2f7] overflow-y-auto">
      <div className="px-3 sm:px-5" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))', paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
        <div className="text-base font-black text-slate-900 mb-2">{kind === 'offense' ? 'Offensive Scouting' : kind === 'defense' ? 'Defensive Positioning' : 'Pitching Scouting'}</div>
        {body}
      </div>
    </div>
  )
}

/** Pick, remove and reorder the stat columns of a table/tiles widget. */
function ColumnPicker({ keys, onChange }: { keys: string[]; onChange: (k: string[]) => void }) {
  const [adding, setAdding] = useState(false)
  const move = (i: number, d: -1 | 1) => {
    const k = [...keys]
    const j = i + d
    if (j < 0 || j >= k.length) return
    ;[k[i], k[j]] = [k[j], k[i]]
    onChange(k)
  }
  return (
    <div>
      <div className="flex items-center">
        <span className={`${h} flex-1`}>Stats Shown</span>
        {adding ? <CloseX onClick={() => setAdding(false)} className="!w-7 !h-7" /> : <button type="button" onClick={() => setAdding(true)} className="text-[11px] font-extrabold text-[#1746b8] cursor-pointer">+ Add Stat</button>}
      </div>
      <ul className="mt-1 divide-y divide-slate-100 rounded-lg border border-slate-200">
        {keys.map((k, i) => (
          <li key={k} className="flex items-center gap-1 px-2 py-1">
            <span className="flex-1 text-xs font-bold text-slate-800">{metricOf(k)?.label ?? k}</span>
            <button type="button" aria-label="Up" onClick={() => move(i, -1)} className="gen-hit w-6 h-6 rounded text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer">
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button type="button" aria-label="Down" onClick={() => move(i, 1)} className="gen-hit w-6 h-6 rounded text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer">
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button type="button" aria-label="Remove" onClick={() => onChange(keys.filter((x) => x !== k))} className="gen-hit w-6 h-6 rounded text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </li>
        ))}
      </ul>
      {adding && (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {METRICS.filter((m) => !keys.includes(m.key)).map((m) => (
            <button key={m.key} type="button" onClick={() => onChange([...keys, m.key])} className="px-2 py-1 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer hover:bg-blue-50">
              + {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Which of this team's games feed the report: Grant games, their other games, or hand-picked (tap a game to leave it out). */
function GamePicker({ own, f, setF, games, used }: { own?: boolean; f: Filters; setF: (p: Partial<Filters>) => void; games: SGame[]; used: Set<string> }) {
  const [open, setOpen] = useState(false)
  const source = own ? 'all' : f.source || 'all'
  const exclude = new Set(f.exclude || [])
  const ours = games.filter((g) => g.grant_game !== false).length
  const other = games.length - ours
  const toggle = (id: string) => {
    const next = new Set(exclude)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setF({ exclude: [...next] })
  }
  const short = (t: string | null | undefined) => (t || '').replace(/\s+(Varsity|JV|Junior Varsity).*$/i, '')
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 flex-wrap">
        {!own && (
          [
            ['all', `All (${games.length})`],
            ['grant', `vs Grant (${ours})`],
            ['other', `Their Other Games (${other})`],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setF({ source: k })} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${source === k ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
            {l}
          </button>
        ))}
        {own && <span className="text-[11px] font-bold text-slate-500">Every Grant game loaded</span>}
        <button type="button" onClick={() => setOpen(!open)} className="ml-auto px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer bg-white border border-slate-200 text-slate-700">
          Using {used.size} of {games.length} Games {open ? '▴' : '▾'}
        </button>
      </div>
      {open && (
        <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-72 overflow-y-auto">
          {games.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">No games loaded for this team.</li>}
          {games.map((g) => {
            const grant = !own && g.grant_game !== false
            const inSource = source === 'all' || (source === 'grant' ? grant : !grant)
            const on = !exclude.has(g.id)
            return (
              <li key={g.id} className={`flex items-center gap-2 px-3 py-1.5 ${inSource ? '' : 'opacity-40'}`}>
                <input type="checkbox" checked={on} disabled={!inSource} onChange={() => toggle(g.id)} className="w-4 h-4 accent-[#1746b8]" />
                {!own && <span className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase ${grant ? 'bg-blue-100 text-[#1746b8]' : 'bg-amber-100 text-amber-800'}`}>{grant ? 'Grant' : 'Other'}</span>}
                <span className="flex-1 min-w-0 truncate text-xs font-bold text-slate-800">
                  {new Date(g.game_date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {grant ? (g.home_away === 'Away' ? 'vs Grant' : '@ Grant') : `${g.home_away === 'Home' ? '@' : 'vs'} ${short(g.our_side_team)}`}
                </span>
                {g.our_runs != null && g.opp_runs != null && (
                  <span className={`text-[11px] font-black tabular-nums ${g.opp_runs > g.our_runs ? 'text-emerald-600' : g.opp_runs < g.our_runs ? 'text-red-600' : 'text-slate-500'}`}>
                    {g.opp_runs > g.our_runs ? 'W' : g.opp_runs < g.our_runs ? 'L' : 'T'} {g.opp_runs}-{g.our_runs}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
