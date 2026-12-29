'use client'

import { slideTab } from '@/lib/tabSlide'
import GlassTabBar from '@/components/shell/GlassTabBar'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { House, MessageCircle, Calendar, Target, TrendingUp, LayoutGrid, ClipboardList, Eye, X, CalendarDays, UserRound, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { createClient, READ_ONLY_EVENT, setReadOnlyMode } from '@/lib/supabase'
import type { Profile } from '@/lib/training'
import { PrCelebrationHost } from '@/components/training/PrCelebration'
import ThoughtPopup from '@/components/ThoughtPopup'
import NotificationPrompt from '@/components/NotificationPrompt'
import { PlayerCardHost } from '@/components/player/PlayerCardHost'
import PullToRefresh from '@/components/PullToRefresh'
import AppUpdate from './AppUpdate'
import NavProgress from '@/components/motion/NavProgress'
import { installFeedback } from '@/lib/feedback'
import OfflineStatus, { signOutSafely } from '@/components/OfflineStatus'
import { isOnline, lastUser, startOffline } from '@/lib/offline'
import { warmParts } from '@/lib/part'

export type ViewAs = {
  /** True while a coach is previewing the app as a player (read-only) */
  active: boolean
  /** The signed-in coach, even while viewing as a player */
  realProfile: Profile
  players: Profile[]
  /** Which preview: the player's own app, or their parent's app */
  mode: 'player' | 'parent'
  start: (playerId: string, mode?: 'player' | 'parent') => void
  exit: () => void
}
/** Sub-page tabs a page shows in the desktop top bar (coach desktop layout) */
export type Subnav = { tabs: { key: string; label: string }[]; active: string; onChange: (key: string) => void }
/** For parent accounts: the players they follow and which one is showing */
export type Family = { kids: Profile[]; child: Profile | null; pick: (id: string) => void }
type ShellContext = { profile: Profile; isCoach: boolean; isStaff: boolean; isParent: boolean; family: Family; viewAs: ViewAs; setSubnav: (s: Subnav | null) => void }
const KID_KEY = 'generals.child'
const PARENT_PATHS = ['/calendar', '/family', '/messages', '/other']
// Staff coaches (everyone but the head coaches) get the schedule, the day plan, their RSVPs and Stats
const STAFF_PATHS = ['/calendar', '/stats', '/messages', '/other', '/arsenal']
const VIEW_KEY = 'generals.viewAs'
const MODE_KEY = 'generals.viewAsMode'
/** Stand-in id for the parent preview (owns no data, so Messages shows empty) */
const PREVIEW_PARENT_ID = '00000000-0000-0000-0000-000000000000'
const PROFILE_COLS = 'id, username, full_name, role, position_group, grad_year, is_active, is_demo, has_login, coach_access, is_alumni'
const ProfileContext = createContext<ShellContext | null>(null)

let lastUnreadCheck = 0

export function useProfile(): ShellContext {
  const ctx = useContext(ProfileContext)
  if (!ctx) throw new Error('useProfile must be used inside AppShell')
  return ctx
}

const PLAYER_TABS = [
  { href: '/', label: 'Home', icon: House },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
  { href: '/training', label: 'Training', icon: Target },
  { href: '/stats', label: 'Stats', icon: TrendingUp },
  { href: '/other', label: 'Other', icon: LayoutGrid },
]
const PARENT_TABS = [
  { href: '/', label: 'Home', icon: House },
  { href: '/calendar', label: 'Schedule', icon: CalendarDays },
  { href: '/family', label: 'My Player', icon: UserRound },
  { href: '/other', label: 'Other', icon: LayoutGrid },
]
const STAFF_TABS = [
  { href: '/', label: 'Home', icon: House },
  { href: '/calendar', label: 'Schedule', icon: Calendar },
  { href: '/stats', label: 'Stats', icon: TrendingUp },
  { href: '/other', label: 'Other', icon: LayoutGrid },
]
const COACH_TABS = [
  { href: '/', label: 'Home', icon: House },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
  { href: '/office', label: 'Office', icon: ClipboardList },
  { href: '/stats', label: 'Stats', icon: TrendingUp },
  { href: '/other', label: 'Other', icon: LayoutGrid },
]

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'inactive'>('loading')

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    const load = async () => {
      startOffline()
      // The sign-in stored on this phone is enough to open the app. A slow or failing server check (busy database)
      // must never sign anyone out; only an explicit "this sign-in is no good" from the server does (checked below, in the background).
      const { data: { session }, error: sErr } = await supabase.auth.getSession()
      // A renewal that failed because the network/server was slow (not a 4xx "bad token") keeps the person in
      const transient = !!sErr && !((sErr as { status?: number }).status && (sErr as { status: number }).status >= 400 && (sErr as { status: number }).status < 500)
      // Offline: the sign-in can't be checked (and an expired token can't refresh), so use the last signed-in person while their session is still stored
      const stored = typeof document !== 'undefined' && document.cookie.includes('-auth-token')
      const uid = session?.user?.id ?? (stored && (!isOnline() || transient) ? lastUser() : null)
      if (!uid) {
        router.replace('/login')
        return
      }
      supabase.auth.getUser().then(({ data: u, error }) => {
        const status = (error as { status?: number } | null)?.status
        if (!cancelled && !u.user && (status === 401 || status === 403)) router.replace('/login')
      })
      const { data } = await supabase
        .from('profiles')
        .select(PROFILE_COLS)
        .eq('id', uid)
        .single()
      if (cancelled) return
      if (!data || !data.is_active) {
        setStatus('inactive')
        return
      }
      setProfile(data as Profile)
      setStatus('ready')
    }
    load()
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') router.replace('/login')
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [router])

  // Offline: once signed in and online, have the service worker save every main screen so the app opens without a connection
  // Big tools and reports download in the background once the first screen is up
  useEffect(() => {
    if (status === 'ready') warmParts()
  }, [status])
  useEffect(() => {
    if (status !== 'ready' || !isOnline() || !('serviceWorker' in navigator)) return
    const t = setTimeout(() => {
      navigator.serviceWorker.ready
        .then((reg) => reg.active?.postMessage({ type: 'warm', urls: ['/', '/calendar', '/training', '/stats', '/other', '/messages', '/office', '/benchmark', '/family', '/login'] }))
        .catch(() => {})
    }, 4000)
    return () => clearTimeout(t)
  }, [status])

  // ----- Parent accounts: the players they follow -----
  const realIsParent = profile?.role === 'parent'
  const [kids, setKids] = useState<Profile[]>([])
  const [childId, setChildId] = useState<string | null>(null)
  useEffect(() => {
    if (!realIsParent || !profile) return
    const supabase = createClient()
    supabase
      .from('player_guardians')
      .select('player_id')
      .eq('guardian_id', profile.id)
      .then(async ({ data }) => {
        const ids = ((data as { player_id: string }[]) || []).map((g) => g.player_id)
        if (!ids.length) return setKids([])
        const { data: ps } = await supabase.from('profiles').select(PROFILE_COLS).in('id', ids).eq('is_active', true).order('full_name')
        const list = (ps as Profile[]) || []
        setKids(list)
        let saved: string | null = null
        try {
          saved = localStorage.getItem(KID_KEY)
        } catch {}
        setChildId(list.find((k) => k.id === saved)?.id || list[0]?.id || null)
      })
  }, [realIsParent, profile])
  const pickChild = useCallback((id: string) => {
    setChildId(id)
    try {
      localStorage.setItem(KID_KEY, id)
    } catch {}
  }, [])

  // ----- Coach "view as player" (read-only preview) -----
  const realIsCoach = profile?.role === 'coach'
  // Coach Office tabs join that background download, so they open offline too
  const usesOffice = realIsCoach && profile?.coach_access !== 'staff'
  useEffect(() => {
    if (usesOffice) import('@/components/office/parts').catch(() => {})
  }, [usesOffice])
  const [viewAsId, setViewAsId] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'player' | 'parent'>('player')
  const [viewed, setViewed] = useState<Profile | null>(null)
  const [players, setPlayers] = useState<Profile[]>([])
  const [toast, setToast] = useState(false)
  useEffect(() => installFeedback(), [])
  const [subnav, setSubnav] = useState<Subnav | null>(null)

  useEffect(() => {
    if (!realIsCoach) return
    try {
      setViewAsId(sessionStorage.getItem(VIEW_KEY))
      setViewMode(sessionStorage.getItem(MODE_KEY) === 'parent' ? 'parent' : 'player')
    } catch {}
    createClient()
      .from('profiles')
      .select(PROFILE_COLS)
      .eq('role', 'player')
      .eq('is_active', true)
      .order('full_name')
      .then(({ data }) => setPlayers((data as Profile[]) || []))
  }, [realIsCoach])

  useEffect(() => {
    if (!viewAsId) {
      setViewed(null)
      return
    }
    const found = players.find((p) => p.id === viewAsId)
    if (found) setViewed(found)
    else if (players.length) {
      // That player is gone or inactive: fall back to the coach view
      setViewAsId(null)
      try {
        sessionStorage.removeItem(VIEW_KEY)
      } catch {}
    }
  }, [viewAsId, players])

  const viewing = !!(realIsCoach && viewAsId && viewed)
  const parentPreview = viewing && viewMode === 'parent'
  const isParent = realIsParent || parentPreview
  const famKids = parentPreview && viewed ? [viewed] : kids
  const child = parentPreview ? viewed : kids.find((k) => k.id === childId) || null
  const shown: Profile | null =
    parentPreview && viewed
      ? { ...viewed, id: PREVIEW_PARENT_ID, role: 'parent', username: 'parent', full_name: `${viewed.full_name.split(' ')[0]}’s Parent` }
      : viewing && viewed
        ? viewed
        : profile
  useEffect(() => {
    if (isParent && pathname !== '/' && !PARENT_PATHS.some((p) => pathname.startsWith(p))) router.replace('/')
  }, [isParent, pathname, router])
  // Staff coaches are limited to their screens, except while previewing a player/parent (read-only)
  const staffOnly = realIsCoach && profile?.coach_access === 'staff' && !viewing
  useEffect(() => {
    if (staffOnly && pathname !== '/' && !STAFF_PATHS.some((p) => pathname.startsWith(p))) router.replace('/')
  }, [staffOnly, pathname, router])
  // Must be set before any child creates a database client
  setReadOnlyMode(viewing)

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const onBlocked = () => {
      setToast(true)
      clearTimeout(t)
      t = setTimeout(() => setToast(false), 2200)
    }
    window.addEventListener(READ_ONLY_EVENT, onBlocked)
    return () => {
      window.removeEventListener(READ_ONLY_EVENT, onBlocked)
      clearTimeout(t)
    }
  }, [])

  const startViewAs = useCallback(
    (id: string, mode: 'player' | 'parent' = 'player') => {
      try {
        sessionStorage.setItem(VIEW_KEY, id)
        sessionStorage.setItem(MODE_KEY, mode)
      } catch {}
      setViewAsId(id)
      setViewMode(mode)
      router.push('/')
    },
    [router]
  )
  const exitViewAs = useCallback(() => {
    try {
      sessionStorage.removeItem(VIEW_KEY)
      sessionStorage.removeItem(MODE_KEY)
    } catch {}
    setViewAsId(null)
    setViewMode('player')
    setReadOnlyMode(false)
    router.push('/')
  }, [router])

  // Unread chat count for the Messages badge (refreshed on navigation and every minute)
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    if (status !== 'ready') return
    let cancelled = false
    const check = (force = false) => {
      // Fewer server calls: skip while the app is in the background, and at most every 30s on screen changes
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      const now = Date.now()
      if (!force && now - lastUnreadCheck < 30000) return
      lastUnreadCheck = now
      if (viewing && viewAsId) {
        const who = parentPreview ? PREVIEW_PARENT_ID : viewAsId
        const sb = createClient()
        Promise.all([sb.rpc('conversations_for', { p_user: who }), sb.rpc('my_badges', { p_user: who })]).then(([c, b]) => {
          if (!cancelled) setUnread(((c.data as { unread: number }[]) || []).reduce((n, x) => n + Number(x.unread || 0), 0) + (Number((b.data as { needs?: number } | null)?.needs) || 0))
        })
      }
      else
        // Unread chats you're part of, plus Needs You in Notifications (a coach's safeguarding view of other people's DMs doesn't count)
        createClient()
          .rpc('my_badges')
          .then(({ data, error }) => {
            if (cancelled || error) return
            const b = data as { chats: number; needs: number } | null
            const n = (b?.chats || 0) + (b?.needs || 0)
            setUnread(n)
            // Number on the home-screen app icon
            const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
            if (n > 0) nav.setAppBadge?.(n).catch(() => {})
            else nav.clearAppBadge?.().catch(() => {})
          })
    }
    check()
    const t = setInterval(() => check(true), 120000)
    const onRefresh = () => check(true)
    window.addEventListener('generals-unread-refresh', onRefresh)
    document.addEventListener('visibilitychange', onRefresh)
    return () => {
      cancelled = true
      clearInterval(t)
      window.removeEventListener('generals-unread-refresh', onRefresh)
      document.removeEventListener('visibilitychange', onRefresh)
    }
  }, [status, pathname, viewing, viewAsId, parentPreview])

  // Header collapses as you scroll: progress (0 → 1 over the first 90px) follows the scroll directly,
  // so a fast flick collapses it fast and a slow scroll collapses it slowly. Written to a CSS variable (no re-renders).
  const headerRef = useRef<HTMLElement>(null)
  const [compact, setCompact] = useState(false)
  const [headH, setHeadH] = useState(92)
  const spacerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let frame = 0
    const apply = () => {
      frame = 0
      const p = Math.min(1, Math.max(0, window.scrollY / 90))
      headerRef.current?.style.setProperty('--p', p.toFixed(3))
      // Page tab bars (Stats, Training) read it too, to tuck in beside Messages
      document.documentElement.style.setProperty('--p', p.toFixed(3))
      setCompact((c) => (c ? p > 0.4 : p > 0.6))
    }
    const on = () => {
      if (!frame) frame = requestAnimationFrame(apply)
    }
    apply()
    window.addEventListener('scroll', on, { passive: true })
    return () => {
      window.removeEventListener('scroll', on)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [status])
  useEffect(() => {
    const el = headerRef.current
    if (!el) return
    // Always track the header's real height (the scroll collapse only uses transforms, so this never jumps);
    // skipping updates while scrolled left the spacer stuck too tall, e.g. after the Player View banner closed
    // Size the spacer so the page starts right where the header ends on screen. Measuring the header's own height
    // double-counted the iPhone status bar area on some phones (the page already starts below it there), which left a big gap.
    const measure = () => {
      if (document.body.style.position === 'fixed') return // pinned under a full-screen page
      const sp = spacerRef.current
      const bottom = el.getBoundingClientRect().bottom
      if (!sp) return setHeadH(el.offsetHeight)
      const spTop = sp.getBoundingClientRect().top + window.scrollY
      setHeadH(Math.max(0, Math.round(bottom - spTop)))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('orientationchange', measure)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('orientationchange', measure)
      window.removeEventListener('resize', measure)
    }
  }, [status, viewing])

  const isCoach = realIsCoach && !viewing
  const isStaff = isCoach && profile?.coach_access === 'staff'
  // Desktop frame (sidebar, top bar) is for the full-access coaches only
  const deskCoach = isCoach && !isStaff
  const tabs = isStaff ? STAFF_TABS : isCoach ? COACH_TABS : isParent ? PARENT_TABS : PLAYER_TABS

  if (status === 'inactive') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center text-sm font-semibold text-slate-600">
        This account is inactive. Check with your coach.
      </div>
    )
  }

  if (status === 'loading' || !profile || (realIsCoach && viewAsId && !viewed && players.length === 0)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-10 h-10 rounded-full border-4 border-blue-200 border-t-[#1746b8] animate-spin" />
      </div>
    )
  }

  const messagesActive = pathname.startsWith('/messages')
  const iconBtn = (active: boolean) =>
    `pointer-events-auto relative w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 gen-head-icon ${
      active ? 'bg-white text-[#1746b8] border-white shadow-sm' : 'bg-white/15 border-white/20 text-white'
    }`

  return (
    <ProfileContext.Provider
      value={{
        profile: shown || profile,
        isCoach,
        isStaff,
        isParent,
        family: { kids: famKids, child, pick: pickChild },
        viewAs: { active: viewing, realProfile: profile, players, mode: viewMode, start: startViewAs, exit: exitViewAs },
        setSubnav,
      }}
    >
      <div className="min-h-screen bg-[#f3f5f9] text-slate-900">
        <PrCelebrationHost />
        <PlayerCardHost />
        {/* New Thought of the Week: full-screen once per person (not while previewing Player/Parent View) */}
        {!viewing && !profile.is_alumni && <ThoughtPopup userId={profile.id} />}
        {!viewing && <NotificationPrompt role={realIsParent ? 'parent' : realIsCoach ? 'coach' : 'player'} />}
        <PullToRefresh />
        <AppUpdate hold={viewing} />
        <NavProgress />
        {deskCoach && (
          <DesktopSidebar
            pathname={pathname}
            unread={unread}
            name={profile.full_name}
            onViewAs={() => router.push('/')}
            onSignOut={async () => {
              if (await signOutSafely()) router.replace('/login')
            }}
          />
        )}
        {/* Royal blue header: Calendar top left, Messages top right (phones; coaches on desktop use the sidebar) */}
        <div ref={spacerRef} aria-hidden className={deskCoach ? 'lg:hidden' : ''} style={{ height: headH }} />
        <header
          data-still
          ref={headerRef}
          className={`fixed top-0 inset-x-0 z-40 text-white gen-pinned ${compact ? 'pointer-events-none' : ''} ${deskCoach ? 'lg:hidden' : ''}`}
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#1746b8] to-[#1e54d4] shadow-md gen-head-bar" />
          <div className="relative max-w-xl min-[700px]:max-w-3xl lg:max-w-4xl mx-auto px-4 py-3.5 flex items-center gap-3">
            <Link href="/" aria-label="Home" className={`${compact ? "pointer-events-none" : "pointer-events-auto"} shrink-0 flex items-center gen-head-text`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/g-mark.png?v=1" alt="Generals Baseball" className="w-12 h-12 object-contain" />
            </Link>
            <div className="min-w-0 flex-1 text-left gen-head-text">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200">Generals Baseball</span>
                <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-400/25 text-blue-100">
                  {isCoach ? 'Coach' : isParent ? 'Parent' : 'Active'}
                </span>
              </div>
              <div className="text-lg font-extrabold leading-tight tracking-tight truncate">{(shown || profile).full_name}</div>
              {isParent ? (
                famKids.length > 1 ? (
                  <select
                    value={child?.id || ''}
                    onChange={(e) => pickChild(e.target.value)}
                    aria-label="Switch Player"
                    className="pointer-events-auto max-w-full bg-transparent text-xs text-blue-100 font-bold truncate cursor-pointer outline-none text-left -ml-0.5"
                  >
                    {famKids.map((k) => (
                      <option key={k.id} value={k.id} className="text-slate-900">Following {k.full_name} ▾</option>
                    ))}
                  </select>
                ) : (
                  <div className="text-xs text-blue-100/90 font-medium truncate">{child ? `Following ${child.full_name}` : 'Parent'}</div>
                )
              ) : (
              <div className="text-xs text-blue-100/90 font-medium truncate">
                {isCoach ? 'Coaching Staff' : (viewing && viewed ? viewed : profile).position_group || 'Player'} &bull; #{(viewing && viewed ? viewed : profile).username}
              </div>
              )}
            </div>
            <div className="shrink-0 flex items-center justify-end gap-2.5">
            <Link href="/messages" aria-label={unread ? `Messages, ${unread} new` : 'Messages'} className={`relative ${iconBtn(messagesActive)}`}>
              {!messagesActive && <span aria-hidden className="absolute -inset-px rounded-2xl bg-[#1746b8] shadow-lg gen-head-fill" />}
              <MessageCircle className="relative w-5 h-5" />
              {unread > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-[#1746b8]">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </Link>
            </div>
          </div>
          {viewing && viewed && (
            <div className="relative bg-amber-400 text-amber-950 pointer-events-auto gen-head-amber">
              <div className="max-w-xl min-[700px]:max-w-3xl lg:max-w-4xl mx-auto px-4 py-2 flex items-center gap-2">
                <Eye className="w-4 h-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider leading-none">{parentPreview ? 'Parent View' : 'Player View'} · Read-Only</div>
                  <select
                    value={viewed.id}
                    onChange={(e) => startViewAs(e.target.value, viewMode)}
                    aria-label="Switch Player"
                    className="mt-0.5 max-w-full bg-transparent text-sm font-extrabold truncate cursor-pointer outline-none"
                  >
                    {players.filter((p) => !p.is_alumni).map((p) => (
                      <option key={p.id} value={p.id}>{p.full_name}</option>
                    ))}
                    {players.some((p) => p.is_alumni) && (
                      <optgroup label="Alumni">
                        {players.filter((p) => p.is_alumni).map((p) => (
                          <option key={p.id} value={p.id}>{p.full_name}</option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <button type="button" onClick={exitViewAs} className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-950 text-amber-50 text-xs font-extrabold flex items-center gap-1 cursor-pointer">
                  <X className="w-3.5 h-3.5" /> Exit
                </button>
              </div>
            </div>
          )}
        </header>
        {toast && (
          <div className="fixed inset-x-0 z-50 flex justify-center px-4 pointer-events-none" style={{ top: 'calc(env(safe-area-inset-top) + 130px)' }}>
            <div className="rounded-2xl bg-slate-900 text-white px-4 py-2.5 text-xs font-extrabold shadow-xl gen-wipe-down">Preview only: nothing was saved</div>
          </div>
        )}

        <main
          id="gen-page"
          key={viewing && viewed ? `view-${viewMode}-${viewed.id}` : 'self'}
          className={'gen-band ' + (deskCoach ? 'max-w-xl min-[700px]:max-w-3xl mx-auto px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+104px)] lg:max-w-none lg:mx-0 lg:ml-[var(--side-w,220px)] lg:px-0 lg:pt-0 lg:pb-12' : 'max-w-xl min-[700px]:max-w-3xl lg:max-w-4xl mx-auto px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+104px)]')}
        >
          {deskCoach && <DesktopTopBar pathname={pathname} subnav={subnav} />}
          <div className={deskCoach ? 'lg:px-6 xl:px-8 lg:pt-4 lg:max-w-[1700px]' : ''}>
            <OfflineStatus />
            {children}
          </div>
        </main>

        {/* Liquid-glass footer navigation (GlassTabBar) */}
        <nav
          data-still
          className={`fixed bottom-0 inset-x-0 z-40 pointer-events-none gen-pinned ${deskCoach ? 'lg:hidden' : ''}`}
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 10px)' }}
        >
          <div className="max-w-xl mx-auto px-4 pt-2.5">
            <GlassTabBar tabs={tabs} pathname={pathname} />
          </div>
        </nav>
      </div>
    </ProfileContext.Provider>
  )
}

/**
 * A page calls this to put its sub-page tabs in the desktop top bar.
 * On phones nothing changes: the page keeps showing its own tabs (hide them with `lg:hidden` for coaches).
 */
export function useSubnav(tabs: { key: string; label: string }[], active: string, onChange: (key: string) => void) {
  const ctx = useContext(ProfileContext)
  const cb = useRef(onChange)
  cb.current = onChange
  const sig = tabs.map((t) => `${t.key}:${t.label}`).join('|')
  const set = ctx?.setSubnav
  useEffect(() => {
    set?.({ tabs, active, onChange: (k) => cb.current(k) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, active, set])
  useEffect(() => () => set?.(null), [set])
}

// ---------------------------------------------------------------------------
// Coach desktop layout (screens 1024px and wider): left sidebar + top bar
// ---------------------------------------------------------------------------
const DESK_NAV = [
  { href: '/', label: 'Home', icon: House },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
  { href: '/office', label: 'Coach Office', icon: ClipboardList },
  { href: '/stats', label: 'Stats', icon: TrendingUp },
  { href: '/messages', label: 'Messages', icon: MessageCircle },
  { href: '/other', label: 'Other', icon: LayoutGrid },
]
const isActive = (pathname: string, href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href))

const SIDE_KEY = 'generals.sideCollapsed'

/** Collapsible: full (220px) or an icon rail (64px). Width lives in the --side-w CSS variable so sheets and the page follow it. */
function DesktopSidebar({ pathname, unread, name, onViewAs, onSignOut }: { pathname: string; unread: number; name: string; onViewAs: () => void; onSignOut: () => void }) {
  const [mini, setMini] = useState(false)
  useEffect(() => {
    try {
      setMini(localStorage.getItem(SIDE_KEY) === '1')
    } catch {}
  }, [])
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--side-w', mini ? '64px' : '220px')
    // coach on a computer: bigger type and multi-column lists (globals.css, "Coach desktop")
    document.documentElement.classList.add('gen-desk')
    // no menu (players, parents, staff, Player View): sheets use the whole screen
    return () => {
      document.documentElement.style.setProperty('--side-w', '0px')
      document.documentElement.classList.remove('gen-desk')
    }
  }, [mini])
  const toggle = () =>
    setMini((v) => {
      try {
        localStorage.setItem(SIDE_KEY, v ? '0' : '1')
      } catch {}
      return !v
    })
  return (
    <aside data-still className={`hidden lg:flex fixed inset-y-0 left-0 z-40 ${mini ? 'w-16 px-2' : 'w-[220px] px-3'} flex-col bg-[#113694] text-white py-5 transition-[width]`}>
      <div className={`flex items-center gap-2.5 mb-7 ${mini ? 'justify-center' : 'px-2'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/logo-512.png?v=2" alt="" className="w-9 h-9 rounded-xl" />
        {!mini && (
          <div className="leading-tight">
            <div className="text-sm font-extrabold">Generals</div>
            <div className="text-[11px] font-semibold text-blue-200">Coach Portal</div>
          </div>
        )}
      </div>
      <nav className="space-y-1">
        {DESK_NAV.map((n) => {
          const Icon = n.icon
          const active = isActive(pathname, n.href)
          return (
            <Link
              key={n.href}
              href={n.href}
              title={mini ? n.label : undefined}
              className={`relative flex items-center gap-3 ${mini ? 'justify-center px-0' : 'px-3'} py-2.5 rounded-xl text-sm font-bold transition ${active ? 'bg-white text-[#1746b8]' : 'text-blue-100 hover:bg-white/10'}`}
            >
              <Icon className="w-4 h-4" />
              {!mini && <span className="flex-1">{n.label}</span>}
              {n.href === '/messages' && unread > 0 && (
                <span className={`min-w-5 h-5 px-1 rounded-full bg-amber-400 text-amber-950 text-[10px] font-extrabold flex items-center justify-center ${mini ? 'absolute -top-1 -right-1' : ''}`}>{unread > 9 ? '9+' : unread}</span>
              )}
            </Link>
          )
        })}
      </nav>
      <div className="mt-auto space-y-3">
        <button type="button" onClick={onViewAs} title="View as Player" className={`w-full flex items-center gap-2 ${mini ? 'justify-center px-0' : 'px-3'} py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-bold cursor-pointer`}>
          <Eye className="w-4 h-4" /> {!mini && 'View as Player'}
        </button>
        {!mini && (
          <div className="px-3">
            <div className="text-sm font-extrabold truncate">{name}</div>
            <button type="button" onClick={onSignOut} className="text-xs font-semibold text-blue-200 hover:text-white cursor-pointer">Sign Out</button>
          </div>
        )}
        <button type="button" onClick={toggle} title={mini ? 'Expand menu' : 'Collapse menu'} aria-label={mini ? 'Expand menu' : 'Collapse menu'} className={`gen-hit flex items-center justify-center w-9 h-9 ${mini ? 'mx-auto' : 'ml-1'} rounded-xl text-blue-200 hover:text-white hover:bg-white/10 cursor-pointer`}>
          {mini ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
        </button>
      </div>
    </aside>
  )
}

const PAGE_NAME: Record<string, string> = { '/benchmark': 'Benchmark Report', '/arsenal': 'Pitching Arsenals', '/training': 'Training' }

/** One line: the page's name, its tabs, today's date */
function DesktopTopBar({ pathname, subnav }: { pathname: string; subnav: Subnav | null }) {
  const section = DESK_NAV.find((n) => isActive(pathname, n.href))?.label ?? PAGE_NAME[pathname] ?? 'Generals'
  const date = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  return (
    <div data-still className="hidden lg:block sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="px-6 xl:px-8 h-14 flex items-stretch gap-6 xl:gap-8 max-w-[1700px]">
        <h1 className="self-center text-xl font-extrabold text-slate-900 whitespace-nowrap">{section}</h1>
        <div className="flex-1 min-w-0 flex gap-5 xl:gap-6 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {subnav?.tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => slideTab(subnav.tabs.map((x) => x.key), subnav.active, t.key, subnav.onChange)}
              className={`pt-0.5 text-[15px] font-bold whitespace-nowrap border-b-[3px] cursor-pointer ${subnav.active === t.key ? 'border-[#1746b8] text-[#1746b8]' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="self-center text-sm font-semibold text-slate-600 whitespace-nowrap">{date}</span>
      </div>
    </div>
  )
}
