import { useStore } from '../store/useStore'
import { activePlan, foodTask, sportTask, weekStart } from './partner'
import { formatDate } from '../utils/calculations'

export class ReminderError extends Error {}

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** Was der Server wissen muss, um passend zu erinnern. Keine Mahlzeiten, kein Gewicht, keine Whoop Werte. */
export function reminderState() {
  const s      = useStore.getState()
  const today  = formatDate()
  const goal   = s.getProteinTarget()
  const food   = foodTask(s.foodLogs, today, goal)
  const sport  = sportTask(s.activityLogs, today, s.trainingsPerWeek, s.whoopData)
  const checks = s.dayChecks[today]
  const week   = weekStart(today)
  const plan   = activePlan(s.weekPlan, today)
  return {
    date: today, week,
    protein: Math.round(s.foodLogs.filter((l) => l.date === today).reduce((sum, l) => sum + (l.macros?.protein ?? 0), 0)),
    proteinGoal: goal,
    food:  checks?.food ?? food.met,
    sport: checks?.sport ?? sport.met,
    sportText: sport.met ? 'Training' : sport.text,
    sessions: new Set(s.activityLogs.filter((l) => l.date >= week && l.date <= today).map((l) => l.date)).size,
    perWeek: s.trainingsPerWeek,
    planned: s.weekPlan?.week ?? '',
    focus: plan?.items.find((i) => !i.done)?.text ?? '',
    focusWeek: plan?.week ?? '',
  }
}

const toKey = (base64: string) => {
  const raw = atob(base64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function subscribe(): Promise<PushSubscription> {
  const reg      = await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (existing) return existing
  const res = await fetch('/api/push')
  if (res.status === 503) throw new ReminderError('Der Speicher für die Erinnerungen ist noch nicht eingerichtet.')
  if (!res.ok) throw new ReminderError('Der Server antwortet gerade nicht. Versuch es gleich nochmal.')
  const { publicKey } = await res.json()
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) })
}

const post = (subscription: PushSubscription) => fetch('/api/push', {
  method: 'POST', keepalive: true,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ subscription, state: reminderState() }),
})

/** Muss direkt aus einem Tippen aufgerufen werden, sonst fragt das iPhone nicht nach. */
export async function enableReminders() {
  if (!supported()) throw new ReminderError('Öffne Kalorilo über das Symbol auf deinem Home Bildschirm. Nur dort gibt es Mitteilungen.')
  if (await Notification.requestPermission() !== 'granted') {
    throw new ReminderError('Mitteilungen sind gesperrt. Erlaube sie in den Einstellungen unter Mitteilungen, Kalorilo.')
  }
  let res = await post(await subscribe())
  if (res.status === 410) {
    // Abgelaufene Anmeldung verwerfen und einmal neu anmelden
    await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe()
    res = await post(await subscribe())
  }
  if (res.status === 503) throw new ReminderError('Der Speicher für die Erinnerungen ist noch nicht eingerichtet.')
  if (!res.ok) throw new ReminderError('Das hat nicht geklappt. Versuch es gleich nochmal.')
}

export async function disableReminders() {
  if (!supported()) return
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
  if (!sub) return
  await fetch('/api/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub }) }).catch(() => {})
  await sub.unsubscribe()
}

/** Tagesstand nachreichen. Fehler sind egal, der nächste Abgleich holt es nach. */
export async function syncReminders() {
  if (!supported() || Notification.permission !== 'granted') return
  try { await post(await subscribe()) } catch { /* offline */ }
}
