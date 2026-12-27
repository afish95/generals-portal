import type { ReactNode } from 'react'

/** The Movement Screen card under Mechanics Check in Training Tools, for players and coaches */
export default function MovementCard({ line, reports, onStart, onReports }: { line: ReactNode; reports: string; onStart: () => void; onReports?: () => void }) {
  return (
    <div className="rounded-3xl bg-white border-2 border-[#1746b8] text-slate-900 shadow-xs">
      <div className="flex items-center gap-3.5 p-4">
        <MovementIcon className="w-14 h-14" />
        <div className="flex-1 min-w-0">
          <div className="text-lg font-black">Movement Screen</div>
          <div className="text-[11px] font-extrabold text-slate-500 mt-0.5">{line}</div>
        </div>
      </div>
      <div className="flex gap-2 px-4 pb-4">
        <button type="button" onClick={onStart} className="flex-1 h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer">
          Start
        </button>
        <button type="button" disabled={!onReports} onClick={onReports} className="flex-1 h-11 rounded-2xl border-[1.5px] border-slate-300 text-slate-700 text-sm font-extrabold cursor-pointer disabled:opacity-40">
          {reports}
        </button>
      </div>
    </div>
  )
}
/** A seated trunk turn from above */
export function MovementIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={`shrink-0 rounded-2xl bg-[#1746b8] ${className}`}>
      <circle cx="32" cy="32" r="22" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth="4" />
      <path d="M32 10A22 22 0 0 1 53 26" fill="none" stroke="#ffd447" strokeWidth="5" strokeLinecap="round" />
      <path d="M46 26.500 53.500 27.500 55 20" fill="none" stroke="#ffd447" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 38 45 26" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
      <circle cx="32" cy="32" r="6.5" fill="#fff" stroke="#1746b8" strokeWidth="2.5" />
    </svg>
  )
}
