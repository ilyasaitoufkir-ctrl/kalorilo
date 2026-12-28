import { useMemo } from 'react'
import { Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { useStore } from '../store/useStore'
import { calorieBreakdown, dailyAmount, kgPerWeek, proteinTarget, DEFICIT_RANGE, SURPLUS_RANGE, PROTEIN_RANGE, DEFAULT_PROTEIN_PER_KG } from '../utils/calorieTarget'
import type { CalorieBreakdown } from '../utils/calorieTarget'
import type { CalorieGoal, Goal } from '../types'

const GOALS: { id: Goal; label: string; icon: React.ElementType }[] = [
  { id: 'lose',     label: 'Abnehmen', icon: TrendingDown },
  { id: 'maintain', label: 'Halten',   icon: Minus },
  { id: 'gain',     label: 'Zunehmen', icon: TrendingUp },
]
const BASES: { id: CalorieGoal['basis']; label: string }[] = [
  { id: 'yesterday', label: 'Gestern' },
  { id: 'week',      label: 'Schnitt 7 Tage' },
]
const SOURCE_LABEL: Record<CalorieBreakdown['source'], string> = {
  yesterday: 'Verbrauch gestern',
  week:      'Schnitt 7 Tage',
  formula:   'Bedarf geschätzt',
}

const fmt = (n: number, digits = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: digits })

function chip(active: boolean) {
  return active
    ? { background: 'var(--gold-dim)', border: '1px solid rgba(90,138,106,0.35)', color: 'var(--gold)' }
    : { background: 'var(--glass)', border: '1px solid var(--glass-border)', color: 'var(--text-2)' }
}

/** Speichert jede Änderung sofort, die Rechnung darunter zeigt direkt das Ergebnis. */
export default function CalorieGoalSettings() {
  const profile        = useStore((s) => s.profile)
  const setProfile     = useStore((s) => s.setProfile)
  const history        = useStore((s) => s.whoopHistory)
  const settings       = useStore((s) => s.calorieGoal)
  const setCalorieGoal = useStore((s) => s.setCalorieGoal)
  const result = useMemo(() => profile && calorieBreakdown(profile, history, settings), [profile, history, settings])

  if (!profile || !result) return null

  const amount = dailyAmount(profile, settings)
  const perKg  = settings.proteinPerKg ?? DEFAULT_PROTEIN_PER_KG
  const lose   = profile.goal === 'lose'
  const range  = lose ? DEFICIT_RANGE : SURPLUS_RANGE
  const kgLeft = Math.abs(Number(profile.weight) - Number(profile.targetWeight))
  const reachable = lose ? profile.targetWeight < profile.weight : profile.targetWeight > profile.weight
  // Greift die Untergrenze, zählt nur das tatsächliche Defizit
  const realKg = kgPerWeek(Math.abs(result.target - result.need))
  const weeks  = realKg > 0 ? Math.ceil(kgLeft / realKg) : 0

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {GOALS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setProfile({ ...profile, goal: id })} aria-pressed={profile.goal === id}
            className="py-3 rounded-2xl glass-press flex flex-col items-center gap-1.5 text-xs font-bold" style={chip(profile.goal === id)}>
            <Icon size={18} strokeWidth={1.75} />
            {label}
          </button>
        ))}
      </div>

      <div>
        <p className="label mb-2">Bedarf laut Whoop</p>
        <div className="grid grid-cols-2 gap-2">
          {BASES.map(({ id, label }) => (
            <button key={id} onClick={() => setCalorieGoal({ ...settings, basis: id })} aria-pressed={settings.basis === id}
              className="py-3 rounded-2xl glass-press text-xs font-bold" style={chip(settings.basis === id)}>
              {label}
            </button>
          ))}
        </div>
        {result.source === 'formula' && (
          <p className="text-xs mt-2" style={{ color: 'var(--text-3)' }}>
            Noch zu wenig Whoop Daten. Bis dahin schätzt Kalorilo deinen Bedarf aus Größe, Gewicht, Alter und Aktivität.
          </p>
        )}
        {result.source === 'week' && settings.basis === 'yesterday' && (
          <p className="text-xs mt-2" style={{ color: 'var(--text-3)' }}>
            Für gestern fehlen Whoop Daten, deshalb gilt gerade der Schnitt.
          </p>
        )}
      </div>

      {profile.goal !== 'maintain' && (
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <label htmlFor="kcal-amount" className="label">{lose ? 'Tägliches Defizit' : 'Tägliches Plus'}</label>
            <span className="text-sm font-black" style={{ color: 'var(--gold)' }}>{fmt(amount)} kcal</span>
          </div>
          <input id="kcal-amount" type="range" min={range.min} max={range.max} step={50} value={amount}
            onChange={(e) => setCalorieGoal({ ...settings, [lose ? 'deficit' : 'surplus']: Number(e.target.value) })}
            // Die App wechselt bei Wischgesten den Tab
            onTouchStart={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}
 />
          <div className="flex justify-between text-xs" style={{ color: 'var(--text-3)' }}>
            <span>{fmt(range.min)}</span><span>{fmt(range.max)}</span>
          </div>
        </div>
      )}

      <div>
        <div className="flex items-baseline justify-between mb-2">
          <label htmlFor="protein-per-kg" className="label">Protein, {fmt(perKg, 1)} g pro kg</label>
          <span className="text-sm font-black" style={{ color: 'var(--gold)' }}>{proteinTarget(profile, settings)} g am Tag</span>
        </div>
        <input id="protein-per-kg" type="range" min={PROTEIN_RANGE.min} max={PROTEIN_RANGE.max} step={0.1} value={perKg}
          onChange={(e) => setCalorieGoal({ ...settings, proteinPerKg: Number(e.target.value) })}
          onTouchStart={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()} />
      </div>

      <div className="rounded-2xl p-4" style={{ background: 'var(--gold-dim)', border: '1px solid rgba(90,138,106,0.18)' }}>
        <div className="flex justify-between text-sm" style={{ color: 'var(--text-2)' }}>
          <span>{SOURCE_LABEL[result.source]}</span><span>{fmt(result.need)}</span>
        </div>
        {result.adjust !== 0 && (
          <div className="flex justify-between text-sm mt-1" style={{ color: 'var(--text-2)' }}>
            <span>{lose ? 'Defizit' : 'Plus'}</span><span>{lose ? '−' : '+'} {fmt(Math.abs(result.adjust))}</span>
          </div>
        )}
        <div className="flex justify-between items-baseline mt-3 pt-3" style={{ borderTop: '1px solid rgba(90,138,106,0.18)' }}>
          <span className="text-sm font-bold" style={{ color: 'var(--text-1)' }}>Dein Ziel heute</span>
          <span className="text-2xl font-black" style={{ color: 'var(--gold)' }}>{fmt(result.target)} <span className="text-sm">kcal</span></span>
        </div>
        {result.floored && (
          <p className="text-xs mt-2" style={{ color: 'var(--text-2)' }}>
            Weniger als {fmt(result.target)} kcal schlägt Kalorilo nicht vor, damit du genug isst.
          </p>
        )}
        {result.adjust !== 0 && realKg > 0 && (
          <p className="text-xs mt-2" style={{ color: 'var(--text-2)' }}>
            Rechnerisch etwa {fmt(realKg, 1)} kg pro Woche
            {reachable && weeks > 0 ? `, ${fmt(profile.targetWeight, 1)} kg in rund ${weeks} ${weeks === 1 ? 'Woche' : 'Wochen'}.` : '.'}
          </p>
        )}
      </div>
    </div>
  )
}
