'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { arsenalStuff, pitchInfo, stuffColor, summarize, stuffOf, type RPitch } from '@/lib/rapsodo'

/** Training → Overview: a pitcher's arsenal at a glance (Rapsodo), opening the full Arsenal Report. Hidden without data. */
export default function ArsenalCard({ athleteId }: { athleteId: string }) {
  const [ps, setPs] = useState<RPitch[] | null>(null)
  useEffect(() => {
    createClient()
      .from('rapsodo_pitches')
      .select('pitch_type, velo, stuff_plus, session_date, ivb, hb, vb_spin, hb_spin, extension, rel_height, spin_eff')
      .eq('athlete_id', athleteId)
      .limit(5000)
      .then(({ data }) => setPs(((data as RPitch[]) || []).map((p) => ({ ...p, velo: p.velo == null ? null : Number(p.velo), stuff_plus: stuffOf(p) }))))
  }, [athleteId])
  if (!ps?.length) return null
  const sum = summarize(ps)
  const stuff = arsenalStuff(sum)
  const last = [...ps].map((p) => p.session_date).sort().pop()
  return (
    <Link href="/arsenal" className="block rounded-3xl p-4 bg-gradient-to-br from-[#0b1530] to-[#1746b8] text-white shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200">Arsenal · Rapsodo</div>
          <div className="text-base font-black">My Pitch Arsenal</div>
          <div className="text-[11px] text-blue-100 font-semibold">{ps.length} pitches · last pen {last ? new Date(last + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '–'}</div>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-center">
            <div className="w-12 h-12 rounded-full border-[5px] flex items-center justify-center text-base font-black" style={{ borderColor: stuffColor(stuff) }}>{stuff == null ? '–' : Math.round(stuff)}</div>
            <div className="text-[9px] font-bold text-blue-100 mt-0.5">Stuff+</div>
          </div>
          <ChevronRight className="w-5 h-5 text-blue-200" />
        </div>
      </div>
      <div className="flex gap-1.5 mt-3 overflow-x-auto">
        {sum.map((s) => (
          <div key={s.type} className="shrink-0 rounded-xl bg-white/10 px-2.5 py-1.5">
            <div className="flex items-center gap-1 text-[10px] font-bold text-blue-100">
              <span className="w-2 h-2 rounded-full" style={{ background: pitchInfo(s.type).color }} />
              {pitchInfo(s.type).label}
            </div>
            <div className="text-sm font-black">{s.velo == null ? '–' : s.velo.toFixed(1)} <span className="text-[10px] font-bold text-blue-200">mph</span></div>
            <div className="text-[10px] font-black" style={{ color: s.stuff == null ? '#cbd5e1' : '#fff' }}>{s.stuff == null ? '' : `${Math.round(s.stuff)} Stuff+`}</div>
          </div>
        ))}
      </div>
    </Link>
  )
}
