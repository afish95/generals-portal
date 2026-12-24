'use client'

export const TEAM = ['#1746b8', '#c81e1e'] as const
export type Bug = { inning: number; side: 0 | 1; outs: number; bases: [boolean, boolean, boolean]; runs: [number, number]; thrown: [number, number] }

/** The TV score box: teams, runs, runners on, inning and outs */
export default function ScoreBug({ s, names, limit, notes, done, big }: { s: Bug; names: [string, string]; limit: number; /** in place of pitches left */ notes?: [string, string]; done?: boolean; big?: boolean }) {
  const row = big ? 'h-9 text-lg' : 'h-6 text-[13px]'
  return (
    <div className={`flex items-stretch overflow-hidden rounded-xl bg-[#0a1230] text-white ${big ? 'shadow-2xl ring-2 ring-white/20' : ''}`} role="img" aria-label={`${names[0]} ${s.runs[0]}, ${names[1]} ${s.runs[1]}. ${done ? 'Final' : `${s.side ? 'Bottom' : 'Top'} ${s.inning}, ${s.outs} out, runners on ${s.bases.map((b, i) => (b ? ['first', 'second', 'third'][i] : '')).filter(Boolean).join(' and ') || 'none'}`}`}>
      <div className="flex-1 min-w-0">
        {([0, 1] as const).map((i) => (
          <div key={i} className={`flex items-center font-black ${row}`} style={{ background: `linear-gradient(90deg, ${TEAM[i]}, ${TEAM[i]}99)` }}>
            <span className={`w-1.5 self-stretch ${!done && s.side === i ? 'bg-[#ffd447]' : 'bg-transparent'}`} />
            <span className="flex-1 min-w-0 truncate uppercase italic pl-2">{names[i]}</span>
            <span className="text-[10px] font-bold text-white/80 tabular-nums pr-2">{notes ? notes[i] : `${Math.max(0, limit - s.thrown[i])} left`}</span>
            <span key={s.runs[i]} className={`${big ? 'w-12 text-2xl' : 'w-9 text-[17px]'} self-stretch flex items-center justify-center bg-white text-[#0a1230] tabular-nums animate-gen-pop`}>{s.runs[i]}</span>
          </div>
        ))}
      </div>
      <div className={`flex items-center ${big ? 'px-3' : 'px-2'}`}>
        <svg viewBox="0 0 44 30" className={big ? 'w-20 h-14' : 'w-[58px] h-10'} aria-hidden="true">
          {([[33, 20], [22, 9], [11, 20]] as const).map(([x, y], i) => (
            <rect key={i} x="-6" y="-6" width="12" height="12" rx="0.8" transform={`translate(${x} ${y}) rotate(45)`} style={{ fill: s.bases[i] ? '#ffd447' : '#26325e', stroke: s.bases[i] ? '#fff3b8' : '#4b5a91', strokeWidth: 1.2, filter: s.bases[i] ? 'drop-shadow(0 0 3px #ffd447)' : undefined, transition: 'fill .3s, stroke .3s' }} />
          ))}
        </svg>
      </div>
      <div className={`flex flex-col items-center justify-center bg-black/30 ${big ? 'w-16 gap-2' : 'w-12 gap-1'}`}>
        <div className={`font-black tabular-nums leading-none flex items-center gap-1 ${big ? 'text-xl' : 'text-[15px]'}`}>
          {done ? <span className="text-xs">FINAL</span> : <><span className="text-[#ffd447] text-[10px]">{s.side ? '▼' : '▲'}</span>{s.inning}</>}
        </div>
        <div className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`${big ? 'w-3 h-3' : 'w-2 h-2'} rounded-full transition-colors duration-300 ${i < s.outs ? 'bg-[#ffd447]' : 'bg-white/20'}`} />
          ))}
        </div>
      </div>
    </div>
  )
}
