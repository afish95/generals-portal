import { HalfTile } from '@/components/movement/MovementCard'

/** The Jump Test tile in Training Tools, for players and coaches. It sits next to the Movement Screen */
export default function JumpCard({ onStart }: { onStart: () => void }) {
  return (
    <HalfTile
      icon={
        <svg viewBox="0 0 64 64" aria-hidden="true" className="shrink-0 w-12 h-12 rounded-2xl bg-[#1746b8]">
          <path d="M14 52h36" stroke="#fff" strokeOpacity=".45" strokeWidth="4" strokeLinecap="round" />
          <path d="M32 43V15M21 25.500 32 14l11 11.500" fill="none" stroke="#ffd447" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      }
      title="Jump Test"
      line="Vertical jump · Film it here"
      onStart={onStart}
    />
  )
}
