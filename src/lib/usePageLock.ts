import { useLayoutEffect, type RefObject } from 'react'

/**
 * Full-screen pages that open over the app (Mechanics Check, Strength Combine).
 *
 * iOS 26 bug (WebKit 297779): typing slides the whole screen up for the keyboard, and it can stay slid after the keyboard
 * closes. The page's top (Back, X) ends up off the screen and the app shows through at the bottom. So this:
 *  1. pins the app behind it, so iOS has nothing to scroll, and hides it, so it can never show through or be tapped
 *  2. scrolls a tapped field clear of the keyboard first, so iOS rarely needs to slide anything
 *  3. after the keyboard closes, puts the screen back, and moves the page over whatever slide is left (--vvt, .gen-page)
 */
const typing = () => {
  const a = document.activeElement
  return a instanceof HTMLTextAreaElement || (a instanceof HTMLInputElement && !/^(button|submit|checkbox|radio|file|range|color)$/.test(a.type))
}

/** Undo a leftover keyboard slide. Safe to call any time; does nothing while typing or pinch-zoomed. */
export function settleScreen() {
  const vv = window.visualViewport
  if (!vv || typing() || vv.scale > 1.02) return
  const root = document.documentElement
  if (document.body.style.position === 'fixed' && window.scrollY !== 0) window.scrollTo(0, 0)
  const left = Math.max(0, Math.round(vv.offsetTop))
  const was = root.style.getPropertyValue('--vvt')
  const now = left > 1 ? `${left}px` : ''
  if (was !== now) {
    if (now) root.style.setProperty('--vvt', now)
    else root.style.removeProperty('--vvt')
  }
}

let open = 0
let savedY = 0
let savedCss = ''

export function usePageLock(ref: RefObject<HTMLElement | null>, { hideApp = true }: { hideApp?: boolean } = {}) {
  useLayoutEffect(() => {
    const el = ref.current
    const body = document.body
    if (!el) return
    if (open++ === 0) {
      savedY = window.scrollY
      savedCss = body.style.cssText
      Object.assign(body.style, { position: 'fixed', top: `${-savedY}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' })
    }
    const hidden = hideApp
      ? [...body.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.contains(el) && c.tagName !== 'SCRIPT' && c.style.visibility !== 'hidden')
      : []
    hidden.forEach((c) => (c.style.visibility = 'hidden'))

    // iPhones can leave a thin strip uncovered at the bottom: paint it the page's own color, so nothing else shows there
    const root = document.documentElement
    const was = [root.style.backgroundColor, body.style.backgroundColor]
    if (hideApp) root.style.backgroundColor = body.style.backgroundColor = getComputedStyle(el).backgroundColor

    const timers: number[] = []
    // the slide settles over the keyboard animation, so check a few times
    const settleSoon = () => [0, 120, 350, 700, 1200].forEach((ms) => timers.push(window.setTimeout(settleScreen, ms)))
    const onFocus = (e: FocusEvent) => {
      const f = e.target as HTMLElement
      if (!typing() || !matchMedia('(pointer: coarse)').matches) return
      document.documentElement.style.removeProperty('--vvt')
      const box = [f, ...ancestors(f)].find((n) => n !== f && el.contains(n) && n.scrollHeight > 0 && /auto|scroll/.test(getComputedStyle(n).overflowY))
      if (!box) return
      // room to scroll the last fields on a page up past the keyboard
      box.style.paddingBottom = '45vh'
      pads.add(box)
      const gap = f.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight * 0.3
      if (gap > 0) box.scrollTop += gap
    }
    const pads = new Set<HTMLElement>()
    const onBlur = () => {
      settleSoon()
      timers.push(
        window.setTimeout(() => {
          if (typing()) return
          pads.forEach((b) => (b.style.paddingBottom = ''))
          pads.clear()
        }, 350),
      )
    }
    const vv = window.visualViewport
    el.addEventListener('focusin', onFocus)
    el.addEventListener('focusout', onBlur)
    vv?.addEventListener('resize', settleScreen)
    vv?.addEventListener('scroll', settleScreen)
    window.addEventListener('scroll', settleScreen, { passive: true })
    window.addEventListener('focus', settleSoon) // back from the photo picker
    document.addEventListener('visibilitychange', settleSoon)
    settleSoon()
    return () => {
      el.removeEventListener('focusin', onFocus)
      el.removeEventListener('focusout', onBlur)
      vv?.removeEventListener('resize', settleScreen)
      vv?.removeEventListener('scroll', settleScreen)
      window.removeEventListener('scroll', settleScreen)
      window.removeEventListener('focus', settleSoon)
      document.removeEventListener('visibilitychange', settleSoon)
      timers.forEach(clearTimeout)
      hidden.forEach((c) => (c.style.visibility = ''))
      if (hideApp) [root.style.backgroundColor, body.style.backgroundColor] = was
      if (--open === 0) {
        body.style.cssText = savedCss
        document.documentElement.style.removeProperty('--vvt')
        window.scrollTo(0, savedY)
        window.dispatchEvent(new Event('resize')) // the app header measures itself again
      }
    }
  }, [ref, hideApp])
}

const ancestors = (n: HTMLElement) => {
  const out: HTMLElement[] = []
  for (let p = n.parentElement; p; p = p.parentElement) out.push(p)
  return out
}
