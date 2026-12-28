import { useStore } from '../store/useStore'
import { fetchWhoopSnapshot, refreshAccessToken, WhoopError } from './whoop'

const MIN_GAP_MS = 60_000

let running: Promise<void> | null = null
let lastAttempt = 0

async function freshAccessToken(force = false): Promise<string> {
  const { whoopTokens, apiKeys, setWhoopTokens } = useStore.getState()
  if (!whoopTokens) throw new WhoopError(401, 'Nicht verbunden')
  if (!force && whoopTokens.expiresAt - Date.now() > 5 * 60_000) return whoopTokens.accessToken
  const tokens = await refreshAccessToken(whoopTokens, apiKeys.whoopClientId, apiKeys.whoopClientSecret)
  setWhoopTokens(tokens)
  return tokens.accessToken
}

async function sync(): Promise<void> {
  try {
    const token = await freshAccessToken()
    const snap  = await fetchWhoopSnapshot(token).catch(async (e) => {
      if (e instanceof WhoopError && e.status === 401) return fetchWhoopSnapshot(await freshAccessToken(true))
      throw e
    })

    // Während der Abfrage getrennt: nichts mehr speichern
    if (!useStore.getState().whoopTokens) return

    useStore.setState((s) => {
      const known = new Set(s.activityLogs.map((l) => l.id))
      return {
        whoopData:       snap.today,
        whoopHistory:    snap.history,
        whoopLastSyncAt: Date.now(),
        whoopSyncError:  '',
        activityLogs:    [...s.activityLogs, ...snap.workouts.filter((w) => !known.has(w.id))],
      }
    })
  } catch (e) {
    console.error('[Whoop]', e)
    // Abgelehnter Refresh Token ist endgültig, danach hilft nur neu verbinden
    const expired = e instanceof WhoopError && (e.status === 400 || e.status === 401)
    useStore.setState({ whoopSyncError: errorText(e), ...(expired && { whoopTokens: null }) })
  }
}

function errorText(e: unknown): string {
  if (e instanceof WhoopError) {
    if (e.status === 400 || e.status === 401) return 'Verbindung abgelaufen. Bitte im Profil neu mit Whoop verbinden.'
    if (e.status === 403) return 'Whoop verweigert den Zugriff. Bitte im Profil neu verbinden und alle Rechte erlauben.'
    if (e.status === 429) return 'Zu viele Anfragen an Whoop. Gleich nochmal versuchen.'
    return `Whoop antwortet gerade nicht (${e.message}).`
  }
  return e instanceof Error ? e.message : 'Whoop Sync fehlgeschlagen'
}

/**
 * Einziger Einstieg für jeden Whoop Sync. Läuft nie doppelt, denn WHOOP macht den
 * Refresh Token bei jeder Nutzung ungültig und ein paralleler Refresh trennt die Verbindung.
 */
export function syncWhoop({ force = false } = {}): Promise<void> {
  if (running) return running
  const { whoopTokens, apiKeys } = useStore.getState()
  if (!whoopTokens || !apiKeys.whoopClientId || !apiKeys.whoopClientSecret) return Promise.resolve()
  if (!force && Date.now() - lastAttempt < MIN_GAP_MS) return Promise.resolve()
  lastAttempt = Date.now()
  running = sync().finally(() => { running = null })
  return running
}
