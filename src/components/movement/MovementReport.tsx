'use client'

import GuestNote from '@/components/GuestNote'
import { BodyMap } from './Figures'
import WhyItMatters from './WhyItMatters'
import StabilityReport from './StabilityReport'
import { GOAL, isStability, tExt, SQUAT, goalLine, readScreen, retestLine, show, topTwo, type Limit, type Measure, type Screen, type Slot } from '@/lib/movement'

const INK = { good: 'text-emerald-600', watch: 'text-amber-600', limit: 'text-red-600', hurt: 'text-red-600' }
const label = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-500'
const card = 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs'

function Bar({ l }: { l: Limit }) {
  return (
    <div className="py-2.5 border-t border-slate-100 first:border-0 first:pt-0">
      <div className="flex items-baseline justify-between gap-3 text-sm font-extrabold">
        <span className="min-w-0">{l.name}</span>
        <span className={`shrink-0 font-black tabular-nums ${INK[l.level]}`}>{l.value}</span>
      </div>
      {l.at != null && l.cuts && (
        <div className="relative h-2 rounded-full mt-1.5" style={{ background: `linear-gradient(90deg,#fecaca 0 ${l.cuts[0]}%,#fde68a ${l.cuts[0]}% ${l.cuts[1]}%,#a7f3d0 ${l.cuts[1]}%)` }}>
          <i className="absolute -top-1 w-[5px] h-4 -ml-0.5 rounded bg-slate-900" style={{ left: `${l.at}%` }} />
        </div>
      )}
      <div className="text-xs font-bold text-slate-500 mt-1.5">{l.note}</div>
    </div>
  )
}

/** His primary limitation, screen over screen */
function Trend({ screens, slot, name }: { screens: Screen[]; slot: Slot; name: string }) {
  const m = slot.slice(0, -2) as Measure
  const pts = [...screens].reverse().filter((s) => s.results.v[slot] != null).slice(-6).map((s) => ({ v: s.results.v[slot]!, d: s.created_at }))
  if (pts.length < 2) return null
  const goal = GOAL[m]?.goal
  const all = [...pts.map((p) => p.v), ...(goal != null ? [goal] : [])]
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const y = (v: number) => 78 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)) * 50
  const x = (i: number) => 26 + (i * 248) / (pts.length - 1)
  return (
    <section className={card}>
      <div className={label}>{name}</div>
      <svg viewBox="0 0 300 112" className="w-full mt-1" role="img" aria-label={`${name}: ${pts.map((p) => show(m, p.v)).join(', ')}`}>
        {goal != null && (
          <>
            <path d={`M8 ${y(goal)}H292`} stroke="#10b981" strokeWidth="2" strokeDasharray="6 6" />
            <text x="8" y={y(goal) - 7} fontSize="11" fontWeight="800" fill="#047857">
              {goalLine(m)}
            </text>
          </>
        )}
        <polyline points={pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')} fill="none" stroke="#1746b8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, i) => (
          <g key={p.d}>
            <circle cx={x(i)} cy={y(p.v)} r="6" fill="#1746b8" stroke="#fff" strokeWidth="2" />
            <text x={x(i)} y={y(p.v) + 21} textAnchor="middle" fontSize="12" fontWeight="900" fill="#0f172a">
              {show(m, p.v).replace(' in ', ' ').replace(' level', '')}
            </text>
          </g>
        ))}
      </svg>
    </section>
  )
}

