'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { prettyDate } from '@/lib/training'
import type { ZPitch } from '@/lib/bullpen'
import BullpenReport from '@/components/bullpen/BullpenReport'

/** Printable Intended Zones Bullpen report. /bullpen-print?session=ID. Print → Save as PDF. */
export default function BullpenPrintPage() {
  const [data, setData] = useState<{ ps: ZPitch[]; title: string; date: string; player: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get('session'))
    if (!id) return setError('Nothing to print.')
    const supabase = createClient()
    ;(async () => {
      const { data: s } = await supabase.from('bullpen_sessions').select('session_title, session_date, player_id').eq('id', id).maybeSingle()
      if (!s) return setError('Session not found. Make sure you are signed in.')
      const [{ data: prof }, { data: rows }] = await Promise.all([
        supabase.from('profiles').select('full_name').eq('id', s.player_id).maybeSingle(),
        supabase
          .from('bullpen_pitches')
          .select('pitch_number, pitch_type, target_x, target_y, actual_x, actual_y, miss_in, miss_x, miss_y, is_strike, velocity_mph, intended_zone, actual_zone')
          .eq('session_id', id)
          .order('pitch_number'),
      ])
      const ps = ((rows as ZPitch[]) || [])
        .filter((x) => x.miss_in != null)
        .map((x) => ({ ...x, velocity_mph: x.velocity_mph == null ? null : Number(x.velocity_mph), miss_in: Number(x.miss_in), miss_x: Number(x.miss_x), miss_y: Number(x.miss_y), actual_x: Number(x.actual_x), actual_y: Number(x.actual_y), target_x: Number(x.target_x), target_y: Number(x.target_y) }))
      setData({ ps, title: s.session_title, date: prettyDate(s.session_date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), player: prof?.full_name || '' })
    })()
  }, [])

  if (error) return <p className="p-8 text-sm font-bold text-slate-600">{error}</p>
  if (!data) return <p className="p-8 text-sm font-bold text-slate-400">Loading…</p>

  return (
    <div className="min-h-screen bg-slate-200 print:bg-white py-6 print:py-0">
      <style>{`@page { size: letter; margin: 0.35in; } @media print { html, body { background: #fff; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
      <div className="max-w-[8.5in] mx-auto mb-4 px-4 flex gap-2 print:hidden">
        <button type="button" onClick={() => window.print()} className="flex-1 py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">
          Print / Save as PDF
        </button>
        <button type="button" onClick={() => (history.length > 1 ? history.back() : window.close())} className="px-5 py-3 rounded-2xl bg-white text-slate-700 text-sm font-extrabold border border-slate-300 cursor-pointer">
          Back
        </button>
      </div>
      <article className="bg-[#f3f5f9] print:bg-white mx-auto w-full max-w-[8.5in] shadow-xl print:shadow-none p-6 print:p-0 text-slate-900">
        <header className="flex items-center gap-3 border-b-4 border-[#1746b8] pb-2 mb-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/logo-512.png?v=2" alt="" className="w-10 h-10 rounded-lg" />
          <div className="flex-1">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1746b8]">Generals Baseball · Intended Zones Bullpen</div>
            <div className="text-xl font-black leading-tight">{data.player}</div>
            <div className="text-sm font-bold text-slate-600">{data.date} · {data.ps.length} pitches · {data.title}</div>
          </div>
        </header>
        <BullpenReport ps={data.ps} title={data.title} date={data.date} player={data.player} print />
      </article>
    </div>
  )
}
