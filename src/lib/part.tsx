'use client'

import { useEffect, useState, type ComponentType } from 'react'
import { CloseX } from '@/components/ui'

const waiting: (() => Promise<unknown>)[] = []
let started = false
/**
 * Fetch the big pieces quietly once the screen is up. The service worker saves each one,
 * so tools and reports still open at a field with no signal.
 */
export function warmParts() {
  if (started || typeof window === 'undefined') return
  started = true
  const next = async () => {
    const get = waiting.shift()
    // pieces from a screen opened later get picked up on a later look
    if (get) await get().catch(() => {})
    setTimeout(next, get ? 150 : 5000)
  }
  setTimeout(next, 3000)
}

/**
 * A big sheet, tool or report that loads when it's opened, not with every page.
 * `inline`: it sits in the page. Otherwise it's something that opens over the page.
 */
export function part<P extends object>(load: () => Promise<ComponentType<P>>, { inline = false }: { inline?: boolean } = {}): ComponentType<P> {
  let Ready: ComponentType<P> | null = null
  let going: Promise<void> | null = null
  const get = () =>
    (going ??= load().then(
      (C) => {
        Ready = C
      },
      (e) => {
        going = null
        throw e
      },
    ))
  if (typeof window !== 'undefined') waiting.push(get)

  return function Part(props: P) {
    const [C, setC] = useState<ComponentType<P> | null>(() => Ready)
    const [bad, setBad] = useState(false)
    const [again, setAgain] = useState(false)
    useEffect(() => {
      if (C || bad) return
      let off = false
      get()
        // one more try, for a blip in the signal
        .catch(() => new Promise((r) => setTimeout(r, 900)).then(get))
        .then(
          () => !off && setC(() => Ready),
          () => !off && setBad(true),
        )
      return () => {
        off = true
      }
    }, [C, bad])
    if (C) return <C {...props} />
    const close = (props as { onClose?: () => void }).onClose
    return (
      <div className={inline ? 'h-48 flex items-center justify-center' : 'fixed inset-0 z-[90] flex items-center justify-center bg-black/30 p-6'}>
        {bad ? (
          <div role="alert" className="flex items-center gap-3 rounded-2xl bg-white p-4 text-sm font-bold text-slate-800 shadow-lg">
            <button
              type="button"
              // still nothing after a second try: this copy of the app is likely out of date, so start fresh
              onClick={() => (again ? window.location.reload() : (setAgain(true), setBad(false)))}
              className="text-left cursor-pointer"
            >
              Couldn&apos;t load this. <span className="text-[#1746b8]">Try Again</span>
            </button>
            {close && <CloseX onClick={close} />}
          </div>
        ) : (
          <div role="status" aria-label="Loading" className="w-9 h-9 rounded-full border-4 border-[#1746b8]/25 border-t-[#1746b8] animate-spin" />
        )}
      </div>
    )
  }
}
