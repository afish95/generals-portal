import { pitchColor, pitchName } from '@/lib/bullpen'

/** One pitch from a tool that logs zones by tap (1–9 in the zone, 10 high, 11 low, 12 glove side, 13 arm side) */
export type TapPitch = { pitch_number: number; pitch_type: string; intended_zone: number; actual_zone: number; is_strike: boolean; is_intended_hit: boolean; velocity_mph: number | null; at_bat: number | null }

const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const OUT: Record<number, string> = { 10: 'High', 11: 'Low', 12: 'Glove Side', 13: 'Arm Side' }
const zoneName = (z: number) => OUT[z] ?? `Zone ${z}`
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '–')
const velos = (ps: TapPitch[]) => ps.map((p) => Number(p.velocity_mph)).filter((v) => v > 0)

/** The report for every bullpen tool except Intended Zones, which measures inches and has its own. */
export default function TapReport({ ps, date, ahead }: { ps: TapPitch[]; date: string; ahead?: { faced: number; won: number } }) {
  const k = ps.filter((p) => p.is_strike).length
  const hit = ps.filter((p) => p.is_intended_hit).length
  const v = velos(ps)
  const types = [...new Set(ps.map((p) => p.pitch_type))].map((t) => ({ t, ps: ps.filter((p) => p.pitch_type === t) })).sort((a, b) => b.ps.length - a.ps.length)
  const abs = [...new Set(ps.map((p) => p.at_bat).filter((x): x is number => x != null))].map((ab) => {
    const g = ps.filter((p) => p.at_bat === ab)
    return { ab, g, won: g.slice(0, 3).filter((p) => p.is_strike).length >= 2 }
  })
  const n = (z: number) => ps.filter((p) => p.actual_zone === z).length
  const most = Math.max(1, ...Array.from({ length: 13 }, (_, i) => n(i + 1)))
  const cell = (z: number, cls = '') => {
    const c = n(z)
    const rgb = z <= 9 ? '22,163,74' : '220,38,38'
    const a = c ? 0.18 + (0.72 * c) / most : 0
    return (
      <div key={z} title={`${zoneName(z)}: ${c}`} className={`flex items-center justify-center rounded-md text-sm font-black tabular-nums ${cls}`} style={{ background: c ? `rgba(${rgb},${a})` : '#f1f5f9', color: c ? (a > 0.55 ? '#fff' : '#0f172a') : '#94a3b8' }}>
        {c || '–'}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <section className={card}>
        <div className="text-center">
          <div className="text-xs font-bold text-slate-500">{date}</div>
          <div className="text-4xl font-black tabular-nums mt-1">{ahead ? pct(ahead.won, ahead.faced) : pct(k, ps.length)}</div>
          <div className="text-xs font-extrabold text-slate-600">{ahead ? `Ahead · ${ahead.won} of ${ahead.faced} Batters` : `Strikes · ${k} of ${ps.length}`}</div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3">
          {(
            [
              ahead ? ['Strikes', pct(k, ps.length)] : ['Pitches', String(ps.length)],
              ['Hit Zone', pct(hit, ps.length)],
              ['Max Velo', v.length ? String(Math.max(...v)) : '–'],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-slate-50 px-3 py-2.5">
              <div className="text-lg font-black text-slate-900 tabular-nums leading-tight">{value}</div>
              <div className="text-[11px] font-bold text-slate-500">{label}</div>
            </div>
          ))}
        </div>
      </section>

      {abs.length > 0 && (
        <section className={card}>
          <div className={h}>By Batter</div>
          <ul className="mt-1 divide-y divide-slate-100">
            {abs.map(({ ab, g, won }) => (
              <li key={ab} className="flex items-center gap-3 py-2">
                <span className="w-16 text-sm font-extrabold">Batter {ab}</span>
                <span className="flex-1 flex gap-1.5">
                  {g.map((p) => (
                    <span key={p.pitch_number} className={`w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center ${p.is_strike ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {p.is_strike ? 'S' : 'B'}
                    </span>
                  ))}
                </span>
                <span className={`text-xs font-extrabold ${won ? 'text-emerald-700' : 'text-red-600'}`}>{won ? 'Ahead' : 'Behind'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card}>
        <div className={h}>Where They Went</div>
        <div className="max-w-[240px] mx-auto mt-3 grid gap-1" style={{ gridTemplateColumns: '1fr 1.3fr 1.3fr 1.3fr 1fr', gridTemplateRows: '30px 44px 44px 44px 30px' }}>
          {cell(10, 'col-span-5')}
          {cell(12, 'row-span-3')}
          {[1, 2, 3].map((z) => cell(z))}
          {cell(13, 'row-span-3')}
          {[4, 5, 6, 7, 8, 9].map((z) => cell(z))}
          {cell(11, 'col-span-5')}
        </div>
        <div className="max-w-[240px] mx-auto mt-1.5 flex justify-between text-[11px] font-bold text-slate-500">
          <span>Glove Side</span>
          <span>Arm Side</span>
        </div>
      </section>

      <section className={card}>
        <div className={h}>By Pitch</div>
        <table className="w-full mt-1 text-sm tabular-nums">
          <thead>
            <tr className="text-[11px] text-slate-500 text-right">
              <th className="text-left font-bold py-1.5">Pitch</th>
              <th className="font-bold">#</th>
              <th className="font-bold">Strikes</th>
              <th className="font-bold">Hit Zone</th>
              <th className="font-bold">Avg Velo</th>
            </tr>
          </thead>
          <tbody>
            {types.map(({ t, ps: g }) => {
              const gv = velos(g)
              return (
                <tr key={t} className="text-right border-t border-slate-100 font-semibold text-slate-700">
                  <td className="text-left py-2 font-extrabold text-slate-900">
                    <span className="inline-block w-2.5 h-2.5 rounded-full mr-1.5" style={{ background: pitchColor(t) }} />
                    {pitchName(t)}
                  </td>
                  <td>{g.length}</td>
                  <td>{pct(g.filter((p) => p.is_strike).length, g.length)}</td>
                  <td>{pct(g.filter((p) => p.is_intended_hit).length, g.length)}</td>
                  <td>{gv.length ? (gv.reduce((s, x) => s + x, 0) / gv.length).toFixed(1) : '–'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <section className={card}>
        <div className={h}>Every Pitch</div>
        <ul className="mt-1 divide-y divide-slate-100">
          {ps.map((p) => (
            <li key={p.pitch_number} className="flex items-center gap-2.5 py-2 text-sm">
              <span className="w-5 text-xs font-bold text-slate-500 tabular-nums">{p.pitch_number}</span>
              <span className="w-9 font-extrabold" style={{ color: pitchColor(p.pitch_type) }}>{p.pitch_type}</span>
              <span className="flex-1 min-w-0 font-semibold text-slate-700">
                {zoneName(p.intended_zone)} → {zoneName(p.actual_zone)}
              </span>
              {p.velocity_mph != null && <span className="text-xs font-bold text-slate-500 tabular-nums">{Number(p.velocity_mph)}</span>}
              <span className={`w-14 text-right text-xs font-extrabold ${p.is_intended_hit ? 'text-emerald-700' : p.is_strike ? 'text-[#1746b8]' : 'text-red-600'}`}>{p.is_intended_hit ? 'Hit Zone' : p.is_strike ? 'Strike' : 'Ball'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
