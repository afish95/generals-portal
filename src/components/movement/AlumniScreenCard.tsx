'use client'

import { useEffect, useState } from 'react'
import { MovementScreen, MovementViewer } from '@/components/parts'
import { createClient } from '@/lib/supabase'
import MovementCard from './MovementCard'
import { useLastScreen } from './useLastScreen'

/** Player card, coaches: an alum's own Movement Screens. Alumni are never on the team's Movement Screen page, so this is where they live. */
export default function AlumniScreenCard({ athleteId, name }: { athleteId: string; name: string }) {
  const [alum, setAlum] = useState(false)
  const [open, setOpen] = useState<'new' | 'view' | null>(null)
  const [key, setKey] = useState(0)
  const last = useLastScreen(athleteId, key)
  useEffect(() => {
    let off = false
    createClient()
      .from('profiles')
      .select('is_alumni')
      .eq('id', athleteId)
      .maybeSingle()
      .then(({ data }) => !off && setAlum(!!(data as { is_alumni: boolean | null } | null)?.is_alumni))
    return () => {
      off = true
    }
  }, [athleteId])
  if (!alum) return null
  const again = () => setKey((k) => k + 1)
  return (
    <>
      <MovementCard line={last.line} reports="Report" onStart={() => setOpen('new')} onReports={last.any ? () => setOpen('view') : undefined} />
      {open === 'new' && <MovementScreen athleteId={athleteId} athleteName={name} onClose={() => setOpen(null)} onSaved={again} />}
      {open === 'view' && <MovementViewer coach athleteId={athleteId} athleteName={name} onClose={() => setOpen(null)} onChange={again} />}
    </>
  )
}
