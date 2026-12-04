'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import ArsenalReport from '@/components/arsenal/ArsenalReport'

type P = { id: string; full_name: string }

/** Arsenal Report page. Players see their own; coaches pick any pitcher with Rapsodo data (?player=ID). */
export default function ArsenalPage() {
  const { profile, isCoach, viewAs } = useProfile()
  const router = useRouter()
  const coachPicking = isCoach && !viewAs.active
  const [pitchers, setPitchers] = useState<P[]>([])
  const [picked, setPicked] = useState<string | null>(null)

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('player')
    if (q) setPicked(q)
    if (!coachPicking) return
    const sb = createClient()
    sb.from('rapsodo_pitches')
      .select('athlete_id')
      .not('athlete_id', 'is', null)
      .limit(5000)
      .then(async ({ data }) => {
        const ids = [...new Set(((data as { athlete_id: string }[]) || []).map((r) => r.athlete_id))]
        if (!ids.length) return
        const { data: ps } = await sb.from('profiles').select('id, full_name').in('id', ids).order('full_name')
        setPitchers((ps as P[]) || [])
      })
  }, [coachPicking])

  const id = coachPicking ? picked ?? pitchers[0]?.id ?? null : profile.id
  const name = coachPicking ? pitchers.find((p) => p.id === id)?.full_name ?? '' : profile.full_name

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => router.back()} aria-label="Back" className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h1 className="text-lg font-black text-slate-900 flex-1">Arsenal Report</h1>
        {coachPicking && pitchers.length > 0 && (
          <select
            value={id ?? ''}
            onChange={(e) => {
              setPicked(e.target.value)
              window.history.replaceState(null, '', `/arsenal?player=${e.target.value}`)
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-extrabold max-w-[55%]"
            aria-label="Pitcher"
          >
            {pitchers.map((p) => (
              <option key={p.id} value={p.id}>{p.full_name}</option>
            ))}
          </select>
        )}
      </div>
      {id ? <ArsenalReport key={id} athleteId={id} name={name} canEdit={isCoach && !viewAs.active} /> : <p className="text-sm text-slate-500">No pitchers have Rapsodo data yet. Import a Rapsodo export in Coach Office → Players → Rapsodo.</p>}
    </div>
  )
}
