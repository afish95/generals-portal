/** Mechanics Check setup pages: overhead map plus real bullpen photos inside a phone frame. */

const Num = ({ n }: { n: number }) => <span className="w-[22px] h-[22px] shrink-0 rounded-full bg-[#1c1c1e] text-white text-xs font-bold flex items-center justify-center">{n}</span>

/** One numbered marker on a photo (SVG units) */
export const Mark = ({ x, y, n, r }: { x: number; y: number; n: number; r: number }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="#fff" />
    <text x={x} y={y + r * 0.36} textAnchor="middle" fontSize={r} fontWeight={700} fill="#000">
      {n}
    </text>
  </g>
)

export const Group = ({ label, children }: { label?: string; children: React.ReactNode }) => (
  <>
    {label && <div className="text-[13px] uppercase tracking-[.2px] text-[#6d6d72] px-8 pt-[18px] pb-[7px]">{label}</div>}
    <div className="bg-white rounded-xl mx-4 overflow-hidden divide-y divide-[#d1d1d6]/70 [&>*]:ml-4 [&>*]:pl-0">{children}</div>
  </>
)
export const Row = ({ n, title, sub, value }: { n?: number; title: string; sub?: string; value?: string }) => (
  <div className="flex items-center gap-3 py-3 pr-4 min-h-[46px]">
    {n != null && <Num n={n} />}
    <span className="flex-1 text-base text-black">
      {title}
      {sub && <span className="block text-[13px] text-[#8e8e93] mt-px">{sub}</span>}
    </span>
    {value && <span className="text-base text-[#8e8e93] text-right">{value}</span>}
  </div>
)
export const Foot = ({ children }: { children: React.ReactNode }) => <div className="text-[13px] text-[#8e8e93] px-8 pt-2 leading-snug">{children}</div>

/** Top view, drawn to scale (7.2 px per ft). Righty shown; lefty is mirrored. */
export function MoundMap({ throws }: { throws: 'R' | 'L' }) {
  const S = 7.2
  const rx = 180
  const ry = 70
  const land = { x: rx, y: ry + 5.5 * S }
  const p1 = { x: rx - 13 * S, y: ry + 3 * S }
  const p2 = { x: rx - S, y: ry - 5 * S }
  const flip = throws === 'L'
  return (
    <svg viewBox="0 0 358 250" className="w-full block" role="img" aria-label={`Top view drawn to scale. Phone Location 1 on the ${flip ? '1B' : '3B'} side, 13 feet from the line to home and 3 feet in front of the rubber. Phone Location 2, 5 feet behind the rubber.`}>
      <rect width="358" height="250" fill="#5f9e57" />
      <g transform={flip ? 'translate(360 0) scale(-1 1)' : undefined}>
        <circle cx={rx} cy={ry + 1.5 * S} r={9 * S} fill="#9a4f2c" />
        <rect x={rx - 12} y={ry - 2.5} width="24" height="5" rx="1" fill="#fff" />
        <path d={`M${rx} ${ry + 6} L${rx} 222`} stroke="#fff" strokeOpacity=".7" strokeWidth="1.5" strokeDasharray="4 5" />
        <path d={`M${rx - 5} 214 L${rx} 222 L${rx + 5} 214`} stroke="#fff" strokeWidth="1.8" fill="none" />
        <circle cx={land.x} cy={land.y} r="4" fill="none" stroke="#fff" strokeWidth="2" />
        <path d={`M${p1.x + 14} ${p1.y} L${rx - 3} ${p1.y}`} stroke="#fff" strokeWidth="1.5" />
        <path d={`M${p2.x} ${p2.y + 14} L${p2.x} ${ry - 4}`} stroke="#fff" strokeWidth="1.5" />
        <rect x={p1.x - 13} y={p1.y - 8} width="26" height="16" rx="3.5" fill="#fff" stroke="#1c1c1e" strokeWidth="2" />
        <rect x={p2.x - 8} y={p2.y - 13} width="16" height="26" rx="3.5" fill="#fff" stroke="#1c1c1e" strokeWidth="2" />
      </g>
      {(() => {
        const X = (x: number) => (flip ? 360 - x : x)
        return (
          <g fontWeight={600} fill="#fff">
            <Mark x={X(p1.x)} y={p1.y + 28} n={1} r={9} />
            <Mark x={X(p2.x)} y={p2.y - 24} n={2} r={9} />
            <text x={(X(p1.x) + X(rx)) / 2} y={p1.y - 6} textAnchor="middle" fontSize="11">
              13 ft
            </text>
            <text x={X(p2.x) + (flip ? -7 : 7)} y={(p2.y + ry) / 2 + 7} textAnchor={flip ? 'end' : 'start'} fontSize="11">
              5 ft
            </text>
            <text x={X(rx) + (flip ? -16 : 16)} y={ry + 4} textAnchor={flip ? 'end' : 'start'} fontSize="11">
              Rubber
            </text>
            <text x={X(rx) + (flip ? -10 : 10)} y={p1.y + 3} textAnchor={flip ? 'end' : 'start'} fontSize="11">
              3 ft
            </text>
            <text x={X(land.x) + (flip ? -10 : 10)} y={land.y + 7} textAnchor={flip ? 'end' : 'start'} fontSize="11">
              Landing
            </text>
            <text x={X(rx)} y="240" textAnchor="middle" fontSize="11">
              Home · 60 ft 6 in
            </text>
            <text x="14" y="22" fontSize="11">
              3B SIDE
            </text>
            <text x="344" y="22" textAnchor="end" fontSize="11">
              1B SIDE
            </text>
          </g>
        )
      })()}
    </svg>
  )
}

