'use client'

/**
 * Pulse to confirm success, only in the Day Plan (marked data-save-pulse): the check-offs that earn streak points.
 * Any successful save (Supabase write through the offline layer, or a write to our own /api routes) fires SAVED_EVENT.
 * If the person tapped a button in the last few seconds and it's still on screen, that button pulses (green ring + bump)
 * and Android phones give a short buzz. Background writes (read receipts, cache refreshes) are ignored.
 */
export const SAVED_EVENT = 'generals-saved'

const QUIET = new Set(['message_reads', 'conversation_reads', 'dismissals', 'app_text_views', 'mark_conversation_read', 'mark_read', 'touch_last_seen', '/api/places', '/api/compare-sign', '/api/auto-notify', '/api/streak', 'notifications', 'push_subscriptions', 'get_or_create_direct', 'parent_count', 'parent_invite_info', 'player_scheduled_tools', 'rapsodo_team', 'scheduled_tool_players', 'scheduled_tools', 'chat_videos_to_expire'])

let lastTap: { el: HTMLElement; at: number } | null = null
// Save buttons anywhere (text starting "Save…", or data-save): they turn green and pop when the save goes through
let lastSave: { el: HTMLElement; at: number; rect: DOMRect } | null = null
const isSaveButton = (el: HTMLElement) => el.hasAttribute('data-save') || /^\s*(save|saving)\b/i.test(el.textContent || '')

/** Green "saved" state on a Save button; if the screen already closed, a green ✓ Saved pops where the button was. */
export function saveFlash(el: HTMLElement, rect?: DOMRect) {
  if (el.isConnected) {
    el.dataset.saved = '1'
    el.classList.remove('gen-save-pop')
    void el.offsetWidth
    el.classList.add('gen-save-pop')
    setTimeout(() => {
      delete el.dataset.saved
      el.classList.remove('gen-save-pop')
    }, 1400)
    return
  }
  if (!rect || !rect.width) return
  const pill = document.createElement('div')
  pill.className = 'gen-saved-pill'
  pill.textContent = '✓ Saved'
  pill.setAttribute('role', 'status')
  pill.style.left = `${Math.round(rect.left + rect.width / 2)}px`
  pill.style.top = `${Math.round(rect.top + rect.height / 2)}px`
  document.body.appendChild(pill)
  setTimeout(() => pill.remove(), 1300)
}
let installed = false

/** Bump an element with the success pulse. */
export function pulse(el: Element | null | undefined) {
  if (!(el instanceof HTMLElement) || !el.isConnected) return
  el.classList.remove('gen-pulse')
  void el.offsetWidth // restart the animation
  el.classList.add('gen-pulse')
  setTimeout(() => el.classList.remove('gen-pulse'), 600)
}

/** Tell the app a save went through (called by the data layer). */
export function notifySaved(what?: string) {
  if (typeof window === 'undefined') return
  if (what && QUIET.has(what)) return
  window.dispatchEvent(new CustomEvent(SAVED_EVENT, { detail: what }))
}

/** Mounted once by AppShell. */
export function installFeedback() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener(
    'pointerdown',
    (e) => {
      // Only buttons pulse. Links (tabs, navigation) never do, even if the next screen saves something in the background.
      const el = (e.target as Element | null)?.closest?.('button, [role="button"], a[href]')
      // Only the player's Day Plan (the check-offs that earn streak points) gets the green ring
      lastTap = el instanceof HTMLElement && !(el instanceof HTMLAnchorElement) && !el.closest('nav') && el.closest('[data-save-pulse]') ? { el, at: Date.now() } : null
      if (el instanceof HTMLElement && !(el instanceof HTMLAnchorElement) && isSaveButton(el)) lastSave = { el, at: Date.now(), rect: el.getBoundingClientRect() }
    },
    { capture: true, passive: true },
  )
  let pending: ReturnType<typeof setTimeout> | null = null
  let savePending: ReturnType<typeof setTimeout> | null = null
  window.addEventListener(SAVED_EVENT, () => {
    if (!lastSave || Date.now() - lastSave.at > 8000) return
    const s = lastSave
    if (savePending) clearTimeout(savePending)
    savePending = setTimeout(() => {
      savePending = null
      lastSave = null
      saveFlash(s.el, s.rect)
      try {
        navigator.vibrate?.(12)
      } catch {}
    }, 40)
  })
  window.addEventListener(SAVED_EVENT, () => {
    if (!lastTap || Date.now() - lastTap.at > 6000) return
    const target = lastTap.el
    // one pulse per burst of writes (a save often writes several rows)
    if (pending) clearTimeout(pending)
    pending = setTimeout(() => {
      pending = null
      if (!target.isConnected) return
      pulse(target)
      try {
        navigator.vibrate?.(12)
      } catch {}
    }, 40)
  })
}
