'use client'

import { CloseX } from '@/components/ui'
import Linkify from '@/components/Linkify'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import { Megaphone, Pin, ExternalLink, Pencil, Play } from 'lucide-react'
import VideoEmbed from '@/components/library/VideoEmbed'
import { inputClass } from '@/components/ui'
import { SwipeRow, useDismissals } from '@/components/Dismissible'

type Announcement = {
  id: number
  title: string
  body: string | null
  link_url: string | null
  video_url?: string | null
  is_pinned: boolean
  created_at: string
  kind?: string
}

function timeAgo(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/**
 * Announcements. On Home (`dismissible`) each one can be swiped away or marked read and then stays out of Home;
 * the full history always lives in Messages → Announcements.
 */
export default function AnnouncementsFeed({ limit = 5, refreshKey = 0, topSlot, dismissible = false, openId = null }: { limit?: number; refreshKey?: number; topSlot?: React.ReactNode; dismissible?: boolean; /** scroll to this one */ openId?: number | null }) {
  const [items, setItems] = useState<Announcement[] | null>(null)
  const { isCoach, profile, viewAs } = useProfile()
  const { dismissed, dismiss } = useDismissals('announcement', dismissible ? profile.id : null)
  const asCoach = isCoach && !viewAs.active
  const [playing, setPlaying] = useState<number | null>(null)
  // Coaches: fix or remove a posted announcement
  const [edit, setEdit] = useState<{ id: number; title: string; body: string } | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const saveEdit = async () => {
    if (!edit || !edit.title.trim()) return
    setSavingEdit(true)
    const { error } = await createClient().from('announcements').update({ title: edit.title.trim(), body: edit.body.trim() || null }).eq('id', edit.id)
    setSavingEdit(false)
    if (error) return window.alert(error.message)
    setItems((xs) => (xs || []).map((a) => (a.id === edit.id ? { ...a, title: edit.title.trim(), body: edit.body.trim() || null } : a)))
    setEdit(null)
  }
  const removeAnn = async (a: Announcement) => {
    if (!window.confirm(`Delete "${a.title}"? It's removed for everyone.`)) return
    const { error } = await createClient().from('announcements').delete().eq('id', a.id)
    if (error) return window.alert(error.message)
    setItems((xs) => (xs || []).filter((x) => x.id !== a.id))
  }

  // Opened from a notification (/messages?tab=announcements&open=ID): expand that video and scroll to it
  useEffect(() => {
    const id = openId || Number(new URLSearchParams(window.location.search).get('open'))
    if (id) setPlaying(id)
  }, [openId])
  useEffect(() => {
    if (playing && items) document.getElementById(`ann-${playing}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [playing, items])

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let q = supabase.from('announcements').select('id, title, body, link_url, video_url, is_pinned, created_at, kind')
    // alumni: only what was sent to him by name
    if (!asCoach && profile.is_alumni) q = q.contains('recipient_ids', [profile.id])
    else if (!asCoach) q = q.in('audience', profile.role === 'parent' ? ['everyone', 'parents'] : ['everyone', 'players']).or(`recipient_ids.is.null,recipient_ids.cs.{${profile.id}}`)
    else if (dismissible) q = q.is('recipient_ids', null)
    q.order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(dismissible ? 40 : limit)
      .then(({ data }) => {
        if (!cancelled) setItems((data as Announcement[]) || [])
      })
    return () => {
      cancelled = true
    }
  }, [limit, refreshKey, asCoach, profile.id, profile.role, profile.is_alumni, dismissible])

  if (items === null || (dismissible && dismissed === null)) return null
  const shown = dismissible ? items.filter((a) => !dismissed!.has(a.id)).slice(0, limit) : items
  const hiddenNew = dismissible ? items.filter((a) => !dismissed!.has(a.id)).length - shown.length : 0
  if (dismissible && shown.length === 0) return null

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
      <div className="flex items-center gap-2">
        <Megaphone className="w-4 h-4 text-[#1746b8]" />
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 flex-1">Announcements</span>
        {dismissible && shown.length > 1 && (
          <button type="button" onClick={() => dismiss(shown.map((a) => a.id))} className="text-[11px] font-extrabold text-[#1746b8] cursor-pointer">
            Clear All
          </button>
        )}
        {dismissible && (
          <Link href="/messages?tab=announcements" className="text-[11px] font-extrabold text-slate-400">
            All{hiddenNew > 0 ? ` (${hiddenNew + shown.length})` : ''}
          </Link>
        )}
      </div>
      {topSlot}
      {shown.length === 0 ? (
        <p className="text-xs text-slate-500 font-medium">No announcements yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((a) => {
            if (edit?.id === a.id)
              return (
                <li key={a.id} id={`ann-${a.id}`} className="py-3 first:pt-0 last:pb-0 space-y-2">
                  <label className="block text-[11px] font-bold text-slate-500">
                    Title
                    <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} className={`${inputClass} mt-1`} />
                  </label>
                  <label className="block text-[11px] font-bold text-slate-500">
                    Message
                    <textarea value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} rows={3} className={`${inputClass} mt-1`} />
                  </label>
                  <div className="flex items-center justify-end gap-2">
                    <CloseX onClick={() => setEdit(null)} label="Close without saving" />
                    <button type="button" onClick={saveEdit} disabled={savingEdit || !edit.title.trim()} className="px-4 py-2 rounded-xl bg-[#1746b8] text-white text-sm font-extrabold disabled:opacity-40 cursor-pointer">{savingEdit ? 'Saving…' : 'Save Changes'}</button>
                  </div>
                </li>
              )
            const body = (
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                    {a.is_pinned && <Pin className="w-3.5 h-3.5 text-amber-500" />}
                    {a.title}
                  </h3>
                  <span className="text-[10px] font-bold text-slate-400 shrink-0">{timeAgo(a.created_at)}</span>
                </div>
                {a.body && <p className={`text-xs text-slate-500 font-medium whitespace-pre-line ${dismissible ? 'line-clamp-2' : ''}`}><Linkify text={a.body} className="text-[#1746b8] underline break-all" /></p>}
                {a.video_url && (
                  playing === a.id ? (
                    <div className="pt-1 space-y-1">
                      <VideoEmbed url={a.video_url} title={a.title} />
                      <button type="button" onClick={() => setPlaying(null)} className="text-[11px] font-extrabold text-slate-400 cursor-pointer">Hide Video</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setPlaying(a.id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1746b8] text-white text-xs font-extrabold cursor-pointer">
                      <Play className="w-3 h-3 fill-white" /> Watch Video
                    </button>
                  )
                )}
                {a.link_url && a.link_url !== '/' && !a.link_url.startsWith('/messages?tab=announcements') && (
                  <a href={a.link_url} className="inline-flex items-center gap-1 text-xs font-bold text-[#1746b8]">
                    Open <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {asCoach && (
                  <div className="flex items-center gap-3 pt-0.5">
                    <button type="button" onClick={() => setEdit({ id: a.id, title: a.title, body: a.body || '' })} className="min-h-8 text-[11px] font-extrabold text-[#1746b8] flex items-center gap-1 cursor-pointer"><Pencil className="w-3 h-3" /> Edit</button>
                    <button type="button" onClick={() => removeAnn(a)} className="min-h-8 text-[11px] font-extrabold text-red-600 cursor-pointer">Delete</button>
                  </div>
                )}
              </div>
            )
            return (
              <li key={a.id} id={`ann-${a.id}`} className="py-3 first:pt-0 last:pb-0">
                {dismissible ? <SwipeRow onDismiss={() => dismiss([a.id])}>{body}</SwipeRow> : body}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
