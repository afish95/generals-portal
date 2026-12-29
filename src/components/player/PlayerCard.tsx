'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { RefreshCw } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { usePlayerPhoto } from '@/components/PlayerPhoto'
import { POSITION_LABEL } from '@/components/office/roster/shared'
import { STAT_EXERCISES, sidesFor } from '@/lib/trainingMetrics'
import { PITCH_COLS, arsenalStuff, pitchInfo, stuffColor, summarize, type RPitch } from '@/lib/rapsodo'
import { computeStreak, isPerfect, streakAddDays, type DayScore } from '@/lib/streak'
import { addDays, localDate, PROFILE_FIELDS, type Profile } from '@/lib/training'
import { readinessMeta } from '@/lib/wellness'

// Brand: Varsity Blue #1558A2, Grey #A6A8AB, white, black (2020 GHS Brand Identity); navy = darker Varsity Blue
const BLUE = '#1558A2'
const NAVY = '#0E3D72'
const GREY = '#A6A8AB'
const HEAD = 'pc-head' // globals.css: Avenir Next Condensed (brand), Oswald fallback, bold caps
const TYPE = 'pc-type' // globals.css: typewriter face for the card back

type GcLine = { season_year: number; season_type: string; stat_type: string; stats: Record<string, string | number | null> }
type Log = { exercise_id: number; value: number | null; logged_at: string }
type Focus = { id: number; title: string; metric_label: string | null; baseline: number | null; goal: number | null; status: string; lower_is_better: boolean | null }
type Check = { check_date: string; readiness: number | null; sleep_hours: number | null; soreness: number | null; arm_soreness: number | null; created_at: string; sleep_quality: number | null }
type Data = {
  profile: Profile
  groups: string[]
  checks: Check[]
  days: DayScore[]
  gc: GcLine[]
  logs: Log[]
  pitches: RPitch[]
  focus: Focus[]
}

const ORDER: Record<string, number> = { Spring: 0, JV: 1, JV2: 2, Summer: 3 }
const TEAM: Record<string, string> = { Spring: 'VAR', JV: 'JV', JV2: 'JV2', Summer: 'SUM' }
const LOWER = new Set(['time_to_first', 'pop_time'])
const SHORT: Record<string, string> = { mound_velo: 'Mound Velo', pulldown_velo: 'Pulldown', plyo_velo: 'Plyo Velo', long_toss: 'Long Toss', bat_speed: 'Bat Speed', exit_velo: 'Exit Velo', time_to_first: 'Home to 1st', pos_velo: 'Pos. Velo', pop_time: 'Pop Time' }
const num = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const f3 = (v: unknown) => (num(v) == null ? '–' : (num(v) as number).toFixed(3).replace(/^0/, ''))
const f2 = (v: unknown) => (num(v) == null ? '–' : (num(v) as number).toFixed(2))
const pct = (a: unknown, b: unknown) => (num(a) != null && num(b) ? `${Math.round((100 * (num(a) as number)) / (num(b) as number))}` : '–')
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const short = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** Load everything the card shows for one player (each query is allowed for coaches, and for the player on their own card). */
export function usePlayerCard(id: string | null) {
  const [data, setData] = useState<Data | null>(null)
  useEffect(() => {
    if (!id) return setData(null)
    let cancelled = false
    const sb = createClient()
    const today = localDate()
    ;(async () => {
      const [p, gm, ch, pts, gc, logs, rp, fo] = await Promise.all([
        sb.from('profiles').select(PROFILE_FIELDS).eq('id', id).maybeSingle(),
        sb.from('group_members').select('group_id, team_groups(name, category)').eq('athlete_id', id),
        sb.from('daily_checkins').select('check_date, readiness, sleep_hours, soreness, arm_soreness, created_at, sleep_quality').eq('athlete_id', id).gte('check_date', addDays(today, -13)).order('check_date'),
        sb.rpc('athlete_days', { p_athlete: id, p_from: streakAddDays(today, -119), p_to: today }),
        sb.from('gc_season_stats').select('season_year, season_type, stat_type, stats').eq('player_id', id),
        sb.from('set_logs').select('exercise_id, value, logged_at').eq('athlete_id', id).in('exercise_id', STAT_EXERCISES.map((x) => x.exerciseId)).not('value', 'is', null).limit(3000),
        sb.from('rapsodo_pitches').select(PITCH_COLS).eq('athlete_id', id).order('pitched_at', { ascending: false }).limit(3000),
        sb.from('player_focus').select('id, title, metric_label, baseline, goal, status, lower_is_better').eq('athlete_id', id).in('status', ['published', 'done']).order('sort_order'),
      ])
      if (cancelled || !p.data) return
      type GM = { team_groups: { name: string; category: string } | { name: string; category: string }[] | null }
      const groups = ((gm.data as GM[]) || [])
        .map((g) => (Array.isArray(g.team_groups) ? g.team_groups[0] : g.team_groups))
        .filter((g): g is { name: string; category: string } => !!g && ['Team', 'Position', 'Trip', 'Status', 'Focus'].includes(g.category))
        .sort((a, b) => ['Team', 'Position', 'Trip', 'Status', 'Focus'].indexOf(a.category) - ['Team', 'Position', 'Trip', 'Status', 'Focus'].indexOf(b.category))
        .map((g) => g.name)
      setData({
        profile: p.data as Profile,
        groups,
        checks: (ch.data as Check[]) || [],
        days: ((pts.data as { athlete_id: string; d: string; earned: number; available: number; streak_ok: boolean; rest_day: boolean }[]) || []).filter((r) => r.athlete_id === id).map((r) => ({ d: String(r.d), earned: Number(r.earned), available: Number(r.available), ok: !!r.streak_ok, rest: !!r.rest_day })),
        gc: (gc.data as GcLine[]) || [],
        logs: (logs.data as Log[]) || [],
        pitches: (rp.data as unknown as RPitch[]) || [],
        focus: (fo.data as Focus[]) || [],
      })
    })()
    return () => {
      cancelled = true
    }
  }, [id])
  return data
}

