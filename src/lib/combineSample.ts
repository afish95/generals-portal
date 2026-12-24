/**
 * The permanent sample combine (Coach, Dec 23 2026): 60 made-up players and two finished combines, so coaches can see
 * how everything works. None of it is in the database: it can't reach the roster, leaderboards or messages.
 * Sample combines have negative ids and sample players have ids like "sample-12".
 */
import type { Raw, Score, TestKey } from './combine'

export type SamplePlayer = { id: string; full_name: string; position_group: string | null; grad_year: number | null }
export type SampleCombine = { id: number; name: string; starts_on: string; ends_on: string; shared_at: string | null; all_names: boolean }
type Lines = { velo: { label: string; pts: { day: string; v: number }[] }; weight: { day: string; v: number }[] }

export const isSample = (combineId: number) => combineId < 0
export const SAMPLE_COMBINES: SampleCombine[] = [
  { id: -1, name: 'Sample Winter Combine', starts_on: '2026-11-09', ends_on: '2026-12-18', shared_at: '2026-11-09T16:00:00Z', all_names: false },
  { id: -2, name: 'Sample Fall Combine', starts_on: '2026-09-14', ends_on: '2026-10-16', shared_at: '2026-09-14T16:00:00Z', all_names: false },
]

/** 13 seniors, 14 juniors, 14 sophomores, 19 freshmen: about the shape of our roster */
const NAMES: Record<number, string> = {
  2027: 'Marcus Delgado,Tyson Whitaker,Reid Callahan,Dominic Vance,Eli Prescott,Jordan Okafor,Hudson Pike,Mateo Salazar,Trent Hollis,Cole Bannister,Isaiah Monroe,Wyatt Lindgren,Aaron Fitch',
  2028: 'Brody Kessler,Damian Ortega,Lucas Trammell,Nolan Brandt,Xander Quill,Jamal Everett,Carson Yates,Theo Marchetti,Gavin Stroud,Oscar Villanueva,Brennan Ashby,Kofi Mensah,Dean Halvorsen,Rowan Tate',
  2029: 'Micah Sandoval,Jace Rutledge,Ezra Feldman,Preston Lowry,Andre Baptiste,Cooper Langley,Silas Greer,Diego Fuentes,Owen Radcliffe,Tucker Nash,Leo Santoro,Emmett Doyle,Hiro Tanabe,Quinn Mercer',
  2030: 'Bennett Shaw,Jonah Pruitt,Malachi Reeves,Felix Navarro,Ty Garrison,August Keller,Ian McBride,Ravi Chandra,Beckett Rowe,Julian Costa,Noah Winslow,Desmond Clay,Asher Boyd,Kellan Frost,Remy Laurent,Sawyer Dunn,Nico Bianchi,Walker Stone,Elias Haddad',
}
const LEVEL: Record<number, number> = { 2027: 0.95, 2028: 0.4, 2029: -0.2, 2030: -0.95 }
const SIZE: Record<number, [number, number]> = { 2027: [71.5, 180], 2028: [70.5, 170], 2029: [69.5, 156], 2030: [67, 134] }
const POS: Record<number, string[]> = {
  2027: ['two_way', 'pitcher', 'two_way', 'hitter', 'two_way', 'catcher'],
  2028: ['hitter', 'two_way', 'pitcher', 'hitter', 'two_way'],
  2029: ['hitter', 'two_way', 'hitter', 'pitcher', 'two_way'],
  2030: ['two_way', 'hitter', 'two_way', 'two_way', 'hitter'],
}

export const SAMPLE_PLAYERS: SamplePlayer[] = Object.entries(NAMES)
  .flatMap(([y, names]) => names.split(',').map((full_name, i) => ({ full_name, grad_year: Number(y), position_group: POS[Number(y)][i % POS[Number(y)].length] })))
  .map((p, i) => ({ id: `sample-${i + 1}`, ...p }))
  .sort((a, b) => a.full_name.localeCompare(b.full_name))

/** Same numbers every time: a fixed random sequence per player */
const rng = (seed: number) => {
  let a = seed * 7919 + 17
  const u = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = 0; i < 5; i++) u()
  return { u, n: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()) }
}
const num = (id: string) => Number(id.slice(7))
const to = (x: number, step: number) => +(Math.round(x / step) * step).toFixed(2)

