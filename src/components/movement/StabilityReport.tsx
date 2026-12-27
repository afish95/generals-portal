import GuestNote from '@/components/GuestNote'
import { BRIDGE_GAP, show, type Measure, type Screen, type Slot } from '@/lib/movement'

const card = 'bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs'
const label = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-500'

/** Closed chain and side bridge: his own numbers over time. No grades, because there are no high school norms. */
export default function StabilityReport({ screen, history = [], guest = false }: { screen: Screen; history?: Screen[]; guest?: boolean }) {
  const { v, hurt } = screen.results
  const past = history.filter((s) => Date.parse(s.created_at) < Date.parse(screen.created_at))
  const row = (slot: Slot, name: string) => {
    const m = slot.slice(0, -2) as Measure
    const now = v[slot]
    if (hurt.includes(slot)) return { slot, name, value: 'Pain', trend: '', tone: '' }
    if (now == null) return null
    const was = past.find((s) => s.results.v[slot] != null)?.results.v[slot]
    const d = was == null ? 0 : Math.round((now - was) * 10) / 10
    return { slot, name, value: show(m, now), trend: was == null ? '' : d === 0 ? 'Same as last time' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)} from last time`, tone: d > 0 ? 'text-emerald-600' : d < 0 ? 'text-red-600' : 'text-slate-500' }
  }
  const [l, r] = [v.bridge_L, v.bridge_R]
  const gap = l != null && r != null ? Math.abs(l - r) : 0
  const bridge = [row('bridge_L', 'Left side down'), row('bridge_R', 'Right side down')].filter((x) => !!x)
  const ckc = row('ckc_R', 'Average of 3 rounds')
  const Row = ({ x }: { x: NonNullable<ReturnType<typeof row>> }) => (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <span className="min-w-0 text-sm font-extrabold">{x.name}</span>
      <span className="shrink-0 text-right">
        <span className={`block text-xl font-black tabular-nums leading-tight ${x.value === 'Pain' ? 'text-red-600' : ''}`}>{x.value}</span>
        {x.trend && <span className={`block text-xs font-extrabold ${x.tone}`}>{x.trend}</span>}
      </span>
    </div>
  )
  return (
    <div className="max-w-xl mx-auto p-4 pb-[calc(env(safe-area-inset-bottom)+24px)] space-y-3 text-slate-900">
      {guest && <GuestNote />}
      {hurt.length > 0 && (
        <section role="alert" className="rounded-3xl bg-red-50 border border-red-200 p-4 text-red-800">
          <div className="text-base font-black">Pain: {[...new Set(hurt.map((h) => (h.startsWith('ckc') ? 'Closed Chain' : 'Side Bridge')))].join(', ')}</div>
          <div className="text-sm font-bold mt-0.5">Tell Coach or the athletic trainer before you throw or lift.</div>
        </section>
      )}
      {ckc && (
        <section className={card}>
          <h2 className={label}>Closed Chain Stability</h2>
          <Row x={ckc} />
          <p className="text-xs font-bold text-slate-500">College baseball players average 18 to 30. Shoulder, scap and core together.</p>
        </section>
      )}
      {bridge.length > 0 && (
        <section className={card}>
          <h2 className={label}>Side Bridge</h2>
          <div className="divide-y divide-slate-100">{bridge.map((x) => <Row key={x.slot} x={x} />)}</div>
          {gap > BRIDGE_GAP && (
            <p className="mt-1 rounded-2xl bg-amber-50 text-amber-800 text-[13px] font-extrabold p-3 leading-snug">
              {Math.round(gap)} seconds apart. Your {l! < r! ? 'left' : 'right'} side has room to catch up.
            </p>
          )}
        </section>
      )}
      {!ckc && !bridge.length && <section className={`${card} text-lg font-black text-slate-500`}>Not enough tests to read</section>}
      <p className="text-center text-xs font-bold text-slate-500 px-3">Tracked against yourself, not graded.</p>
    </div>
  )
}
