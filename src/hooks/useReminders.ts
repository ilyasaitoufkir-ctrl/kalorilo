import { useEffect } from 'react'
import { useStore } from '../store/useStore'
import { reminderState, syncReminders } from '../lib/reminders'

const DELAY = 3000

/** Hält den Tagesstand auf dem Server aktuell, solange Erinnerungen an sind. */
export function useReminderSync() {
  const on = useStore((s) => s.remindersOn)

  useEffect(() => {
    if (!on) return
    let sent  = ''
    let timer: ReturnType<typeof setTimeout> | undefined

    const flush = () => {
      clearTimeout(timer)
      const now = JSON.stringify(reminderState())
      if (now === sent) return
      sent = now
      void syncReminders()
    }
    const later    = () => { clearTimeout(timer); timer = setTimeout(flush, DELAY) }
    // Wer einträgt und die App sofort schließt, soll abends nicht falsch erinnert werden
    const onHidden = () => { if (document.visibilityState === 'hidden') flush() }

    later()
    const unsubscribe = useStore.subscribe(later)
    document.addEventListener('visibilitychange', onHidden)
    return () => { clearTimeout(timer); unsubscribe(); document.removeEventListener('visibilitychange', onHidden) }
  }, [on])
}
