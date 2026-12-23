import { CATS } from '@/lib/combine'

/** The score explainer that goes with the rankings and the report */
export default function HowScoresWork() {
  const chip = 'inline-flex items-center justify-center min-w-9 px-1.5 h-7 rounded-md border text-sm font-black tabular-nums'
  return (
    <section className="rounded-3xl border-l-[8px] border-[#2f63e0] bg-gradient-to-br from-[#113694] to-[#0b1c4d] text-white p-4">
      <h3 className="pc-head text-[24px] leading-none">How Scores Work</h3>
      <div className="mt-3 space-y-1.5 text-xs font-bold text-blue-100">
        <div className="flex items-center gap-2"><span className={`${chip} border-white/50`}>50</span>= program average</div>
        <div className="flex items-center gap-2"><span className={`${chip} border-emerald-600 bg-emerald-600`}>80</span>= better than about 80% of the program</div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[11px] font-extrabold">
        <span className="rounded-md py-1.5 bg-emerald-600">Top Third</span>
        <span className="rounded-md py-1.5 border border-white/40">Middle Third</span>
        <span className="rounded-md py-1.5 bg-red-600">Bottom Third</span>
      </div>
      <p className="mt-3 text-[13px] font-semibold leading-relaxed text-blue-50">
        Your best result on each test counts. Lifts are divided by body weight, and the broad jump by height. Chin-ups count body weight plus what you add. Each one is compared to the program average and spread (z-score), then put on a 0–100 scale. Sprints are reversed, so faster = higher.
      </p>
      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
        {CATS.map((c) => (
          <div key={c.key} className="rounded-xl bg-white/10 py-2">
            <div className="pc-head text-xl leading-none">{c.weight}%</div>
            <div className="mt-0.5 text-[11px] font-extrabold text-blue-100">{c.name}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs font-semibold leading-relaxed text-blue-100">Missing a test isn&apos;t a zero. The other tests in that category count. You&apos;re ranked once you have a score in all three.</p>
    </section>
  )
}
