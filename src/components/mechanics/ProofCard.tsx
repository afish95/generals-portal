import type { Proof } from '@/lib/mechanics'

/** What stride was measured from: the rubber corners and his front ankle at foot plant */
export default function ProofCard({ proof, stride, heightIn, away }: { proof: Proof; stride?: number | null; heightIn: number; away?: number }) {
  const W = 1000
  const H = W / proof.ratio
  const at = (p: { x: number; y: number }) => `${p.x * W},${p.y * H}`
  const [bx, by, bw, bh] = proof.box
  return (
    <section className="bg-white rounded-2xl overflow-hidden" aria-label="Foot plant picture">
      <div className="px-3.5 pt-3 pb-2">
        <div className="text-[15px] font-extrabold">Foot Plant</div>
        <div className="text-[11px] font-semibold text-slate-500">
          {[stride != null && `Stride ${Math.round(stride)}%`, `Height ${Math.floor(heightIn / 12)}'${+(heightIn % 12).toFixed(1)}"`, away != null && `Phone ${Math.round(away)} ft away`].filter(Boolean).join(' · ')}
        </div>
      </div>
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={proof.fp} alt="Side view at foot plant" className="block w-full h-auto" />
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full" aria-hidden="true">
          <polygon points={proof.corners.map(at).join(' ')} fill="none" stroke="#ffd447" strokeWidth={4} />
          <circle cx={proof.ankle.x * W} cy={proof.ankle.y * H} r={11} fill="none" stroke="#38bdf8" strokeWidth={5} />
        </svg>
        <div className="absolute right-2 top-2 w-[30%] rounded-lg overflow-hidden border-2 border-white shadow">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={proof.rubber} alt="Rubber corners up close" className="block w-full h-auto" />
            <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
              <polygon points={proof.corners.map((p) => `${(p.x - bx) / bw},${(p.y - by) / bh}`).join(' ')} fill="none" stroke="#ffd447" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
        </div>
      </div>
    </section>
  )
}
