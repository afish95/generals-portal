'use client'

import { flushSync } from 'react-dom'

/**
 * ESPN-style sub-tab change: the page under the tab bar slides left (next tab) or right (earlier tab),
 * while the header, footer, page title and tab bars stay put.
 * Uses the browser's View Transitions (iOS 18+, Chrome); elsewhere, or with Reduce Motion on, it just switches.
 */
type VT = { finished: Promise<void> }
type Doc = Document & { startViewTransition?: (cb: () => void) => VT }

let running = false

export function slideTo(dir: number, update: () => void) {
  const d = document as Doc
  const main = document.getElementById('gen-page')
  if (!dir || running || !d.startViewTransition || !main || matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
  // Only during the slide: name the moving page and the parts that stay (names must be unique)
  const still = Array.from(document.querySelectorAll<HTMLElement>('[data-still]'))
  still.forEach((el, i) => (el.style.viewTransitionName = `gen-still-${i}`))
  main.style.viewTransitionName = 'gen-page'
  const html = document.documentElement
  html.dataset.slide = dir > 0 ? 'next' : 'prev'
  running = true
  let t: VT
  try {
    t = d.startViewTransition(() => flushSync(update))
  } catch {
    running = false
    return update()
  }
  t.finished.finally(() => {
    running = false
    delete html.dataset.slide
    main.style.viewTransitionName = ''
    still.forEach((el) => (el.style.viewTransitionName = ''))
  })
}

/** Direction from the tab order: 1 = to a tab on the right, -1 = left, 0 = same tab. */
export const tabDir = (keys: readonly string[], from: string, to: string) => Math.sign(keys.indexOf(to) - keys.indexOf(from))

/** Change tabs with the slide. */
export function slideTab<T extends string>(keys: readonly T[], from: T, to: T, set: (k: T) => void) {
  if (from === to) return
  slideTo(tabDir(keys, from, to), () => set(to))
}
