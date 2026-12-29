'use client'

// The graphics maker: browse templates, swap photos, logos and fonts, and get every size at once.
// The maker itself is plain JavaScript in public/graphics (it draws on canvas), shown full screen in a frame.
// This gives it the app's sign-in, private photo storage, schedule, opponents, players and chat.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CloseX } from '@/components/ui'
import { useBackClose } from '@/lib/backNav'
import { usePageLock } from '@/lib/usePageLock'
import { callApi } from '@/lib/api'
import { createClient } from '@/lib/supabase'
import { kindOf } from '@/lib/schedule'
import { shrinkMedia } from '@/lib/shrinkMedia'
import { addDays, localDate, prettyDate } from '@/lib/training'
import { isAway, opponentFromTitle } from '@/lib/opponents'

type Doc = Record<string, unknown>
type Snap = { docs: { id: string; data: () => Doc }[] }
type Game = { id: number; date: string; text: string; short: string; time: string; name: string; opp: number | null; away: boolean; location: string | null }
type Host = {
  today: string
  phone: boolean
  opponents: { id: number; name: string }[]
  players: string[]
  games: Game[]
  channels: { id: number; name: string }[]
  back?: () => void
  view: (v: 'home' | 'make') => void
  close: () => void
  reload: () => Promise<void>
  save: (files: File[]) => Promise<string | void>
  post: (channel: string, files: File[]) => Promise<string>
  use: (name: string) => Promise<unknown>
}
declare global {
  interface Window {
    generalsGraphics?: Host
  }
}

const BUCKET = 'graphics'
const DAY = 86400
const oops = (error: { message: string } | null) => {
  if (error) throw new Error(error.message)
}

/** Saved graphics and the photo library, in the shape the maker expects. */
function store() {
  const sb = createClient()
  const watching: { name: string; tell: (s: Snap) => void; fail: () => void }[] = []

  const read = async (name: string): Promise<Snap> => {
    if (name === 'uploads') {
      const { data, error } = await sb.from('graphic_media').select('id, kind, name, cut, path, at').order('at')
      oops(error)
      const rows = data || []
      const links = new Map<string, string>()
      if (rows.length) {
        const signed = await sb.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path as string), DAY)
        oops(signed.error)
        signed.data?.forEach((s) => s.path && s.signedUrl && links.set(s.path, s.signedUrl))
      }
      return { docs: rows.filter((r) => links.has(r.path)).map((r) => ({ id: r.id, data: () => ({ kind: r.kind, name: r.name, cut: r.cut, asset: r.path, url: links.get(r.path) }) })) }
    }
    const { data, error } = await sb.from('graphics').select('id, name, tpl, state, at').order('at', { ascending: false }).limit(200)
    oops(error)
    return { docs: (data || []).map((r) => ({ id: r.id, data: () => ({ name: r.name, tpl: r.tpl, state: r.state, at: Number(r.at) }) })) }
  }

  const reload = async () => {
    await Promise.all(watching.map((w) => read(w.name).then(w.tell, w.fail)))
  }

  const db = {
    collection: (name: string) => ({
      onSnapshot: (tell: (s: Snap) => void, fail: () => void) => {
        watching.push({ name, tell, fail })
        read(name).then(tell, fail)
      },
    }),
    doc: (path: string) => {
      const [name, id] = path.split('/')
      const media = name === 'uploads'
      return {
        set: async (d: Doc) => {
          const { error } = media
            ? await sb.from('graphic_media').upsert({ id, kind: d.kind, name: d.name, cut: !!d.cut, path: d.asset, at: d.at })
            : await sb.from('graphics').upsert({ id, name: d.name, tpl: d.tpl, state: d.state, at: d.at })
          oops(error)
        },
        delete: async () => oops((await sb.from(media ? 'graphic_media' : 'graphics').delete().eq('id', id)).error),
      }
    },
  }
  const assets = {
    upload: async (blob: Blob) => {
      const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[blob.type]
      if (!ext) throw new Error('That kind of picture is not supported.')
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      oops((await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '604800' })).error)
      return { id: path }
    },
    delete: async (path: string) => oops((await sb.storage.from(BUCKET).remove([path])).error),
  }
  return { db, assets, reload }
}

