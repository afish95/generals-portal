/** Bottom left of the picture: how to zoom, or the way back */
export default function ZoomNote({ moved, onReset }: { moved: boolean; onReset: () => void }) {
  return moved ? (
    <button type="button" onClick={onReset} className="absolute left-3 bottom-3 h-9 px-3 rounded-full bg-black/70 text-xs font-black cursor-pointer">
      Reset Zoom
    </button>
  ) : (
    <div className="absolute left-3 bottom-3 px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-bold text-slate-300 pointer-events-none">Pinch to zoom</div>
  )
}
