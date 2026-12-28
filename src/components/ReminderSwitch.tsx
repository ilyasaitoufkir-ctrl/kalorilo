import { useState } from 'react'
import { Bell } from 'lucide-react'
import toast from 'react-hot-toast'
import { useStore } from '../store/useStore'
import { disableReminders, enableReminders, ReminderError } from '../lib/reminders'

export default function ReminderSwitch() {
  const on    = useStore((s) => s.remindersOn)
  const setOn = useStore((s) => s.setRemindersOn)
  const [busy, setBusy] = useState(false)

  const change = async () => {
    setBusy(true)
    try {
      if (on) { await disableReminders(); setOn(false) }
      else    { await enableReminders();  setOn(true) }
    } catch (e) {
      toast.error(e instanceof ReminderError ? e.message : 'Das hat nicht geklappt. Versuch es gleich nochmal.', { duration: 5000 })
    }
    setBusy(false)
  }

  return (
    <button onClick={change} disabled={busy} role="switch" aria-checked={on} aria-label="Erinnerungen"
      className="glass glass-press w-full flex items-center gap-3 text-left" style={{ padding: '16px 20px', opacity: busy ? 0.6 : 1 }}>
      <Bell size={20} strokeWidth={1.6} style={{ color: 'var(--primary)', flexShrink: 0 }} />
      <span className="flex-1 block">
        <span className="block" style={{ color: 'var(--text-1)', fontSize: 16, fontWeight: 600 }}>Erinnerungen</span>
        <span className="block" style={{ color: 'var(--text-2)', fontSize: 14, marginTop: 1 }}>Morgens dein Plan, abends nur, wenn etwas offen ist</span>
      </span>
      <span className="block flex-shrink-0" style={{ width: 50, height: 30, borderRadius: 15, padding: 2, background: on ? 'var(--primary)' : '#d5dfd7', transition: 'background 0.2s ease' }}>
        <span className="block" style={{ width: 26, height: 26, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(31,58,44,0.3)', transform: on ? 'translateX(20px)' : 'none', transition: 'transform 0.2s ease' }} />
      </span>
    </button>
  )
}
