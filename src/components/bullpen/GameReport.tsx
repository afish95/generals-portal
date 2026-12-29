import { fmt1, fmtPct, summarize } from '@/lib/bullpen'
import { KEIZER_ENDS, keizerSlip, type GPitch, type GameResult, type Tone } from '@/lib/bullpenGames'
import { holeAt, nine, type Mark } from '@/lib/golf'
import { Scorecard } from './GolfParts'
import GolfScene from './GolfScene'
import KeizerScene from './KeizerScene'
import { XOBoard } from './XO'

const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs p-4 print-avoid'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'
const TONE: Record<Tone, string> = { gold: 'bg-[#ffd447] text-[#1a1a1a]', good: 'bg-emerald-600 text-white', ok: 'bg-slate-100 text-slate-700', bad: 'bg-red-100 text-red-700' }

/** The top of a Bullpen Game's report. The full Intended Zones report follows it. */
export default function GameReport({ r, ps, best }: { r: GameResult; ps: GPitch[]; /** beat his old best */ best?: boolean }) {
  const from = (['Windup', 'Stretch'] as const).map((d) => ({ d, s: summarize(ps.filter((p) => p.delivery === d), d) })).filter((x) => x.s.n > 0)
  const golf = r.key === 'golf' && !!r.card?.length
  // a stopped round still prints a full nine
  const marks: Mark[] = golf ? r.card!.map((c) => ({ par: c.p ?? 4, s: Number(c.v) - (c.p ?? 4) })) : []
  while (golf && marks.length % 9) marks.push({ par: holeAt(marks.length).par, s: null })
  return (
    <div className="space-y-4">
      <section className={`relative overflow-hidden rounded-3xl p-5 text-white text-center bg-gradient-to-br ${golf ? 'from-[#178048] to-[#0b4424]' : 'from-[#1746b8] to-[#0b1c4d]'}`}>
        {golf && (
          <div className="relative -mx-5 -mt-5 mb-3 h-40 sm:h-60">
            <GolfScene still hole={17} mid={0.56} />
            <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#157040] to-transparent" />
          </div>
        )}
        {r.key === 'keizer' && (
          <div className="relative -mx-5 -mt-5 mb-3 h-44 sm:h-64">
            <KeizerScene still slip={keizerSlip(ps.length)} win={r.vs ? !!r.won : r.value <= KEIZER_ENDS[0].max} mid={0.52} />
            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#123895] to-transparent" />
          </div>
        )}
        {r.grid && <XOBoard marks={r.grid} row={r.row} className="h-44 sm:h-56 mx-auto mb-3" />}
        {best && <div className="inline-block mb-2 px-3 py-1 rounded-full bg-[#ffd447] text-[#1a1a1a] text-xs font-black">New Personal Best</div>}
        <div className={`${r.big.length > 6 ? 'text-5xl' : 'text-6xl'} font-black tracking-tight tabular-nums`}>{r.big}</div>
        <div className="text-sm font-extrabold mt-1">
          {golf && !r.vs && `${nine(marks).par + nine(marks).s} Strokes · `}
          {r.label}
        </div>
        <div className={`text-xs font-extrabold mt-1 ${golf ? (r.won ? 'text-[#ffd447]' : 'text-white/80') : r.won ? 'text-emerald-300' : 'text-blue-200'}`}>{r.won && !r.vs ? `✓ ${r.goal}` : r.goal}</div>
        {golf && (
          <div className="mt-4 -mx-2">
            <Scorecard rows={[{ marks }]} />
          </div>
        )}
        {!golf && r.card && r.card.length > 0 && (
          <div className="mt-4 grid grid-cols-9 gap-1" aria-label="Scorecard">
            {r.card.map((c) => (
              <div key={c.l}>
                <div className="text-[10px] font-bold text-blue-200">{c.l}</div>
                <div className={`rounded-md py-1 text-xs font-black tabular-nums ${TONE[c.t]}`}>{c.v}</div>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="rounded-3xl p-4 bg-[#ffd447] text-[#1a1a1a]">
        <div className="text-[11px] font-black uppercase tracking-wider">Work On Next</div>
        <div className="text-[15px] font-extrabold leading-snug mt-0.5">{r.next}</div>
      </section>
      <section className={card}>
        <dl className="divide-y divide-slate-100">
          {r.lines.map(([k, v]) => (
            <div key={k} className="flex justify-between py-2 text-sm">
              <dt className="font-semibold text-slate-600">{k}</dt>
              <dd className="font-black tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      {from.length > 1 && (
        <section className={card}>
          <div className={h}>Windup vs. Stretch</div>
          <table className="w-full mt-1 text-sm tabular-nums">
            <thead>
              <tr className="text-[11px] text-slate-500 text-right">
                <th className="text-left font-bold py-1.5">From</th>
                <th className="font-bold">#</th>
                <th className="font-bold">Strikes</th>
                <th className="font-bold">Avg Miss</th>
              </tr>
            </thead>
            <tbody>
              {from.map(({ d, s }) => (
                <tr key={d} className="text-right border-t border-slate-100 font-semibold text-slate-700">
                  <td className="text-left py-2 font-extrabold text-slate-900">{d}</td>
                  <td>{s.n}</td>
                  <td>{fmtPct(s.strikePct)}</td>
                  <td>{fmt1(s.avgMiss, '″')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
