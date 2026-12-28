import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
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
}

/**
 * Eine Zahl und eine Linie. Jede Mahlzeit ist ein Abschnitt der Linie, ihr Ende das Tagesziel.
 * Antippen klappt die Einzelheiten auf.
 */
export default function DayBalance({ logs, budget, burned, eaten, macros }: Props) {
  const [open, setOpen] = useState(false)
  const left  = budget - eaten.calories
  const scale = Math.max(budget, eaten.calories, open ? burned : 0, 1)
  const pct   = (n: number) => (n / scale) * 100
  const meals = MEALS
    .map((m) => ({ ...m, kcal: logs.filter((l) => l.mealType === m.id).reduce((s, l) => s + (l.macros?.calories ?? 0), 0) }))
    .filter((m) => m.kcal > 0)

  const details = [
    ...meals.map((m) => ({ label: m.label, kcal: m.kcal, mark: <span style={{ width: 9, height: 9, borderRadius: 3, background: m.color }} /> })),
    { label: 'Tagesziel', kcal: budget, mark: <span style={{ width: 9, height: 9, borderRadius: 3, background: 'rgba(255,255,255,0.2)' }} /> },
    ...(burned > 0 ? [{ label: 'Verbrannt bis jetzt', kcal: burned, mark: <span style={{ width: 2, height: 13, margin: '0 3.5px', borderRadius: 1, background: '#fff' }} /> }] : []),
  ]

  return (
    <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full block"
      style={{ background: 'var(--deep)', color: INK.text, borderRadius: 32, padding: '38px 26px 18px', boxShadow: '0 22px 44px -24px rgba(31,58,44,0.6)' }}>
      <span className="block" style={{ fontSize: 84, fontWeight: 300, lineHeight: 0.95, letterSpacing: '-0.055em' }}>{de(Math.abs(left))}</span>
      <span className="block" style={{ color: INK.soft, fontSize: 17, marginTop: 10 }}>{left >= 0 ? 'Kalorien übrig' : 'Kalorien über dem Ziel'}</span>

      <span className="block" style={{ position: 'relative', marginTop: 32, height: 12 }}>
        <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct(budget)}%`, borderRadius: 6, background: INK.line }} />
        <span className="flex" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct(eaten.calories)}%`, gap: 2, borderRadius: 6, overflow: 'hidden', transition: 'width 0.5s ease' }}>
          {meals.map((m) => <span key={m.id} style={{ flex: `${m.kcal} 0 0`, background: m.color }} />)}
        </span>
        {left < 0 && <span style={{ position: 'absolute', left: `calc(${pct(budget)}% - 2px)`, top: 0, bottom: 0, width: 4, background: 'var(--deep)' }} />}
        {open && burned > 0 && <span style={{ position: 'absolute', left: `calc(${pct(burned)}% - 1px)`, top: -5, bottom: -5, width: 2, borderRadius: 1, background: '#fff' }} />}
      </span>

      {open && (
        <span className="block text-left" style={{ marginTop: 22 }}>
          {details.map((d) => (
            <span key={d.label} className="flex items-center" style={{ gap: 10, padding: '6px 0', fontSize: 15 }}>
              {d.mark}<span className="flex-1" style={{ color: INK.soft }}>{d.label}</span>{de(d.kcal)}
            </span>
          ))}
          <span className="grid grid-cols-3" style={{ gap: 18, marginTop: 14, paddingTop: 18, borderTop: `1px solid ${INK.line}` }}>
            {([['Protein', eaten.protein, macros.protein], ['Kohlenhydrate', eaten.carbs, macros.carbs], ['Fett', eaten.fat, macros.fat]] as const).map(([label, value, max]) => (
              <span key={label} className="block">
                <span className="block truncate" style={{ color: INK.soft, fontSize: 12.5 }}>{label}</span>
                <span className="block" style={{ fontSize: 18, fontWeight: 550, letterSpacing: '-0.02em' }}>
                  {de(value)}<span style={{ color: INK.soft, fontSize: 12, fontWeight: 400, letterSpacing: 0 }}> / {de(max)} g</span>
                </span>
              </span>
            ))}
          </span>
        </span>
      )}

      <span className="flex justify-center" style={{ marginTop: 14 }}>
        <ChevronDown size={20} strokeWidth={1.75} aria-label={open ? 'Weniger anzeigen' : 'Details anzeigen'} style={{ color: INK.soft, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
      </span>
    </button>
  )
}
