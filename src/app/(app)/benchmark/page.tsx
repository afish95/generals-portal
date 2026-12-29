'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, FileDown } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import { inputClass } from '@/components/ui'
import BenchmarkReport, { useBenchmarkValues, type BenchValues, type Kind } from '@/components/benchmark/BenchmarkReport'
import BenchmarkControls from '@/components/benchmark/BenchmarkControls'
import { HITTER, LEVEL_LABEL, NEXT, PITCHER, levelFor, type Level } from '@/lib/benchmarks'
import { GUEST_ID, isGuest, testFirst } from '@/lib/guest'
import type { Profile } from '@/lib/training'
import PlayerPhoto from '@/components/PlayerPhoto'

/** Benchmark Report: how a player's numbers rank at HS and college levels. Players see their own; coaches pick anyone. */
export default function BenchmarkPage() {
  const { profile, isCoach, viewAs } = useProfile()
  const coachPicking = isCoach && !viewAs.active
  const [players, setPlayers] = useState<Profile[]>([])
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [kind, setKind] = useState<Kind>(profile.position_group === 'pitcher' ? 'pitcher' : 'hitter')
  const [vs, setVs] = useState<Level | null>(null)

  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const k = q.get('kind')
    if (k === 'hitter' || k === 'pitcher') setKind(k)
    if (!coachPicking) return
    createClient()
      .from('profiles')
      .select('id, username, full_name, role, position_group, grad_year, is_active, is_demo, is_alumni')
      .eq('role', 'player')
      .eq('is_active', true)
      .order('full_name')
      .then(({ data }) => {
        const list = ((data as Profile[]) || []).filter((p) => !p.is_demo).sort((a, b) => Number(!!a.is_alumni) - Number(!!b.is_alumni))
        setPlayers(list)
        const want = q.get('player')
        setPickedId((cur) => cur || (want && list.some((p) => p.id === want) ? want : list[0]?.id) || null)
      })
  }, [coachPicking])

  // A guest: the coach types the numbers, and they're gone when he leaves the page
  const guest = coachPicking && isGuest(pickedId)
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [guestLevel, setGuestLevel] = useState<Level>('hs_upper')
  const athlete = guest ? null : coachPicking ? players.find((p) => p.id === pickedId) || null : profile
  const his = useBenchmarkValues(athlete?.id || null)
  const data: BenchValues = guest ? { loaded: true, seasons: {}, values: Object.fromEntries(Object.entries(typed).map(([k, v]) => [k, v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v)])) } : his
  const mine = guest ? guestLevel : levelFor(athlete?.grad_year)
  const { test, rest } = testFirst(players)
  const compare = vs ?? NEXT[mine]

  return (
    <div className="space-y-4 max-w-4xl lg:max-w-none">
      <div className="flex items-center gap-2 min-[400px]:gap-3">
        <Link href="/other" aria-label="Back to Other" className="w-10 h-10 shrink-0 rounded-2xl bg-white border border-slate-200 flex items-center justify-center lg:hidden">
          <ChevronLeft className="w-5 h-5 text-slate-600" />
        </Link>
        {athlete && <PlayerPhoto id={athlete.id} name={athlete.full_name} size={48} />}
        <div className="flex-1 min-w-0">
          <h1 className="text-lg min-[430px]:text-2xl font-extrabold text-slate-900 tracking-tight lg:hidden">Benchmark Report</h1>
          <p className="text-xs lg:!text-lg lg:font-extrabold lg:text-slate-900 font-semibold text-slate-500">
            {athlete ? `${athlete.full_name}${athlete.grad_year ? ` · Class of ${athlete.grad_year}` : ''} · ${LEVEL_LABEL[mine]}` : guest ? `Guest · ${LEVEL_LABEL[mine]}` : 'Pick a player'}
          </p>
        </div>
        {athlete && (
          <a
            href={`/benchmark-print?athlete=${athlete.id}&kind=${kind}&vs=${compare}`}
            className="px-3.5 py-2.5 rounded-2xl bg-[#1746b8] text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0"
          >
            <FileDown className="w-4 h-4" /> <span className="hidden min-[500px]:inline">Export 1-page</span><span className="min-[500px]:hidden">Export</span>
          </a>
        )}
      </div>

      {coachPicking && (
        <select value={pickedId || ''} onChange={(e) => setPickedId(e.target.value)} className={inputClass} aria-label="Player">
          <option value={GUEST_ID}>Guest (not saved)</option>
          {test && <option value={test.id}>Test Player (only you see it)</option>}
          {rest.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
              {p.is_alumni ? ' · Alumni' : ''}
              {p.grad_year ? ` ’${String(p.grad_year).slice(2)}` : ''}
            </option>
          ))}
        </select>
      )}

      {guest && (
        <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-3">
          <label className="block">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Level</span>
            <select value={guestLevel} onChange={(e) => setGuestLevel(e.target.value as Level)} className={`mt-1 ${inputClass}`}>
              {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABEL[l]}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {(kind === 'hitter' ? HITTER : PITCHER).flatMap((s) => s.metrics).map((m) => (
              <label key={m.key} className="block min-w-0">
                <span className="block text-[11px] font-bold text-slate-600 truncate">
                  {m.label}
                  {m.unit.trim() === 'mph' ? ' (mph)' : ''}
                </span>
                <input inputMode="decimal" value={typed[m.key] ?? ''} onChange={(e) => setTyped((x) => ({ ...x, [m.key]: e.target.value.replace(/[^\d.]/g, '').slice(0, 5) }))} className="mt-1 w-full h-11 min-w-0 px-3 rounded-xl border border-slate-300 text-base font-bold tabular-nums" />
              </label>
            ))}
          </div>
          <p className="text-[11px] font-semibold text-slate-500">Nothing here is saved.</p>
        </section>
      )}
      <BenchmarkControls kind={kind} setKind={setKind} vs={compare} setVs={setVs} />
      {(athlete || guest) && <BenchmarkReport kind={kind} data={data} mine={mine} vs={compare} />}
    </div>
  )
}
