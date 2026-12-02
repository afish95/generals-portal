'use client'

import { useEffect, useState } from 'react'
import { CalendarPlus, Check, ChevronDown, Copy, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import { POSITION_OUT } from '@/lib/rosterCsv'

type P = { id: string; full_name: string; grad_year: number | null; position_group: string | null }
const card = 'bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs'

/** Read-only roster of the teams a staff coach is on (Team / Trip groups). Rosters are managed by the head coaches. */
export function MyTeams() {
  const { profile } = useProfile()
  const [teams, setTeams] = useState<{ id: number; name: string; players: P[] }[] | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  useEffect(() => {
    const supabase = createClient()
    ;(async () => {
      const [{ data: mine }, { data: gs }, { data: gm }, { data: ps }] = await Promise.all([
        supabase.from('group_members').select('group_id').eq('athlete_id', profile.id),
        supabase.from('team_groups').select('id, name, category, sort_order').in('category', ['Team', 'Trip']).order('sort_order'),
        supabase.from('group_members').select('group_id, athlete_id'),
        supabase.from('profiles').select('id, full_name, grad_year, position_group').eq('role', 'player').eq('is_active', true).order('full_name'),
      ])
      const my = new Set(((mine as { group_id: number }[]) || []).map((g) => g.group_id))
      const byId = new Map(((ps as P[]) || []).map((p) => [p.id, p]))
      setTeams(
        ((gs as { id: number; name: string }[]) || [])
          .filter((g) => my.has(g.id))
          .map((g) => ({
            id: g.id,
            name: g.name,
            players: ((gm as { group_id: number; athlete_id: string }[]) || [])
              .filter((m) => m.group_id === g.id)
              .map((m) => byId.get(m.athlete_id))
              .filter((p): p is P => !!p)
              .sort((a, b) => (a.grad_year || 0) - (b.grad_year || 0) || a.full_name.localeCompare(b.full_name)),
          }))
      )
    })()
  }, [profile.id])
  if (!teams?.length) return null
  return (
    <section className={`${card} space-y-2`}>
      <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
        <Users className="w-4 h-4 text-[#1746b8]" /> My Teams
      </div>
      {teams.map((t) => (
        <div key={t.id} className="rounded-2xl border border-slate-200">
          <button type="button" onClick={() => setOpen(open === t.id ? null : t.id)} className="w-full flex items-center gap-2 px-3 py-2.5 cursor-pointer">
            <span className="flex-1 text-left text-sm font-extrabold text-slate-900">{t.name}</span>
            <span className="text-xs font-bold text-slate-500">{t.players.length} players</span>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition ${open === t.id ? 'rotate-180' : ''}`} />
          </button>
          {open === t.id && (
            <ul className="border-t border-slate-100 divide-y divide-slate-100">
              {t.players.map((p) => (
                <li key={p.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="flex-1 font-bold text-slate-800">{p.full_name}</span>
                  <span className="text-[11px] font-bold text-slate-500">{p.position_group ? POSITION_OUT[p.position_group] || '' : ''}</span>
                  <span className="w-8 text-right text-[11px] font-bold text-slate-400">{p.grad_year ? `’${String(p.grad_year).slice(2)}` : ''}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <p className="text-[11px] text-slate-500">Rosters are set by Coach Fisher and Coach Kabza.</p>
    </section>
  )
}

/** Private calendar subscription: adds this person's schedule to their phone's calendar and keeps it updated. */
export function CalendarSync() {
  const { profile } = useProfile()
  const [url, setUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const get = async () => {
    setError(null)
    const supabase = createClient()
    let { data } = await supabase.from('calendar_feeds').select('token').eq('user_id', profile.id).maybeSingle()
    if (!data) {
      const ins = await supabase.from('calendar_feeds').insert({ user_id: profile.id }).select('token').single()
      data = ins.data
    }
    if (!data) return setError('Couldn’t make your link. Try again.')
    const https = `${window.location.origin}/api/calendar-feed?token=${data.token}`
    setUrl(https)
    window.location.href = https.replace(/^https?:/, 'webcal:')
  }
  return (
    <section className={`${card} space-y-2`}>
      <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
        <CalendarPlus className="w-4 h-4 text-[#1746b8]" /> Add to My Calendar
      </div>
      <p className="text-xs text-slate-500">Puts your Generals schedule in your phone&apos;s calendar. Changes show up on their own.</p>
      <button type="button" onClick={get} className="w-full py-2.5 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold cursor-pointer">
        Subscribe
      </button>
      {url && (
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard?.writeText(url)
            setCopied(true)
          }}
          className="w-full py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy Link (for Google Calendar)'}
        </button>
      )}
      {error && <p className="text-xs font-bold text-red-600">{error}</p>}
    </section>
  )
}