/** Phone Location #1 example: Jinki's set faded over his foot plant (faces blurred). */
export function ChestSidePhoto() {
  return (
    <div className="mx-4 rounded-[28px] bg-[#1c1c1e] p-[9px]">
      <div className="rounded-[20px] overflow-hidden">
        <svg viewBox="0 0 1440 810" className="w-full block" role="img" aria-label="Phone held sideways on the chest side. The pitcher's set and foot plant both fit inside the box, with the rubber and landing spot in view.">
          <image href="/mechanics/chest-side.jpg" width="1440" height="810" />
          <rect width="1440" height="810" fill="#000" opacity=".18" />
          <path d="M0 0 H1440 V810 H0 Z M190 25 V690 H900 V25 Z" fill="#000" fillOpacity=".38" fillRule="evenodd" />
          <rect x="190" y="25" width="710" height="665" rx="18" fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="22 14" />
          <path d="M0 360 H1440" stroke="#fff" strokeWidth="3" strokeDasharray="10 12" opacity=".9" />
          <circle cx="195" cy="612" r="18" fill="none" stroke="#fff" strokeWidth="5" />
          <circle cx="814" cy="626" r="18" fill="none" stroke="#fff" strokeWidth="5" />
          <Mark x={195} y={672} n={1} r={30} />
          <Mark x={814} y={690} n={2} r={30} />
          <Mark x={900} y={25} n={3} r={30} />
          <Mark x={1395} y={360} n={4} r={30} />
          <text x="1400" y="790" textAnchor="end" fontSize="36" fontWeight={600} fill="#fff">
            Home →
          </text>
        </svg>
      </div>
    </div>
  )
}

/** Phone Location #2 example: Jinki's leg lift from behind (face blurred). */
export function BehindPhoto() {
  return (
    <div className="w-[164px] shrink-0 rounded-[28px] bg-[#1c1c1e] p-[7px]">
      <div className="rounded-[21px] overflow-hidden">
        <svg viewBox="0 0 720 1280" className="w-full block" role="img" aria-label="Phone held upright behind the rubber. The pitcher is in side profile at leg lift, head to feet inside the box, rubber at the bottom and the landing area toward home in view.">
          <image href="/mechanics/behind.jpg" width="720" height="1280" />
          <rect width="720" height="1280" fill="#000" opacity=".12" />
          <path d="M0 0 H720 V1280 H0 Z M70 235 V1165 H530 V235 Z" fill="#000" fillOpacity=".38" fillRule="evenodd" />
          <rect x="70" y="235" width="460" height="930" rx="24" fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="28 18" />
          <circle cx="245" cy="1112" r="24" fill="none" stroke="#fff" strokeWidth="7" />
          <circle cx="470" cy="792" r="24" fill="none" stroke="#fff" strokeWidth="7" />
          <Mark x={70} y={235} n={1} r={40} />
          <Mark x={330} y={1112} n={2} r={40} />
          <Mark x={530} y={850} n={3} r={40} />
        </svg>
      </div>
    </div>
  )
}
