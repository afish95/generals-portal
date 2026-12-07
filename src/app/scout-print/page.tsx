'use client'

import { useEffect, useState } from 'react'
import ReportPage from '@/components/office/scouting/report/ReportPage'
import { pageInches } from '@/components/office/scouting/report/widgets'
import { PRINT_KEY, useReportDoc, useWidgetCtx, type Filters, type ReportKind } from '@/components/office/scouting/report/model'
import type { ReportDoc } from '@/components/office/scouting/report/widgets'

/** Printable scouting report: /scout-print?kind=offense&opp=ID&games=all&players=A|B. Print → Save as PDF; each page prints at its own size. */
export default function ScoutPrintPage() {
  const [q, setQ] = useState<{ kind: ReportKind; f: Filters } | null>(null)
  useEffect(() => {
    const u = new URLSearchParams(window.location.search)
    const g = u.get('games')
    setQ({
      kind: (u.get('kind') as ReportKind) || 'offense',
      f: { opp: Number(u.get('opp')) || null, games: g === '5' ? 5 : g === '10' ? 10 : 'all', players: (u.get('players') || '').split('|').filter(Boolean) },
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
  const { ctx, loading } = useWidgetCtx(f)
  if (!doc || loading || !ctx.team) return <p className="p-8 text-sm font-bold text-slate-400">Loading…</p>
  const sizes = [...new Set(doc.pages.map((p) => `${pageInches(p).w}x${pageInches(p).h}`))]
  const name = (s: string) => `p${s.replace(/\./g, '_').replace('x', 'x')}`
  return (
    <div className="min-h-screen bg-slate-200 print:bg-white py-6 print:py-0">
      <style>{`${sizes.map((s) => { const [w, h] = s.split('x'); return `@page ${name(s)} { size: ${w}in ${h}in; margin: 0; }` }).join('\n')}
        @media print { html, body { background: #fff; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .sheet { break-after: page; } .sheet:last-child { break-after: auto; } }`}</style>
      <div className="max-w-3xl mx-auto mb-4 px-4 flex gap-2 print:hidden">
        <button type="button" onClick={() => window.print()} className="flex-1 py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">Print / Save as PDF</button>
        <button type="button" onClick={() => (history.length > 1 ? history.back() : window.close())} className="px-5 py-3 rounded-2xl bg-white text-slate-700 text-sm font-extrabold border border-slate-300 cursor-pointer">Back</button>
      </div>
      <div className="flex flex-col items-center gap-6 print:gap-0">
        {doc.pages.map((p) => {
          const s = pageInches(p)
          return (
            <div key={p.id} className="sheet shadow-xl print:shadow-none overflow-hidden" style={{ page: name(`${s.w}x${s.h}`), width: `${s.w}in`, height: `${s.h}in` } as React.CSSProperties}>
              <ReportPage page={p} ctx={ctx} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
