'use client'

import { useEffect, useState } from 'react'
import ReportPage from '@/components/office/scouting/report/ReportPage'
import { pageInches } from '@/components/office/scouting/report/widgets'
import { catalogOf, PRINT_KEY, useReportDoc, useWidgetCtx, type Filters, type ReportKind } from '@/components/office/scouting/report/model'
import type { ReportDoc } from '@/components/office/scouting/report/widgets'

/** Printable scouting report: /scout-print?kind=offense&opp=ID&games=all&players=A|B. Print → Save as PDF; each page prints at its own size. */
export default function ScoutPrintPage() {
  const [q, setQ] = useState<{ kind: ReportKind; f: Filters } | null>(null)
  useEffect(() => {
    const u = new URLSearchParams(window.location.search)
    const g = u.get('games')
    setQ({
      kind: (u.get('kind') as ReportKind) || 'offense',
      f: { opp: Number(u.get('opp')) || null, games: g === '5' ? 5 : g === '10' ? 10 : 'all', players: (u.get('players') || '').split('|').filter(Boolean), source: (u.get('source') as Filters['source']) || 'all', exclude: (u.get('exclude') || '').split('|').filter(Boolean) },
    })
  }, [])
  if (!q) return null
  return <Printable kind={q.kind} f={q.f} />
}

function Printable({ kind, f }: { kind: ReportKind; f: Filters }) {
  const saved = useReportDoc(kind).doc
  // The editor hands over its current (maybe unsaved) layout so the printout matches the screen
  const [local, setLocal] = useState<ReportDoc | null>(null)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PRINT_KEY)
      const v = raw ? (JSON.parse(raw) as { kind: string; doc: ReportDoc }) : null
      if (v?.kind === kind && v.doc?.pages?.length) setLocal(v.doc)
    } catch {}
  }, [kind])
  const doc = local ?? saved
  const { ctx, loading } = useWidgetCtx(f, doc?.rowSort)
  // On screen, shrink wide pages to fit the window (no cut-off sides); printing always uses true size
  const [vw, setVw] = useState(1200)
  useEffect(() => {
    const on = () => setVw(window.innerWidth)
    on()
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  // Pages left out of this printout (remembered per report type on this device)
  const skipKey = `generals.scout.printSkip.${kind}`
  const [skip, setSkip] = useState<Set<string>>(new Set())
  useEffect(() => {
    try {
      setSkip(new Set(JSON.parse(localStorage.getItem(skipKey) || '[]')))
    } catch {}
  }, [skipKey])
  const saveSkip = (next: Set<string>) => {
    setSkip(next)
    try {
      localStorage.setItem(skipKey, JSON.stringify([...next]))
    } catch {}
  }
  const goBack = () => {
    if (window.opener) window.close()
    else if (history.length > 1) history.back()
    else window.location.href = '/office'
  }
  const widest = doc ? Math.max(...doc.pages.map((p) => pageInches(p).w)) * 96 : 816
  const fit = Math.min(1, (vw - 32) / widest)
  if (!doc || loading || !ctx.team) return <p className="p-8 text-sm font-bold text-slate-400">Loading…</p>
  const printed = doc.pages.filter((p) => !skip.has(p.id))
  const sizes = [...new Set(doc.pages.map((p) => `${pageInches(p).w}x${pageInches(p).h}`))]
  const first = pageInches(printed[0] || doc.pages[0])
  const labelOf = (p: (typeof doc.pages)[number]) => {
    const t = p.widgets.find((w) => w.type === 'title' && w.props.title)?.props.title || p.widgets.find((w) => w.props.title)?.props.title
    const top = [...p.widgets].sort((a, b) => a.y - b.y || a.x - b.x)[0]
    return t || (top ? catalogOf(top.type).label : 'Empty page')
  }
  const toggle = (id: string) => {
    const next = new Set(skip)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    saveSkip(next)
  }
  const name = (s: string) => `p${s.replace(/\./g, '_').replace('x', 'x')}`
  return (
    <div className="min-h-screen bg-slate-200 print:bg-white py-6 print:py-0">
      <style>{`@page { size: ${first.w}in ${first.h}in; margin: 0; }
        ${sizes.map((s) => { const [w, h] = s.split('x'); return `@page ${name(s)} { size: ${w}in ${h}in; margin: 0; }` }).join('\n')}
        @media print { html, body { background: #fff; margin: 0; padding: 0; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .sheet { break-after: page; break-inside: avoid; margin: 0 !important; } .sheet.last { break-after: auto; } .fit { zoom: 1 !important; } }`}</style>
      <div className="max-w-3xl mx-auto mb-4 px-4 flex gap-2 print:hidden">
        <button type="button" disabled={!printed.length} onClick={() => window.print()} className="flex-1 py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50">
          Print {printed.length} of {doc.pages.length} Page{doc.pages.length === 1 ? '' : 's'}
        </button>
        <button type="button" onClick={goBack} className="px-5 py-3 rounded-2xl bg-white text-slate-700 text-sm font-extrabold border border-slate-300 cursor-pointer">Back</button>
      </div>
      <div className="max-w-3xl mx-auto mb-5 px-4 print:hidden">
        <div className="bg-white rounded-2xl border border-slate-300 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Pages to Print</span>
            <button type="button" onClick={() => saveSkip(new Set())} className="px-2.5 py-1 rounded-lg bg-slate-100 text-[11px] font-extrabold text-slate-600 cursor-pointer">All</button>
            <button type="button" onClick={() => saveSkip(new Set(doc.pages.map((p) => p.id)))} className="px-2.5 py-1 rounded-lg bg-slate-100 text-[11px] font-extrabold text-slate-600 cursor-pointer">None</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {doc.pages.map((p, i) => {
              const s = pageInches(p)
              const on = !skip.has(p.id)
              return (
                <label key={p.id} className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border cursor-pointer ${on ? 'border-[#1746b8] bg-blue-50' : 'border-slate-200 bg-white'}`}>
                  <input type="checkbox" checked={on} onChange={() => toggle(p.id)} className="w-4 h-4 accent-[#1746b8]" />
                  <span className="text-xs font-black text-slate-900 tabular-nums">{i + 1}</span>
                  <span className="flex-1 min-w-0 truncate text-xs font-bold text-slate-700">{labelOf(p)}</span>
                  <span className="text-[10px] font-bold text-slate-400 tabular-nums">{s.w}×{s.h}</span>
                </label>
              )
            })}
          </div>
        </div>
      </div>
      <div className="fit flex flex-col gap-6 print:gap-0" style={{ zoom: fit }}>
        {doc.pages.map((p, i) => {
          const s = pageInches(p)
          if (skip.has(p.id))
            return (
              <button key={p.id} type="button" onClick={() => toggle(p.id)} className="print:hidden mx-auto px-4 py-2 rounded-xl border border-dashed border-slate-400 text-xs font-bold text-slate-500 cursor-pointer">
                Page {i + 1} · {labelOf(p)} won&apos;t print · Tap to Add
              </button>
            )
          return (
            <div key={p.id} className={`sheet ${p.id === printed[printed.length - 1]?.id ? 'last' : ''} mx-auto shadow-xl print:shadow-none overflow-hidden bg-white`} style={{ page: name(`${s.w}x${s.h}`), width: `${s.w}in`, height: `calc(${s.h}in - 2px)` } as React.CSSProperties}>
              <ReportPage page={p} ctx={ctx} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