/** Everything the maker can fill in for the coach. */
async function facts() {
  const sb = createClient()
  const today = localDate()
  const [opps, players, games, chats] = await Promise.all([
    sb.from('opponents').select('id, name, logo_url').order('name'),
    sb.from('profiles').select('full_name').eq('role', 'player').eq('is_active', true).eq('is_alumni', false).order('full_name'),
    sb.from('team_schedule').select('id, title, event_date, start_time, location, event_type, opponent_id, is_cancelled').gte('event_date', addDays(today, -21)).order('event_date').limit(300),
    sb.from('conversations').select('id, kind, title').in('kind', ['team', 'group']),
  ])
  if (opps.error) throw new Error(opps.error.message)
  const all = opps.data || []
  return {
    today,
    opponents: all.filter((o) => o.logo_url).map((o) => ({ id: o.id as number, name: o.name as string })),
    players: (players.data || []).map((p) => p.full_name as string),
    games: (games.data || [])
      .filter((g) => kindOf(g.event_type) === 'game' && !g.is_cancelled)
      .map((g) => ({ g, name: all.find((o) => o.id === g.opponent_id)?.name || opponentFromTitle(g.title) }))
      .filter((x): x is typeof x & { name: string } => !!x.name)
      .map(({ g, name }) => ({
        id: g.id as number,
        date: g.event_date as string,
        text: prettyDate(g.event_date, { weekday: 'short', month: 'long', day: 'numeric' }),
        short: g.event_date.slice(5).split('-').map(Number).join('/'),
        time: String(g.start_time || '').replace(/\s*[AP]M$/i, ''),
        name,
        opp: (g.opponent_id as number | null) ?? null,
        away: isAway(g.title, g.location),
        location: (g.location as string | null) ?? null,
      })),
    channels: (chats.data || [])
      .sort((a, b) => (a.kind === 'team' ? -1 : b.kind === 'team' ? 1 : (a.title || '').localeCompare(b.title || '')))
      .map((c) => ({ id: c.id as number, name: c.kind === 'team' ? '# everyone' : `# ${c.title || 'group'}` })),
  }
}

async function saveFiles(files: File[], phone: boolean) {
  if (phone && navigator.canShare?.({ files })) {
    await navigator.share({ files })
    return
  }
  for (const f of files) {
    const url = URL.createObjectURL(f)
    const a = document.createElement('a')
    a.href = url
    a.download = f.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
    await new Promise((r) => setTimeout(r, 250))
  }
  return files.length > 1 ? 'Downloaded all sizes.' : 'Downloaded.'
}

async function postFiles(channel: string, files: File[], me: string) {
  for (const file of files) {
    const f = await shrinkMedia(file)
    const path = `${channel}/${me}-${Date.now()}.${f.type === 'image/jpeg' ? 'jpg' : 'png'}`
    oops((await createClient().storage.from('chat-media').upload(path, f, { contentType: f.type })).error)
    const res = await callApi('/api/messages', { body: { conversation_id: Number(channel), body: '', attachment: { type: 'image', path, name: f.name, mime: f.type } } })
    if (!res.ok) throw new Error(res.error)
  }
  return 'Posted to chat.'
}

export default function GraphicsMaker({ me, onClose }: { me: string; onClose: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [bad, setBad] = useState(false)
  const [tries, setTries] = useState(0)
  const [making, setMaking] = useState(false)
  usePageLock(page)
  useBackClose(onClose)
  // a swipe back from a graphic goes to the templates first
  useBackClose(() => window.generalsGraphics?.back?.(), making)

  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])

  useEffect(() => {
    let off = false
    const { db, assets, reload } = store()
    const phone = matchMedia('(pointer: coarse)').matches
    facts().then(
      (f) => {
        if (off) return
        window.generalsGraphics = {
          ...f,
          phone,
          view: (v) => setMaking(v === 'make'),
          close: () => close.current(),
          reload,
          save: (files) => saveFiles(files, phone),
          post: (channel, files) => postFiles(channel, files, me),
          use: async (name) => (name === 'db' ? db : name === 'assets' ? assets : null),
        }
        setReady(true)
      },
      () => !off && setBad(true),
    )
    return () => {
      off = true
      delete window.generalsGraphics
    }
  }, [me, tries])

  return createPortal(
    <div ref={page} className="gen-page fixed inset-0 z-[95] bg-[#1558a2] flex flex-col" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {ready ? (
        <iframe src="/graphics/index.html" title="Graphics Maker" allow="web-share" className="w-full flex-1 min-h-0 border-0 block bg-white" />
      ) : (
        <>
          <div className="p-3 flex justify-end">
            <CloseX tone="dark" onClick={onClose} />
          </div>
          <div className="flex-1 flex items-center justify-center">
            {bad ? (
              <button
                type="button"
                onClick={() => {
                  setBad(false)
                  setTries((n) => n + 1)
                }}
                className="min-h-11 px-5 rounded-2xl bg-white text-sm font-extrabold text-[#1558a2] cursor-pointer"
              >
                Couldn&apos;t Load. Try Again
              </button>
            ) : (
              <div role="status" aria-label="Loading" className="w-9 h-9 rounded-full border-4 border-white/30 border-t-white animate-spin" />
            )}
          </div>
        </>
      )}
    </div>,
    document.body,
  )
}
