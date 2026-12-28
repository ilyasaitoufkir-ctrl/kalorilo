import type { CalorieGoal, UserProfile, WhoopDayHistory } from '../types'
import { formatDate } from './calculations'

export const DEFAULT_CALORIE_GOAL: CalorieGoal = { basis: 'yesterday', deficit: null, surplus: null }
export const DEFICIT_RANGE = { min: 200, max: 1000 }
export const SURPLUS_RANGE = { min: 100, max: 1000 }
export const PROTEIN_RANGE = { min: 1.2, max: 2.6 }
export const DEFAULT_PROTEIN_PER_KG = 2

const KCAL_PER_KG = 7700
const ACTIVITY: Record<string, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 }

export interface CalorieBreakdown {
  need: number                              // Bedarf = Verbrauch laut Whoop oder Formel
  source: 'yesterday' | 'week' | 'formula'
  adjust: number                            // gewünschtes Defizit (negativ) oder Plus
  target: number
  floored: boolean                          // Untergrenze hat gegriffen
}

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return formatDate(d)
}

function whoopNeed(history: WhoopDayHistory[], basis: CalorieGoal['basis']): Pick<CalorieBreakdown, 'need' | 'source'> | null {
  const from = daysAgo(7), today = formatDate()
  const days = history.filter((h) => (h.dailyBurn ?? 0) > 500 && h.date >= from && h.date < today)
  const yesterday = days.find((h) => h.date === daysAgo(1))
  if (basis === 'yesterday' && yesterday) return { need: yesterday.dailyBurn!, source: 'yesterday' }
  if (days.length < 3) return null
  return { need: Math.round(days.reduce((s, h) => s + h.dailyBurn!, 0) / days.length), source: 'week' }
}

function formulaNeed(p: UserProfile): number {
  const weight = Number(p.weight) || 75, height = Number(p.height) || 175, age = Number(p.age) || 25
  const bmr = 10 * weight + 6.25 * height - 5 * age + (p.gender === 'male' ? 5 : -161)
  return Math.round(bmr * (ACTIVITY[p.activityLevel] ?? 1.55))
}

/** Eingestellter Wert, sonst passend zu Zielgewicht und Wochen aus dem Profil. */
export function dailyAmount(profile: UserProfile, settings: CalorieGoal): number {
  if (profile.goal === 'maintain') return 0
  const own   = profile.goal === 'lose' ? settings.deficit : settings.surplus
  if (own !== null) return own
  const range = profile.goal === 'lose' ? DEFICIT_RANGE : SURPLUS_RANGE
  const kg    = Math.abs((Number(profile.weight) || 0) - (Number(profile.targetWeight) || Number(profile.weight) || 0))
  const daily = (kg * KCAL_PER_KG) / ((Number(profile.targetWeeks) || 12) * 7)
  return Math.min(range.max, Math.max(range.min, Math.round(daily / 50) * 50))
}

export function calorieBreakdown(profile: UserProfile, history: WhoopDayHistory[], settings: CalorieGoal): CalorieBreakdown {
  const base    = whoopNeed(history, settings.basis) ?? { need: formulaNeed(profile), source: 'formula' as const }
  const amount  = dailyAmount(profile, settings)
  const adjust  = profile.goal === 'lose' ? -amount : amount
  const minimum = profile.gender === 'male' ? 1500 : 1200
  const wanted  = base.need + adjust
  return { ...base, adjust, target: Math.max(minimum, wanted), floored: wanted < minimum }
}

export function proteinTarget(profile: UserProfile | null, settings: CalorieGoal): number {
  return Math.round((Number(profile?.weight) || 75) * (settings.proteinPerKg ?? DEFAULT_PROTEIN_PER_KG))
}

export const kgPerWeek = (kcalPerDay: number) => (kcalPerDay * 7) / KCAL_PER_KG
