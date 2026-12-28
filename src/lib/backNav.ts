'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

/**
 * Swiping back (or the browser's Back) goes to the screen you were just on.
 *
 * Next only remembers pages (/stats, /office…). Tabs, tiles and pop-ups live inside a page, so without this a swipe skips
 * past all of them. Two hooks put them in the phone's history:
 *
 *   useScreen('stats.mode', 'game')   a screen inside a page: tab, tile. Use it like useState.
 *   useBackClose(onClose)             anything that opens over the page. A swipe does what its X does.
 *
 * Every new tab, sub-screen, sheet or full-screen tool needs one of them. (SheetFrame, ActionSheet and the like have it already.)
 *
 * How it works: each history entry holds { s: the screens, d: how many pop-ups are open, y: scroll }. The app says what is
 * open now; sync() makes the history match, one step at a time. The address never changes.
 */
type Val = string | number | null
type Screens = Record<string, Val>
type Entry = { d: number; s: Screens; /** screens on the entry below, if we added this one */ b?: Screens; y?: number }
type Reg = { get: () => Val; set: (v: Val) => void; under?: Val; replace: boolean }

const KEY = 'gen'
const screens = new Map<string, Reg>()
const layers = new Map<number, () => void>()
const came = new Map<string, boolean>() // did history already have this screen when it came up? Asked later, sync() may have written it by then.
let ids = 0
let moving = 0 // a step back we asked for: the time it gives up waiting
let holdUntil = 0 // a link was tapped: let that page open before tidying up
let timer: ReturnType<typeof setTimeout> | undefined
let scrollAt: number | null = null

const entry = (): Partial<Entry> => (window.history.state?.[KEY] as Entry | undefined) ?? {}
const write = (how: 'pushState' | 'replaceState', e: Entry) => window.history[how]({ ...(how === 'replaceState' ? window.history.state : {}), [KEY]: e }, '')
const now = () => Object.fromEntries([...screens].map(([k, r]) => [k, r.get()])) as Screens
const same = (a: Screens, b: Screens) => Object.keys(a).every((k) => a[k] === b[k])

function soon(ms = 0) {
  clearTimeout(timer)
  timer = setTimeout(sync, ms)
}
function step(n: number) {
  moving = Date.now() + 600
  soon(620) // in case the browser never answers
  window.history.go(-n)
}

function sync() {
  if (moving > Date.now()) return soon(moving - Date.now() + 10)
  moving = 0
  const e = entry()
  const d = e.d ?? 0
  const want = layers.size
  let s = e.s ?? {}

  // Pop-ups that closed
  if (d > want) {
    if (holdUntil > Date.now()) return soon(holdUntil - Date.now() + 10)
    const extra = d - want
    const cur = now()
    const known = Object.fromEntries(Object.entries(cur).filter(([k]) => k in s))
    if (same(known, s)) return step(extra)
    if (extra > 1) return step(extra - 1)
    // It closed and moved to another screen: this entry becomes that screen
    write('replaceState', { d: want, s: { ...cur }, b: s })
    s = cur
  }

  // Screens this entry hasn't heard of yet. One that was left open earlier gets its parent put underneath.
  const cur = now()
  const fresh = Object.keys(cur).filter((k) => !(k in s))
  if (fresh.length) {
    const base = { ...s }
    fresh.forEach((k) => {
      const under = screens.get(k)?.under
      base[k] = under === undefined ? cur[k] : under
    })
    write('replaceState', { ...entry(), d: entry().d ?? 0, s: base })
    s = base
  }

  // A different screen
  if (!same(cur, s)) {
    const at = entry()
    const swap = [...screens].some(([k, r]) => r.replace && cur[k] !== s[k])
    if (swap) write('replaceState', { ...at, d: at.d ?? 0, s: cur })
    else if (!(at.d ?? 0) && at.b && same(cur, at.b)) {
      screens.forEach((r) => (r.replace = false))
      scrollAt = null
      return step(1) // back where he came from
    } else {
      if (scrollAt != null) write('replaceState', { ...at, d: at.d ?? 0, s, y: scrollAt })
      write('pushState', { d: 0, s: cur, b: s })
    }
  }
  screens.forEach((r) => (r.replace = false))
  scrollAt = null

  // Pop-ups that opened. The page underneath never moved, so the browser shouldn't scroll it.
  for (let n = entry().d ?? 0; n < want; n++) {
    window.history.scrollRestoration = 'manual'
    write('pushState', { d: n + 1, s: entry().s ?? {} })
  }
  window.history.scrollRestoration = want ? 'manual' : 'auto'
}

