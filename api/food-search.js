/**
 * Vercel Serverless Function – Reserveweg zur Open Food Facts Suche,
 * falls der Browser die Suche nicht direkt erreicht.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const { q, page_size: size } = req.query
  if (typeof q !== 'string' || !q || q.length > 300) return res.status(400).json({ error: 'q required' })

  const qs = new URLSearchParams({
    q, langs: 'de,en', sort_by: '-popularity_key',
    page_size: String(Math.min(50, Number(size) || 30)),
    fields: 'code,product_name,product_name_de,brands,quantity,serving_quantity,nutriments',
  })
  try {
    const r = await fetch(`https://search.openfoodfacts.org/search?${qs}`, {
      headers: { 'User-Agent': 'Kalorilo/1.0 (https://kalorilo.vercel.app)' },
    })
    const data = await r.json()
    if (r.ok) res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800')
    return res.status(r.status).json(data)
  } catch (e) {
    return res.status(502).json({ error: String(e) })
  }
}
