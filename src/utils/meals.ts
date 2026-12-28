import type { MealType } from '../types'

export function mealForNow(): MealType {
  const h = new Date().getHours()
  if (h >= 5 && h < 11)  return 'breakfast'
  if (h >= 11 && h < 15) return 'lunch'
  if (h >= 17 && h < 22) return 'dinner'
  return 'snack'
}
