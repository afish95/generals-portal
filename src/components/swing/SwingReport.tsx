'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, ChevronDown, ChevronRight, Dumbbell, Eye, Play } from 'lucide-react'
import VideoEmbed, { VideoThumb } from '@/components/library/VideoEmbed'
import { CloseX } from '@/components/ui'
import { useBackClose } from '@/lib/backNav'
import type { Clip } from '@/lib/mechanics'
import { createClient } from '@/lib/supabase'
import { ATTACK_ZONE, BODY, DRILLS, LEVELS, TURN_GOAL, countOf, deg, flawsOf, kneeText, peakBat, peakEv, scoresOf, turnOf, type BodyKey, type Drill, type DrillId, type Flaw, type Level, type SwingEv, type SwingRead, type Who } from '@/lib/swing'
import { usePageLock } from '@/lib/usePageLock'
import SwingShadow, { PathPicture, shadowText, type ShadowKey } from './SwingShadow'

/** The first swing's skeletons, for the pictures */
export type Figures = { clip: Clip; ev: SwingEv; behind?: { clip: Clip; ct: number } }
const INK = { r: '#b91c1c', y: '#92600a', g: '#047857', n: '#0f172a' }
const FILL = { r: '#ef6a6a', y: '#f5c842', g: '#3ccb6c' }
const band = (v: number) => (v >= 100 ? 'g' : v >= 90 ? 'y' : 'r')

