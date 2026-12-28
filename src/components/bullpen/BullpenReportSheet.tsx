'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { prettyDate } from '@/lib/training'
import type { ZPitch } from '@/lib/bullpen'
import type { GPitch, GameResult } from '@/lib/bullpenGames'
import BullpenReport from './BullpenReport'
import GameReport from './GameReport'
import TapReport, { type TapPitch } from './TapReport'

type Sess = { session_title: string | null; session_date: string; player_id: string; total_pitches: number; strikes_count: number; batters_faced: number | null; aheads_count: number | null; game: GameResult | null }

/** Loads a saved bullpen's pitches in the shape BullpenReport expects. */
export async function loadZonePitches(sessionId: number): Promise<ZPitch[]> {
  const { data } = await createClient()
    .from('bullpen_pitches')
    .select('pitch_number, pitch_type, target_x, target_y, actual_x, actual_y, miss_in, miss_x, miss_y, is_strike, velocity_mph, intended_zone, actual_zone, at_bat, delivery, hold_s')
    .eq('session_id', sessionId)
    .order('pitch_number')
  return ((data as ZPitch[]) || [])
    .filter((x) => x.miss_in != null)
    .map((x) => ({ ...x, velocity_mph: x.velocity_mph == null ? null : Number(x.velocity_mph), miss_in: Number(x.miss_in), miss_x: Number(x.miss_x), miss_y: Number(x.miss_y), actual_x: Number(x.actual_x), actual_y: Number(x.actual_y), target_x: Number(x.target_x), target_y: Number(x.target_y) }))
}

/** Full-screen bullpen report: the same view a player gets from Recent Sessions. */
export default function BullpenReportSheet({ sessionId, onClose }: { sessionId: number; onClose: () => void }) {
  useBackClose(onClose)
  const [data, setData] = useState<{ s: Sess; ps: ZPitch[]; taps: TapPitch[]; player: string } | null | 'missing'>(null)

  useEffect(() => {
    let cancelled = false
    const sb = createClient()
    ;(async () => {
      const { data: s } = await sb.from('bullpen_sessions').select('session_title, session_date, player_id, total_pitches, strikes_count, batters_faced, aheads_count, game').eq('id', sessionId).maybeSingle()
      if (!s) return !cancelled && setData('missing')
      const [ps, { data: prof }] = await Promise.all([loadZonePitches(sessionId), sb.from('profiles').select('full_name').eq('id', (s as Sess).player_id).maybeSingle()])
      // the other tools log zones by tap, not inches
      const { data: tp } = ps.length ? { data: [] } : await sb.from('bullpen_pitches').select('pitch_number, pitch_type, intended_zone, actual_zone, is_strike, is_intended_hit, velocity_mph, at_bat').eq('session_id', sessionId).not('actual_zone', 'is', null).order('pitch_number')
      if (!cancelled) setData({ s: s as Sess, ps, taps: (tp as TapPitch[]) || [], player: (prof as { full_name: string } | null)?.full_name ?? '' })
    })()
    return () => {
      cancelled = true
    }
  }, [sessionId])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const s = data && data !== 'missing' ? data.s : null
  const title = s?.session_title || 'Bullpen'
  const date = s ? prettyDate(s.session_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : ''

  return (
    <div className="gen-wipe-up fixed inset-0 z-[60] bg-[#f3f5f9] overflow-y-auto">
      <div className="bg-gradient-to-b from-[#1746b8] to-[#1e54d4] text-white sticky top-0 z-10" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center gap-3">
          <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center cursor-pointer">
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200">{data && data !== 'missing' && data.player ? data.player : 'Bullpen Report'}</div>
            <div className="text-base font-extrabold leading-tight truncate">{title}</div>
          </div>
        </div>
      </div>
      <div className="max-w-xl mx-auto px-4 pt-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}>
        {data === null ? (
          <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
        ) : data === 'missing' ? (
          <p className="text-sm font-bold text-slate-500 py-8 text-center">Session not found.</p>
        ) : data.ps.length ? (
          <div className="space-y-4">
          {s!.game && <GameReport r={s!.game} ps={data.ps as GPitch[]} />}
          <BullpenReport ps={data.ps} title={title} date={date} onPrint={() => window.open(`/bullpen-print?session=${sessionId}`, '_blank')} />
          </div>
        ) : data.taps.length ? (
          <TapReport ps={data.taps} date={date} ahead={s!.batters_faced ? { faced: s!.batters_faced, won: s!.aheads_count ?? 0 } : undefined} />
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 text-center space-y-1">
            <div className="text-xs font-bold text-slate-500">{date}</div>
            <div className="text-2xl font-black text-slate-900 tabular-nums">
              {s!.batters_faced ? `${Math.round((100 * (s!.aheads_count ?? 0)) / s!.batters_faced)}% Ahead` : `${s!.total_pitches ? Math.round((100 * s!.strikes_count) / s!.total_pitches) : 0}% Strikes`}
            </div>
            <div className="text-xs font-semibold text-slate-500">
              {s!.total_pitches} pitches{s!.batters_faced ? ` · ${s!.aheads_count ?? 0} of ${s!.batters_faced} batters ahead` : ''} · no target/result locations tracked
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
