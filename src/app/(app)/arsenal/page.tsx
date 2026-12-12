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
  const [others, setOthers] = useState<P[]>([])
  const [picked, setPicked] = useState<string | null>(null)

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('player')
    if (q) setPicked(q)
    if (!coachPicking) return
    const sb = createClient()
    ;(async () => {
      // Every pitcher with Rapsodo data: roster players by account, others (graduates without accounts, visitors) by Rapsodo name
      const ids = new Set<string>(),
        others = new Map<string, string>()
      for (let from = 0; ; from += 1000) {
        const { data } = await sb.from('rapsodo_pitches').select('athlete_id, player_name').order('id').range(from, from + 999)
        const rows = (data as { athlete_id: string | null; player_name: string }[]) || []
        rows.forEach((r) => (r.athlete_id ? ids.add(r.athlete_id) : others.set(r.player_name.toLowerCase(), r.player_name)))
        if (rows.length < 1000) break
      }
      const { data: ps } = ids.size ? await sb.from('profiles').select('id, full_name').in('id', [...ids]).order('full_name') : { data: [] }
      setPitchers((ps as P[]) || [])
      setOthers([...others.values()].sort().map((n) => ({ id: `name:${n}`, full_name: n })))
    })()
  }, [coachPicking])

  const id = coachPicking ? picked ?? pitchers[0]?.id ?? null : profile.id
  const name = coachPicking ? [...pitchers, ...others].find((p) => p.id === id)?.full_name ?? (id?.startsWith('name:') ? id.slice(5) : '') : profile.full_name

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => router.back()} aria-label="Back" className="gen-hit w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center cursor-pointer">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h1 className="text-lg font-black text-slate-900 flex-1">Arsenal Report</h1>
        {coachPicking && pitchers.length + others.length > 0 && (
          <select
            value={id ?? ''}
            onChange={(e) => {
              setPicked(e.target.value)
              window.history.replaceState(null, '', `/arsenal?player=${encodeURIComponent(e.target.value)}`)
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-extrabold max-w-[55%]"
            aria-label="Pitcher"
          >
            <optgroup label="Roster">
              {pitchers.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name}</option>
              ))}
            </optgroup>
            {others.length > 0 && (
              <optgroup label="Not on Roster">
                {others.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name}</option>
                ))}
              </optgroup>
            )}
          </select>
        )}
      </div>
      {id ? <ArsenalReport key={id} athleteId={id} name={name} canEdit={isCoach && !viewAs.active} /> : <p className="text-sm text-slate-500">No pitchers have Rapsodo data yet. Import a Rapsodo export in Coach Office → Players → Rapsodo.</p>}
    </div>
  )
}
