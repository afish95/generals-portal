'use client'

import { useBackClose } from '@/lib/backNav'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import LoadRetry from '@/components/LoadRetry'
import { CloseX } from '@/components/ui'
import { SCREEN_COLS, isStability, type Screen } from '@/lib/movement'
import { createClient } from '@/lib/supabase'
import { usePageLock } from '@/lib/usePageLock'
import MovementReport from './MovementReport'
import PlanBox from './PlanBox'
import ScapCheck from './ScapCheck'

const day = (s: string) => new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** Saved Movement Screens for one player. A coach also gets the plan to approve. */
export default function MovementViewer({ athleteId, athleteName, coach = false, onClose, onChange }: { athleteId: string; athleteName: string; coach?: boolean; onClose: () => void; onChange?: () => void }) {
  const [list, setList] = useState<Screen[] | null>(null)
  const [bad, setBad] = useState(false)
  const [id, setId] = useState<number | null>(null)
  const [key, setKey] = useState(0)
  const page = useRef<HTMLDivElement>(null)
  usePageLock(page)
  useBackClose(onClose)
  useEffect(() => {
    let off = false
    createClient()
      .from('movement_screens')
      .select(SCREEN_COLS)
      .eq('athlete_id', athleteId)
      .order('created_at', { ascending: false })
      .limit(40)
      .then(({ data, error }) => {
        if (off) return
        setBad(!!error)
        if (!error) setList((data as unknown as Screen[]) || [])
      })
    return () => {
      off = true
    }
  }, [athleteId, key])
  const cur = list?.find((s) => s.id === id) ?? list?.find((s) => !isStability(s)) ?? list?.[0]
  const latest = list?.find((s) => !isStability(s))
  return createPortal(
    <div ref={page} role="dialog" aria-modal="true" aria-label="Movement Screen report" className="gen-page fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-slate-100 text-slate-900">
      <div className="sticky top-0 z-30 bg-[#1746b8] text-white px-4 pb-3" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-extrabold text-blue-100">Movement Screen</div>
            <h1 className="text-lg font-black leading-tight truncate">{athleteName}</h1>
          </div>
          <CloseX onClick={onClose} tone="dark" />
        </div>
        {list && list.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar mt-2">
            {list.map((s) => (
              <button key={s.id} type="button" aria-pressed={s.id === cur?.id} onClick={() => setId(s.id)} className={`shrink-0 px-3 h-8 rounded-full text-xs font-black cursor-pointer ${s.id === cur?.id ? 'bg-white text-[#1746b8]' : 'bg-white/15'}`}>
                {day(s.created_at)}
                {isStability(s) ? ' · Stability' : ''}
              </button>
            ))}
          </div>
        )}
      </div>
      {bad ? (
        <div className="p-4">
          <LoadRetry onRetry={() => setKey((k) => k + 1)} />
        </div>
      ) : !list ? (
        <div className="m-4 h-60 rounded-3xl bg-white/60 animate-pulse" />
      ) : !cur ? (
        <div className="m-4 rounded-2xl bg-white p-5 text-sm font-bold text-slate-600">No Movement Screens yet.</div>
      ) : (
        <MovementReport screen={cur} history={list}>
          {coach && cur.id === latest?.id ? (
            <>
            <PlanBox
              key={`${cur.id}${cur.status}${cur.approved_at}`}
              screen={cur}
              prev={list.find((s) => !isStability(s) && s.status === 'approved' && s.plan.length > 0 && s.created_at < cur.created_at)}
              onChange={() => {
                setKey((k) => k + 1)
                onChange?.()
              }}
            />
            <ScapCheck key={`scap${cur.id}${JSON.stringify(cur.results.scap ?? {})}`} screen={cur} onChange={() => setKey((k) => k + 1)} />
            </>
          ) : undefined}
        </MovementReport>
      )}
    </div>,
    document.body,
  )
}
