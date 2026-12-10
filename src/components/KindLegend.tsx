import { KIND_STYLE } from '@/lib/schedule'

type K = keyof typeof KIND_STYLE
/** One legend for the event/workout colors (guidebook §7): shown wherever those dots appear. */
export default function KindLegend({ kinds = ['game', 'practice', 'lift', 'program', 'training'] as K[], className = '' }: { kinds?: K[]; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10px] font-bold text-slate-500 ${className}`}>
      {kinds.map((k) => (
        <span key={k} className="flex items-center gap-1">
          <span className={`w-2 h-2 rounded-full inline-block ${KIND_STYLE[k].dot}`} />
          {KIND_STYLE[k].label}
        </span>
      ))}
    </div>
  )
}
