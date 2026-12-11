'use client'

import { useEffect, useState } from 'react'
import { Quote } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { localDate } from '@/lib/training'
import { weekStart } from '@/components/stats/WeeklyRecap'

type Thought = { id: number; week_start: string; body: string; attribution: string | null }
const sig = (t: Thought) => `${t.id}:${t.week_start}:${t.body.length}:${t.body.slice(0, 40)}:${t.attribution || ''}`

/** When the Thought of the Week changes, it fills most of the screen the next time each person opens the app (once per device). */
export default function ThoughtPopup({ userId }: { userId: string }) {
  const [t, setT] = useState<Thought | null>(null)
  const [leaving, setLeaving] = useState(false)
  const key = `generals.thoughtSeen.${userId}`
  useEffect(() => {
    let cancelled = false
    createClient()
      .from('thoughts_of_week')
      .select('id, week_start, body, attribution')
      .lte('week_start', weekStart(localDate()))
      .order('week_start', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        const th = data as Thought | null
        if (cancelled || !th?.body) return
        let seen: string | null = null
        try {
          seen = localStorage.getItem(key)
        } catch {}
        if (seen !== sig(th)) setT(th)
      })
    return () => {
      cancelled = true
    }
  }, [key])
  if (!t) return null
  const close = () => {
    try {
      localStorage.setItem(key, sig(t))
    } catch {}
    setLeaving(true)
    setTimeout(() => setT(null), 250)
  }
  return (
    <div className={`fixed inset-0 z-[70] flex items-center justify-center p-5 bg-slate-950/70 backdrop-blur-sm transition-opacity duration-300 ${leaving ? 'opacity-0' : 'opacity-100'}`} role="dialog" aria-label="Thought of the Week">
      <div className="relative w-full max-w-md min-h-[70vh] rounded-[2rem] bg-gradient-to-br from-[#0f172a] via-[#0f2a6e] to-[#1746b8] text-white shadow-2xl p-7 flex flex-col animate-gen-burst">
        <div className="flex items-center gap-2">
          <Quote className="w-5 h-5 text-amber-400" />
          <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-amber-300">Thought of the Week</span>
        </div>
        <div className="flex-1 flex flex-col justify-center py-6">
          <p className="text-2xl sm:text-3xl font-black leading-snug">{t.body}</p>
          {t.attribution && <p className="mt-4 text-sm font-bold text-blue-200">— {t.attribution}</p>}
        </div>
        <button type="button" onClick={close} className="w-full min-h-12 rounded-2xl bg-white text-[#1746b8] text-base font-extrabold cursor-pointer">
          Got It
        </button>
      </div>
    </div>
  )
}
