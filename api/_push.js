/**
 * Gemeinsames für die Erinnerungen: Speicher (Upstash Redis über REST) und Versand.
 * Dateien mit Unterstrich sind bei Vercel keine eigenen Endpunkte.
 */
import { generateVAPIDKeys, sendNotification } from 'web-push'

/**
 * Vercel kann den Namen beim Verbinden einen Vorsatz geben, etwa STORAGE_KV_REST_API_URL.
 * Adresse und Token müssen deshalb denselben Vorsatz haben.
 */
export function findStorage(env) {
  for (const [url, token] of [['KV_REST_API_URL', 'KV_REST_API_TOKEN'], ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']]) {
    for (const name of Object.keys(env).filter((k) => k.endsWith(url)).sort((a, b) => a.length - b.length)) {
      const key = name.slice(0, -url.length) + token
      if (env[name]?.startsWith('https://') && env[key]) return { url: env[name], token: env[key] }
    }
  }
  return null
}

const storage = findStorage(process.env)

export const DEVICES = 'kalorilo:devices'
export const storageReady = () => !!storage

export async function redis(...command) {
  const res  = await fetch(storage.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${storage.token}`, 'Content-Type': 'application/json' },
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
