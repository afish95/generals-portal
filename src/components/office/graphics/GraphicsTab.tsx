'use client'

// Coach Office → Content → Graphics: pick a template, tweak it, then download, share or post it to a chat.

import { useBackClose } from '@/lib/backNav'
import LoadRetry from '@/components/LoadRetry'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, Download, MessageSquare, Share2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { callApi } from '@/lib/api'
import { inputClass } from '@/components/ui'
import { useProfile } from '@/components/shell/AppShell'
import { prettyDate, localDate } from '@/lib/training'
import { ALL_METRICS, embedImage, fmtVal, metricDef, PERIOD_LABEL, unitOf, useGraphicsData, type GfxData, type Period } from './data'
import {
  ACCENTS,
  board,
  ClassCupArt,
  ClubArt,
  FinalScoreArt,
  GameDayArt,
  LeaderboardArt,
  MilestoneArt,
  newPrs,
  PlayerCardArt,
  PrBoardArt,
  seasonsIn,
  SEASON_LABEL,
  StatLeadersArt,
  type Accent,
} from './templates'
import type { SeasonType } from '@/lib/gcStats'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Opts = Record<string, any>
type Tpl = {
  id: string
  name: string
  blurb: string
  square?: boolean
  defaults: (d: GfxData) => Opts
  Art: (p: { d: GfxData; o: Opts; extra?: any }) => React.ReactElement
  Controls: (p: { d: GfxData; o: Opts; set: (k: string, v: any) => void }) => React.ReactElement
}

// ----- small controls -----
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[11px] font-extrabold uppercase tracking-wide text-slate-500 mb-1">{label}</span>
      {children}
    </label>
  )
}
function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </Field>
  )
}
function Txt({ label, value, onChange, placeholder, area }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; area?: boolean }) {
  return (
    <Field label={label}>
      {area ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={3} className={inputClass} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={inputClass} />
      )}
    </Field>
  )
}
function AccentPick({ value, onChange }: { value: Accent; onChange: (a: Accent) => void }) {
  return (
    <Field label="Accent">
      <div className="flex gap-2">
        {(Object.keys(ACCENTS) as Accent[]).map((a) => (
          <button key={a} type="button" onClick={() => onChange(a)} aria-label={a} className={`gen-hit w-9 h-9 rounded-full border-4 cursor-pointer ${value === a ? 'border-slate-900' : 'border-white shadow'}`} style={{ background: ACCENTS[a] }} />
        ))}
      </div>
    </Field>
  )
}
const metricOptions = (): [string, string][] => ALL_METRICS.map((m) => [m.key, `${m.side === 'pitchers' ? 'Pitching' : 'Hitting'} · ${m.label}`])
const periodOptions = (): [string, string][] => (['week', '30d', 'all'] as Period[]).map((p) => [p, PERIOD_LABEL[p]])

