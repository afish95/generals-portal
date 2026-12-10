'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useOpponents } from '@/lib/opponents'
import { GRANT_TEAM, hitterLine, hittersOf, oppPas, teamLine, useScoutData, type GameSource, type GamesFilter, type HitterLine } from '@/lib/scoutStats'
import { catalogOf, type ReportDoc, type RowSort, type WidgetCtx, type WType } from './widgets'

export type ReportKind = 'offense' | 'defense' | 'pitching'
export const PRINT_KEY = 'generals.scout.printDoc'
export const uid = () => Math.random().toString(36).slice(2, 10)

const W = (type: WType, x: number, y: number, w: number, h: number, props: Record<string, unknown> = {}) => ({ id: uid(), type, x, y, w, h, props: { border: type !== 'title', ...props } })

/** Letter cardstock sheets of 3×5 pocket cards, four per sheet (SS, 2B, 3B, 1B, then LF, CF, RF), dashed cut lines. */
export function pocketSheets(): ReportDoc['pages'] {
  const spots = [
    [4, 2],
    [18, 2],
    [4, 22],
    [18, 22],
  ]
  const sheet = (pos: string[]) => ({
    id: uid(),
    size: 'letter' as const,
    landscape: false,
    widgets: pos.map((p, i) => ({ id: uid(), type: 'pocketcard' as const, x: spots[i][0], y: spots[i][1], w: 12, h: 20, props: { border: false, pos: p, link: `pocket` } })),
  })
  return [sheet(['SS', '2B', '3B', '1B']), sheet(['LF', 'CF', 'RF'])]
}

export function defaultDoc(kind: ReportKind): ReportDoc {
  if (kind === 'defense') {
    const rows = (from: number) => [W('legend', 0, 0, 44, 2, { border: false }), ...Array.from({ length: 4 }, (_, i) => W('posrow', 0, 2 + Math.round(i * 8), 44, 8, { slot: from + i, border: true, link: 'rows' }))]
    return {
      pages: [
        { id: uid(), size: 'letter', landscape: true, widgets: [W('title', 0, 0, 44, 3, { title: 'Defensive Positioning' }), W('posgrid', 0, 3, 44, 18), W('shortgame', 0, 22, 26, 11), W('text', 26, 22, 18, 11, { title: 'Notes' })] },
        { id: uid(), size: 'letter', landscape: true, widgets: rows(1) },
        { id: uid(), size: 'letter', landscape: true, widgets: rows(5) },
        { id: uid(), size: 'letter', landscape: true, widgets: [W('legend', 0, 0, 44, 2, { border: false }), W('posrow', 0, 2, 44, 8, { slot: 9, border: true, link: 'rows' })] },
        { id: uid(), size: 'card4x6', landscape: true, widgets: [W('posgrid', 0, 0, 24, 16, { font: 1, title: 'Positioning', hide: ['legend'] })] },
        ...pocketSheets(),
      ],
    }
  }
  if (kind !== 'offense') return { pages: [{ id: uid(), size: 'letter', landscape: false, widgets: [W('title', 0, 0, 34, 3, { title: 'Pitching Scouting' })] }] }
  return {
    pages: [
      {
        id: uid(),
        size: 'letter',
        landscape: false,
        widgets: [
          W('title', 0, 0, 34, 3, { title: 'Scouting Report · Offense' }),
          W('kpis', 0, 3, 34, 3),
          W('lineup', 0, 7, 34, 13),
          W('kbb', 0, 21, 17, 12),
          W('contact', 17, 21, 17, 12),
          W('last10', 0, 34, 34, 10),
        ],
      },
      {
        id: uid(),
        size: 'letter',
        landscape: false,
        widgets: [W('twostrike', 0, 0, 17, 11), W('chase', 17, 0, 17, 11), W('spray', 0, 12, 17, 13), W('swingmap', 17, 12, 17, 13), W('text', 0, 26, 34, 8, { title: 'Game Plan' })],
      },
    ],
  }
}

/** Saved layout for a report tab (one per report type). Edits stay local until Save. */
export function useReportDoc(kind: ReportKind) {
  const [doc, setDoc] = useState<ReportDoc | null>(null)
  const [state, setState] = useState<'saved' | 'saving' | 'dirty' | 'error'>('saved')
  const [loadKey, setLoadKey] = useState(0)
  useEffect(() => {
    let cancelled = false
    createClient()
      .from('scout_reports')
      .select('doc')
      .eq('kind', kind)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return
        const d = (data as { doc: ReportDoc } | null)?.doc
        setDoc(d?.pages?.length ? d : defaultDoc(kind))
        setState('saved')
      })
    return () => {
      cancelled = true
    }
  }, [kind, loadKey])
  /** Throw away unsaved changes: back to the last saved version (the default layout if never saved). */
  const revert = () => setLoadKey((k) => k + 1)
  useEffect(() => {
    if (state !== 'dirty') return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [state])
  const update = (fn: (d: ReportDoc) => ReportDoc) =>
    setDoc((d) => {
      if (!d) return d
      setState('dirty')
      return { ...d, ...fn(d) } // keep report-level settings (row order) when a change only returns pages
    })
  /** Save; `prep` can tidy the layout first (e.g. turn hitter names into lineup spots so it works for any team). */
  const save = async (prep?: (d: ReportDoc) => ReportDoc) => {
    if (!doc) return
    const next = prep ? prep(doc) : doc
    if (next !== doc) setDoc(next)
    setState('saving')
    const { error } = await createClient().from('scout_reports').upsert({ kind, doc: next, updated_at: new Date().toISOString() })
    setState(error ? 'error' : 'saved')
  }
  return { doc, update, save, state, revert }
}

