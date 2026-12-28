/**
 * Wird von Vercel täglich aufgerufen (vercel.json, Zeiten in UTC).
 * Sommer und Winterzeit haben je einen Termin, gesendet wird nur im passenden Berliner Zeitfenster
 * und höchstens einmal pro Zeitfenster und Tag.
 */
import { DEVICES, redis, send, storageReady, vapidKeys } from './_push.js'
import { berlin, messageFor, slotFor } from './_messages.js'

const FORGET_AFTER = 60 * 86_400_000

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'unauthorized' })
  if (!storageReady()) return res.status(200).json({ skipped: 'storage_missing' })

  const { date, hour } = berlin(new Date())
  const slot = slotFor(hour)
  if (!slot) return res.status(200).json({ skipped: 'time' })

  try {
    const first = await redis('SET', `kalorilo:sent:${date}:${slot}`, 1, 'NX', 'EX', 86400)
    if (!first) return res.status(200).json({ skipped: 'done' })

    const keys = await vapidKeys()
    const flat = (await redis('HGETALL', DEVICES)) ?? []
    let sent = 0
    for (let i = 0; i < flat.length; i += 2) {
      const id = flat[i]
      try {
        const { subscription, state, seen } = JSON.parse(flat[i + 1])
        if (Date.now() - seen > FORGET_AFTER) { await redis('HDEL', DEVICES, id); continue }
        const message = messageFor(slot, state, date)
        if (!message) continue
        if (await send(subscription, message, keys)) sent++
        else await redis('HDEL', DEVICES, id)
      } catch (e) { console.error('remind', e?.statusCode ?? '', e?.message) }
    }
    return res.status(200).json({ slot, sent })
  } catch (e) {
    console.error('remind', e?.message)
    return res.status(502).json({ error: 'remind_failed' })
  }
}