// ----- templates -----
const USE_KEY = 'generals.gfx.used'
const TOP_TEMPLATES = ['leaderboard', 'prs', 'gameday', 'final']
const TEMPLATES: Tpl[] = [
  {
    id: 'leaderboard',
    name: 'Weekly Leaderboard',
    blurb: 'Top 10 in any training stat, with podium badges and Savant percentiles.',
    defaults: () => ({ metric: 'mound_velo', period: 'week', count: 10, accent: 'blue', title: '' }),
    Art: ({ d, o }) => <LeaderboardArt d={d} o={o as any} />,
    Controls: ({ o, set }) => (
      <>
        <Pick label="Stat" value={o.metric} onChange={(v) => set('metric', v)} options={metricOptions()} />
        <Pick label="Time" value={o.period} onChange={(v) => set('period', v)} options={periodOptions()} />
        <Pick label="Show" value={String(o.count)} onChange={(v) => set('count', Number(v))} options={[['5', 'Top 5'], ['8', 'Top 8'], ['10', 'Top 10']]} />
        <Txt label="Title (optional)" value={o.title} onChange={(v) => set('title', v)} placeholder={metricDef(o.metric).label} />
        <AccentPick value={o.accent} onChange={(v) => set('accent', v)} />
      </>
    ),
  },
  {
    id: 'prs',
    name: 'PR Board',
    blurb: 'Every personal record set this week, ranked by how elite it is.',
    defaults: () => ({ accent: 'gold', title: '' }),
    Art: ({ d, o }) => <PrBoardArt d={d} o={o as any} />,
    Controls: ({ o, set }) => (
      <>
        <Txt label="Title (optional)" value={o.title} onChange={(v) => set('title', v)} placeholder="PR Board" />
        <AccentPick value={o.accent} onChange={(v) => set('accent', v)} />
      </>
    ),
  },
  {
    id: 'card',
    name: 'Savant Player Card',
    blurb: 'A player’s training percentiles in Baseball Savant red and blue, with an OVR score.',
    defaults: (d) => {
      const top = board(d.lb.all, metricDef('mound_velo'))[0]
      return { player: top?.athlete_id || d.players[0]?.id || '', side: 'pitchers', period: 'all', accent: 'red' }
    },
    Art: ({ d, o }) => <PlayerCardArt d={d} o={o as any} />,
    Controls: ({ d, o, set }) => (
      <>
        <Pick label="Player" value={o.player} onChange={(v) => set('player', v)} options={d.players.map((p) => [p.id, p.full_name])} />
        <Pick label="Side" value={o.side} onChange={(v) => set('side', v)} options={[['pitchers', 'Pitching'], ['hitters', 'Hitting']]} />
        <Pick label="Time" value={o.period} onChange={(v) => set('period', v)} options={periodOptions()} />
        <AccentPick value={o.accent} onChange={(v) => set('accent', v)} />
      </>
    ),
  },
  {
    id: 'leaders',
    name: 'Game Stat Leaders',
    blurb: 'Season leaders in AVG, OPS, RBI, SB, ERA and K from GameChanger.',
    defaults: (d) => ({ season: seasonsIn(d.lines)[0]?.[0] || '', accent: 'cyan' }),
    Art: ({ d, o }) => <StatLeadersArt d={d} o={o as any} />,
    Controls: ({ d, o, set }) => (
      <>
        <Pick label="Season" value={o.season} onChange={(v) => set('season', v)} options={seasonsIn(d.lines).map(([k, s]) => [k, `${s.year} ${SEASON_LABEL[s.type as SeasonType]}`])} />
        <AccentPick value={o.accent} onChange={(v) => set('accent', v)} />
      </>
    ),
  },
  {
    id: 'milestone',
    name: 'Milestone Unlocked',
    blurb: 'Celebrate a PR or a club: one giant number, game-style.',
    square: true,
    defaults: (d) => {
      const pr = newPrs(d)[0]
      const m = pr?.m ?? metricDef('mound_velo')
      const r = pr?.row ?? board(d.lb.all, m)[0]
      return { name: r?.full_name || 'Player Name', headline: 'New PR', value: r ? fmtVal(m, r.value) : '90', unit: unitOf(m) || 'mph', stat: m.label, sub: `Milestone unlocked · ${prettyDate(localDate(), { month: 'short', day: 'numeric' })}`, accent: 'gold', player: r?.athlete_id || '', metric: m.key }
    },
    Art: ({ d, o }) => <MilestoneArt d={d} o={o as any} />,
    Controls: ({ d, o, set }) => {
      const fill = (player: string, metric: string) => {
        const m = metricDef(metric)
        const r = board(d.lb.all, m).find((x) => x.athlete_id === player)
        const p = d.players.find((x) => x.id === player)
        set('player', player)
        set('metric', metric)
        if (p) set('name', p.full_name)
        set('stat', m.label)
        set('unit', unitOf(m))
        if (r) set('value', fmtVal(m, r.value))
      }
      return (
        <>
          <Pick label="Fill From Player" value={o.player} onChange={(v) => fill(v, o.metric)} options={[['', 'Choose…'], ...d.players.map((p) => [p.id, p.full_name] as [string, string])]} />
          <Pick label="Their Best In" value={o.metric} onChange={(v) => fill(o.player, v)} options={metricOptions()} />
          <Txt label="Headline" value={o.headline} onChange={(v) => set('headline', v)} placeholder="New PR / 90 MPH Club / 1,000 Throws" />
          <div className="grid grid-cols-2 gap-2">
            <Txt label="Number" value={o.value} onChange={(v) => set('value', v)} />
            <Txt label="Unit" value={o.unit} onChange={(v) => set('unit', v)} />
          </div>
          <Txt label="Name" value={o.name} onChange={(v) => set('name', v)} />
          <Txt label="Stat Line" value={o.stat} onChange={(v) => set('stat', v)} />
          <Txt label="Top Line" value={o.sub} onChange={(v) => set('sub', v)} />
          <AccentPick value={o.accent} onChange={(v) => set('accent', v)} />
        </>
      )
    },
  },
  {
    id: 'gameday',
    name: 'Game Day',
    blurb: 'Matchup poster from the schedule: logos, first pitch, location, arrive time.',
    defaults: (d) => {
      const today = localDate()
      const g = d.games.find((x) => x.event_date >= today) ?? d.games[d.games.length - 1]
      return { game: g ? String(g.id) : '', accent: 'red', note: 'Pack the stands' }
    },
    Art: ({ d, o, extra }) => <GameDayArt d={d} o={o as any} oppLogo={extra?.oppLogo ?? null} />,
    Controls: ({ d, o, set }) => (
      <>
        <Pick label="Game" value={o.game} onChange={(v) => set('game', v)} options={d.games.map((g) => [String(g.id), `${prettyDate(g.event_date, { month: 'short', day: 'numeric' })} · ${g.title}`])} />
        <Txt label="Bottom Line" value={o.note} onChange={(v) => set('note', v)} placeholder="Pack the stands" />
        <AccentPick value={o.accent} onChange={(v) => set('accent', v)} />
      </>
    ),
  },
  {
    id: 'final',
    name: 'Final Score',
    blurb: 'Postgame result with W/L badge and three standouts.',
    square: true,
    defaults: (d) => {
      const today = localDate()
      const past = d.games.filter((x) => x.event_date <= today)
      const g = past[past.length - 1]
      const opp = g?.opponent_id ? d.opponents.get(g.opponent_id)?.name : g?.title.replace(/^.*?(vs\.?|@)\s*/i, '')
      return { opp: opp || 'Opponent', us: '7', them: '3', date: g ? prettyDate(g.event_date, { weekday: 'short', month: 'short', day: 'numeric' }) : 'Final', lines: 'J. Fisher: 6 IP, 9 K\nC. Broadfoot: 3-for-4, 2B, 3 RBI\nDefense: zero errors', accent: 'green' }
    },
    Art: ({ d, o }) => <FinalScoreArt d={d} o={o as any} />,
    Controls: ({ o, set }) => (
      <>
        <Txt label="Opponent" value={o.opp} onChange={(v) => set('opp', v)} />
        <div className="grid grid-cols-2 gap-2">
          <Txt label="Generals" value={o.us} onChange={(v) => set('us', v.replace(/\D/g, ''))} />
          <Txt label="Them" value={o.them} onChange={(v) => set('them', v.replace(/\D/g, ''))} />
        </div>
        <Txt label="Date Line" value={o.date} onChange={(v) => set('date', v)} />
        <Txt label="Standouts (one per line, up to 3)" value={o.lines} onChange={(v) => set('lines', v)} area />
        <AccentPick value={o.accent} onChange={(v) => set('accent', v)} />
      </>
    ),
  },
  {
    id: 'cup',
    name: 'Class Cup Standings',
    blurb: 'Which class is winning the daily-points race, week or season.',
    square: true,
    defaults: () => ({ period: 'week', accent: 'purple' }),
    Art: ({ d, o }) => <ClassCupArt d={d} o={o as any} />,
    Controls: ({ o, set }) => (
      <>
        <Pick label="Standings" value={o.period} onChange={(v) => set('period', v)} options={[['week', 'This Week'], ['season', 'Season']]} />
        <AccentPick value={o.accent} onChange={(v) => set('accent', v)} />
      </>
    ),
  },
  {
    id: 'club',
    name: 'Velo Club',
    blurb: 'Everyone at or past a number: 80 MPH Club, 90 MPH Exit Velo, sub-4.3 to 1st.',
    defaults: () => ({ metric: 'mound_velo', threshold: '80', period: 'all', accent: 'green', title: '' }),
    Art: ({ d, o }) => <ClubArt d={d} o={o as any} />,
    Controls: ({ o, set }) => (
      <>
        <Pick label="Stat" value={o.metric} onChange={(v) => set('metric', v)} options={metricOptions()} />
        <Txt label={metricDef(o.metric).lowerIsBetter ? 'At or Under' : 'At or Over'} value={o.threshold} onChange={(v) => set('threshold', v.replace(/[^\d.]/g, ''))} />
        <Pick label="Time" value={o.period} onChange={(v) => set('period', v)} options={periodOptions()} />
        <Txt label="Title (optional)" value={o.title} onChange={(v) => set('title', v)} placeholder={`${o.threshold} Club`} />
        <AccentPick value={o.accent} onChange={(v) => set('accent', v)} />
      </>
    ),
  },
]