function make(): { rows: Raw[]; lines: Map<string, Lines> } {
  const rows: Raw[] = []
  const lines = new Map<string, Lines>()
  for (const p of SAMPLE_PLAYERS) {
    const k = num(p.id)
    const { u, n } = rng(k)
    const y = p.grad_year as number
    const lift = LEVEL[y] * 0.75 + n() * 0.6
    const jump = LEVEL[y] * 0.55 + lift * 0.35 + n() * 0.75
    const run = LEVEL[y] * 0.5 + jump * 0.4 + n() * 0.6
    const tall = SIZE[y][0] + n() * 2.2
    const lb = SIZE[y][1] + (tall - SIZE[y][0]) * 4 + n() * 12
    // younger players gain faster
    const grow = 0.02 + (2030 - y === 0 ? 0.03 : 0.012) + u() * 0.02
    const late = k % 17 === 5 // joined after the fall combine
    const noSpeed = k % 15 === 7 // sore hamstring: skipped running
    const partial = k % 29 === 11 // only got through size and power
    const learning = y === 2030 && k % 4 === 0 // new lifter: hasn't tested the big lifts yet
    const self = k % 4 === 1 // logs his own on his phone
    const at = (scale: number, w: number): Partial<Record<TestKey, number>> => ({
      vertical: to((24 + jump * 3.1) * scale, 0.5),
      broad: to((87 + jump * 7.5) * scale, 1),
      lateral: to((66 + jump * 5.5 + n() * 1.5) * scale, 1),
      shotput: to((35 + lift * 4 + (w - 160) * 0.06 + n()) * scale, 0.5),
      trapbar: to((1.62 + lift * 0.27) * w * scale, 5),
      lunge: to((0.82 + lift * 0.16) * w * scale, 5),
      dbbench: to((0.33 + lift * 0.055) * w * scale, 5),
      dbrow: to((0.41 + lift * 0.06) * w * scale, 5),
      chinups: Math.max(0, to((12 + lift * 16) * scale, 5)),
      run30: to((4.18 - run * 0.15) / (1 + (scale - 1) * 0.4), 0.01),
      run60: to((7.38 - run * 0.27) / (1 + (scale - 1) * 0.4), 0.01),
      steal: to((3.68 - run * 0.13 + n() * 0.04) / (1 + (scale - 1) * 0.4), 0.01),
    })
    const add = (combine_id: number, test: TestKey, value: number | null, tested_on: string) => rows.push({ combine_id, athlete_id: p.id, test, value, form_only: false, tested_on, entered_by: self ? p.id : 'coach' })
    const log = (id: number, v: Partial<Record<TestKey, number>>, days: { power: string; lifts: [string, string]; speed: string }, only?: (t: TestKey) => boolean) => {
      for (const [t, value] of Object.entries(v) as [TestKey, number][]) {
        if (only && !only(t)) continue
        const power = ['vertical', 'broad', 'lateral', 'shotput'].includes(t)
        const speed = ['run30', 'run60', 'steal'].includes(t)
        if ((speed && noSpeed) || (partial && !power)) continue
        if (learning && (t === 'trapbar' || t === 'lunge')) continue
        add(id, t, value, power ? days.power : speed ? days.speed : days.lifts[t === 'trapbar' || t === 'dbbench' ? 0 : 1])
      }
    }
    const w0 = Math.round(lb - lb * grow * 0.9)
    if (!late) {
      add(-2, 'height', to(tall - (y >= 2029 ? 0.5 : 0), 0.5), '2026-09-15')
      add(-2, 'weight', w0, '2026-09-15')
      log(-2, at(1 - grow, w0), { power: '2026-09-17', lifts: ['2026-09-22', '2026-09-24'], speed: '2026-10-01' })
    }
    const w1 = Math.round(lb)
    const w2 = Math.round(lb + 1 + u() * 3)
    add(-1, 'height', to(tall, 0.5), '2026-11-10')
    add(-1, 'weight', w1, '2026-11-10')
    log(-1, at(1, w1), { power: '2026-11-12', lifts: ['2026-11-17', '2026-11-19'], speed: '2026-12-01' })
    // most players take a second crack at a few tests; a few go backwards
    if (k % 5 !== 0) {
      add(-1, 'weight', w2, '2026-12-08')
      const again = u()
      log(-1, at(1 + (k % 11 === 3 ? -0.015 : 0.012 + u() * 0.025), w2), { power: '2026-12-10', lifts: ['2026-12-15', '2026-12-17'], speed: '2026-12-16' }, (t) => (num(p.id) * 31 + t.length * 17 + t.charCodeAt(0)) % 10 < 3 + again * 4)
    }
    const pitcher = p.position_group === 'pitcher' || p.position_group === 'two_way'
    const base = pitcher ? 73 + LEVEL[y] * 5 + lift * 2.2 : 80 + LEVEL[y] * 6 + lift * 3
    lines.set(p.id, {
      velo: { label: pitcher ? 'Mound Velo' : 'Exit Velo', pts: ['2026-09-19', '2026-10-10', '2026-11-07', '2026-11-28', '2026-12-16'].map((day, i) => ({ day, v: to(base + i * 0.55 + n() * 0.7, 0.1) })) },
      weight: ['2026-09-15', '2026-10-13', '2026-11-10', '2026-12-08'].map((day, i) => ({ day, v: Math.round(w0 + ((w2 - w0) * i) / 3) })),
    })
  }
  // one number a player typed that's hard to believe, so the Double-check note shows up
  const odd = rows.find((r) => r.combine_id === -1 && r.test === 'dbrow' && r.entered_by === r.athlete_id && r.value != null && r.value < 80)
  if (odd) odd.value = 150
  return { rows, lines }
}
let made: ReturnType<typeof make> | null = null
export const sampleRows = () => (made ??= make()).rows
export const sampleLines = (athlete: string) => (made ??= make()).lines.get(athlete)

