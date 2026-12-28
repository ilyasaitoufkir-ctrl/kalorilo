import type { FoodItem } from '../types'

const FIELDS = 'code,product_name,product_name_de,brands,quantity,serving_quantity,nutriments'
const PAGE   = 40

interface Hit {
  code: string
  product_name?: string
  product_name_de?: string
  brands?: string[] | string
  quantity?: string
  serving_quantity?: number | string
  nutriments?: Record<string, number | undefined>
}

export const words = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean)

/** Alle Wörter müssen passen, das letzte darf unfertig sein: "skyr van" findet Skyr Vanille. */
export function buildQuery(text: string, germanyOnly: boolean): string {
  const all  = words(text)
  const last = all.pop() ?? ''
  const open = `(product_name:${last}* OR brands:${last}*)`
  // Kleinschreibung ist wichtig, sonst gelten "or" und "and" als Suchbefehle
  return [...all, open, germanyOnly ? 'countries:"en:germany"' : ''].filter(Boolean).join(' ')
}

const cache = new Map<string, FoodItem[]>()
let directBlocked = false

async function request(q: string, signal: AbortSignal): Promise<Hit[]> {
  const direct = `https://search.openfoodfacts.org/search?${new URLSearchParams({
    q, langs: 'de,en', sort_by: '-popularity_key', page_size: String(PAGE), fields: FIELDS,
  })}`
  const proxy = `/api/food-search?${new URLSearchParams({ q, page_size: String(PAGE) })}`

  let res: Response
  try {
    res = await fetch(directBlocked ? proxy : direct, { signal })
  } catch (e) {
    if (signal.aborted || directBlocked) throw e
    res = await fetch(proxy, { signal })
    directBlocked = true
  }
  if (!res.ok) throw new Error(`Produktsuche: HTTP ${res.status}`)
  return (await res.json()).hits ?? []
}

const round1 = (n: number) => Math.round(n * 10) / 10

function brandOf(hit: Hit): string | undefined {
  const first = Array.isArray(hit.brands) ? hit.brands[0] : hit.brands?.split(',')[0]
  const name  = first?.replace(/^\w\w:/, '').trim()
  if (!name) return undefined
  // Manche Marken kommen als Kürzel wie "k-classic"
  return name === name.toLowerCase() ? name.replace(/(^|[-\s])\p{L}/gu, (c) => c.toUpperCase()) : name
}

export function toFood(hit: Hit): FoodItem | null {
  const name = (hit.product_name_de || hit.product_name || '').trim()
  const n    = hit.nutriments ?? {}
  const kj   = n['energy-kj_100g']
  const kcal = n['energy-kcal_100g'] ?? (kj !== undefined ? kj / 4.184 : undefined)
  // Ohne Namen oder mit unmöglichen Werten nützt der Treffer nichts
  if (!name || kcal === undefined || kcal < 0 || kcal > 950) return null
  const serving = Number(hit.serving_quantity)
  return {
    id: hit.code,
    barcode: hit.code,
    name,
    brand: [brandOf(hit), hit.quantity && /\d\s*\p{L}/u.test(hit.quantity) ? hit.quantity : ''].filter(Boolean).join(', ') || undefined,
    category: 'Open Food Facts',
    macros: {
      calories: Math.round(kcal),
      protein:  round1(n['proteins_100g'] ?? 0),
      fat:      round1(n['fat_100g'] ?? 0),
      carbs:    round1(n['carbohydrates_100g'] ?? 0),
      fiber:    round1(n['fiber_100g'] ?? 0),
    },
    serving: serving > 0 && serving <= 2000 ? serving : 100,
  }
}

// Bekannte Produkte zuerst (so sortiert die Datenbank), Treffer im Namen vor Treffern nur in der Marke
function rank(foods: FoodItem[], text: string): FoodItem[] {
  const query = words(text)
  const score = (f: FoodItem) => {
    const name = words(f.name)
    const hits = query.filter((q) => name.some((w) => w.startsWith(q))).length
    return hits * 2 + (name[0]?.startsWith(query[0]) ? 1 : 0)
  }
  return foods.map((f, i) => ({ f, i, s: score(f) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.f)
}

export async function searchProducts(text: string, signal: AbortSignal): Promise<FoodItem[]> {
  const key = words(text).join(' ')
  const hit = cache.get(key)
  if (hit) return hit

  const german = (await request(buildQuery(text, true), signal)).map(toFood)
  const more   = german.filter(Boolean).length < 8
    ? (await request(buildQuery(text, false), signal)).map(toFood)
    : []

  const seen  = new Set<string>()
  const foods = [...rank(german.filter((f) => f !== null), text), ...rank(more.filter((f) => f !== null), text)].filter((f) => {
    // Dasselbe Produkt steht oft mehrfach drin
    const id = `${words(f.name).join(' ')}|${words(f.brand?.split(',')[0] ?? '').join(' ')}|${f.macros.calories}`
    if (seen.has(id) || seen.has(f.id)) return false
    seen.add(id); seen.add(f.id)
    return true
  }).slice(0, 40)

  cache.set(key, foods)
  return foods
}