/**
 * The Player Card: a vintage baseball card in Generals blue and grey. Front = photo, name, position, class, number and
 * today's status; back = year-by-year game stats, training bests, arsenal, plan, last 14 days and (coaches) the roster note.
 * Every section links to the part of the app that covers it. On phones the card flips; on wide screens both sides show.
 */
export default function PlayerCard({ id, coach }: { id: string; coach: boolean }) {
  const d = usePlayerCard(id)
  const [side, setSide] = useState<'front' | 'back'>('front')
  const photo = usePlayerPhoto(id)
  const today = localDate()

  const view = useMemo(() => {
    if (!d) return null
    const prof = d.profile
    const sides = sidesFor(prof.position_group)
    // Game stats by season, newest first (spring teams before summer within a year)
    const seasons = new Map<string, { year: number; type: string; bat?: GcLine['stats']; pit?: GcLine['stats'] }>()
    for (const l of d.gc) {
      const k = `${l.season_year}:${l.season_type}`
      const s = seasons.get(k) || { year: l.season_year, type: l.season_type }
      if (l.stat_type === 'batting') s.bat = l.stats
      if (l.stat_type === 'pitching') s.pit = l.stats
      seasons.set(k, s)
    }
    const years = [...seasons.values()].sort((a, b) => b.year - a.year || ORDER[a.type] - ORDER[b.type])
    const hasBat = years.some((y) => num(y.bat?.PA))
    const hasPit = years.some((y) => num(y.pit?.IP) || num(y.pit?.BF))
    const pitching = sides.includes('pitching') || hasPit || d.pitches.length > 0
    const hitting = sides.includes('hitting') || hasBat
    // All-time best per training stat (fastest for times); PR tag when the best came in the last 30 days
    const bests = STAT_EXERCISES.map((x) => {
      const mine = d.logs.filter((l) => l.exercise_id === x.exerciseId && num(l.value) != null && (num(l.value) as number) > 0)
      if (!mine.length) return null
      const low = LOWER.has(x.metric)
      const b = mine.reduce((a, c) => ((low ? Number(c.value) < Number(a.value) : Number(c.value) > Number(a.value)) ? c : a))
      return { metric: x.metric, side: x.side, label: SHORT[x.metric] ?? x.label, unit: x.unit, value: Number(b.value), recent: b.logged_at.slice(0, 10) >= addDays(today, -30) }
    })
      .filter((x): x is NonNullable<typeof x> => !!x)
      // one tile per stat (exit velo tee or machine, whichever is better)
      .filter((x, _i, a) => !a.some((y) => y !== x && y.metric === x.metric && (LOWER.has(x.metric) ? y.value < x.value : y.value > x.value) ) && a.findIndex((y) => y.metric === x.metric && y.value === x.value) === a.indexOf(x))
    // Arsenal: every Rapsodo pitch; latest pen date and count
    const latestPen = d.pitches[0]?.session_date ?? null
    const summary = d.pitches.length >= 3 ? summarize(d.pitches) : []
    const stuff = summary.length ? arsenalStuff(summary) : null
    // Check-ins and points
    const lastCheck = [...d.checks].reverse().find((c) => c.sleep_quality != null || c.readiness != null) ?? null
    const st = computeStreak(d.days, today)
    const last14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map((day) => {
      const s = d.days.find((x) => x.d === day)
      return { day, s, perfect: isPerfect(s) }
    })
    const week = last14.slice(7)
    const weekChecks = d.checks.filter((c) => c.check_date >= addDays(today, -6) && c.readiness != null).length
    return { prof, years, pitching, hitting, bests, latestPen, summary, stuff, lastCheck, st, last14, week, weekChecks }
  }, [d, today])

  if (!d || !view) return <div className="h-[520px] rounded-3xl bg-white/60 animate-pulse" />
  const { prof, years, pitching, hitting, bests, latestPen, summary, stuff, lastCheck, st, last14, weekChecks } = view
  const pos = POSITION_LABEL[prof.position_group ?? ''] ?? prof.position_group ?? 'Player'
  const cls = prof.grad_year ? `Class of '${String(prof.grad_year).slice(2)}` : ''
  const checkedToday = lastCheck?.check_date === today
  const meta = readinessMeta(checkedToday ? lastCheck?.readiness : null)
  const enc = encodeURIComponent(id)
  // Where each part links (coaches go to Coach Office / Stats views; players to their own tabs)
  const L = coach
    ? {
        readiness: `/office?tab=data&player=${enc}&sub=readiness`,
        daily: `/office?tab=data&player=${enc}&sub=daily`,
        game: `/stats?mode=game`,
        training: `/stats?mode=training&tile=pct&player=${enc}`,
        tools: `/stats?mode=training&tile=tools&player=${enc}`,
        arsenal: `/arsenal?player=${enc}`,
        plan: `/office?tab=plans&player=${enc}`,
        logs: `/office?tab=data&player=${enc}&sub=logs`,
        note: `/office?tab=roster&player=${enc}`,
      }
    : { readiness: '/', daily: '/', game: '/stats', training: '/training', tools: '/training', arsenal: '/arsenal', plan: '/training', logs: '/training', note: '/' }

  const Section = ({ title, href, link, meta: m, children }: { title: string; href: string; link: string; meta?: string; children: React.ReactNode }) => (
    <section className="min-w-0">
      <div className="flex items-baseline gap-2 border-b-2 pb-0.5 mb-1.5" style={{ borderColor: NAVY }}>
        <Link href={href} className={`${HEAD} text-[15px] flex-1 truncate`} style={{ color: NAVY }}>
          {title}
        </Link>
        {m && <span className="text-[10px] font-bold tracking-wider text-[#55585C] uppercase">{m}</span>}
        <Link href={href} className="text-[10px] font-extrabold tracking-wider uppercase whitespace-nowrap" style={{ color: BLUE }}>
          {link} ›
        </Link>
      </div>
      {children}
    </section>
  )

  const front = (
    <div className="w-full max-w-[380px] mx-auto lg:mx-0 shrink-0 space-y-3">
      <div className="aspect-[5/7] rounded-xl p-2.5 bg-[#F7F7F5] border" style={{ borderColor: GREY }}>
        <div className="relative w-full h-full rounded-md overflow-hidden" style={{ background: BLUE }}>
          <div className="absolute inset-x-0 top-1.5 h-[11%] flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/generals-arc-gw.png" alt="Generals" className="h-[78%] w-auto" />
          </div>
          <div className="absolute left-3 right-3 top-[13%] bottom-[19%] border-4 border-[#F7F7F5] bg-[#C9D7E8] overflow-hidden flex items-center justify-center">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt={prof.full_name} className="w-full h-full object-cover object-top" />
            ) : (
              <span className={`${HEAD} text-6xl`} style={{ color: NAVY, opacity: 0.35 }}>
                {prof.full_name.split(' ').map((s) => s[0]).join('').slice(0, 2)}
              </span>
            )}
          </div>
          <div className={`${HEAD} absolute left-0 top-[16%] text-base pl-2.5 pr-4 py-1`} style={{ background: GREY, color: NAVY, clipPath: 'polygon(0 0,100% 0,88% 50%,100% 100%,0 100%)' }}>
            {pos}
          </div>
          {checkedToday && lastCheck && (
            <div className="absolute right-4 bottom-[21%] text-[10px] font-extrabold tracking-wider px-2 py-0.5 rounded-full bg-white" style={{ color: NAVY }}>
              ● CHECKED IN {clock(lastCheck.created_at)}
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-[18%] flex flex-col justify-center px-4 gap-0.5" style={{ background: NAVY }}>
            <div className={`${HEAD} text-white text-[26px] leading-none truncate`}>{prof.full_name}</div>
            <div className="text-[11px] font-bold tracking-[0.18em] uppercase truncate" style={{ color: GREY }}>
              {[pos, cls].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {coach && (
          <Link href={L.readiness} className="rounded-xl bg-white border-2 px-3 py-2" style={{ borderColor: NAVY }}>
            <div className="text-[10px] font-bold tracking-wider text-[#55585C]">READINESS</div>
            <div className={`${TYPE} text-2xl font-bold`} style={{ color: checkedToday ? meta.ring : NAVY }}>
              {checkedToday && lastCheck?.readiness != null ? lastCheck.readiness : '–'}
            </div>
            <div className="text-[10px] font-semibold text-[#55585C] truncate">
              {lastCheck ? `${checkedToday ? 'Today' : short(lastCheck.check_date)} ${clock(lastCheck.created_at)}${lastCheck.arm_soreness != null ? ` · Arm ${lastCheck.arm_soreness}` : ''}` : 'No check-ins yet'}
            </div>
          </Link>
        )}
        {!prof.is_alumni && <Link href={L.daily} className="rounded-xl bg-white border-2 px-3 py-2" style={{ borderColor: NAVY }}>
          <div className="text-[10px] font-bold tracking-wider text-[#55585C]">TODAY · STREAK</div>
          <div className={`${TYPE} text-2xl font-bold`} style={{ color: NAVY }}>
            {st.todayEarned}/{st.todayAvailable || '–'} · {st.streak}d
          </div>
          <div className="text-[10px] font-semibold text-[#55585C] truncate">{weekChecks} of 7 check-ins this week</div>
        </Link>}
        {!coach && (
          <Link href={L.arsenal} className="rounded-xl bg-white border-2 px-3 py-2" style={{ borderColor: NAVY }}>
            <div className="text-[10px] font-bold tracking-wider text-[#55585C]">STUFF+</div>
            <div className={`${TYPE} text-2xl font-bold`} style={{ color: NAVY }}>
              {stuff != null ? Math.round(stuff) : '–'}
            </div>
            <div className="text-[10px] font-semibold text-[#55585C] truncate">{latestPen ? `Latest pen ${short(latestPen)}` : 'No Rapsodo pens'}</div>
          </Link>
        )}
      </div>
      {d.groups.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {d.groups.map((g) => (
            <span key={g} className="text-[11px] font-bold px-2.5 py-1 rounded-full text-white" style={{ background: g.startsWith('Focus') ? '#6d3fb5' : NAVY }}>
              {g}
            </span>
          ))}
        </div>
      )}
      <button type="button" onClick={() => setSide('back')} className={`${HEAD} lg:hidden w-full h-12 rounded-xl text-white flex items-center justify-center gap-2 cursor-pointer`} style={{ background: BLUE }}>
        <RefreshCw className="w-4 h-4" /> Flip for Stats
      </button>
    </div>
  )

  const back = (
    <div className="flex-1 min-w-0 rounded-xl border overflow-hidden bg-[#F7F7F5]" style={{ borderColor: GREY }}>
      <div className="flex items-center gap-3 px-4 py-2" style={{ background: GREY, color: NAVY }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/g-bw.png" alt="Grant G" className="h-8 w-auto" />
        <div className={`${HEAD} text-lg truncate`}>{prof.full_name}</div>
        <div className="flex-1 text-[11px] font-bold tracking-wider uppercase truncate">{[pos, cls].filter(Boolean).join(' · ')}</div>
        <button type="button" onClick={() => setSide('front')} className="lg:hidden text-[11px] font-extrabold tracking-wider cursor-pointer" style={{ color: NAVY }}>
          ‹ FRONT
        </button>
      </div>
      <div className="p-4 grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="space-y-4 min-w-0">
          <Section title="Game Stats" href={L.game} link="Game Stats" meta="Year by Year">
            {years.length === 0 ? (
              <p className="text-xs text-[#55585C]">No game stats yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className={`w-full ${TYPE} text-[12px] tabular-nums`}>
                  <thead>
                    <tr className="text-[9px] font-sans font-bold tracking-wider text-[#55585C] text-left">
                      <th className="font-bold pr-2">YR</th>
                      <th className="font-bold pr-2">TM</th>
                      {hitting && (
                        <>
                          <th className="font-bold pr-2">PA</th>
                          <th className="font-bold pr-2">AVG</th>
                          <th className="font-bold pr-2">OBP</th>
                          <th className="font-bold pr-2">SLG</th>
                        </>
                      )}
                      {pitching && (
                        <>
                          <th className="font-bold pr-2">IP</th>
                          <th className="font-bold pr-2">ERA</th>
                          <th className="font-bold pr-2">WHIP</th>
                          <th className="font-bold">K%</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {years.slice(0, 6).map((y, i) => (
                      <tr key={`${y.year}${y.type}`} className={i === 0 ? 'font-bold bg-[#E3ECF6]' : ''}>
                        <td className="pr-2">’{String(y.year).slice(2)}</td>
                        <td className="pr-2">{TEAM[y.type] ?? y.type}</td>
                        {hitting && (
                          <>
                            <td className="pr-2">{num(y.bat?.PA) ?? '–'}</td>
                            <td className="pr-2">{f3(y.bat?.AVG)}</td>
                            <td className="pr-2">{f3(y.bat?.OBP)}</td>
                            <td className="pr-2">{f3(y.bat?.SLG)}</td>
                          </>
                        )}
                        {pitching && (
                          <>
                            <td className="pr-2">{y.pit?.IP ?? '–'}</td>
                            <td className="pr-2">{f2(y.pit?.ERA)}</td>
                            <td className="pr-2">{f2(y.pit?.WHIP)}</td>
                            <td>{pct(y.pit?.SO, y.pit?.BF)}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title="Training Bests" href={L.training} link={coach ? 'Percentiles' : 'Training'} meta="All-Time">
            {bests.length === 0 ? (
              <p className="text-xs text-[#55585C]">No training numbers logged yet.</p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {bests.map((b) => (
                  <Link key={b.metric} href={L.training} className="rounded-md bg-white px-2 py-1">
                    <div className="text-[9px] font-bold tracking-wider text-[#55585C] uppercase truncate">{b.label}</div>
                    <div className={`${TYPE} text-[17px] font-bold text-[#1d1a16]`}>
                      {b.unit === 'sec' ? b.value.toFixed(2) : Math.round(b.value * 10) / 10}
                      {b.recent && <span className="ml-1 align-middle font-sans text-[9px] font-extrabold px-1 rounded bg-amber-400 text-[#0E3D72]">PR</span>}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Section>

          {d.focus.length > 0 && (
            <Section title="Working On" href={L.plan} link="Player Plan">
              <div className="space-y-1">
                {d.focus.slice(0, 3).map((f) => (
                  <div key={f.id} className="text-[13px] font-semibold text-[#1d1a16] truncate">
                    {f.title}
                    {f.metric_label && (
                      <span className="font-normal text-[#55585C]">
                        {' '}
                        · {f.metric_label}
                        {f.baseline != null && f.goal != null ? ` ${f.baseline} → ${f.goal}` : ''}
                      </span>
                    )}
                    {f.status === 'done' && <span className="ml-1 text-[10px] font-extrabold text-emerald-700">DONE</span>}
                  </div>
                ))}
              </div>
            </Section>
          )}
        </div>

        <div className="space-y-4 min-w-0">
          {pitching && (
            <Section title="Arsenal" href={L.arsenal} link="Arsenal Report" meta={latestPen ? `Latest Pen ${short(latestPen)}` : undefined}>
              {summary.length === 0 ? (
                <p className="text-xs text-[#55585C]">No Rapsodo pens yet.</p>
              ) : (
                <Link href={L.arsenal} className="flex items-center gap-3">
                  <div className="w-16 h-16 shrink-0 rounded-full border-[6px] flex flex-col items-center justify-center" style={{ borderColor: stuffColor(stuff) }}>
                    <div className={`${TYPE} text-lg font-bold leading-none`}>{stuff != null ? Math.round(stuff) : '–'}</div>
                    <div className="text-[8px] font-bold text-[#55585C]">STUFF+</div>
                  </div>
                  <table className={`flex-1 ${TYPE} text-[12px] tabular-nums`}>
                    <thead>
                      <tr className="text-[9px] font-sans font-bold tracking-wider text-[#55585C] text-left">
                        <th className="font-bold">PITCH</th>
                        <th className="font-bold">USE</th>
                        <th className="font-bold">VELO</th>
                        <th className="font-bold">IVB</th>
                        <th className="font-bold">HB</th>
                        <th className="font-bold">STF+</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.slice(0, 5).map((s) => (
                        <tr key={s.type}>
                          <td className="font-sans font-semibold whitespace-nowrap">
                            <span style={{ color: pitchInfo(s.type).color }}>●</span> {pitchInfo(s.type).label}
                          </td>
                          <td>{Math.round(s.usage * 100)}%</td>
                          <td>{s.velo != null ? s.velo.toFixed(1) : '–'}</td>
                          <td>{s.ivb != null ? Math.round(s.ivb) : '–'}</td>
                          <td>{s.hb != null ? Math.round(s.hb) : '–'}</td>
                          <td>{s.stuff != null ? Math.round(s.stuff) : '–'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Link>
              )}
            </Section>
          )}

          {!prof.is_alumni && <Section title="Last 14 Days" href={L.daily} link={coach ? 'Daily Checklist' : 'Home'} meta="Perfect Days">
            <div className="flex justify-between gap-1">
              {last14.map(({ day, s, perfect }) => (
                <div
                  key={day}
                  title={`${short(day)}: ${s ? `${s.earned}/${s.available}` : 'no points'}`}
                  className="flex-1 aspect-square max-w-[26px] rounded-full flex items-center justify-center text-[9px] font-bold"
                  style={day === today && !perfect ? { border: `2px dashed ${BLUE}`, color: BLUE } : perfect ? { background: BLUE, color: '#fff' } : { background: '#DCDDDE', color: '#55585C' }}
                >
                  {'SMTWTFS'[new Date(day + 'T12:00:00').getDay()]}
                </div>
              ))}
            </div>
            <div className="text-[11px] font-semibold text-[#55585C] mt-1.5">
              {st.streak}-day streak{st.reached ? ` · ${st.reached}-day goal reached` : ''} · {last14.filter((x) => x.perfect).length} of 14 counted
              {(() => {
                const r7 = last14.slice(7).filter((x) => x.s?.rest).length
                return r7 ? ` · 🌙 ${r7} rest day${r7 === 1 ? '' : 's'} this week` : ''
              })()}
            </div>
          </Section>}

          {coach && (
            <Link href={L.note} className="block rounded-lg px-3.5 py-2.5 text-white" style={{ background: NAVY }}>
              <div className={`${HEAD} text-[11px]`} style={{ color: GREY }}>
                Coach&apos;s Note
              </div>
              <div className="text-[12px] leading-snug whitespace-pre-line">{prof.roster_note?.trim() || 'No note yet. Tap to add one on the roster card.'}</div>
            </Link>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <div className="lg:flex lg:gap-5 lg:items-start">
      <div className={side === 'front' ? 'block' : 'hidden lg:block'}>{front}</div>
      <div className={`${side === 'back' ? 'block' : 'hidden lg:block'} flex-1 min-w-0`}>{back}</div>
    </div>
  )
}
