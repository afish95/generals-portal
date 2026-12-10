'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, CloudOff, RefreshCw, TriangleAlert } from 'lucide-react'
import { clearFailed, flush, OFFLINE_EVENT, offlineState, pendingForMe, clearOfflineData, isOnline, type OfflineState } from '@/lib/offline'
import { createClient } from '@/lib/supabase'

export function useOfflineState(): OfflineState {
  const [s, setS] = useState<OfflineState>({ online: true, pending: 0, failed: 0, syncing: false, justSynced: false, slow: false })
  useEffect(() => {
    setS(offlineState())
    const on = (e: Event) => setS((e as CustomEvent<OfflineState>).detail)
    window.addEventListener(OFFLINE_EVENT, on)
    return () => window.removeEventListener(OFFLINE_EVENT, on)
  }, [])
  return s
}

/** Sign out, warning first if logs are still waiting to upload, and wipe this device's saved data. */
export async function signOutSafely(): Promise<boolean> {
  const n = pendingForMe()
  if (n && !window.confirm(`${n} ${n === 1 ? 'log hasn’t' : 'logs haven’t'} uploaded yet. Sign out anyway? They'll upload next time you sign in on this device.`)) return false
  await createClient().auth.signOut(isOnline() ? undefined : { scope: 'local' })
  await clearOfflineData()
  return true
}

/** Small status pill under the header: offline, uploading, all synced, or couldn't upload. */
export default function OfflineStatus() {
  const s = useOfflineState()
  let tone = '',
    icon = null as React.ReactNode,
    text = ''
  if (!s.online) {
    tone = 'bg-amber-100 text-amber-900 border-amber-200'
    icon = <CloudOff className="w-3.5 h-3.5" />
    text = `Offline · showing saved data${s.pending ? ` · ${s.pending} to upload` : ''}`
  } else if (s.slow) {
    tone = 'bg-amber-50 text-amber-800 border-amber-200'
    icon = <RefreshCw className="w-3.5 h-3.5 animate-spin" />
    text = `Slow connection · retrying${s.pending ? ` · ${s.pending} saved to upload` : ''}`
  } else if (s.syncing || s.pending) {
    tone = 'bg-blue-50 text-[#1746b8] border-blue-100'
    icon = <RefreshCw className={`w-3.5 h-3.5 ${s.syncing ? 'animate-spin' : ''}`} />
    text = `Uploading ${s.pending} ${s.pending === 1 ? 'log' : 'logs'}…`
  } else if (s.failed) {
    tone = 'bg-red-50 text-red-700 border-red-100'
    icon = <TriangleAlert className="w-3.5 h-3.5" />
    text = `${s.failed} offline ${s.failed === 1 ? 'log' : 'logs'} couldn’t upload (too old or not allowed) · Dismiss`
  } else if (s.justSynced) {
    tone = 'bg-emerald-50 text-emerald-700 border-emerald-100'
    icon = <CheckCircle2 className="w-3.5 h-3.5" />
    text = 'All logs uploaded'
  } else return null

  return (
    <button
      type="button"
      onClick={() => (s.failed && s.online && !s.pending ? clearFailed() : flush())}
      className={`mx-auto mb-3 flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-extrabold cursor-pointer ${tone}`}
      aria-live="polite"
    >
      {icon}
      {text}
    </button>
  )
}