/** Abramowitz & Stegun 7.1.26, good to 7 decimals */
const erf = (x: number) => {
  const t = 1 / (1 + 0.3275911 * Math.abs(x))
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return x < 0 ? -y : y
}
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
const six = (x: number) => Math.round(x * 1e6) / 1e6
const POWER = ['shotput', 'vertical', 'broad', 'lateral']
const SPEED = ['run30', 'run60', 'steal']

/** The same math as combine_calc in the database, for the sample and for guests (never saved). If that function changes, change this too. */
export function sampleScores(all: Raw[], combineId: number, roster: { id: string; grad_year: number | null }[] = SAMPLE_PLAYERS): Score[] {
  const rows = all.filter((r) => r.combine_id === combineId && !r.form_only && r.value != null) as (Raw & { value: number })[]
  const sizeAt = (r: Raw, test: string) => {
    const s = rows.filter((x) => x.athlete_id === r.athlete_id && x.test === test).sort((a, b) => a.tested_on.localeCompare(b.tested_on))
    return (s.filter((x) => x.tested_on <= r.tested_on).pop() ?? s[0])?.value ?? null
  }
  // key -> player -> best raw number
  const best = new Map<string, Map<string, number>>()
  const put = (key: string, id: string, v: number | null) => {
    if (v == null) return
    const m = best.get(key) ?? new Map<string, number>()
    best.set(key, m.set(id, Math.max(m.get(id) ?? -Infinity, v)))
  }
  for (const r of rows) {
    if (r.test === 'height' || r.test === 'weight') continue
    const size = sizeAt(r, r.test === 'broad' ? 'height' : 'weight')
    if (['trapbar', 'lunge', 'dbbench', 'dbrow', 'broad'].includes(r.test)) put(r.test, r.athlete_id, size ? r.value / size : null)
    else if (r.test === 'chinups') put(r.test, r.athlete_id, size ? (r.value + size) / size : null)
    else put(r.test, r.athlete_id, SPEED.includes(r.test) ? -r.value : r.value)
    if (r.test === 'vertical' && size) put('watts', r.athlete_id, 60.7 * r.value * 2.54 + (45.3 * size) / 2.20462 - 2055)
  }
  const zs = (m: Map<string, number>, cap = true) => {
    const v = [...m.values()]
    const mean = avg(v)
    const sd = Math.sqrt(avg(v.map((x) => (x - mean) ** 2)))
    return new Map([...m].map(([id, x]) => [id, v.length < 5 ? null : sd === 0 ? 0 : cap ? Math.max(-3, Math.min(3, (x - mean) / sd)) : (x - mean) / sd]))
  }
  const out: { key: string; raw: Map<string, number>; z: Map<string, number | null> }[] = [...best].map(([key, raw]) => ({ key, raw, z: zs(raw) }))
  const cat = (tests: (k: string) => boolean) => {
    const m = new Map<string, number[]>()
    out.filter((o) => tests(o.key)).forEach((o) => o.z.forEach((z, id) => z != null && m.set(id, [...(m.get(id) ?? []), z])))
    return new Map([...m].map(([id, v]) => [id, six(avg(v))]))
  }
  const cats = [
    { key: 'power', w: 0.4, raw: cat((k) => POWER.includes(k)) },
    { key: 'lifts', w: 0.4, raw: cat((k) => k !== 'watts' && !POWER.includes(k) && !SPEED.includes(k)) },
    { key: 'speed', w: 0.2, raw: cat((k) => SPEED.includes(k)) },
  ].map((c) => ({ ...c, z: zs(c.raw) }))
  const total = new Map<string, number>()
  roster.forEach((p) => {
    const z = cats.map((c) => c.z.get(p.id))
    if (z.every((x) => x != null)) total.set(p.id, six(cats.reduce((a, c, i) => a + c.w * (z[i] as number), 0)))
  })
  const grad = new Map(roster.map((p) => [p.id, p.grad_year]))
  return [...out, ...cats, { key: 'total', raw: total, z: zs(total, false) }].flatMap(({ key, raw, z }) =>
    [...raw].map(([id, x]) => {
      const mates = [...raw].filter(([o]) => grad.get(o) === grad.get(id))
      const s = z.get(id)
      return {
        athlete_id: id,
        key,
        score: s == null ? null : Math.max(1, Math.min(99, Math.round(50 * (1 + erf(s / Math.SQRT2))))),
        team_rank: 1 + [...raw].filter(([, v]) => v > x).length,
        team_n: raw.size,
        class_rank: 1 + mates.filter(([, v]) => v > x).length,
        class_n: mates.length,
      }
    }),
  )
}
