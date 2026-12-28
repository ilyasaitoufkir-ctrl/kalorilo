import { useEffect } from 'react'
import { useStore } from '../store/useStore'
import { syncWhoop } from '../lib/whoopSync'

const SYNC_INTERVAL = 2 * 60_000

/** Synct beim Start, alle 2 Minuten bei sichtbarer App und sofort beim Zurückkehren. */
export function useWhoopSync() {
  const connected = useStore((s) => !!s.whoopTokens)

  useEffect(() => {
    if (!connected) return
    const syncIfVisible = () => { if (document.visibilityState === 'visible') syncWhoop() }

    syncIfVisible()
    const interval = setInterval(syncIfVisible, SYNC_INTERVAL)
    document.addEventListener('visibilitychange', syncIfVisible)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', syncIfVisible)
    }
  }, [connected])
}
