import { Plus } from 'lucide-react'
import type { FoodLog, Macros, MealType } from '../types'

const MEALS: { id: MealType; label: string; color: string }[] = [
  { id: 'breakfast', label: 'Frühstück',   color: '#e4eee6' },
  { id: 'lunch',     label: 'Mittagessen', color: '#a9cdb4' },
  { id: 'dinner',    label: 'Abendessen',  color: '#b8addb' },
  { id: 'snack',     label: 'Snack',       color: '#e2cd9e' },
]

const INK = { text: '#f4f8f4', soft: '#b5c9bb', line: 'rgba(255,255,255,0.12)' }
const de  = (n: number) => Math.round(n).toLocaleString('de-DE')

interface Props {
  logs: FoodLog[]
  budget: number     // Kalorien, die heute drin sind
  burned: number     // Whoop Verbrauch bis jetzt, 0 = unbekannt
  eaten: { calories: number; protein: number; carbs: number; fat: number }
  macros: Pick<Macros, 'protein' | 'carbs' | 'fat'>
  onAdd: () => void
}

/**
 * Der Tag als eine Linie: jede Mahlzeit ein Abschnitt, das Tagesziel ist das Ende
 * der Spur, der Strich zeigt den Whoop Verbrauch bis jetzt.
 */
export default function DayBalance({ logs, budget, burned, eaten, macros, onAdd }: Props) {
  const left  = budget - eaten.calories
  const scale = Math.max(budget, eaten.calories, burned, 1)
  const pct   = (n: number) => (n / scale) * 100
  const meals = MEALS
    .map((m) => ({ ...m, kcal: logs.filter((l) => l.mealType === m.id).reduce((s, l) => s + (l.macros?.calories ?? 0), 0) }))
    .filter((m) => m.kcal > 0)

  return (
    <section style={{ background: 'var(--deep)', color: INK.text, borderRadius: 28, padding: '22px 22px 20px', boxShadow: '0 18px 40px -20px rgba(31,58,44,0.55)' }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p style={{ color: INK.soft, fontSize: 14 }}>{left >= 0 ? 'Heute noch übrig' : 'Heute über dem Ziel'}</p>
          <p style={{ fontSize: 58, fontWeight: 350, lineHeight: 1.05, letterSpacing: '-0.045em', marginTop: 2 }}>
            {de(Math.abs(left))}<span style={{ fontSize: 17, fontWeight: 450, letterSpacing: '-0.01em', color: INK.soft }}> kcal</span>
          </p>
        </div>
        <button onClick={onAdd} aria-label="Essen eintragen" className="glass-press flex items-center justify-center flex-shrink-0"
          style={{ width: 52, height: 52, borderRadius: '50%', background: '#e4eee6', color: '#1f3a2c' }}>
          <Plus size={24} strokeWidth={1.75} />
        </button>
      </div>

      <div role="img" aria-label={`${de(eaten.calories)} von ${de(budget)} kcal gegessen${burned ? `, ${de(burned)} kcal verbrannt` : ''}`}
        style={{ position: 'relative', marginTop: 22, height: 14 }}>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct(budget)}%`, borderRadius: 7, background: INK.line }} />
        <div className="flex" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct(eaten.calories)}%`, gap: 2, borderRadius: 7, overflow: 'hidden', transition: 'width 0.5s ease' }}>
          {meals.map((m) => <span key={m.id} style={{ flex: `${m.kcal} 0 0`, background: m.color }} />)}
        </div>
        {left < 0 && (
          <span style={{ position: 'absolute', left: `calc(${pct(budget)}% - 2px)`, top: 0, bottom: 0, width: 4, background: 'var(--deep)' }} />
        )}
        {burned > 0 && (
          <span style={{ position: 'absolute', left: `calc(${pct(burned)}% - 1px)`, top: -5, bottom: -5, width: 2, borderRadius: 1, background: '#ffffff' }} />
        )}
      </div>

      <div className="flex flex-wrap" style={{ gap: '6px 16px', marginTop: 14, fontSize: 13, color: INK.soft }}>
        {meals.map((m) => (
          <span key={m.id} className="flex items-center" style={{ gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: 3, background: m.color }} />{m.label} {de(m.kcal)}
          </span>
        ))}
        {burned > 0 && (
          <span className="flex items-center" style={{ gap: 7 }}>
            <span style={{ width: 2, height: 12, borderRadius: 1, background: '#fff' }} />Verbrannt {de(burned)}
          </span>
        )}
        <span>Ziel {de(budget)}</span>
      </div>

      <div className="grid grid-cols-3" style={{ gap: 18, marginTop: 20, paddingTop: 18, borderTop: `1px solid ${INK.line}` }}>
        {([['Protein', eaten.protein, macros.protein], ['Kohlenhydrate', eaten.carbs, macros.carbs], ['Fett', eaten.fat, macros.fat]] as const).map(([label, value, max]) => (
          <div key={label}>
            <p className="truncate" style={{ color: INK.soft, fontSize: 12.5 }}>{label}</p>
            <p style={{ fontSize: 18, fontWeight: 550, letterSpacing: '-0.02em' }}>
              {de(value)}<span style={{ color: INK.soft, fontSize: 12, fontWeight: 400, letterSpacing: 0 }}> / {de(max)} g</span>
            </p>
            <div style={{ height: 3, borderRadius: 2, background: INK.line, marginTop: 8, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${Math.min(100, max ? (value / max) * 100 : 0)}%`, background: '#a9cdb4', transition: 'width 0.5s ease' }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
