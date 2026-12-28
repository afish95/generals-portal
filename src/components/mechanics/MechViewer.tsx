'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useMemo, useState, useRef } from 'react'
import { usePageLock } from '@/lib/usePageLock'
import { createPortal } from 'react-dom'
import { AssignBox } from '@/components/parts'
import { useProfile } from '@/components/shell/AppShell'
import { CloseX } from '@/components/ui'
import { createClient } from '@/lib/supabase'
import { MECH_SINCE, unpackClip, type MechResult } from '@/lib/mechanics'
import MechReport from './MechReport'
import MechReplay from './MechReplay'
import MechProgress from './MechProgress'

export type SavedCheck = MechResult & { id: number; created_at: string; bucket: string | null; ceiling_mph: number | null }
const fmtDate = (s: string) => new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** A saved Mechanics Check: report card + skeleton replay (the video itself stayed on the phone). */
export default function MechViewer({ athleteId, athleteName, initialId, onClose }: { athleteId: string; athleteName: string; initialId?: number; onClose: () => void }) {
  const [list, setList] = useState<SavedCheck[] | null>(null)
  const [id, setId] = useState<number | null>(initialId ?? null)
  const [replay, setReplay] = useState(false)
  const { isCoach, profile, viewAs } = useProfile()
  const head = isCoach && !viewAs.active && profile.coach_access === 'full'

  useEffect(() => {
    let off = false
    createClient()
      .from('mechanics_checks')
      .select('id, created_at, height_in, throws, bucket, ceiling_mph, metrics, extras, drills')
      .eq('athlete_id', athleteId)
      .gte('created_at', MECH_SINCE)
      .order('created_at', { ascending: false })
      .limit(60)
      .then(({ data }) => {
        if (off) return
        const rows = (data as SavedCheck[]) || []
        setList(rows)
        setId((cur) => cur ?? rows[0]?.id ?? null)
      })
    return () => {
      off = true
    }
  }, [athleteId])
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  useBackClose(onClose)

  // Skeletons are the heavy part: load only the one being looked at
  const [skel, setSkel] = useState<Record<number, SavedCheck['skeleton'] | null>>({})
  useEffect(() => {
    if (id == null || skel[id] !== undefined) return
    createClient()
      .from('mechanics_checks')
      .select('skeleton')
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => setSkel((m) => ({ ...m, [id]: (data as { skeleton?: SavedCheck['skeleton'] } | null)?.skeleton ?? null })))
  }, [id, skel])
  const base = list?.find((c) => c.id === id) || null
  const cur = base ? { ...base, skeleton: skel[base.id] ?? undefined } : null
  const side = useMemo(() => (cur?.skeleton?.side ? { clip: unpackClip(cur.skeleton.side), ev: cur.skeleton.side.ev } : null), [cur?.skeleton])
  const back = useMemo(() => (cur?.skeleton?.front ? { clip: unpackClip(cur.skeleton.front), ev: cur.skeleton.front.ev } : undefined), [cur?.skeleton])

  return createPortal(
    <div ref={page} className="gen-page fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-100 text-slate-900">
      <div className="sticky top-0 z-30 bg-[#1746b8] text-white flex items-center gap-2 px-4 pb-1" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <div className="flex-1 flex gap-1.5 overflow-x-auto py-1">
          {(list || []).map((c) => (
            <button key={c.id} type="button" onClick={() => setId(c.id)} className={`shrink-0 px-3 h-8 rounded-full text-xs font-black cursor-pointer ${c.id === id ? 'bg-white text-[#1746b8]' : 'bg-white/15'}`}>
              {fmtDate(c.created_at)}
              {c.extras?.pitch_type ? ` · ${c.extras.pitch_type}` : ''}
            </button>
          ))}
        </div>
        <CloseX onClick={onClose} tone="dark" />
      </div>
      {!list ? (
        <div className="m-4 h-60 rounded-3xl bg-white/60 animate-pulse" />
      ) : !cur ? (
        <div className="m-4 rounded-2xl bg-white p-5 text-sm font-bold text-slate-600">No Mechanics Checks yet.</div>
      ) : (
        <>
          {head && list[0]?.id === cur.id && <AssignBox athleteId={athleteId} checkId={cur.id} />}
          <MechProgress athleteId={athleteId} />
          <MechReport result={cur} name={athleteName} date={fmtDate(cur.created_at)} onReplay={side ? () => setReplay(true) : undefined} />
        </>
      )}
      {replay && cur && side && (
        <MechReplay
          clip={side.clip}
          ev={side.ev}
          front={back}
          throws={cur.throws}
          heightIn={cur.height_in}
          onMound={cur.extras.rubber ? { stride: cur.metrics.stride, speed: cur.metrics.cog_velo, tilts: { fp: cur.metrics.torso_tilt_fp, mer: cur.metrics.torso_tilt_mer, br: cur.extras.tilt_br } } : undefined}
          tilts={{ pkh: cur.extras.tilt_pkh, fp: cur.metrics.torso_tilt_fp, br: cur.extras.tilt_br }}
          onClose={() => setReplay(false)}
        />
      )}
    </div>,
    document.body,
  )
}
