'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { DEFAULT_NOTIFY } from '@/lib/autoNotify'

let cache: Promise<Record<string, boolean>> | null = null
const load = () =>
  (cache ??= Promise.resolve(createClient().from('notify_settings').select('settings').eq('id', 1).maybeSingle())
    .then(({ data }) => ({ ...DEFAULT_NOTIFY.defaults, ...((data?.settings as { defaults?: Record<string, boolean> })?.defaults || {}) }))
    .catch(() => DEFAULT_NOTIFY.defaults))
export const clearNotifyDefaults = () => {
  cache = null
}

/** The Send Notification checkbox, starting from the coach's default for this kind (Coach Office → Content → Notifications).
 *  Pass null as the key to start unchecked (e.g. edits with no default). Once the coach touches it, their choice wins. */
export function useNotifyDefault(key: string | null, fallback: boolean): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(fallback)
  const touched = useRef(false)
  useEffect(() => {
    if (!key) return
    let live = true
    load().then((d) => {
      if (live && !touched.current && key in d) setV(!!d[key])
    })
    return () => {
      live = false
    }
  }, [key])
  return [v, (x: boolean) => ((touched.current = true), setV(x))]
}
