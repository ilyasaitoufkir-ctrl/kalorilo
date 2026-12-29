import type { UserProfile } from '../types'

// ── Personalized Targets ───────────────────────────────────────────────────
export interface PersonalizedTargets {
  proteinMin: number
  proteinMax: number
  waterTarget: number   // ml/day — DGE 2023: 35ml/kg
  fiberTarget: number   // g/day  — DGE 2023: 30g
  carbsMin: number      // g/day  — WHO: min 130g
  fatMin: number        // g/day  — DGE: min 25% of energy
  maxSugar: number      // g/day  — WHO 2023: max 10% of energy
  caffeine: number      // mg     — ISSN 2021: 3–6mg/kg pre-workout
}

export function computeTargets(profile: UserProfile, calorieTarget: number): PersonalizedTargets {
  const w = Number(profile.weight) || 75
  const goal = profile.goal
  const activity = profile.activityLevel
  const isActive = ['active', 'very_active', 'moderate'].includes(activity)

  // ISSN 2017 protein targets
  let proteinMin: number, proteinMax: number
  if (goal === 'gain') {
    proteinMin = Math.round(w * 1.6); proteinMax = Math.round(w * 2.2)
  } else if (goal === 'lose') {
    proteinMin = Math.round(w * 1.8); proteinMax = Math.round(w * 2.7)
  } else {
    proteinMin = isActive ? Math.round(w * 1.2) : Math.round(w * 0.8)
    proteinMax = isActive ? Math.round(w * 1.6) : Math.round(w * 1.2)
  }

  return {
    proteinMin,
    proteinMax,
    waterTarget: Math.round(w * 35),
    fiberTarget: 30,
    carbsMin: Math.max(130, Math.round((calorieTarget * 0.45) / 4)),
    fatMin: Math.max(50, Math.round((calorieTarget * 0.25) / 9)),
    maxSugar: Math.round((calorieTarget * 0.10) / 4),
    caffeine: Math.round(w * 4),
  }
}
