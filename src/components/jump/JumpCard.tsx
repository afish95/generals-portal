/** The Jump Test card in Training Tools, for players and coaches */
export default function JumpCard({ onStart }: { onStart: () => void }) {
  return (
    <div className="rounded-3xl bg-white border-2 border-[#1746b8] text-slate-900 shadow-xs flex items-center gap-3.5 p-4">
      <svg viewBox="0 0 64 64" aria-hidden="true" className="shrink-0 w-14 h-14 rounded-2xl bg-[#1746b8]">
        <path d="M14 52h36" stroke="#fff" strokeOpacity=".45" strokeWidth="4" strokeLinecap="round" />
        <path d="M32 43V15M21 25.500 32 14l11 11.500" fill="none" stroke="#ffd447" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="flex-1 min-w-0">
        <div className="text-lg font-black">Jump Test</div>
        <div className="text-[11px] font-extrabold text-slate-500 mt-0.5">Vertical jump · 1 phone in Slo-Mo</div>
      </div>
      <button type="button" onClick={onStart} className="h-11 px-5 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer">
        Start
      </button>
    </div>
  )
}