export default function SwingReport({ name, date, bats, level, onLevel, who, avg, reads, figures, onReplay, onAnother }: { name: string; date: string; bats: 'R' | 'L'; level: Level; onLevel: (l: Level) => void; who: Who; avg: SwingRead; /** one per swing; the pictures show the first */ reads: SwingRead[]; figures: Figures; onReplay: () => void; onAnother?: () => void }) {
  const lib = useDrillVideos()
  const [plan, setPlan] = useState<number | null>(null)
  const swings = reads.length
  const own = reads[0]
  const sure = swings >= 3
  const flaws = flawsOf(avg, who, level, reads)
  const sc = scoresOf(avg, level)
  const turn = turnOf(avg)
  const top = peakBat(who)
  const L = LEVELS[level]
  const lv = L.short
  const potential = avg.bat == null || top == null ? undefined : avg.bat < top - 1 ? `~${Math.round(top)}` : 'At or above'

  const tone = (_: BodyKey, green: number, yellow: number) => (v: number) => (v >= green ? 'g' : v >= yellow ? 'y' : 'r') as 'g' | 'y' | 'r'
  /** a number with his figure and the average's shadow behind See It */
  const shadow = (k: ShadowKey, name: string, sub: string, at: number, color?: (v: number) => 'r' | 'y' | 'g') => {
    const fig = k === 'bend' ? figures.behind && { clip: figures.behind.clip, ev: { load: 0, knee: 0, fp: 0, ct: figures.behind.ct } } : figures
    return <Num name={name} sub={sub} v={avg[k]} show={(v) => shadowText(k, v)} goal={`Average ${shadowText(k, Math.round(BODY[k].avg))}`} tone={color} picture={own[k] != null && fig && <SwingShadow k={k} value={own[k]!} clip={fig.clip} ev={fig.ev} at={at} bats={bats} heightIn={who.heightIn} />} />
  }

  return (
    <div className="pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <div className="bg-[#1746b8] text-white px-4 pb-4">
        <div className="text-[11px] font-extrabold tracking-wider text-blue-100">SWING DESIGN · {date.toUpperCase()}</div>
        <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1">
          <span className="text-2xl font-black leading-tight">{name}</span>
          <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-extrabold">Bats {bats === 'R' ? 'Right' : 'Left'}</span>
        </div>
        {avg.bat != null && (
          <div className="mt-2.5 rounded-2xl bg-white text-slate-900 px-4 divide-y divide-slate-200">
            <Pair label={`BAT SPEED · BLAST${countOf(reads, 'bat') < swings ? ` · ${countOf(reads, 'bat')} OF ${swings} SWINGS` : ''}`} now={avg.bat.toFixed(1)} to={potential} />
            {who.ev && <Pair label="MAX EXIT VELO" now={String(Math.round(who.ev))} to={who.ev < peakEv(Math.max(avg.bat, top ?? 0)) - 1 ? `~${Math.round(peakEv(Math.max(avg.bat, top ?? 0)))}` : 'At or above'} />}
          </div>
        )}
        {potential && <p className="mt-2 text-[13px] font-semibold text-blue-50 leading-snug">Potential = what the top 10% of hitters your size do.</p>}
      </div>

      <div className="max-w-2xl mx-auto px-3.5">
        {!sure && (
          <section className="mt-3.5 rounded-2xl bg-white border-2 border-[#ffd447] p-4">
            <div className="text-lg font-black">First Look · {swings} of 3 Swings</div>
            <p className="text-sm font-semibold text-slate-700 mt-0.5">One swing can fool you. {3 - swings === 1 ? 'One more swing' : 'Two more swings'} unlocks your scores and full fix list.</p>
            {onAnother && (
              <button type="button" onClick={onAnother} className="mt-3 w-full h-12 rounded-2xl bg-[#1746b8] text-white text-[15px] font-extrabold cursor-pointer">
                Add Swing {swings + 1}
              </button>
            )}
          </section>
        )}

        <h2 className="text-xl font-black mt-5 mb-2 px-1">{flaws.length ? (flaws.length === 1 ? (sure ? '1 Thing to Fix' : 'What Stands Out') : `${flaws.length} Things to Fix`) : 'No Red Flags'}</h2>
        {!flaws.length && (
          <div className="bg-white rounded-2xl p-4 text-[15px] font-semibold text-slate-700">{sure ? 'Nothing in your movement is clearly holding you back. Getting stronger is the way up from here.' : 'Nothing jumps out in one swing. Add two more to be sure.'}</div>
        )}
        <div className="space-y-3">
          {flaws.map((f, i) => (
            <Fix key={f.id} f={f} n={i + 1} video={f.drill && lib.get(DRILLS[f.drill].lib)} onOpen={() => setPlan(i)} />
          ))}
        </div>

        <section className="bg-white rounded-2xl p-4 mt-4">
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-lg font-black">Swing Scores</h2>
            <LevelPick value={level} onChange={onLevel} />
          </div>
          {sure && sc.overall != null ? (
            <>
              <div className="flex items-center gap-4 mt-3 pb-3 border-b border-slate-200">
                <span className="w-[74px] h-[74px] shrink-0 rounded-full border-[6px] flex items-center justify-center text-[27px] font-black tabular-nums" style={{ borderColor: FILL[band(sc.overall)] }}>{sc.overall}</span>
                <span>
                  <span className="block text-[15px] font-extrabold">Overall</span>
                  <span className="block text-[13px] font-semibold text-slate-600 leading-snug">100 is average. Over 100 is better than average.</span>
                </span>
              </div>
              <div className="divide-y divide-slate-200">
                <Bar name="Load" sub="Drift back, leg lift, time to foot plant" v={sc.load} />
                <Bar name="Stride" sub="Moving forward, body speed, length" v={sc.stride} />
                <Bar name="Swing" sub={sc.swing == null ? 'Needs a Phone #2 video' : `Front leg, posture · ${countOf(reads, 'bend') || countOf(reads, 'knee')} of ${swings} swings`} v={sc.swing} />
                <Bar name="Bat" sub={sc.bat == null ? 'Add Blast numbers to see it' : `Blast bat and hand speed vs ${lv}`} v={sc.bat} />
              </div>
              <div className="flex justify-between text-xs font-bold text-slate-600 pt-1"><span>70</span><span className="text-slate-900">Average 100</span><span>130</span></div>
              <p className="text-xs font-semibold text-slate-600 mt-2">High school and college hitters move about the same, so {lv} vs {level === 'hs' ? 'College' : 'HS'} only changes the Bat score.</p>
            </>
          ) : (
            <p className="text-sm font-semibold text-slate-600 mt-2">{sure ? 'Some body numbers couldn’t be read. Check the marks.' : `Unlocks at 3 swings. You have ${swings}.`}</p>
          )}
        </section>

        <Block title="Load" score={sure ? sc.load : undefined}>
          <Num name="Drift Back" sub="Weight moves back before you go" v={avg.back} show={(v) => `${v.toFixed(1)} in`} goal={`Average ${BODY.back.avg} in`} />
          {shadow('lift', 'Leg Lift', 'Front thigh at its highest', figures.ev.knee)}
          <Num name="Load to Foot Plant" sub="Time to get into it" v={avg.tempo} show={(v) => `${v.toFixed(2)} s`} goal={`Average ${BODY.tempo.avg} s`} tone={tone('tempo', 0.5, 0.46)} />
        </Block>
        <Block title="Stride" score={sure ? sc.stride : undefined}>
          {shadow('fwd', 'Moving Forward', 'Load to foot plant', figures.ev.fp, tone('fwd', 9, 7))}
          <Num name="Body Speed" sub="Fastest toward the pitcher" v={avg.speed} show={(v) => `${v.toFixed(1)} mph`} goal={`Average ${BODY.speed.avg.toFixed(1)} mph`} />
          {shadow('stride', 'Stride Length', 'Share of your height', figures.ev.fp)}
        </Block>
        <Block title="Swing" score={sure ? sc.swing : undefined}>
          {figures.behind || avg.rise != null || avg.knee != null ? (
            <>
              <Num name="Holding Posture" sub="Bend lost, foot plant to contact" v={avg.rise} show={(v) => (v <= 0.5 ? 'Held' : deg(v))} goal="Goal under 5°" tone={(v) => (v <= 5 ? 'g' : v <= 8 ? 'y' : 'r')} />
              {shadow('bend', 'Forward Bend at Contact', 'Chest over the plate', figures.behind?.ct ?? 0)}
              <Num name="Front Leg" sub="Knee straightens into contact" v={avg.knee} show={kneeText} goal={`Average +${BODY.knee.avg}°`} tone={tone('knee', 18, 12)} />
            </>
          ) : (
            <p className="py-3 text-sm font-semibold text-slate-600">Needs a Phone #2 video.</p>
          )}
        </Block>
        {(avg.bat != null || avg.hand != null || avg.attack != null || avg.rot != null || avg.ttc != null) && (
          <Block title="Bat (Blast)" score={sure ? sc.bat : undefined}>
            <Num name="Bat Speed" v={avg.bat} show={(v) => `${v.toFixed(1)} mph`} goal={`${lv} avg ${L.bat}`} tone={(v) => (v >= L.bat ? 'g' : v >= L.bat - 5.75 ? 'y' : 'r')} />
            <Num name="Hand Speed" v={avg.hand} show={(v) => `${v.toFixed(1)} mph`} goal={`${lv} avg ${L.hand}`} tone={(v) => (v >= L.hand ? 'g' : v >= L.hand - 1.78 ? 'y' : 'r')} />
            <Num name="Barrel Turn" sub="Bat speed ÷ hand speed" v={turn} show={(v) => v.toFixed(1)} goal={`Goal ${TURN_GOAL}+`} tone={(v) => (v >= 3.05 ? 'g' : v >= 2.9 ? 'y' : 'r')} />
            <Num name="Attack Angle" sub="Barrel’s path into the ball" v={avg.attack} show={deg} goal={`Goal ${deg(ATTACK_ZONE[0])} to ${ATTACK_ZONE[1]}°`} tone={(v) => (v >= ATTACK_ZONE[0] && v <= ATTACK_ZONE[1] ? 'g' : v < ATTACK_ZONE[0] ? 'r' : 'y')} picture={avg.attack != null && <PathPicture value={avg.attack} />} />
            {avg.rot != null && <Num name="Rotational Acceleration" sub="How fast the barrel gets going" v={avg.rot} show={(v) => `${v.toFixed(1)} g`} goal={`${lv} avg ${L.rot}`} tone={(v) => (v >= L.rot ? 'g' : v >= L.rot - 4.5 ? 'y' : 'r')} />}
            {avg.ttc != null && <Num name="Time to Contact" v={avg.ttc} show={(v) => `${v.toFixed(2)} s`} goal="Goal 0.15 s" tone={(v) => (v <= 0.155 ? 'g' : v < 0.17 ? 'y' : 'r')} />}
          </Block>
        )}

        <button type="button" onClick={onReplay} className="mt-4 w-full h-16 rounded-2xl bg-[#0b1c4d] text-white px-4 flex items-center gap-3 text-left cursor-pointer">
          <span className="w-9 h-9 rounded-xl bg-[#1746b8] flex items-center justify-center"><Play className="w-4 h-4" fill="currentColor" /></span>
          <span className="flex-1 text-[15px] font-extrabold">3D Replay{figures.behind ? '' : ' (1 phone)'}</span>
          <ChevronRight className="w-5 h-5" />
        </button>
        <p className="text-xs font-semibold text-slate-500 text-center mt-4 px-4">Coach preview. Reports aren’t saved yet.</p>
        <p className="text-[11px] text-slate-500 text-center mt-1 px-4">Body averages from the OpenBiomechanics Project (CC BY-NC-SA 4.0).</p>
      </div>
      {plan != null && flaws.length > 0 && <Plan flaws={flaws} start={plan} lib={lib} onClose={() => setPlan(null)} />}
    </div>
  )
}

export function LevelPick({ value, onChange }: { value: Level; onChange: (l: Level) => void }) {
  return (
    <div role="radiogroup" aria-label="Compare to" className="flex w-[196px] p-0.5 rounded-[9px] bg-[#e3e3e8]">
      {(['hs', 'college'] as const).map((l) => (
        <button key={l} type="button" role="radio" aria-checked={value === l} onClick={() => onChange(l)} className={`flex-1 h-9 rounded-[7px] text-[13px] font-semibold cursor-pointer ${value === l ? 'bg-white shadow-sm' : ''}`}>
          {LEVELS[l].name}
        </button>
      ))}
    </div>
  )
}

const Pair = ({ label, now, to }: { label: ReactNode; now: string; to?: string }) => (
  <div className="flex items-end gap-2 py-3">
    <span className="flex-1 min-w-0">
      <span className="block text-[11px] font-extrabold text-slate-600 tracking-wide">{label}</span>
      <span className="text-[28px] font-black leading-tight tabular-nums">{now}</span>
      <span className="text-sm font-extrabold ml-1">mph</span>
    </span>
    {to && (
      <>
        <ArrowRight className="w-4 h-4 mb-2.5 text-slate-400 shrink-0" />
        <span className="text-right text-[#1746b8]">
          <span className="block text-[11px] font-extrabold text-slate-600 tracking-wide">POTENTIAL</span>
          <span className={`${to.startsWith('~') ? 'text-[28px]' : 'text-lg'} font-black leading-tight tabular-nums`}>{to}</span>
          {to.startsWith('~') && <span className="text-sm font-extrabold ml-1">mph</span>}
        </span>
      </>
    )}
  </div>
)

function Fix({ f, n, video, onOpen }: { f: Flaw; n: number; video?: string | null; onOpen: () => void }) {
  const d: Drill | null = f.drill ? DRILLS[f.drill] : null
  return (
    <section className="bg-white rounded-2xl p-4">
      <div className="flex gap-3">
        <span className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-sm font-black ${n === 1 ? 'bg-[#ffd447]' : 'bg-slate-200'}`}>{n}</span>
        <span className="flex-1 min-w-0">
          <span className="flex items-baseline gap-2">
            <span className="flex-1 text-lg font-black leading-tight"><span className="block text-[11px] font-extrabold text-slate-500 tracking-wide">{f.phase.toUpperCase()}</span>{f.title}</span>
            <span className="text-xl font-black tabular-nums whitespace-nowrap" style={{ color: INK.r }}>{f.you}</span>
          </span>
          <span className="flex gap-3">
            <span className="flex-1 text-sm font-semibold text-slate-700 leading-snug">{f.why}</span>
            <span className="text-xs font-bold text-slate-600 whitespace-nowrap pt-0.5">{f.goal}</span>
          </span>
        </span>
      </div>
      <button type="button" onClick={onOpen} className="mt-3 w-full rounded-2xl bg-blue-50 p-3 flex items-center gap-3 text-left cursor-pointer">
        {d ? <VideoThumb url={video ?? undefined} className="w-[72px] h-[50px] shrink-0" /> : <span className="w-[72px] h-[50px] shrink-0 rounded-lg bg-[#0b1c4d] text-white flex items-center justify-center"><Dumbbell className="w-6 h-6" /></span>}
        <span className="flex-1 min-w-0">
          <span className="block text-[11px] font-black text-[#1746b8] tracking-wide">DO THIS TODAY</span>
          <span className="block text-[15px] font-extrabold leading-tight">{d ? d.name : 'Your Next Lift'} <span className="text-slate-600">· {d ? d.dose : '3x/week'}</span></span>
          <span className="block text-[13px] font-semibold text-slate-700 leading-snug mt-0.5">{d ? d.setup : 'Don’t skip it. Most bat speed gains come from getting stronger.'}</span>
          {d?.bat && <span className="block text-xs font-bold text-slate-600 mt-0.5">Recommended: {d.bat} (optional)</span>}
        </span>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
      </button>
    </section>
  )
}

function Bar({ name, sub, v }: { name: string; sub: string; v?: number }) {
  const b = v == null ? 'y' : band(v)
  return (
    <div className="py-3">
      <div className="flex items-center">
        <span className="flex-1 text-[15px] font-extrabold">{name}<span className="block text-xs font-semibold text-slate-600">{sub}</span></span>
        <span className="text-[26px] font-black tabular-nums" style={{ color: v == null ? '#64748b' : INK[b] }}>{v ?? '–'}</span>
      </div>
      <div className="relative h-2.5 rounded-full bg-slate-200 mt-1.5">
        {v != null && <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(3, Math.min(100, ((v - 70) / 60) * 100))}%`, background: FILL[b] }} />}
        <div className="absolute left-1/2 -top-1 w-0.5 h-[18px] bg-slate-900" />
      </div>
    </div>
  )
}

