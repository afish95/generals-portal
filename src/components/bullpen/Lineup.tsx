'use client'

import { X } from 'lucide-react'
import { testFirst } from '@/lib/guest'
import { TEAM } from './ScoreBug'

/** id null = a guest: he pitches, but nothing saves to a report */
export type Arm = { key: string; id: string | null; name: string }

/** One team's pitchers, in the order they throw */
export default function Lineup({ side, name, onName, arms, onArms, free }: { side: 0 | 1; name: string; onName: (v: string) => void; arms: Arm[]; onArms: (a: Arm[]) => void; /** players not on a team yet */ free: { id: string; full_name: string }[] }) {
  const add = (v: string) => {
    if (v === 'guest') return onArms([...arms, { key: `g${Date.now()}`, id: null, name: 'Guest' }])
    const m = free.find((x) => x.id === v)
    if (m) onArms([...arms, { key: m.id, id: m.id, name: m.full_name }])
  }
  return (
    <div className="rounded-2xl border border-slate-200 overflow-hidden">
      <input value={name} maxLength={12} onFocus={(e) => e.target.select()} onChange={(e) => onName(e.target.value)} aria-label={`Team ${side + 1} name`} className="w-full h-11 px-3.5 text-base font-black italic uppercase text-white outline-none" style={{ background: TEAM[side] }} />
      <ol className="divide-y divide-slate-100">
        {arms.map((a, i) => (
          <li key={a.key} className="flex items-center gap-2.5 pl-3.5 pr-1.5 h-11">
            <span className="w-4 text-xs font-black text-slate-400 tabular-nums">{i + 1}</span>
            <span className="flex-1 min-w-0 truncate text-sm font-extrabold text-slate-900">{a.name}</span>
            <button type="button" onClick={() => onArms(arms.filter((x) => x.key !== a.key))} aria-label={`Remove ${a.name}`} className="w-9 h-9 flex items-center justify-center text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </li>
        ))}
      </ol>
      <div className="p-2 border-t border-slate-100">
        <select value="" onChange={(e) => add(e.target.value)} aria-label={`Add a pitcher to ${name}`} className="w-full h-10 px-2.5 rounded-xl bg-slate-100 text-base font-extrabold text-[#1746b8]">
          <option value="">+ Add Pitcher</option>
          <option value="guest">Guest (not saved)</option>
          {testFirst(free).test && <option value={testFirst(free).test!.id}>Test Player (only you see it)</option>}
          {testFirst(free).rest.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
