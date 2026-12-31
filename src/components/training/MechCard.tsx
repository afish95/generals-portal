import type { ReactNode } from 'react'

/** The blue Mechanics Check card at the top of Training Tools, for players and coaches */
export default function MechCard({ line, reports, onStart, onHitter, onReports }: { line: ReactNode; reports: string; onStart: () => void; /** coaches only, for now: Swing Design */ onHitter?: () => void; onReports?: () => void }) {
  return (
    <div className="flex flex-col justify-between rounded-3xl overflow-hidden bg-gradient-to-br from-[#1746b8] to-[#0b1c4d] text-white">
      <div className="flex items-center gap-3.5 p-4">
        <svg width="56" height="56" viewBox="0 0 64 64" aria-hidden="true" className="shrink-0 rounded-2xl bg-white/12">
          <g stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none">
            <circle cx="34" cy="14" r="5" fill="#fff" />
            <path d="M33 20 L31 34" />
            <path d="M31 34 L44 40 L48 52" />
            <path d="M31 34 L20 44 L10 50" />
            <path d="M26 22 L16 22 L14 12" />
            <path d="M38 22 L50 24" />
          </g>
          <circle cx="31" cy="34" r="3.5" fill="#ffd447" />
          <circle cx="44" cy="40" r="3.5" fill="#ffd447" />
          <circle cx="48" cy="52" r="3.5" fill="#ffd447" />
        </svg>
        <div className="flex-1 min-w-0">
          <div className="text-lg font-black">Mechanics Check</div>
          <div className="text-[11px] font-extrabold text-blue-200 mt-0.5">{line}</div>
        </div>
      </div>
      {onHitter ? (
        <div className="px-4 pb-4 space-y-2">
          <div className="flex gap-2">
            <button type="button" onClick={onStart} className="flex-1 h-11 rounded-2xl bg-white text-[#1746b8] text-sm font-black cursor-pointer">
              Pitchers
            </button>
            <button type="button" onClick={onHitter} className="flex-1 h-11 rounded-2xl bg-white text-[#1746b8] text-sm font-black cursor-pointer">
              Hitters
            </button>
          </div>
          <button type="button" disabled={!onReports} onClick={onReports} className="w-full h-11 rounded-2xl border-[1.5px] border-white/50 text-white text-sm font-extrabold cursor-pointer disabled:opacity-40">
            Pitching {reports}
          </button>
        </div>
      ) : (
      <div className="flex gap-2 px-4 pb-4">
        <button type="button" onClick={onStart} className="flex-1 h-11 rounded-2xl bg-white text-[#1746b8] text-sm font-black cursor-pointer">
          Start
        </button>
        <button type="button" disabled={!onReports} onClick={onReports} className="flex-1 h-11 rounded-2xl border-[1.5px] border-white/50 text-white text-sm font-extrabold cursor-pointer disabled:opacity-40">
          {reports}
        </button>
      </div>
      )}
    </div>
  )
}
