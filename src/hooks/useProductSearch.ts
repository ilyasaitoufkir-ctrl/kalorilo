import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store/useStore'
import { searchFoods } from '../data/foodDatabase'
import { searchProducts, words } from '../lib/productSearch'
import type { FoodItem } from '../types'

/** Eigene und eingebaute Lebensmittel sofort, dazu nach kurzer Tipppause die große Datenbank. */
export function useProductSearch(query: string) {
  const foodLogs    = useStore((s) => s.foodLogs)
  const recentScans = useStore((s) => s.recentScans)
  const [remote, setRemote] = useState<{ query: string; foods: FoodItem[]; error: boolean }>({ query: '', foods: [], error: false })

  const active = words(query).join('').length >= 2

  const local = useMemo(() => {
    if (!active) return []
    const own = [
      ...recentScans.flatMap((r) => (r.kind === 'product' ? [r.food] : [])),
      ...[...foodLogs].reverse().flatMap((l) => (l.foodItem.barcode ? [l.foodItem] : [])),
    ]
    const q = words(query)
    const matches = (f: FoodItem) => {
      const text = words(`${f.name} ${f.brand ?? ''}`)
      return q.every((w) => text.some((t) => t.startsWith(w)))
    }
    return [...own.filter(matches), ...searchFoods(query)]
  }, [active, query, foodLogs, recentScans])

  useEffect(() => {
    if (!active) return
    const ctrl  = new AbortController()
    const timer = setTimeout(() => {
      searchProducts(query, ctrl.signal)
        .then((foods) => setRemote({ query, foods, error: false }))
        .catch(() => { if (!ctrl.signal.aborted) setRemote({ query, foods: [], error: true }) })
    }, 400)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [active, query])

  const results = useMemo(() => {
    const seen = new Set<string>()
    // Alte Treffer bleiben stehen, bis die neuen da sind, sonst flackert die Liste
    return [...local, ...(active ? remote.foods : [])].filter((f) => !seen.has(f.id) && seen.add(f.id))
  }, [active, local, remote.foods])

  return { active, results, loading: active && remote.query !== query, error: active && remote.query === query && remote.error }
}
