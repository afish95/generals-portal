'use client'

import { useEffect, useState } from 'react'
import { ChevronRight, Play, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import VideoEmbed from '@/components/library/VideoEmbed'
import { BUCKETS, CHECKS, DRILL_LIBRARY, KEY_LEGEND, LOOK_FOR, METRICS, flagsOn, fmt, fmtElite, mphLost, summarize, treadDrills, type DrillName, type Importance, type MechResult, type Source } from '@/lib/mechanics'

const SRC: Record<Source, string> = { Driveline: 'bg-blue-100 text-[#1746b8]', Tread: 'bg-violet-100 text-violet-800', ASMI: 'bg-teal-100 text-teal-800', Generals: 'bg-slate-200 text-slate-600' }
const IMP: Record<Importance, string> = { High: 'bg-red-100 text-red-700', Med: 'bg-amber-100 text-amber-700', Low: 'bg-slate-200 text-slate-600' }
type Lib = { id: number; name: string; video_url: string | null }

/** Find the library drill for each Driveline drill name */
export async function libraryFor(names: DrillName[], extra: string[] = []): Promise<Map<string, Lib>> {
  const want = [...names.flatMap((n) => DRILL_LIBRARY[n]), ...extra]
  const out = new Map<string, Lib>()
  if (!want.length) return out
  const { data } = await createClient().from('exercises').select('id, name, video_url').in('name', want)
  const rows = (data as Lib[]) || []
  names.forEach((n) => {
    const hit = DRILL_LIBRARY[n].map((w) => rows.find((r) => r.name === w)).find(Boolean)
    if (hit) out.set(n, hit)
  })
  extra.forEach((n) => {
    const hit = rows.find((r) => r.name === n)
    if (hit) out.set(n, hit)
  })
  return out
}

export default function MechReport({
  result,
  name,
  date,
  onReplay,
  onSave,
  saving = false,
  saved = false,
}: {
  result: MechResult
  name: string
  date: string
  onReplay?: () => void
  onSave?: () => void
  saving?: boolean
  saved?: boolean
}) {
  const [mode, setMode] = useState<'simple' | 'details'>('simple')
  const [lib, setLib] = useState<Map<string, Lib>>(new Map())
  const [play, setPlay] = useState<Lib | null>(null)
  const { buckets, bucket } = summarize(result)
  const ordered = [...buckets].sort((a, b) => a.velo - b.velo)
  const flags = flagsOn(result)
  const tread = result.drills.length ? [] : treadDrills(result, bucket?.name)

  useEffect(() => {
    let off = false
    libraryFor(result.drills.map((d) => d.name), tread).then((m) => !off && setLib(m))
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result.drills, tread.join('|')])

  return (
    <div className="pb-6">
      <div className="bg-[#1746b8] text-white px-4 pt-2 pb-4">
        <div className="text-[11px] font-extrabold tracking-wider text-blue-200 uppercase">Report Card · {date}</div>
        <div className="text-xl font-black">{name}</div>
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white text-slate-900 px-4 py-3">
          <div className="flex-1">
            <div className="text-[10px] font-extrabold tracking-wider text-slate-500">BUCKET</div>
            <div className="text-2xl font-black text-[#1746b8]">{bucket ? bucket.name : 'Elite'}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-extrabold tracking-wider text-slate-500">CEILING</div>
            <div className="text-xl font-black text-orange-700 tabular-nums">{bucket ? `−${bucket.mph.toFixed(1)}` : '0.0'} <span className="text-xs">mph</span></div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/15">
          {(['simple', 'details'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={`h-9 rounded-lg text-sm font-black cursor-pointer ${mode === m ? 'bg-white text-[#1746b8]' : 'text-white'}`}>
              {m === 'simple' ? 'Simple' : 'Details'}
            </button>
          ))}
        </div>
      </div>

      <div className="px-3.5 pt-3.5 space-y-3">
        <Spider scores={Object.fromEntries(buckets.filter((b) => b.measured).map((b) => [b.name, b.score]))} />
        {flags.length > 0 && (
          <section className="bg-white rounded-2xl px-3.5 py-3">
            <div className="text-[11px] font-black tracking-wider text-slate-600">FLAGS <span className="text-violet-700">· TREAD</span></div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {flags.map((f) => (
                <span key={f.name} className="px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-800 text-xs font-extrabold">
                  {f.name} <span className="font-bold text-red-600">· {f.bucket}</span>
                </span>
              ))}
            </div>
          </section>
        )}

        {mode === 'details' && (
          <>
            <section className="bg-white rounded-2xl px-3.5 py-2">
              <div className="flex gap-2.5 pt-1">
                <span className="w-[86px]" />
                <div className="flex-1 relative h-4 text-[10px] font-black tracking-wider text-slate-500">
                  <span className="absolute left-0">POOR</span>
                  <span className="absolute left-1/2 -translate-x-1/2">AVG</span>
                  <span className="absolute right-0">ELITE</span>
                </div>
                <span className="w-11" />
              </div>
              {ordered.map((b, i) => (
                <div key={b.name} className={`flex items-center gap-2.5 py-2.5 ${i < ordered.length - 1 ? 'border-b border-slate-100' : ''}`}>
                  <span className="w-[86px] text-sm font-extrabold leading-tight">
                    <span className={bucket?.name === b.name ? 'text-[#1746b8] font-black' : ''}>{b.name}</span>
                    <span className="block text-[10px] font-extrabold text-slate-500">Velo #{b.velo} · AE #{b.ae}</span>
                  </span>
                  <div className="flex-1 relative h-3 rounded-full bg-slate-100">
                    <div className="absolute right-1/2 top-0 bottom-0 rounded-l-full" style={{ width: `${Math.min(50, (b.mph / 3) * 50)}%`, background: bucket?.name === b.name ? '#f97316' : '#fdba74' }} />
                    <div className="absolute left-1/2 -top-1 w-0.5 h-5 bg-slate-900" />
                  </div>
                  <span className="w-11 text-right text-sm font-black text-orange-700 tabular-nums">{b.measured ? `−${b.mph.toFixed(1)}` : '–'}</span>
                </div>
              ))}
            </section>

            {ordered.map((b) => (
              <section key={b.name}>
                <div className="flex justify-between text-[11px] font-black tracking-wider text-slate-600 px-1 pb-1.5 pt-1 uppercase">
                  <span>{b.name}</span>
                  <span className="text-[#1746b8]">VELO #{b.velo} · AE #{b.ae}</span>
                </div>
                {flags.some((f) => f.bucket === b.name) && (
                  <div className="flex flex-wrap gap-1.5 px-1 pb-1.5">
                    {flags.filter((f) => f.bucket === b.name).map((f) => (
                      <span key={f.name} className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-800 text-[11px] font-extrabold">{f.name}</span>
                    ))}
                  </div>
                )}
                <div className="bg-white rounded-2xl px-3.5">
                  {METRICS.filter((m) => m.bucket === b.name).map((m, i, arr) => {
                    const v = result.metrics[m.key]
                    const l = mphLost(m, v)
                    return (
                      <div key={m.key} className={`flex items-center gap-2 py-2.5 ${i < arr.length - 1 ? 'border-b border-slate-100' : ''}`}>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-extrabold">
                            {m.name} <span className={`ml-1 px-1.5 py-px rounded-md text-[9px] font-black align-[2px] ${IMP[m.importance]}`}>{m.importance.toUpperCase()}</span>
                            <span className={`ml-1 px-1.5 py-px rounded-md text-[9px] font-black align-[2px] ${SRC.Driveline}`}>DRIVELINE</span>
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500">{m.def}</div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="text-sm font-black">
                            {fmt(m, v)} <span className="text-[11px] font-bold text-slate-500">/ {fmtElite(m)}</span>
                          </div>
                          <div className={`text-xs font-black ${l ? 'text-orange-700' : 'text-emerald-700'}`}>{l == null ? 'Not seen' : l > 0.05 ? `−${l.toFixed(1)}` : '✓'}</div>
                        </div>
                      </div>
                    )
                  })}
                  {CHECKS.filter((c) => c.bucket === b.name).map((c) => {
                    const st = c.status(result)
                    return (
                      <div key={c.key} className="flex items-center gap-2 py-2.5 border-t border-slate-100">
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-extrabold">
                            {c.name} <span className={`ml-1 px-1.5 py-px rounded-md text-[9px] font-black align-[2px] ${SRC[c.src]}`}>{c.src.toUpperCase()}</span>
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500">{c.def}</div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="text-sm font-black">
                            {c.value(result)} {c.target !== 'Info' && <span className="text-[11px] font-bold text-slate-500">/ {c.target}</span>}
                          </div>
                          <div className={`text-xs font-black ${st == null ? 'text-slate-400' : st ? 'text-emerald-700' : 'text-orange-700'}`}>{st == null ? 'No mph' : st ? '✓' : '✕'}</div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}

            <div className="text-[11px] font-black tracking-wider text-slate-600 px-1">ALSO LOOK FOR · NOT MEASURED</div>
            <div className="bg-white rounded-2xl px-3.5">
              {LOOK_FOR.map(([ph, items], i) => (
                <div key={ph} className={`flex gap-2.5 py-2.5 ${i < LOOK_FOR.length - 1 ? 'border-b border-slate-100' : ''}`}>
                  <span className="w-[88px] shrink-0 text-[11px] font-black tracking-wider text-[#1746b8] pt-0.5 whitespace-nowrap">{ph}</span>
                  <div className="flex-1 flex flex-wrap gap-1.5">
                    {items.map((t) => (
                      <span key={t} className="px-2 py-1 rounded-lg bg-slate-100 text-xs font-bold text-slate-700">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {onReplay && (
          <button type="button" onClick={onReplay} className="w-full flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#0b1c4d] text-white text-left cursor-pointer">
            <span className="w-8 h-8 rounded-lg bg-[#1746b8] flex items-center justify-center">
              <Play className="w-4 h-4" fill="currentColor" />
            </span>
            <span className="flex-1 text-sm font-extrabold">Replay My Delivery</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        <div className="text-[11px] font-black tracking-wider text-slate-600 px-1 pt-1">DRILLS</div>
        {result.drills.length ? (
          <div className="grid grid-cols-2 gap-2">
            {result.drills.map((d) => {
              const hit = lib.get(d.name)
              return (
                <button key={d.name} type="button" onClick={() => hit?.video_url && setPlay(hit)} className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#0b1c4d] text-white text-left cursor-pointer">
                  <span className="w-9 h-9 shrink-0 rounded-lg bg-[#1746b8] flex items-center justify-center">
                    <Play className="w-4 h-4" fill="currentColor" />
                  </span>
                  <span className="text-sm font-extrabold leading-tight">{hit?.name || d.name}</span>
                </button>
              )
            })}
          </div>
        ) : tread.length ? (
          <div className="grid grid-cols-2 gap-2">
            {tread.map((n) => {
              const hit = lib.get(n)
              return (
                <button key={n} type="button" onClick={() => hit?.video_url && setPlay(hit)} className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#0b1c4d] text-white text-left cursor-pointer">
                  <span className="w-9 h-9 shrink-0 rounded-lg bg-violet-600 flex items-center justify-center">
                    <Play className="w-4 h-4" fill="currentColor" />
                  </span>
                  <span className="text-sm font-extrabold leading-tight">
                    {n}
                    <span className="block text-[10px] font-black text-violet-300">TREAD · COACH APPROVES</span>
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="rounded-2xl border-[1.5px] border-dashed border-slate-300 bg-white px-3.5 py-3 text-sm font-extrabold text-slate-600">Coach Assigns</div>
        )}

        {onSave && (
          <button type="button" onClick={onSave} disabled={saving || saved} data-saved={saved ? '' : undefined} className={`w-full h-12 rounded-2xl text-white text-[15px] font-extrabold cursor-pointer ${saved ? 'bg-emerald-600' : 'bg-[#1746b8]'} disabled:cursor-default`}>
            {saved ? 'Saved · Plan Sent to Coach ✓' : saving ? 'Saving…' : 'Save & Suggest Plan'}
          </button>
        )}
        <p className="text-[10px] font-semibold text-slate-500 text-center px-2">You / target · mph from Driveline (90+ mph) only · Tread, ASMI and Generals checks have no mph · {KEY_LEGEND} · mph = est.</p>
      </div>

      {play && (
        <div className="fixed inset-0 z-[80] bg-black/70 flex items-end sm:items-center justify-center" onClick={() => setPlay(null)}>
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-3">
              <div className="flex-1 text-base font-black">{play.name}</div>
              <button type="button" aria-label="Close" onClick={() => setPlay(null)} className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center cursor-pointer">
                <X className="w-[18px] h-[18px]" strokeWidth={2.5} />
              </button>
            </div>
            <VideoEmbed url={play.video_url} title={play.name} />
          </div>
        </div>
      )}
    </div>
  )
}

/** Spider chart of estimated scores (100 = elite avg), Driveline-style */
export function Spider({ scores }: { scores: Record<string, number> }) {
  const axes: [string, number][] = [
    ['Arm Action', -90],
    ['Block', 0],
    ['Posture', 90],
    ['CoG', 180],
  ]
  const cx = 150
  const cy = 140
  const R = 100
  const lo = 70
  const hi = 120
  const r = (s: number) => ((Math.max(lo, Math.min(hi, s)) - lo) / (hi - lo)) * R
  const pt = (s: number, a: number) => [cx + r(s) * Math.cos((a * Math.PI) / 180), cy + r(s) * Math.sin((a * Math.PI) / 180)]
  const poly = (f: (n: string) => number) => axes.map(([n, a]) => pt(f(n), a).map((v) => v.toFixed(1)).join(',')).join(' ')
  return (
    <section className="bg-white rounded-2xl px-3.5 py-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-black tracking-wider text-slate-600">MECHANICAL SCORES</span>
        <span className="flex gap-2.5 text-[11px] font-extrabold text-slate-600">
          <span>
            <span className="inline-block w-3.5 h-[3px] bg-[#1746b8] align-[3px]" /> You
          </span>
          <span>
            <span className="inline-block w-3.5 border-t-2 border-dashed border-amber-500 align-[3px]" /> Elite
          </span>
        </span>
      </div>
      <svg viewBox="0 0 300 276" className="w-full max-w-[300px] mx-auto block" role="img" aria-label={`Spider chart of estimated scores: ${axes.map(([n]) => `${n} ${scores[n] ?? '–'}`).join(', ')}; elite is 100`}>
        {[80, 90, 100, 110, 120].map((v) => (
          <polygon key={v} points={poly(() => v)} fill="none" stroke={v === 100 ? '#64748b' : '#e2e8f0'} strokeWidth={v === 100 ? 1.5 : 1} />
        ))}
        {axes.map(([n, a]) => {
          const [x, y] = pt(hi, a)
          return <line key={n} x1={cx} y1={cy} x2={x} y2={y} stroke="#e2e8f0" />
        })}
        <polygon points={poly(() => 100)} fill="none" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 4" />
        <polygon points={poly((n) => scores[n] ?? 100)} fill="#1746b8" fillOpacity={0.12} stroke="#1746b8" strokeWidth={2.5} />
        <text x={cx} y={cy - R - 10} textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f172a">Arm Action</text>
        <text x={cx + R + 6} y={cy + 4} fontSize="12" fontWeight="800" fill="#0f172a">Block</text>
        <text x={cx} y={cy + R + 20} textAnchor="middle" fontSize="12" fontWeight="800" fill="#0f172a">Posture</text>
        <text x={cx - R - 6} y={cy + 4} textAnchor="end" fontSize="12" fontWeight="800" fill="#0f172a">CoG</text>
      </svg>
      <div className="grid grid-cols-4 gap-1.5 text-center">
        {BUCKETS.map((b) => (
          <div key={b.name}>
            <div className="text-lg font-black tabular-nums">{scores[b.name] ?? '–'}</div>
            <div className="text-[11px] font-extrabold text-slate-500">{b.name}</div>
          </div>
        ))}
      </div>
      <div className="text-[10px] font-semibold text-slate-500 text-center mt-1.5">Est. score · 100 = elite avg · higher is better</div>
    </section>
  )
}
