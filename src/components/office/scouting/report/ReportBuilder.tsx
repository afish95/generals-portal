'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpToLine, Copy, LayoutGrid, Plus, Printer, Trash2, Undo2, Users, X } from 'lucide-react'
import { useOpponents } from '@/lib/opponents'
import { inputSm } from '@/components/ui'
import ReportPage from './ReportPage'
import { CATALOG, catalogOf, pageInches, SIZES, type Page, type PageSize, type ReportDoc, type Widget, type WType } from './widgets'
import { uid, useFilters, useReportDoc, useWidgetCtx, type ReportKind } from './model'

const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const btn = 'h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-40'

/** Coach Office → Scouting → a report tab: team/player filters, a multi-page canvas of widgets, a format panel, Print. */
export default function ReportBuilder({ kind }: { kind: ReportKind }) {
  const opps = useOpponents()
  const [f, setF] = useFilters(kind)
  const { ctx, hitters, loading } = useWidgetCtx(f)
  const { doc, update, saved } = useReportDoc(kind)
  const [sel, setSel] = useState<{ page: string; id: string } | null>(null)
  const [adding, setAdding] = useState<string | null>(null) // page id
  const [pickPlayers, setPickPlayers] = useState(false)
  const [history, setHistory] = useState<ReportDoc[]>([])
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(360)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  // Teams with games first
  const [withData, setWithData] = useState<Set<number>>(new Set())
  useEffect(() => {
    import('@/lib/supabase').then(({ createClient }) =>
      createClient()
        .from('scout_games')
        .select('opponent_id')
        .then(({ data }) => setWithData(new Set(((data as { opponent_id: number | null }[]) || []).map((x) => x.opponent_id).filter((x): x is number => x != null))))
    )
  }, [])
  const teamList = useMemo(() => [...opps.values()].sort((a, b) => Number(withData.has(b.id)) - Number(withData.has(a.id)) || a.name.localeCompare(b.name)), [opps, withData])

  const change = (fn: (d: ReportDoc) => ReportDoc, snapshot = true) => {
    if (snapshot && doc) setHistory((hst) => [...hst.slice(-30), doc])
    update(fn)
  }
  const undo = () => {
    const prev = history[history.length - 1]
    if (!prev) return
    setHistory((hst) => hst.slice(0, -1))
    update(() => prev)
  }
  const setWidget = (pageId: string, w: Widget, snapshot = false) => change((d) => ({ pages: d.pages.map((p) => (p.id === pageId ? { ...p, widgets: p.widgets.map((x) => (x.id === w.id ? w : x)) } : p)) }), snapshot)
  const setPage = (pageId: string, patch: Partial<Page>) => change((d) => ({ pages: d.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)) }))

  const addWidget = (pageId: string, type: WType) => {
    const c = catalogOf(type)
    change((d) => ({
      pages: d.pages.map((p) => {
        if (p.id !== pageId) return p
        const { w: wi, h: hi } = pageInches(p)
        const cols = wi * 4
        const bottom = p.widgets.reduce((m, x) => Math.max(m, x.y + x.h), 0)
        const w = Math.min(c.w, cols)
        const hgt = Math.min(c.h, hi * 4)
        const y = Math.min(bottom + (bottom ? 1 : 0), hi * 4 - hgt)
        const nw: Widget = { id: uid(), type, x: 0, y: Math.max(0, y), w, h: hgt, props: { border: type !== 'title', player: c.perPlayer && type === 'hittercard' ? ctx.selected[0] ?? '' : '' } }
        setTimeout(() => setSel({ page: pageId, id: nw.id }), 0)
        return { ...p, widgets: [...p.widgets, nw] }
      }),
    }))
    setAdding(null)
  }

  /** One Hitter Card per picked hitter, 4 per letter page, on new pages. */
  const addHitterCards = () => {
    if (!ctx.selected.length) return setPickPlayers(true)
    change((d) => {
      const pages = [...d.pages]
      for (let i = 0; i < ctx.selected.length; i += 4) {
        const chunk = ctx.selected.slice(i, i + 4)
        pages.push({ id: uid(), size: 'letter', landscape: false, widgets: chunk.map((name, j) => ({ id: uid(), type: 'hittercard' as const, x: 0, y: j * 11, w: 34, h: 10, props: { border: true, player: name } })) })
      }
      return { pages }
    })
    setAdding(null)
  }

  const selPage = doc?.pages.find((p) => p.id === sel?.page)
  const selW = selPage?.widgets.find((w) => w.id === sel?.id)
  const setProps = (patch: Partial<Widget['props']>) => selPage && selW && setWidget(selPage.id, { ...selW, props: { ...selW.props, ...patch } }, true)
  const removeSel = () => {
    if (!selPage || !selW) return
    change((d) => ({ pages: d.pages.map((p) => (p.id === selPage.id ? { ...p, widgets: p.widgets.filter((w) => w.id !== selW.id) } : p)) }))
    setSel(null)
  }
  const dupSel = () => {
    if (!selPage || !selW) return
    const { h: hi, w: wi } = pageInches(selPage)
    const copy = { ...selW, id: uid(), x: Math.min(selW.x + 1, wi * 4 - selW.w), y: Math.min(selW.y + 1, hi * 4 - selW.h), props: { ...selW.props } }
    change((d) => ({ pages: d.pages.map((p) => (p.id === selPage.id ? { ...p, widgets: [...p.widgets, copy] } : p)) }))
    setSel({ page: selPage.id, id: copy.id })
  }
  const frontSel = () => selPage && selW && change((d) => ({ pages: d.pages.map((p) => (p.id === selPage.id ? { ...p, widgets: [...p.widgets.filter((w) => w.id !== selW.id), selW] } : p)) }))

  const print = () => {
    const q = new URLSearchParams({ kind, opp: String(f.opp ?? ''), games: String(f.games), players: f.players.join('|') })
    window.open(`/scout-print?${q}`, '_blank')
  }

  if (!doc) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />

  const maxPageW = Math.max(...doc.pages.map((p) => pageInches(p).w))
  const scale = Math.min(1.25, (width - 2) / (maxPageW * 96))

  return (
    <div className="space-y-3 lg:grid lg:grid-cols-[1fr_300px] lg:gap-4 lg:space-y-0 lg:items-start">
      <div className="space-y-3 min-w-0">
        {/* Filters */}
        <section className="bg-white rounded-3xl border border-slate-200/90 p-3 shadow-xs space-y-2">
          <div className="grid grid-cols-[1fr_110px] gap-2">
            <select value={f.opp ?? ''} onChange={(e) => setF({ opp: e.target.value ? Number(e.target.value) : null, players: [] })} className={inputSm}>
              <option value="">Choose a team…</option>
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
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={() => setPickPlayers(!pickPlayers)} className={btn} disabled={!f.opp}>
              <Users className="w-3.5 h-3.5" /> Hitters ({ctx.selected.length})
            </button>
            <button type="button" onClick={undo} disabled={!history.length} className={btn}>
              <Undo2 className="w-3.5 h-3.5" /> Undo
            </button>
            <button type="button" onClick={print} disabled={!f.opp} className={`${btn} !bg-[#1746b8] !text-white !border-[#1746b8]`}>
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <span className="ml-auto text-[11px] font-bold text-slate-400">{loading ? 'Loading…' : saved === 'saving' ? 'Saving…' : saved === 'error' ? 'Not saved' : saved === 'dirty' ? 'Editing…' : 'Saved'}</span>
          </div>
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
                <button type="button" onClick={() => setAdding(adding === p.id ? null : p.id)} className="h-8 px-2 rounded-lg bg-[#1746b8] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> Widget
                </button>
                {doc.pages.length > 1 && (
                  <button
                    type="button"
                    aria-label="Delete page"
                    onClick={() => window.confirm(`Delete page ${i + 1}?`) && change((d) => ({ pages: d.pages.filter((x) => x.id !== p.id) }))}
                    className="h-8 w-8 rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              {adding === p.id && (
                <div className="rounded-2xl bg-white border border-slate-200 p-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {kind === 'offense' &&
                    CATALOG.map((c) => (
                      <button key={c.type} type="button" onClick={() => addWidget(p.id, c.type)} className="text-left rounded-xl px-2.5 py-1.5 hover:bg-slate-50 cursor-pointer">
                        <div className="text-xs font-extrabold text-slate-900">{c.label}</div>
                        <div className="text-[11px] text-slate-500">{c.blurb}</div>
                      </button>
                    ))}
                  {kind !== 'offense' &&
                    CATALOG.filter((c) => c.type === 'title' || c.type === 'text').map((c) => (
                      <button key={c.type} type="button" onClick={() => addWidget(p.id, c.type)} className="text-left rounded-xl px-2.5 py-1.5 hover:bg-slate-50 cursor-pointer">
                        <div className="text-xs font-extrabold text-slate-900">{c.label}</div>
                        <div className="text-[11px] text-slate-500">{c.blurb}</div>
                      </button>
                    ))}
                  {kind === 'offense' && (
                    <button type="button" onClick={addHitterCards} className="text-left rounded-xl px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 cursor-pointer sm:col-span-2">
                      <div className="text-xs font-extrabold text-[#1746b8]">Hitter Cards for Every Picked Hitter</div>
                      <div className="text-[11px] text-slate-500">Adds pages with one card per hitter, 4 per page</div>
                    </button>
                  )}
                </div>
              )}
              <div className="overflow-x-auto rounded-md bg-slate-200 p-px">
                <ReportPage
                  page={p}
                  ctx={ctx}
                  scale={scale}
                  editable
                  selectedId={sel?.page === p.id ? sel.id : null}
                  onSelect={(id) => setSel(id ? { page: p.id, id } : null)}
                  onChange={(w) => setWidget(p.id, w)}
                  onBegin={() => doc && setHistory((hst) => [...hst.slice(-30), doc])}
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

      {/* Format panel */}
      <aside className="lg:sticky lg:top-20">
        {selW && selPage ? (
          <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3 fixed lg:static left-2 right-2 bottom-24 z-40 max-h-[55vh] overflow-y-auto lg:max-h-none">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <div className={h}>Format</div>
                <div className="text-sm font-extrabold text-slate-900">{catalogOf(selW.type).label}</div>
              </div>
              <button type="button" onClick={() => setSel(null)} aria-label="Close" className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block">
              <span className={h}>Title</span>
              <input value={selW.props.title ?? ''} onChange={(e) => setProps({ title: e.target.value })} placeholder="Default title" className={`${inputSm} mt-1`} />
            </label>
            {(catalogOf(selW.type).perPlayer || selW.type === 'hittercard') && (
              <label className="block">
                <span className={h}>Hitter</span>
                <select value={selW.props.player ?? ''} onChange={(e) => setProps({ player: e.target.value })} className={`${inputSm} mt-1`}>
                  {selW.type !== 'hittercard' && <option value="">Whole Team</option>}
                  {selW.type === 'hittercard' && <option value="">First Picked Hitter</option>}
                  {hitters.map((x) => (
                    <option key={x.name} value={x.name}>{x.name} ({x.pa} PA)</option>
                  ))}
                </select>
              </label>
            )}
            {['kbb', 'contact', 'twostrike', 'chase'].includes(selW.type) && (
              <label className="block">
                <span className={h}>Min PA · {selW.props.minPa ?? 3}</span>
                <input type="range" min={1} max={15} step={1} value={selW.props.minPa ?? 3} onChange={(e) => setProps({ minPa: Number(e.target.value) })} className="w-full" />
              </label>
            )}
            {(selW.type === 'text' || selW.type === 'hittercard') && (
              <label className="block">
                <span className={h}>{selW.type === 'text' ? 'Text' : 'Notes'}</span>
                <textarea value={selW.props.text ?? ''} onChange={(e) => setProps({ text: e.target.value })} rows={4} className="mt-1 w-full px-2.5 py-2 rounded-lg border border-slate-200 text-sm" />
              </label>
            )}
            <label className="block">
              <span className={h}>Text Size · {Math.round((selW.props.font ?? 1) * 100)}%</span>
              <input type="range" min={0.7} max={1.8} step={0.05} value={selW.props.font ?? 1} onChange={(e) => setProps({ font: Number(e.target.value) })} className="w-full" />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <input type="checkbox" checked={!!selW.props.border} onChange={(e) => setProps({ border: e.target.checked })} /> Border
            </label>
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
            <p className="text-[10px] text-slate-400">Drag the card to move it. Pull a corner to resize. Snaps to a ¼″ grid.</p>
          </section>
        ) : (
          <section className="hidden lg:block bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
            <div className={h}>How It Works</div>
            <p className="text-xs text-slate-600">Pick a team and hitters above. Tap a card to select it, drag to move, pull a corner to resize. + Widget adds charts to a page. Changes save automatically and every coach sees the same layout.</p>
          </section>
        )}
      </aside>
    </div>
  )
}
