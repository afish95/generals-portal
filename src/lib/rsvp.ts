'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { localDate } from '@/lib/training'
import { kindOf, type ScheduleEvent } from '@/lib/schedule'

/** RSVP answers live in `coach_rsvps` (players and coaches): present = Going, absent = Can't Go. */
export type Rsvp = 'present' | 'absent'
export const RSVP_LABEL: Record<Rsvp, string> = { present: 'Going', absent: 'Can’t Go' }

/** Games, practices and program events from today on (not cancelled, not program Team Lifts) can be answered. */
export const rsvpable = (e: Pick<ScheduleEvent, 'id' | 'event_type' | 'event_date' | 'is_cancelled'>) =>
  e.id > 0 && !e.is_cancelled && ['game', 'practice', 'program'].includes(kindOf(e.event_type)) && e.event_date >= localDate()

// ----- my answers, shared by every button on screen -----
const mine = new Map<number, Rsvp>()
let loadedFor: string | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

async function loadMine(userId: string) {
  if (loadedFor === userId) return
  if (!loading)
    loading = (async () => {
      const { data } = await createClient().from('coach_rsvps').select('ref_id, status').eq('user_id', userId).eq('kind', 'event')
      mine.clear()
      ;((data as { ref_id: number; status: Rsvp }[]) || []).forEach((r) => mine.set(r.ref_id, r.status))
      loadedFor = userId
      loading = null
      emit()
    })()
  return loading
}

/** The signed-in person's RSVPs for team events (null for nobody). */
export function useMyRsvps(userId: string | null) {
  const [, setTick] = useState(0)
  useEffect(() => {
    const l = () => setTick((n) => n + 1)
    listeners.add(l)
    if (userId) loadMine(userId)
    return () => {
      listeners.delete(l)
    }
  }, [userId])
  const set = async (eventId: number, status: Rsvp) => {
    if (!userId) return false
    const prev = mine.get(eventId)
    mine.set(eventId, status) // answers on tap; flips back if the save fails
    emit()
    const { error } = await createClient()
      .from('coach_rsvps')
      .upsert({ user_id: userId, kind: 'event', ref_id: eventId, status, updated_at: new Date().toISOString() }, { onConflict: 'user_id,kind,ref_id' })
    if (error) {
      if (prev) mine.set(eventId, prev)
      else mine.delete(eventId)
      emit()
      return false
    }
    return true
  }
  return { get: (eventId: number) => mine.get(eventId) ?? null, set, ready: loadedFor === userId }
}
