import type { Mark, TBoard } from '@/lib/ticTacToe'
import { ZONE_HALF_H, ZONE_HALF_W } from '@/lib/bullpen'

const W3 = (2 * ZONE_HALF_W) / 3
const H3 = (2 * ZONE_HALF_H) / 3
export const XO_COLOR = ['#5b9bff', '#ff6a57'] as const
/** Saved squares are the catcher's view, so the picture is mirrored */
const mid = (i: number) => ({ x: (1 - (i % 3)) * W3, y: (Math.floor(i / 3) - 1) * H3 })

/** The X's and O's, drawn in the strike zone's own inches */
export function Marks({ marks, row, fresh }: Partial<TBoard> & { marks: Mark[] }) {
  const ends = row && [mid(row[0]), mid(row[2])]
  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round">
      {marks.map((m, i) => {
        if (m == null) return null
        const c = mid(i)
        return (
          <g key={`${i}${m}`} transform={`translate(${c.x} ${c.y})`} stroke={XO_COLOR[m]} strokeWidth="1.15" opacity={row && !row.includes(i) ? 0.35 : 1}>
            <g className={fresh === i ? 'gen-mark' : undefined}>{m === 0 ? <path d="M-1.8-2.5 1.8 2.5M1.8-2.5-1.8 2.5" /> : <ellipse rx="1.95" ry="2.6" />}</g>
          </g>
        )
      })}
      {ends && <line className="gen-strike" pathLength={1} x1={ends[0].x} y1={ends[0].y} x2={ends[1].x} y2={ends[1].y} stroke="#ffd447" strokeWidth="1.1" />}
    </g>
  )
}

/** The finished board on its own, for the win screen and the report */
export function XOBoard({ marks, row, className = '' }: { marks: Mark[]; row?: number[] | null; className?: string }) {
  return (
    <svg viewBox="-9.5 -13 19 26" className={className} role="img" aria-label="Final board, pitcher's view">
      <rect x="-9.2" y="-12.7" width="18.4" height="25.4" rx="1.2" fill="#0f172a" />
      <path d={`M${-W3 / 2} -12V12M${W3 / 2} -12V12M-8.5 ${-H3 / 2}H8.5M-8.5 ${H3 / 2}H8.5`} stroke="#fff" strokeOpacity=".75" strokeWidth=".45" strokeLinecap="round" />
      <Marks marks={marks} row={row} />
    </svg>
  )
}

/** Which one he is, next to his name */
export function XOBadge({ side }: { side: 0 | 1 }) {
  return (
    <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0 ml-2 -mr-0.5" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" aria-hidden="true">
      {side === 0 ? <path d="m4 4 12 12M16 4 4 16" /> : <circle cx="10" cy="10" r="6.5" />}
    </svg>
  )
}