function Block({ title, score, children }: { title: string; score?: number; children: ReactNode }) {
  return (
    <section className="bg-white rounded-2xl p-4 mt-4">
      <div className="flex items-baseline">
        <h2 className="flex-1 text-lg font-black">{title}</h2>
        {score != null && <span className="text-xl font-black tabular-nums" style={{ color: INK[band(score)] }}>{score}</span>}
      </div>
      <div className="divide-y divide-slate-200">{children}</div>
    </section>
  )
}

function Num({ name, sub, v, show, goal, tone, picture }: { name: string; sub?: string; v?: number; show: (v: number) => string; goal: string; tone?: (v: number) => 'r' | 'y' | 'g'; picture?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const can = !!picture && v != null
  return (
    <div className="py-2.5">
      <button type="button" disabled={!can} aria-expanded={can ? open : undefined} onClick={() => setOpen(!open)} className={`w-full min-h-11 flex items-center text-left ${can ? 'cursor-pointer' : ''}`}>
        <span className="flex-1 text-[15px] font-extrabold">
          {name}
          {sub && <span className="block text-xs font-semibold text-slate-600">{sub}</span>}
          {can && <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1746b8] mt-0.5"><Eye className="w-3.5 h-3.5" /> {open ? 'Hide' : 'See It'}</span>}
        </span>
        <span className="text-right">
          <span className="block text-[17px] font-black tabular-nums" style={{ color: v == null ? '#64748b' : INK[tone ? tone(v) : 'n'] }}>{v == null ? '–' : show(v)}</span>
          <span className="block text-xs font-bold text-slate-600">{goal}</span>
        </span>
      </button>
      {open && can && picture}
    </div>
  )
}

/** Videos for every swing drill, by their name in the Drills page */
function useDrillVideos() {
  const [lib, setLib] = useState<Map<string, string | null>>(new Map())
  useEffect(() => {
    let off = false
    createClient()
      .from('exercises')
      .select('name, video_url')
      .in('name', Object.values(DRILLS).map((d) => d.lib))
      .then(({ data }) => !off && data && setLib(new Map((data as { name: string; video_url: string | null }[]).map((r) => [r.name, r.video_url]))))
    return () => {
      off = true
    }
  }, [])
  return lib
}

/** Each fix with its drill open, and more drills behind it */
function Plan({ flaws, start, lib, onClose }: { flaws: Flaw[]; start: number; lib: Map<string, string | null>; onClose: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  useBackClose(onClose)
  const [tab, setTab] = useState(start)
  const [open, setOpen] = useState<DrillId | null>(flaws[start].drill ?? null)
  const f = flaws[tab]
  const card = (k: DrillId, main = false) => {
    const d: Drill = DRILLS[k]
    const v = lib.get(d.lib)
    const on = open === k
    return (
      <section key={k} className="bg-white rounded-2xl overflow-hidden">
        <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : k)} className="w-full flex items-center gap-3 p-3 text-left cursor-pointer">
          <VideoThumb url={v ?? undefined} className="w-16 h-11 shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block text-[17px] font-bold leading-tight">{d.name}</span>
            <span className="block text-xs font-bold text-slate-600">{main ? 'Do this today · ' : ''}{d.dose}</span>
          </span>
          <ChevronDown className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${on ? 'rotate-180' : ''}`} />
        </button>
        {on && (
          <>
            {v && <VideoEmbed url={v} title={d.name} />}
            <dl className="p-4 space-y-2 text-[15px] text-slate-800">
              {([['Goal', d.goal], ['Setup', d.setup], ['Cue', d.cue], ...(d.bat ? [['Bat', `Recommended: ${d.bat} (optional). Your game bat works too.`]] : [])] as [string, string][]).map(([a, b]) => (
                <div key={a} className="flex gap-3"><dt className="w-14 shrink-0 text-xs font-black text-slate-500 uppercase pt-1">{a}</dt><dd className="flex-1 font-semibold leading-snug">{b}</dd></div>
              ))}
            </dl>
          </>
        )}
      </section>
    )
  }
  return createPortal(
    <div ref={page} className="gen-page fixed inset-0 z-[85] bg-[#f2f2f7] text-slate-900 overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label="Your Drill Plan">
      <div className="w-full max-w-lg mx-auto">
        <div className="sticky top-0 z-10 bg-[#f2f2f7] px-4 pb-2" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
          <div className="flex items-center">
            <h1 className="flex-1 text-2xl font-bold tracking-tight">Your Drill Plan</h1>
            <CloseX onClick={onClose} />
          </div>
          <div className="flex gap-2 mt-2 overflow-x-auto no-scrollbar" role="tablist">
            {flaws.map((x, i) => (
              <button key={x.id} type="button" role="tab" aria-selected={i === tab} onClick={() => (setTab(i), setOpen(x.drill ?? null))} className={`shrink-0 px-3 h-10 rounded-full text-[13px] font-bold cursor-pointer ${i === tab ? 'bg-[#1746b8] text-white' : 'bg-white text-slate-700'}`}>
                {i + 1}. {x.tab}
              </button>
            ))}
          </div>
        </div>
        <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+32px)] pt-1 space-y-3">
          <section className="bg-white rounded-2xl p-4">
            <div className="text-xs font-bold text-[#1746b8]">{tab === 0 ? 'Start Here' : `Fix ${tab + 1}`}</div>
            <div className="text-xl font-bold leading-tight">{f.title}</div>
            <p className="text-[15px] font-semibold text-slate-700 mt-1.5">You: {f.you} · {f.goal}</p>
            <p className="text-[15px] text-slate-700 leading-relaxed mt-1">{f.why}</p>
          </section>
          {f.drill ? card(f.drill, true) : <section className="bg-white rounded-2xl p-4 text-[15px] font-semibold text-slate-800 leading-snug">Get your next lift in, 3 times a week. Strength and power are where most bat speed comes from.</section>}
          {f.more.length > 0 && <div className="text-sm font-bold text-slate-600 px-1 pt-1">More Drills</div>}
          {f.more.map((k) => card(k))}
        </div>
      </div>
    </div>,
    document.body,
  )
}