// ----- SVG → PNG -----
async function toPng(svg: SVGSVGElement, w: number, h: number): Promise<Blob> {
  const xml = new XMLSerializer().serializeToString(svg)
  const img = new Image()
  img.decoding = 'sync'
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Could not draw the graphic'))
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml)
  })
  await new Promise((r) => setTimeout(r, 150)) // Safari: let embedded images settle
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.drawImage(img, 0, 0, w, h)
  await new Promise((r) => setTimeout(r, 60))
  ctx.clearRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  return await new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), 'image/png'))
}

type Channel = { id: number; kind: string; title: string | null }

export default function GraphicsTab() {
  const { d, error: gfxError, retry: gfxRetry } = useGraphicsData()
  const { profile } = useProfile()
  const [open, setOpen] = useState<Tpl | null>(null)
  useBackClose(() => setOpen(null), !!open)
  const [o, setO] = useState<Opts>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [channels, setChannels] = useState<Channel[]>([])
  const [channel, setChannel] = useState('')
  const [oppLogo, setOppLogo] = useState<string | null>(null)
  const art = useRef<HTMLDivElement>(null)

  useEffect(() => {
    createClient()
      .from('conversations')
      .select('id, kind, title')
      .in('kind', ['team', 'group'])
      .order('kind', { ascending: false })
      .then(({ data }) => {
        const list = ((data as Channel[]) || []).sort((a, b) => (a.kind === 'team' ? -1 : b.kind === 'team' ? 1 : (a.title || '').localeCompare(b.title || '')))
        setChannels(list)
        if (list[0]) setChannel(String(list[0].id))
      })
  }, [])

  // Game Day: embed the opponent's logo so it survives the PNG export
  const gameOpp = open?.id === 'gameday' && d ? d.games.find((g) => String(g.id) === o.game) : undefined
  // Served through our own /api/opponent-logo so the browser may draw it into the PNG
  const oppUrl = gameOpp?.opponent_id && d?.opponents.get(gameOpp.opponent_id)?.logo_url ? `/api/opponent-logo?id=${gameOpp.opponent_id}` : null
  useEffect(() => {
    setOppLogo(null)
    if (oppUrl) embedImage(oppUrl).then(setOppLogo)
  }, [oppUrl])

  const choose = (t: Tpl) => {
    if (!d) return
    try {
      const used = JSON.parse(localStorage.getItem(USE_KEY) || '{}') as Record<string, number>
      used[t.id] = (used[t.id] || 0) + 1
      localStorage.setItem(USE_KEY, JSON.stringify(used))
    } catch {}
    setO(t.defaults(d))
    setOpen(t)
    setMsg(null)
    window.scrollTo({ top: 0 })
  }
  const set = (k: string, v: unknown) => setO((x) => ({ ...x, [k]: v }))
  const size = open?.square ? [1080, 1080] : [1080, 1350]
  const fileName = `generals-${open?.id || 'graphic'}-${localDate()}.png`

  const render = async () => {
    const svg = art.current?.querySelector('svg')
    if (!svg) throw new Error('Nothing to export')
    return toPng(svg as SVGSVGElement, size[0], size[1])
  }
  const run = async (what: string, fn: () => Promise<string | void>) => {
    setBusy(what)
    setMsg(null)
    try {
      const r = await fn()
      if (r) setMsg(r)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMsg((e as Error).message)
    }
    setBusy(null)
  }
  const download = () =>
    run('download', async () => {
      const blob = await render()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    })
  const share = () =>
    run('share', async () => {
      const blob = await render()
      const file = new File([blob], fileName, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Generals Baseball' })
        return
      }
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank')
      return 'Sharing isn’t available here, so the image opened in a new tab.'
    })
  const post = () =>
    run('post', async () => {
      if (!channel || !profile) return 'Pick a chat first.'
      const blob = await render()
      const path = `${channel}/${profile.id}-${Date.now()}.png`
      const { error } = await createClient().storage.from('chat-media').upload(path, blob, { contentType: 'image/png' })
      if (error) return error.message
      const res = await callApi('/api/messages', { body: { conversation_id: Number(channel), body: '', attachment: { type: 'image', path, name: fileName, mime: 'image/png' } } })
      if (!res.ok) return res.error
      const ch = channels.find((c) => String(c.id) === channel)
      return `Posted to ${ch?.kind === 'team' ? '# everyone' : `# ${ch?.title || 'chat'}`}.`
    })

  // Hick's law: show the 4 templates this coach uses most (first visit: the weekly staples); the rest sit behind More Templates
  const [showAll, setShowAll] = useState(false)
  const gallery = useMemo(() => {
    let used: Record<string, number> = {}
    try {
      used = JSON.parse(localStorage.getItem(USE_KEY) || '{}')
    } catch {}
    const rank = (t: Tpl) => (used[t.id] || 0) * 10 + (TOP_TEMPLATES.includes(t.id) ? 5 - TOP_TEMPLATES.indexOf(t.id) : 0)
    return [...TEMPLATES].sort((a, b) => rank(b) - rank(a))
  }, [open])

  if (!d && gfxError) return <LoadRetry what="stats for your graphics" onRetry={gfxRetry} className="my-6" />
  if (!d)
    return (
      <div className="py-16 text-center text-sm font-bold text-slate-400">
        <div className="w-8 h-8 mx-auto mb-3 rounded-full border-4 border-slate-200 border-t-[#1746b8] animate-spin" />
        Loading stats for your graphics…
      </div>
    )

  if (open)
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => setOpen(null)} className="inline-flex items-center gap-1 text-sm font-extrabold text-[#1746b8] cursor-pointer">
          <ChevronLeft className="w-4 h-4" /> All Templates
        </button>
        <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
          <div ref={art} className="rounded-3xl overflow-hidden shadow-xl bg-slate-950 max-w-[560px] w-full mx-auto [&_svg]:w-full [&_svg]:h-auto [&_svg]:block">
            <open.Art d={d} o={o} extra={{ oppLogo }} />
          </div>
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-black text-slate-900">{open.name}</h2>
              <p className="text-xs font-semibold text-slate-500">{open.blurb}</p>
            </div>
            <div className="space-y-3">
              <open.Controls d={d} o={o} set={set} />
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={download} disabled={!!busy} className="h-11 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
                  <Download className="w-4 h-4" /> {busy === 'download' ? 'Saving…' : 'Download'}
                </button>
                <button type="button" onClick={share} disabled={!!busy} className="h-11 rounded-2xl bg-slate-900 text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
                  <Share2 className="w-4 h-4" /> {busy === 'share' ? 'Preparing…' : 'Share'}
                </button>
              </div>
              <div className="flex gap-2">
                <select value={channel} onChange={(e) => setChannel(e.target.value)} className={inputClass} aria-label="Chat to post in">
                  {channels.map((c) => (
                    <option key={c.id} value={c.id}>{c.kind === 'team' ? '# everyone' : `# ${c.title || 'group'}`}</option>
                  ))}
                </select>
                <button type="button" onClick={post} disabled={!!busy || !channel} className="h-11 px-4 shrink-0 rounded-2xl bg-white border border-slate-200 text-slate-900 text-sm font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
                  <MessageSquare className="w-4 h-4" /> {busy === 'post' ? 'Posting…' : 'Post'}
                </button>
              </div>
              {msg && <p className="text-xs font-bold text-slate-600">{msg}</p>}
              <p className="text-[11px] font-semibold text-slate-400">{size[0]} × {size[1]} PNG · {open.square ? 'square for feeds' : 'portrait for Instagram and stories'}</p>
            </div>
          </div>
        </div>
      </div>
    )

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-black text-slate-900">Graphics</h2>
        <p className="text-xs font-semibold text-slate-500">Live from your stats. Tap a template, tweak it, then download, share or post it to a chat.</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        {(showAll ? gallery : gallery.slice(0, 4)).map((t) => (
          <button key={t.id} type="button" onClick={() => choose(t)} className="text-left rounded-3xl bg-white border border-slate-200 shadow-xs overflow-hidden cursor-pointer hover:shadow-md transition">
            <div className="bg-slate-950 [&_svg]:w-full [&_svg]:h-auto [&_svg]:block pointer-events-none">
              <t.Art d={d} o={t.defaults(d)} />
            </div>
            <div className="p-3">
              <div className="text-sm font-black text-slate-900">{t.name}</div>
              <div className="text-[11px] font-semibold text-slate-500 leading-snug">{t.blurb}</div>
            </div>
          </button>
        ))}
      </div>
      {gallery.length > 4 && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="w-full min-h-11 rounded-2xl bg-white border border-slate-200 text-sm font-extrabold text-[#1746b8] cursor-pointer">
          {showAll ? 'Fewer Templates' : `More Templates (${gallery.length - 4})`}
        </button>
      )}
    </div>
  )
}