/** exclude = game ids left out of this report; source = all games, only vs Grant, or only the opponent's other games */
export type Filters = { opp: number | null; games: GamesFilter; players: string[]; source?: GameSource; exclude?: string[]; byTeam?: Record<string, string[]> }
/** One set of filters for every report tab (team, games, hitters), remembered on this device */
const FKEY = 'generals.scout.filters'

export function useFilters(_kind?: ReportKind) {
  const [f, setF] = useState<Filters>({ opp: null, games: 'all', players: [] })
  useEffect(() => {
    try {
      const raw = localStorage.getItem(FKEY) ?? localStorage.getItem('generals.scout.offense') ?? localStorage.getItem('generals.scout.defense')
      if (raw) setF(JSON.parse(raw))
    } catch {}
    // Another report tab changed the filters: follow it
    const on = (e: StorageEvent) => {
      if (e.key === FKEY && e.newValue) {
        try {
          setF(JSON.parse(e.newValue))
        } catch {}
      }
    }
    window.addEventListener('storage', on)
    return () => window.removeEventListener('storage', on)
  }, [])
  const set = (patch: Partial<Filters>) =>
    setF((cur) => {
      const next = { ...cur, ...patch, byTeam: { ...(cur.byTeam || {}) } }
      // Hitters are kept per team: switching teams brings back that team's picks
      if ('opp' in patch && patch.opp !== cur.opp && !('players' in patch)) next.players = next.opp != null ? next.byTeam[String(next.opp)] ?? [] : []
      if (next.opp != null) next.byTeam[String(next.opp)] = next.players
      try {
        localStorage.setItem(FKEY, JSON.stringify(next))
      } catch {}
      return next
    })
  return [f, set] as const
}

/** Hitters saved per team in the database (the report's Save button), shared by every tab and device */
export function useSavedLineups() {
  const [saved, setSaved] = useState<Record<string, string[]> | null>(null)
  useEffect(() => {
    createClient()
      .from('scout_lineups')
      .select('opp_id, players')
      .then(({ data }) => setSaved(Object.fromEntries(((data as { opp_id: number; players: string[] }[]) || []).map((r) => [String(r.opp_id), r.players]))))
  }, [])
  const saveLineup = async (opp: number, players: string[]) => {
    const { error } = await createClient().from('scout_lineups').upsert({ opp_id: opp, players, updated_at: new Date().toISOString() })
    if (!error) setSaved((s) => ({ ...(s || {}), [String(opp)]: players }))
    return !error
  }
  return { saved, saveLineup }
}

/** Everything a widget needs: per-hitter lines for the chosen team/games plus the picked hitters. */
export function useWidgetCtx(f: Filters, rowSort: RowSort = 'lineup') {
  const opps = useOpponents()
  const { data, loading } = useScoutData(f.opp, f.games, { source: f.source, exclude: f.exclude })
  const hitters = useMemo(() => hittersOf(data), [data])
  const lines = useMemo(() => {
    const m = new Map<string, HitterLine>()
    if (!data) return m
    const pas = oppPas(data)
    for (const h of hitters) m.set(h.name, hitterLine(h.name, pas, data))
    return m
  }, [data, hitters])
  const team = useMemo(() => (data ? teamLine(data) : null), [data])
  const oppName = f.opp === GRANT_TEAM ? 'Grant' : f.opp ? opps.get(f.opp)?.name ?? '' : 'Pick a team'
  const nGames = data?.games.length ?? 0
  const selected = f.players.filter((p) => lines.has(p))
  const surname = (n: string) => (n.startsWith('#') ? '~' : '') + (n.split(' ').slice(-1)[0] || '').toLowerCase()
  const rowOrder =
    rowSort === 'name'
      ? [...selected].sort((a, b) => surname(a).localeCompare(surname(b)) || a.localeCompare(b))
      : rowSort === 'jersey'
        ? [...selected].sort((a, b) => (Number(lines.get(a)?.jersey) || 999) - (Number(lines.get(b)?.jersey) || 999))
        : selected
  const ctx: WidgetCtx = {
    teamName: oppName,
    gamesLabel: data ? (f.opp === GRANT_TEAM ? `${data.games.length} game${data.games.length === 1 ? '' : 's'}${f.games === 'all' ? '' : ` (last ${f.games})`}` : gamesLabelOf(data.games, f.games)) : '',
    selected,
    rowOrder,
    lines,
    team,
  }
  return { ctx, hitters, loading, data }
}

/** "5 games: 3 vs Grant, 2 other" / "3 games vs Grant" / "2 other games" (+ "last N"). */
function gamesLabelOf(games: { grant_game?: boolean | null }[], last: Filters['games']) {
  const n = games.length
  const ours = games.filter((g) => g.grant_game !== false).length
  const other = n - ours
  const base = !other ? `${n} game${n === 1 ? '' : 's'} vs Grant` : !ours ? `${n} other game${n === 1 ? '' : 's'}` : `${n} games: ${ours} vs Grant, ${other} other`
  return base + (last === 'all' ? '' : ` (last ${last})`)
}

export { catalogOf }
