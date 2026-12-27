import type { Limit, Side } from '@/lib/movement'
import { inBox, onMound, type Bats, type Why } from '@/lib/movementWhy'

function Place({ name, y }: { name: string; y: Why }) {
  return (
    <div className="pt-3 mt-3 border-t border-slate-100">
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1746b8]">{name}</div>
      {y.role && <div className="text-xs font-bold text-slate-500 mt-0.5">{y.role}</div>}
      <p className="text-[15px] font-extrabold leading-snug mt-1">{y.see}</p>
      {y.want && (
        <p className="text-[14px] font-bold leading-snug mt-1.5 text-emerald-800">
          <span className="font-black">Goal:</span> {y.want}
        </p>
      )}
    </div>
  )
}
/** What this limitation may do to his delivery and his swing, for his throwing arm and his side of the plate */
export default function WhyItMatters({ l, throws, bats }: { l: Limit; throws: Side; bats: Bats }) {
  const m = onMound(l, throws)
  const box = inBox(l, bats)
  if (!m) return null
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs">
      <h2 className="text-base font-black leading-tight">{l.name}</h2>
      <Place name="On the Mound" y={m} />
      {box.map((y) => (
        <Place key={y.from ?? 'box'} name={y.from ? `In the Box · ${y.from}` : 'In the Box'} y={y} />
      ))}
    </section>
  )
}
