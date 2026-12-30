'use client'
/** Shared widget toggle: slate pill, white active, blue text. Side first, level second, everywhere in Stats. */
export default function Segmented<T extends string>({ options, value, onPick, label, compact = false }: { options: { v: T; label: string }[]; value: T; onPick: (v: T) => void; label?: string; compact?: boolean }) {
  return (
    <div role="group" aria-label={label} className={`flex shrink-0 ${compact ? 'p-0.5 rounded-lg' : 'p-1 rounded-xl'} bg-slate-100`}>
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onPick(o.v)} className={`${compact ? 'px-2 py-1 rounded-md text-[10px] leading-none' : 'px-3 py-1.5 rounded-lg text-xs'} font-extrabold cursor-pointer whitespace-nowrap ${value === o.v ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
