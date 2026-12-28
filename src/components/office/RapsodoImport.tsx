'use client'

// Coach Office → Players → Rapsodo: import a Rapsodo Cloud pitching export (CSV). Pitches are matched to the roster
// by name (the coach can fix any match); re-importing the same export never duplicates (Rapsodo unique ID).

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { FileUp } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { matchName, parseRapsodo, type ImportRow } from '@/lib/rapsodo'

type Person = { id: string; full_name: string; is_active: boolean }
const NONE = ''

export default function RapsodoImport() {
  const [people, setPeople] = useState<Person[]>([])
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [map, setMap] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [stats, setStats] = useState<{ pitches: number; pitchers: number; last: string | null } | null>(null)

  const loadStats = () =>
    createClient()
      .from('rapsodo_pitches')
      .select('athlete_id, player_name, session_date')
      .order('session_date', { ascending: false })
      .limit(10000)
      .then(({ data }) => {
        const l = (data as { athlete_id: string | null; player_name: string; session_date: string }[]) || []
        setStats({ pitches: l.length, pitchers: new Set(l.map((r) => r.athlete_id ?? r.player_name.toLowerCase())).size, last: l[0]?.session_date ?? null })
      })
  useEffect(() => {
    createClient()
      .from('profiles')
      .select('id, full_name, is_active')
      .eq('role', 'player')
      .order('full_name')
      .then(({ data }) => setPeople((data as Person[]) || []))
    loadStats()
  }, [])

  const names = useMemo(() => {
    const m = new Map<string, number>()
    ;(rows || []).forEach((r) => m.set(r.player_name, (m.get(r.player_name) || 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [rows])

  const read = async (f: File) => {
    setDone(null)
    setFileName(f.name)
    const { rows: r, errors: e } = parseRapsodo(await f.text())
    setRows(r)
    setErrors(e)
    const auto: Record<string, string> = {}
    new Set(r.map((x) => x.player_name)).forEach((n) => {
      auto[n] = matchName(n, people)?.id ?? NONE
    })
    setMap(auto)
  }

  const save = async () => {
    if (!rows?.length) return
    setBusy(true)
    setDone(null)
    const sb = createClient()
    const local = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
    let sent = 0
    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500).map((r) => ({ ...r, athlete_id: map[r.player_name] || null, session_date: local(r.pitched_at) }))
      const { error } = await sb.from('rapsodo_pitches').upsert(batch, { onConflict: 'unique_id', ignoreDuplicates: true })
      if (error) {
        setBusy(false)
        return setDone(`Stopped after ${sent} pitches: ${error.message}`)
      }
      sent += batch.length
    }
    // Apply the name matches to earlier imports too
    for (const [n, id] of Object.entries(map)) await sb.from('rapsodo_pitches').update({ athlete_id: id || null }).eq('player_name', n)
    setBusy(false)
    setDone(`Imported ${sent} pitches from ${names.length} pitchers. Pitches already saved were skipped.`)
    setRows(null)
    loadStats()
  }

  return (
    <div className="space-y-4 lg:max-w-3xl">
      <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
        <div>
          <h2 className="text-base font-black text-slate-900">Rapsodo Import</h2>
          <p className="text-xs font-semibold text-slate-500">Export pitching data from Rapsodo Cloud as CSV and drop it here. It feeds each pitcher’s Arsenal Report. Importing the same file twice won’t duplicate pitches.</p>
        </div>
        {stats && (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 py-2"><div className="text-lg font-black">{stats.pitches.toLocaleString()}</div><div className="text-[10px] font-bold text-slate-500">Pitches</div></div>
            <div className="rounded-xl bg-slate-50 py-2"><div className="text-lg font-black">{stats.pitchers}</div><div className="text-[10px] font-bold text-slate-500">Pitchers</div></div>
            <div className="rounded-xl bg-slate-50 py-2"><div className="text-sm font-black pt-1">{stats.last ? new Date(stats.last + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }) : '–'}</div><div className="text-[10px] font-bold text-slate-500">Latest Pen</div></div>
          </div>
        )}
        <label className="flex items-center justify-center gap-2 h-12 rounded-2xl border-2 border-dashed border-slate-300 text-sm font-extrabold text-[#1746b8] cursor-pointer">
          <FileUp className="w-4 h-4" /> {fileName || 'Choose Rapsodo CSV'}
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
        </label>
        {errors.length > 0 && <p className="text-xs font-bold text-red-600">{errors.slice(0, 3).join(' · ')}{errors.length > 3 ? ` (+${errors.length - 3} more)` : ''}</p>}
        {done && <p className="text-xs font-bold text-emerald-700">{done}</p>}
        <Link href="/arsenal" className="block text-center text-xs font-extrabold text-[#1746b8]">Open Arsenal Reports →</Link>
      </section>

      {rows && rows.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
          <div className="text-sm font-black text-slate-900">{rows.length.toLocaleString()} pitches · {names.length} pitchers</div>
          <p className="text-[11px] font-semibold text-slate-500">Check each Rapsodo name matches the right player. Pitchers not on the roster are still saved and count toward team averages.</p>
          <div className="divide-y divide-slate-100">
            {names.map(([n, c]) => (
              <div key={n} className="flex items-center gap-2 py-2">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">{n}</div>
                  <div className="text-[11px] text-slate-400">{c} pitches</div>
                </div>
                <select value={map[n] ?? NONE} onChange={(e) => setMap((m) => ({ ...m, [n]: e.target.value }))} className={`max-w-[55%] px-2 py-1.5 rounded-lg border text-xs font-bold ${map[n] ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-500'}`}>
                  <option value={NONE}>Not on roster</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>{p.full_name}{p.is_active ? '' : ' (inactive)'}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <button type="button" onClick={save} disabled={busy} className="w-full h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60">
            {busy ? 'Importing…' : `Import ${rows.length.toLocaleString()} Pitches`}
          </button>
        </section>
      )}
    </div>
  )
}