type ReportProps = { screen: Screen; history?: Screen[]; guest?: boolean; /** the coach's plan box sits right under the limitations */ children?: React.ReactNode }
export default function MovementReport(p: ReportProps) {
  return isStability(p.screen) ? <StabilityReport {...p} history={(p.history ?? []).filter(isStability)} /> : <Mobility {...p} history={(p.history ?? []).filter((s) => !isStability(s))} />
}
function Mobility({ screen, history = [], guest = false, children }: ReportProps) {
  const list = readScreen(screen.results, screen.throws)
  const [a, b] = topTwo(list)
  const { v } = screen.results
  const hurt = list.filter((l) => l.level === 'hurt')
  const off = list.filter((l) => l.level === 'limit' || l.level === 'watch')
  const good = list.filter((l) => l.level === 'good')
  const ext = tExt(screen.results)
  const extWas = history.filter((s) => Date.parse(s.created_at) < Date.parse(screen.created_at)).map((s) => tExt(s.results)).find((x) => x != null)
  const lean = hurt.some((h) => h.key === 'back' || h.key === 'tx')
  const slot = a && (a.key in GOAL ? (`${a.key}_${a.side}` as Slot) : null)
  return (
    <div className="max-w-xl mx-auto p-4 pb-[calc(env(safe-area-inset-bottom)+24px)] space-y-3 text-slate-900">
      {guest && <GuestNote />}
      <section className={`${card} flex items-center gap-4`}>
        <BodyMap list={list} />
        <div className="flex-1 min-w-0">
          {a ? (
            <>
              <div className={label}>Primary Limitation</div>
              <div className={`text-xl font-black leading-tight ${INK[a.level]}`}>{a.name}</div>
              {b && (
                <>
                  <div className={`${label} mt-3`}>Secondary</div>
                  <div className={`text-base font-black leading-tight ${INK[b.level]}`}>{b.name}</div>
                </>
              )}
            </>
          ) : list.length ? (
            <div className="text-xl font-black leading-tight text-emerald-600">{hurt.length ? 'No Other Limitations' : 'No Limitations Found'}</div>
          ) : (
            <div className="text-lg font-black text-slate-500">Not enough tests to read</div>
          )}
        </div>
      </section>
      {hurt.length > 0 && (
        <section role="alert" className="rounded-3xl bg-red-50 border border-red-200 p-4 text-red-800">
          <div className="text-base font-black">Pain: {hurt.map((h) => h.name).join(', ')}</div>
          <div className="text-sm font-bold mt-0.5">{lean ? 'Your back hurt leaning back. Tell Coach today, and see a doctor or athletic trainer before you throw or lift.' : 'Tell Coach or the athletic trainer before you throw or lift.'}</div>
        </section>
      )}
      {[a, b].map((l) => l && <WhyItMatters key={`${l.key}${l.side}`} l={l} throws={screen.throws} bats={screen.results.bats ?? screen.throws} />)}
      {children}
      {(off.length > 0 || good.length > 0) && (
        <section className={card}>
          {off.map((l) => (
            <Bar key={`${l.key}${l.side}`} l={l} />
          ))}
          {good.length > 0 && (
            <div className={`flex flex-wrap gap-1.5 ${off.length ? 'pt-3 border-t border-slate-100' : ''}`}>
              {good.map((l) => (
                <span key={l.key} className="rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-black px-2 py-1">
                  {l.name.replace('Throwing ', '')} {l.value}
                </span>
              ))}
            </div>
          )}
        </section>
      )}
      {(v.toe_R != null || v.squat_R != null) && (
        <section className={`${card} divide-y divide-slate-100 !py-2`}>
          {([['Toe Touch', v.toe_R, 'Short'], ['Overhead Squat', v.squat_R, SQUAT.filter(([k]) => screen.results.squat?.includes(k)).map(([, t]) => t).join(', ')]] as const).map(
            ([n, x, off]) =>
              x != null && (
                <div key={n} className="flex items-baseline justify-between gap-3 py-2 text-sm font-extrabold">
                  <span className="shrink-0">{n}</span>
                  <span className={`text-right font-black ${x ? 'text-emerald-600' : 'text-amber-600'}`}>{x ? 'Good' : off}</span>
                </div>
              ),
          )}
        </section>
      )}
      {ext != null && (
        <section className={card}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-extrabold">T-Spine Extension</span>
            <span className="text-xl font-black tabular-nums">{Math.round(ext)}°</span>
          </div>
          <div className="text-xs font-bold text-slate-500 mt-0.5">Tracked, not graded{extWas != null ? ` · last time ${Math.round(extWas)}°` : ''}</div>
        </section>
      )}
      {slot && <Trend screens={history} slot={slot} name={a.name} />}
      {!children && !guest && a && (
        <section className={`${card} text-sm font-extrabold`}>
          {screen.status !== 'approved' ? 'Your corrective drills go in your Day Plan once Coach approves them.' : screen.plan.length ? 'Your corrective drills are in your Day Plan.' : 'No corrective drills this time.'} {retestLine(screen.created_at)}.
        </section>
      )}
      <p className="text-center text-xs font-extrabold text-slate-700 px-3">Built by Coach Fisher, Driveline Certified in Strength &amp; Conditioning</p>
      <p className="text-center text-xs font-bold text-slate-500 px-3">Based on movement screening principles from OnBaseU and TPI. Not affiliated with either.</p>
    </div>
  )
}
