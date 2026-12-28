/**
 * Vercel Serverless Function – WHOOP Developer API v2 Proxy
 * Leitet Datenabfragen serverseitig weiter, weil WHOOP keine Browser Anfragen (CORS) erlaubt.
 * Usage: GET /api/whoop-data?path=/cycle&start=...&end=...&limit=10
 */
const ALLOWED_PATHS = new Set(['/cycle', '/recovery', '/activity/sleep', '/activity/workout'])

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })

  const { path, ...queryParams } = req.query
  const authorization = req.headers.authorization

  if (!ALLOWED_PATHS.has(path)) return res.status(400).json({ error: 'Unknown path' })
  if (!authorization) return res.status(401).json({ error: 'Authorization header required' })

  const qs = new URLSearchParams(queryParams).toString()
  const url = `https://api.prod.whoop.com/developer/v2${path}${qs ? '?' + qs : ''}`

  try {
    const response = await fetch(url, { headers: { Authorization: authorization } })
    // Fehlerantworten (401, 429) kommen teils ohne JSON Body
    const text = await response.text()
    let data
    try { data = JSON.parse(text) } catch { data = { error: text || response.statusText } }
    return res.status(response.status).json(data)
  } catch (e) {
    return res.status(502).json({ error: String(e) })
  }
}
