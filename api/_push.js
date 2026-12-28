/**
 * Gemeinsames für die Erinnerungen: Speicher (Upstash Redis über REST) und Versand.
 * Dateien mit Unterstrich sind bei Vercel keine eigenen Endpunkte.
 */
import { generateVAPIDKeys, sendNotification } from 'web-push'

const URL_  = process.env.KV_REST_API_URL   || process.env.UPSTASH_REDIS_REST_URL
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN

export const DEVICES = 'kalorilo:devices'
export const storageReady = () => !!(URL_ && TOKEN)

export async function redis(...command) {
  const res  = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command.map(String)),
  })
  const data = await res.json()
  if (!res.ok || data.error) throw new Error(`Speicher: ${data.error ?? res.status}`)
  return data.result
}

/** Schlüsselpaar entsteht beim ersten Aufruf und bleibt danach gleich. */
export async function vapidKeys() {
  let raw = await redis('GET', 'kalorilo:vapid')
  if (!raw) {
    await redis('SET', 'kalorilo:vapid', JSON.stringify(generateVAPIDKeys()), 'NX')
    raw = await redis('GET', 'kalorilo:vapid')
  }
  return JSON.parse(raw)
}

/** true, wenn zugestellt. false, wenn es das Gerät nicht mehr gibt. */
export async function send(subscription, message, keys) {
  try {
    await sendNotification(subscription, JSON.stringify(message), {
      TTL: 4 * 3600,
      vapidDetails: { subject: 'https://kalorilo.vercel.app', publicKey: keys.publicKey, privateKey: keys.privateKey },
    })
    return true
  } catch (e) {
    if (e?.statusCode === 404 || e?.statusCode === 410) return false
    throw e
  }
}
