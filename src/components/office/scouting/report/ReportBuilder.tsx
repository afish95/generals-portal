'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpToLine, Copy, LayoutGrid, Maximize2, Minimize2, Plus, Printer, RotateCcw, Save, Trash2, Undo2, Users, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useOpponents } from '@/lib/opponents'
import { inputSm } from '@/components/ui'
import ReportPage from './ReportPage'
import { ACCENTS, BGS, CATALOG, catalogOf, colKeys, hiddenOf, METRICS, metricOf, pageInches, SIZES, type HeaderStyle, type Page, type PageSize, type ReportDoc, type Widget, type WType } from './widgets'
import { defaultDoc, PRINT_KEY, uid, useFilters, useReportDoc, useWidgetCtx, type ReportKind } from './model'
import { bottomOf } from './layout'

const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const btn = 'h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-extrabold text-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-40'
const panel = 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3'
const FS_KEY = 'generals.scout.fullscreen'

/** Coach Office → Scouting → a report tab: team/player filters, a multi-page canvas of widgets, Widget + Format panels, Save, Print. */
export default function ReportBuilder({ kind }: { kind: ReportKind }) {
  const opps = useOpponents()
  const [f, setF] = useFilters(kind)
  const { ctx, hitters, loading } = useWidgetCtx(f)
  const { doc, update, save, state } = useReportDoc(kind)
  const [sel, setSel] = useState<{ page: string; id: string } | null>(null)
  const [adding, setAdding] = useState(false)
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
    setSel({ page: targetPage.id, id: nw.id })
    setAdding(false)
  }
  const addHitterCards = () => {
    setAdding(false)
    if (!ctx.selected.length) return setPickPlayers(true)
    change((d) => {
      const pages = [...d.pages]
      for (let i = 0; i < ctx.selected.length; i += 4) {
        const chunk = ctx.selected.slice(i, i + 4)
        pages.push({ id: uid(), size: 'letter', landscape: false, widgets: chunk.map((name, j) => ({ id: uid(), type: 'hittercard' as const, x: 0, y: j * 11, w: 34, h: 10, props: { border: true, player: name } })) })
      }
      return { pages }
    })
  }
  const resetDefault = () => {
    if (!window.confirm('Reset this report to the default layout? Undo brings yours back, and nothing is saved until you tap Save.')) return
    change(() => defaultDoc(kind))
    setSel(null)
  }

  const selPage = doc?.pages.find((p) => p.id === sel?.page)
  const selW = selPage?.widgets.find((w) => w.id === sel?.id)
  const setProps = (patch: Partial<Widget['props']>) =>
    selPage && selW && change((d) => ({ pages: d.pages.map((p) => (p.id === selPage.id ? { ...p, widgets: p.widgets.map((x) => (x.id === selW.id ? { ...x, props: { ...x.props, ...patch } } : x)) } : p)) }))
  const removeSel = () => {
    if (!selPage || !selW) return
    change((d) => ({ pages: d.pages.map((p) => (p.id === selPage.id ? { ...p, widgets: p.widgets.filter((w) => w.id !== selW.id) } : p)) }))
    setSel(null)
  }
  const dupSel = () => {
    if (!selPage || !selW) return
    const copy = { ...selW, id: uid(), y: bottomOf(selPage.widgets), props: { ...selW.props } }
    change((d) => ({ pages: d.pages.map((p) => (p.id === selPage.id ? { ...p, widgets: [...p.widgets, copy] } : p)) }))
    setSel({ page: selPage.id, id: copy.id })
  }
  const frontSel = () => selPage && selW && change((d) => ({ pages: d.pages.map((p) => (p.id === selPage.id ? { ...p, widgets: [...p.widgets.filter((w) => w.id !== selW.id), selW] } : p)) }))

  const print = () => {
    try {
      localStorage.setItem(PRINT_KEY, JSON.stringify({ kind, doc }))
    } catch {}
    const q = new URLSearchParams({ kind, opp: String(f.opp ?? ''), games: String(f.games), players: f.players.join('|') })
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
          <div className="flex items-center gap-1.5 flex-wrap">
            <button type="button" onClick={() => setAdding(!adding)} className={`${btn} !bg-[#1746b8] !text-white !border-[#1746b8]`}>
              <Plus className="w-3.5 h-3.5" /> Widget
            </button>
            <button type="button" onClick={resetDefault} className={btn}>
              <RotateCcw className="w-3.5 h-3.5" /> Reset to Default
            </button>
            <button type="button" onClick={save} disabled={state === 'saved' || state === 'saving'} className={`${btn} ${state === 'dirty' || state === 'error' ? '!bg-emerald-600 !text-white !border-emerald-600' : ''}`}>
              <Save className="w-3.5 h-3.5" /> {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'error' ? 'Retry Save' : 'Save'}
            </button>
            <span className="w-px h-6 bg-slate-200 mx-0.5" />
            <button type="button" onClick={() => setPickPlayers(!pickPlayers)} className={btn} disabled={!f.opp}>
              <Users className="w-3.5 h-3.5" /> Hitters ({ctx.selected.length})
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
              <div className="text-[11px] font-bold text-slate-500 px-1">Adds to page {doc.pages.findIndex((p) => p.id === targetPage?.id) + 1} (the selected card’s page, or the last page)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1">
                {CATALOG.filter((c) => kind === 'offense' || c.type === 'title' || c.type === 'text').map((c) => (
                  <button key={c.type} type="button" onClick={() => addWidget(c.type)} className="text-left rounded-xl px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-slate-100 cursor-pointer">
                    <div className="text-xs font-extrabold text-slate-900">{c.label}</div>
                    <div className="text-[11px] text-slate-500">{c.blurb}</div>
                  </button>
                ))}
                {kind === 'offense' && (
                  <button type="button" onClick={addHitterCards} className="text-left rounded-xl px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 cursor-pointer">
                    <div className="text-xs font-extrabold text-[#1746b8]">Hitter Cards for Every Picked Hitter</div>
                    <div className="text-[11px] text-slate-500">New pages, one card per hitter, 4 per page</div>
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
              <div className="overflow-x-auto rounded-md bg-slate-200 p-px">
                <ReportPage
                  page={p}
                  ctx={ctx}
                  scale={scale}
                  editable
                  selectedId={sel?.page === p.id ? sel.id : null}
                  onSelect={(id) => setSel(id ? { page: p.id, id } : null)}
                  onChange={(ws) => setPageWidgets(p.id, ws)}
                  onBegin={snap}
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
        {selW && selPage && cat ? (
          <div className="space-y-3 fixed lg:static left-2 right-2 bottom-24 z-[70] max-h-[55vh] overflow-y-auto lg:max-h-[calc(100vh-7rem)]">
            {/* Widget: what's in it */}
            <section className={panel}>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className={h}>Widget</div>
                  <div className="text-sm font-extrabold text-slate-900 truncate">{cat.label}</div>
                  <div className="text-[11px] text-slate-500">{cat.blurb}</div>
                </div>
                <button type="button" onClick={() => setSel(null)} aria-label="Close" className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {cat.perPlayer && (
                <label className="block">
                  <span className={h}>Hitter</span>
                  <select value={selW.props.player ?? ''} onChange={(e) => setProps({ player: e.target.value })} className={`${inputSm} mt-1`}>
                    <option value="">{selW.type === 'hittercard' ? 'First Picked Hitter' : 'Whole Team'}</option>
                    {hitters.map((x) => (
                      <option key={x.name} value={x.name}>{x.name} ({x.pa} PA)</option>
                    ))}
                  </select>
                </label>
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
                    <button key={c} type="button" aria-label={c} onClick={() => setProps({ accent: c })} className={`w-7 h-7 rounded-full cursor-pointer ${(selW.props.accent || '#1746b8') === c ? 'ring-2 ring-offset-2 ring-slate-900' : ''}`} style={{ background: c }} />
                  ))}
                </div>
              </div>
              <div>
                <span className={h}>Background</span>
                <div className="flex gap-1.5 mt-1 flex-wrap">
                  {BGS.map((c) => (
                    <button key={c} type="button" aria-label={c} onClick={() => setProps({ bg: c })} className={`w-7 h-7 rounded-lg border border-slate-300 cursor-pointer ${(selW.props.bg || '#ffffff') === c ? 'ring-2 ring-offset-2 ring-slate-900' : ''}`} style={{ background: c }} />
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
              <p className="text-[10px] text-slate-400">Drag to move, pull a corner to resize. Cards in the way slide down or narrow to make room.</p>
            </section>
          </div>
        ) : (
          <section className={`${panel} hidden lg:block`}>
            <div className={h}>How It Works</div>
            <p className="text-xs text-slate-600">Pick a team and hitters. Tap a card: the Widget panel picks what it shows, the Format panel picks how it looks. Drag to move, pull a corner to resize. Tap Save when you like it; every coach sees the saved layout.</p>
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
        <button type="button" onClick={() => setAdding(!adding)} className="text-[11px] font-extrabold text-[#1746b8] cursor-pointer">{adding ? 'Done' : '+ Add Stat'}</button>
      </div>
      <ul className="mt-1 divide-y divide-slate-100 rounded-lg border border-slate-200">
        {keys.map((k, i) => (
          <li key={k} className="flex items-center gap-1 px-2 py-1">
            <span className="flex-1 text-xs font-bold text-slate-800">{metricOf(k)?.label ?? k}</span>
            <button type="button" aria-label="Up" onClick={() => move(i, -1)} className="w-6 h-6 rounded text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer">
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button type="button" aria-label="Down" onClick={() => move(i, 1)} className="w-6 h-6 rounded text-slate-400 hover:bg-slate-100 flex items-center justify-center cursor-pointer">
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button type="button" aria-label="Remove" onClick={() => onChange(keys.filter((x) => x !== k))} className="w-6 h-6 rounded text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer">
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