function onPop() {
  if (moving) {
    moving = 0
    return soon()
  }
  const e = entry()
  const s = e.s
  flushSync(() => {
    // the newest pop-up closes first
    ;[...layers].sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, layers.size - (e.d ?? 0))).forEach(([, close]) => close())
    // a different page has its own screens, so nothing here matches and nothing changes
    if (s) screens.forEach((r, k) => k in s && r.set(s[k]))
  })
  if (s && !e.d && e.y != null) {
    const y = e.y
    requestAnimationFrame(() => window.scrollTo(0, y))
  }
  // Still open (he said no to "Leave this game?"): sync puts its entry back
  soon(350)
}

function onTap(ev: MouseEvent) {
  const a = (ev.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
  if (a && a.target !== '_blank' && a.origin === location.origin && a.pathname !== location.pathname) holdNav()
}
/** Call before router.push() from something that closes itself */
export function holdNav() {
  holdUntil = Date.now() + 1500
}

let on = false
function start() {
  if (on) return
  on = true
  window.addEventListener('popstate', onPop)
  document.addEventListener('click', onTap, true)
}

/**
 * A screen inside a page, remembered in the phone's history. Like useState, plus a third value: did history bring him here?
 * `under`: the screen this one opens from (null for a list). If it's already open when the page comes up, back still goes there.
 */
export function useScreen<T extends Val>(key: string, first: T, opts: { under?: T } = {}) {
  const [value, setValue] = useState<T>(() => (typeof window !== 'undefined' && key in (entry().s ?? {}) ? (entry().s![key] as T) : first))
  const live = useRef<T>(value)
  const { under } = opts
  useLayoutEffect(() => {
    start()
    const put = (v: Val) => {
      live.current = v as T
      setValue(v as T)
    }
    screens.set(key, { get: () => live.current, set: put, under, replace: false })
    // Next keeps old pages in memory: when one comes back, history decides which screen it shows
    const s = entry().s
    came.set(key, !!s && key in s)
    if (s && key in s && s[key] !== live.current) put(s[key])
    soon()
    return () => {
      screens.delete(key)
      soon()
    }
  }, [key, under])
  /** `replace`: swap the screen without adding a step back (links that open straight to it) */
  const set = useCallback(
    (v: T, how: { replace?: boolean } = {}) => {
      if (v === live.current) return
      live.current = v
      setValue(v)
      const r = screens.get(key)
      if (r && how.replace) r.replace = true
      scrollAt ??= window.scrollY
      soon()
    },
    [key],
  )
  return [value, set] as const
}
/** Is this screen already set by the phone's history? Then don't restore an older one over it. */
export const inHistory = (key: string) => came.get(key) ?? key in (entry().s ?? {})

/** Something open over the page. A swipe back does what its X does, so pass the same function, "are you sure?" included. */
export function useBackClose(onClose: () => void, open = true) {
  const cb = useRef(onClose)
  cb.current = onClose
  const [id] = useState(() => ++ids) // parents get their number first, so the one on top closes first
  useLayoutEffect(() => {
    if (!open) return
    start()
    layers.set(id, () => cb.current())
    soon()
    return () => {
      layers.delete(id)
      soon()
    }
  }, [open, id])
}
