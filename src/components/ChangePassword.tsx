'use client'

import { useState } from 'react'
import { ChevronDown, KeyRound } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { inputClass } from '@/components/ui'

/** Other tab: anyone signed in can change their own password (current password required). */
export default function ChangePassword({ minLength = 6 }: { minLength?: number }) {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const save = async () => {
    setError('')
    if (next.length < minLength) return setError(`New password needs at least ${minLength} characters.`)
    if (next.length > 72) return setError('New password is too long (72 characters max).')
    if (next !== confirm) return setError('New passwords don’t match.')
    if (next === current) return setError('Pick a password different from your current one.')
    setBusy(true)
    const supabase = createClient()
    const { data: u } = await supabase.auth.getUser()
    const email = u.user?.email
    if (!email) {
      setBusy(false)
      return setError('Sign out and back in, then try again.')
    }
    const { error: badCurrent } = await supabase.auth.signInWithPassword({ email, password: current })
    if (badCurrent) {
      setBusy(false)
      return setError('Current password is wrong.')
    }
    const { error: upd } = await supabase.auth.updateUser({ password: next })
    if (upd) {
      setBusy(false)
      return setError(upd.message)
    }
    await supabase.rpc('mark_password_changed')
    setBusy(false)
    setCurrent('')
    setNext('')
    setConfirm('')
    setDone(true)
    setOpen(false)
  }

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs">
      <button type="button" onClick={() => { setOpen((o) => !o); setDone(false); setError('') }} className="w-full flex items-center gap-3 p-5 cursor-pointer">
        <span className="w-9 h-9 rounded-xl bg-blue-50 text-[#1746b8] flex items-center justify-center">
          <KeyRound className="w-4 h-4" />
        </span>
        <span className="flex-1 text-left">
          <span className="block text-sm font-extrabold text-slate-900">Change Password</span>
          <span className="block text-xs font-semibold text-slate-500">{done ? 'Password updated.' : 'Set your own password.'}</span>
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-5 pb-5 space-y-2">
          <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Current password" className={inputClass} />
          <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder={`New password (${minLength}+ characters)`} className={inputClass} />
          <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm new password" className={inputClass} />
          {error && <p className="text-xs font-bold text-red-600">{error}</p>}
          <button type="button" onClick={save} disabled={busy || !current || !next || !confirm} className="w-full py-3 rounded-2xl bg-[#1746b8] text-white text-sm font-extrabold disabled:opacity-50 cursor-pointer">
            {busy ? 'Saving…' : 'Save New Password'}
          </button>
          <p className="text-[11px] font-semibold text-slate-400">Forgot it? Ask Coach Fisher to set a new one.</p>
        </div>
      )}
    </section>
  )
}
