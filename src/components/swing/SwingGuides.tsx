/** Swing Design setup pages: overhead map plus what each phone should see. */
import { Mark } from '@/components/mechanics/SetupGuides'

/** Top view, drawn to scale (8.4 px per ft), pitcher at the top. Righty shown; lefty is mirrored. */
export function PlateMap({ bats }: { bats: 'R' | 'L' }) {
  const S = 8.4
  const px = 150
  const py = 104
  const flip = bats === 'L'
  const X = (x: number) => (flip ? 361 - x : x)
  const hx = px - 2.9 * S
  const p1 = { x: px + 13 * S, y: py + S }
  const p2 = { x: hx, y: py + 12 * S }
  const end = (a: 'start' | 'end') => (flip ? (a === 'start' ? 'end' : 'start') : a)
  return (
    <svg viewBox="0 0 361 262" className="w-full block" role="img" aria-label={`Top view drawn to scale. Phone Location 1 on the ${flip ? '3B' : '1B'} side, 13 feet from the plate. Phone Location 2, 12 feet behind the hitter. Both behind a net.`}>
      <rect width="361" height="262" fill="#5f9e57" />
      <g transform={flip ? 'translate(361 0) scale(-1 1)' : undefined} stroke="#fff" fill="none" strokeWidth="1.5">
        <rect x={px - 5.21 * S} y={py - 3 * S} width={4 * S} height={6 * S} />
        <rect x={px + 1.21 * S} y={py - 3 * S} width={4 * S} height={6 * S} opacity=".5" />
        <path d={`M${px - 6} ${py - 6}h12v6l-6 6l-6-6z`} fill="#fff" stroke="none" />
        <circle cx={hx} cy={py} r="8" fill="#23386f" strokeWidth="2" />
        <rect x={px - 15} y="14" width="30" height="5" rx="2" fill="#1c1c1e" stroke="none" />
        <path d={`M${px} 26V${py - 14}`} strokeDasharray="4 5" opacity=".8" />
        <path d={`M${px - 4} ${py - 20}l4 6l4-6`} strokeWidth="1.8" />
        <path d={`M${px + 9} ${p1.y}H${p1.x - 16}`} />
        <path d={`M${hx} ${py + 11}V${p2.y - 16}`} />
        <g stroke="#1c1c1e" strokeWidth="3" strokeDasharray="2 3">
          <path d={`M${p1.x - 22} ${p1.y - 30}v60`} />
          <path d={`M${hx - 30} ${p2.y - 21}h60`} />
        </g>
        <g fill="#fff" stroke="#1c1c1e" strokeWidth="2">
          <rect x={p1.x - 8} y={p1.y - 13} width="16" height="26" rx="3.5" />
          <rect x={p2.x - 13} y={p2.y - 8} width="26" height="16" rx="3.5" />
        </g>
      </g>
      <Mark x={X(p1.x)} y={p1.y + 27} n={1} r={9} />
      <Mark x={X(p2.x + 27)} y={p2.y} n={2} r={9} />
      <g fill="#fff" fontSize="11" fontWeight={600}>
        <text x={X(px + 22)} y="20" textAnchor={end('start')}>L-screen · front toss</text>
        <text x={X(px + 62)} y={p1.y - 5} textAnchor="middle">13 ft</text>
        <text x={X(hx + 7)} y={py + 76} textAnchor={end('start')}>12 ft</text>
        <text x={X(hx - 24)} y={py + 4} textAnchor={end('end')}>Hitter</text>
        <text x={X(p1.x - 28)} y={p1.y + 42} textAnchor={end('end')}>Net</text>
        <text x={X(hx - 36)} y={p2.y - 17} textAnchor={end('end')}>Net</text>
        <text x="14" y="250">3B SIDE</text>
        <text x="347" y="250" textAnchor="end">1B SIDE</text>
      </g>
    </svg>
  )
}

/** Phone Location #1: his load faded over contact */
export function SwingSidePhoto({ bats }: { bats: 'R' | 'L' }) {
  const flip = bats === 'L'
  const X = (x: number) => (flip ? 1440 - x : x)
  return (
    <div className="mx-4 rounded-[28px] bg-[#1c1c1e] p-[9px]">
      <div className="rounded-[20px] overflow-hidden">
        <svg viewBox="0 30 1440 960" className="w-full block" role="img" aria-label="Phone held sideways on the chest side. The hitter's load and contact both fit inside the box with the full bat, and all 5 corners of the plate are in view.">
          <image href="/swing/chest-side.svg" x="0" y="30" width="1440" height="960" transform={flip ? 'translate(1440 0) scale(-1 1)' : undefined} />
          <g transform={flip ? 'translate(1440 0) scale(-1 1)' : undefined}>
            <path d="M0 30H1440V990H0Z M330 55V950H1130V55Z" fill="#000" fillOpacity=".34" fillRule="evenodd" />
            <rect x="330" y="55" width="800" height="895" rx="18" fill="none" stroke="#fff" strokeWidth="6" strokeDasharray="22 14" />
          </g>
          <Mark x={X(330)} y={55} n={1} r={32} />
          <Mark x={X(933)} y={911} n={2} r={32} />
          <Mark x={X(1130)} y={560} n={3} r={32} />
          <text x={X(1410)} y="965" textAnchor={flip ? 'start' : 'end'} fontSize="38" fontWeight={600} fill="#fff">
            {flip ? '← Pitcher' : 'Pitcher →'}
          </text>
        </svg>
      </div>
    </div>
  )
}

/** Phone Location #2: behind him, looking at the pitcher */
export function SwingBehindPhoto({ bats }: { bats: 'R' | 'L' }) {
  const flip = bats === 'L'
  const X = (x: number) => (flip ? 720 - x : x)
  const turn = flip ? 'translate(720 0) scale(-1 1)' : undefined
  return (
    <div className="w-[164px] shrink-0 rounded-[28px] bg-[#1c1c1e] p-[7px]">
      <div className="rounded-[21px] overflow-hidden">
        <svg viewBox="0 0 720 1280" className="w-full block" role="img" aria-label="Phone held upright behind the hitter, looking at the pitcher. Head to feet and the bat fit inside the box, with the plate in view.">
          <image href="/swing/behind.svg" width="720" height="1280" transform={turn} />
          <g transform={turn}>
            <path d="M0 0H720V1280H0Z M60 200V1060H600V200Z" fill="#000" fillOpacity=".34" fillRule="evenodd" />
            <rect x="60" y="200" width="540" height="860" rx="24" fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="28 18" />
          </g>
          <Mark x={X(60)} y={200} n={1} r={42} />
          <Mark x={X(627)} y={1011} n={2} r={42} />
        </svg>
      </div>
    </div>
  )
}
