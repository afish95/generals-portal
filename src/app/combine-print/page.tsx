'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { bestRows } from '@/lib/combine'
import { ReportCard, span, type ReportProps } from '@/components/combine/CombineReport'
import { COMBINE_COLS, loadResults, loadScores, type Combine } from '@/components/combine/useCombine'

/** One-page printable combine report card. /combine-print?combine=ID&athlete=ID */
export default function CombinePrintPage() {
  const [data, setData] = useState<ReportProps | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const [cid, id] = [Number(q.get('combine')), q.get('athlete')]
    const load = async () => {
      if (!cid || !id) return setError('Nothing to print.')
      if (cid < 0) {
        // the sample combine isn't in the database
        const s = await import('@/lib/combineSample')
        const [c, prev] = [s.SAMPLE_COMBINES.find((x) => x.id === cid), s.SAMPLE_COMBINES.find((x) => x.id === cid - 1)]
        const p = s.SAMPLE_PLAYERS.find((x) => x.id === id)
        if (!c || !p) return setError('Report not found.')
        const mine = s.sampleRows().filter((r) => r.athlete_id === id)
        const last = new Map(prev ? bestRows(mine.filter((r) => r.combine_id === prev.id)).filter((r) => r.value != null).map((r) => [r.test as string, r.value as number]) : [])
        document.title = `${p.full_name} - ${c.name}`
        return setData({ athleteId: id, combineId: cid, name: p.full_name, grad: p.grad_year, position: p.position_group, title: c.name, dates: span(c.starts_on, c.ends_on), best: bestRows(mine.filter((r) => r.combine_id === cid)), scores: s.sampleScores(s.sampleRows(), cid).filter((x) => x.athlete_id === id), last, lines: s.sampleLines(id) })
      }
      const sb = createClient()
      const [who, combines, rows, scores] = await Promise.all([
        sb.from('profiles').select('full_name, grad_year, position_group').eq('id', id).maybeSingle(),
        sb.from('combines').select(COMBINE_COLS).order('starts_on', { ascending: false }).order('id', { ascending: false }),
        loadResults(id),
        loadScores(cid, id),
      ])
      const list = (combines.data as Combine[]) || []
      const at = list.findIndex((c) => c.id === cid)
      const p = who.data as { full_name: string; grad_year: number | null; position_group: string | null } | null
      if (!p || at < 0 || !rows) return setError('Report not found. Make sure you are signed in.')
      const last = new Map<string, number>()
      for (const c of list.slice(at + 1)) for (const r of bestRows(rows.filter((x) => x.combine_id === c.id))) if (r.value != null && !last.has(r.test)) last.set(r.test, r.value)
      const c = list[at]
      document.title = `${p.full_name} - ${c.name}`
      setData({ athleteId: id, combineId: cid, name: p.full_name, grad: p.grad_year, position: p.position_group, title: c.name, dates: span(c.starts_on, c.ends_on), best: bestRows(rows.filter((x) => x.combine_id === cid)), scores, last })
    }
    load()
  }, [])
  if (error) return <p className="p-8 text-sm font-bold text-slate-600">{error}</p>
  if (!data) return <p className="p-8 text-sm font-bold text-slate-500">Loading…</p>
  return (
    <div className="min-h-screen bg-slate-200 print:bg-white py-6 print:py-0 overflow-x-auto">
      {/* Windows swaps in a much wider font for extra-heavy text, which pushes things off the page. Bold is enough on paper. */}
      <style>{`article .font-black:not(.pc-head), article .font-extrabold:not(.pc-head), article b { font-weight: 700; } @page { size: letter; margin: 0.35in; } @media print { html, body { background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
      <div className="max-w-[8.5in] mx-auto mb-4 px-4 flex gap-2 print:hidden">
        <button type="button" onClick={() => window.print()} className="flex-1 py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">Print / Save as PDF</button>
        <button type="button" onClick={() => history.back()} className="px-5 py-3 rounded-2xl bg-white text-slate-700 text-sm font-extrabold border border-slate-300 cursor-pointer">Back</button>
      </div>
      <article className="bg-white mx-auto w-[8.5in] h-[11in] p-[0.35in] shadow-xl print:shadow-none print:p-0 print:w-[7.8in] print:h-[10.25in] overflow-hidden">
        <ReportCard {...data} page />
      </article>
    </div>
  )
}
