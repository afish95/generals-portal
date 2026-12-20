'use client'

import { useEffect, useState } from 'react'
import { Bell, CalendarClock, MessageSquare, Megaphone, Trophy, Users, Share, PlusSquare, Settings } from 'lucide-react'
import { CloseX } from '@/components/ui'
import { usePush } from '@/components/NotificationSetup'

/**
 * Full-screen "turn on notifications" card, shown every time the app is opened (once per app session)
 * by anyone whose notifications aren't on. iPhone in a Safari tab: how to add it to the Home Screen first.
 * Blocked: where to turn them back on in Settings.
 */
export default function NotificationPrompt({ role }: { role: 'coach' | 'player' | 'parent' }) {
  const { status, subscribe } = usePush()
  const [show, setShow] = useState(false)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (status === 'checking' || status === 'on' || status === 'unsupported' || status === 'working') return
    try {
      if (sessionStorage.getItem('generals.notifPromptSeen')) return
    } catch {}
    setShow(true)
  }, [status])

  useEffect(() => {
    if (show && status === 'on') close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, show])

  const close = () => {
    try {
      sessionStorage.setItem('generals.notifPromptSeen', '1')
    } catch {}
    setLeaving(true)
    setTimeout(() => setShow(false), 250)
  }

  if (!show) return null

  const reasons =
    role === 'parent'
      ? [
          { icon: CalendarClock, text: 'Game and schedule changes' },
          { icon: MessageSquare, text: 'Messages from coaches' },
          { icon: Megaphone, text: 'Team announcements' },
        ]
      : role === 'coach'
        ? [
            { icon: MessageSquare, text: 'Messages from players and parents' },
            { icon: Users, text: 'RSVPs and who still needs to answer' },
            { icon: Trophy, text: 'Streak goals and new PRs' },
          ]
        : [
            { icon: CalendarClock, text: 'Schedule changes and event reminders' },
            { icon: MessageSquare, text: 'Messages and announcements from coaches' },
            { icon: Trophy, text: 'New workouts, streak goals and PRs' },
          ]

  return (
    <div
      role="dialog"
      aria-label="Turn on notifications"
      className={`fixed inset-0 z-[80] bg-[#0b1c4d] text-white flex flex-col transition-opacity duration-300 ${leaving ? 'opacity-0' : 'opacity-100'}`}
      style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)', paddingBottom: 'max(env(safe-area-inset-bottom), 20px)' }}
    >
      <div className="px-5 pt-2">
        <CloseX onClick={close} tone="dark" label="Close" className="!w-11 !h-11" />
      </div>
      <div className="flex-1 flex flex-col items-center justify-center px-7 max-w-md mx-auto w-full gen-wipe-up">
        <div className="w-24 h-24 rounded-full bg-[#1746b8]/40 flex items-center justify-center">
          <Bell className="w-11 h-11 text-white" strokeWidth={2.2} />
        </div>
        <h1 className="mt-7 text-[28px] font-black text-center leading-tight">Stay in the Loop</h1>
        <p className="mt-2 text-[15px] font-semibold text-blue-100/80 text-center">
          {status === 'blocked' ? 'Notifications are turned off for Generals.' : 'Get notified about what matters to you.'}
        </p>
        {status === 'install' ? (
          <ol className="mt-8 w-full space-y-4">
            {[
              { icon: Share, text: 'Tap Share at the bottom of Safari' },
              { icon: PlusSquare, text: 'Choose Add to Home Screen' },
              { icon: Bell, text: 'Open Generals from your Home Screen and tap Enable Notifications' },
            ].map((r, i) => (
              <li key={i} className="flex items-center gap-4">
                <span className="w-12 h-12 shrink-0 rounded-full bg-white/10 flex items-center justify-center">
                  <r.icon className="w-5 h-5 text-white" />
                </span>
                <span className="text-[15px] font-semibold">{r.text}</span>
              </li>
            ))}
          </ol>
        ) : status === 'blocked' ? (
          <ol className="mt-8 w-full space-y-4">
            {[
              { icon: Settings, text: 'Open your phone’s Settings' },
              { icon: Bell, text: 'Tap Notifications, then Generals' },
              { icon: Trophy, text: 'Turn on Allow Notifications' },
            ].map((r, i) => (
              <li key={i} className="flex items-center gap-4">
                <span className="w-12 h-12 shrink-0 rounded-full bg-white/10 flex items-center justify-center">
                  <r.icon className="w-5 h-5 text-white" />
                </span>
                <span className="text-[15px] font-semibold">{r.text}</span>
              </li>
            ))}
          </ol>
        ) : (
          <ul className="mt-8 w-full space-y-4">
            {reasons.map((r, i) => (
              <li key={i} className="flex items-center gap-4">
                <span className="w-12 h-12 shrink-0 rounded-full bg-white/10 flex items-center justify-center">
                  <r.icon className="w-5 h-5 text-white" />
                </span>
                <span className="text-[15px] font-semibold">{r.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {(status === 'ready' || status === 'error') && (
        <div className="px-5 max-w-md mx-auto w-full space-y-2">
          {status === 'error' && <p className="text-center text-xs font-bold text-amber-300">Something went wrong. Try again.</p>}
          <button
            type="button"
            onClick={subscribe}
            className="w-full min-h-14 rounded-2xl bg-white text-[#1746b8] text-[17px] font-black flex items-center justify-center gap-2 cursor-pointer"
          >
            <Bell className="w-5 h-5" /> Enable Notifications
          </button>
        </div>
      )}
    </div>
  )
}
