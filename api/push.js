/**
 * Erinnerungen an und aus.
 * GET liefert den öffentlichen Schlüssel, POST speichert Gerät und Tagesstand, DELETE löscht beides.
 */
import { createHash } from 'node:crypto'
import { DEVICES, redis, send, storageReady, vapidKeys } from './_push.js'

const MAX_DEVICES = 20
const HOSTS = ['web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com']

const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const num  = (v, max) => Math.min(max, Math.max(0, Math.round(Number(v)) || 0))
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')

/** Nur echte Push Dienste, sonst könnte jemand den Server fremde Adressen aufrufen lassen. */
export function validSubscription(sub) {
  try {
    const url = new URL(sub.endpoint)
    const ok  = url.protocol === 'https:' && !url.port && (HOSTS.includes(url.hostname) || url.hostname.endsWith('.notify.windows.com'))
    if (!ok || sub.endpoint.length > 1000) return null
    const { p256dh, auth } = sub.keys
    if (typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) return null
    return { endpoint: sub.endpoint, keys: { p256dh, auth } }
  } catch { return null }
}

export const cleanState = (s = {}) => ({
  date: date(s.date), week: date(s.week), planned: date(s.planned), focusWeek: date(s.focusWeek),
  protein: num(s.protein, 2000), proteinGoal: num(s.proteinGoal, 1000),
  sessions: num(s.sessions, 7), perWeek: num(s.perWeek, 7) || 1,
  food: s.food === true, sport: s.sport === true,
  sportText: text(s.sportText, 60) || 'Training', focus: text(s.focus, 90),
})

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!storageReady()) return res.status(503).json({ error: 'storage_missing' })

  try {
    const keys = await vapidKeys()
    if (req.method === 'GET') return res.status(200).json({ publicKey: keys.publicKey })
    if (req.method !== 'POST' && req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed' })

    const subscription = validSubscription(req.body?.subscription)
    if (!subscription) return res.status(400).json({ error: 'invalid_subscription' })
    const id = createHash('sha256').update(subscription.endpoint).digest('hex')

    if (req.method === 'DELETE') {
      await redis('HDEL', DEVICES, id)
      return res.status(200).json({ ok: true })
    }

    const known = await redis('HEXISTS', DEVICES, id)
    if (!known && await redis('HLEN', DEVICES) >= MAX_DEVICES) return res.status(429).json({ error: 'too_many_devices' })

    // Neues Gerät: sofort eine Nachricht, damit man sieht, dass es klappt
    if (!known) {
      const alive = await send(subscription, { title: 'Erinnerungen sind an', body: 'Ich melde mich morgens und abends, wenn noch etwas offen ist.', url: '/' }, keys)
      if (!alive) return res.status(410).json({ error: 'gone' })
    }
    await redis('HSET', DEVICES, id, JSON.stringify({ subscription, state: cleanState(req.body.state), seen: Date.now() }))
    return res.status(200).json({ ok: true })
  } catch (e) {
    console.error('push', e?.statusCode ?? '', e?.message)
    return res.status(502).json({ error: 'push_failed' })
  }
}
