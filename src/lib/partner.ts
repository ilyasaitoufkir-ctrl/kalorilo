import type { ActivityLog, Area, DayChecks, FoodLog, MoneyStep, WhoopData } from '../types'
import { formatDate } from '../utils/calculations'

export const AREAS: Area[] = ['food', 'sport', 'money']
export const AREA_LABEL: Record<Area, string> = { food: 'Ernährung', sport: 'Sport', money: 'Geld' }

export interface TodayTask {
  area: Area
  text: string
  detail: string
  met: boolean      // aus den Daten erkannt, muss nicht abgehakt werden
}

const DAY = 86_400_000
const at  = (date: string) => new Date(`${date}T12:00:00Z`).getTime()
export const shiftDate = (date: string, days: number) => formatDate(new Date(at(date) + days * DAY))

/** Montag der Woche, in der das Datum liegt. */
export function weekStart(date: string): string {
  return shiftDate(date, -((new Date(at(date)).getUTCDay() + 6) % 7))
}

export function foodTask(logs: FoodLog[], today: string, proteinGoal: number): TodayTask {
  const protein = Math.round(logs.filter((l) => l.date === today).reduce((s, l) => s + (l.macros?.protein ?? 0), 0))
  const met     = protein >= proteinGoal
  return { area: 'food', text: `${proteinGoal} g Protein essen`, detail: met ? 'Geschafft' : protein ? `Noch ${proteinGoal - protein} g` : 'Fang mit dem Frühstück an', met }
}

export function sportTask(logs: ActivityLog[], today: string, perWeek: number, whoop: WhoopData | null): TodayTask {
  const from     = weekStart(today)
  // Mehrere Einträge an einem Tag zählen als eine Einheit
  const days     = new Set(logs.filter((l) => l.date >= from && l.date <= today).map((l) => l.date))
  const trained  = days.has(today)
  const before   = days.size - (trained ? 1 : 0)
  const detail   = `${days.size} von ${perWeek} Einheiten diese Woche`
  const recovery = whoop?.date === today && whoop.recovery > 0 ? whoop.recovery : null

  if (trained)            return { area: 'sport', text: 'Trainiert', detail, met: true }
  if (before >= perWeek)  return { area: 'sport', text: 'Heute ausruhen', detail: `Wochenziel geschafft, ${detail}`, met: true }
  if (recovery !== null && recovery < 34) return { area: 'sport', text: '20 Minuten spazieren', detail: 'Du bist wenig erholt, also ruhig', met: false }
  if (recovery !== null && recovery < 67) return { area: 'sport', text: 'Locker trainieren', detail, met: false }
  return { area: 'sport', text: recovery === null ? 'Trainieren' : 'Hart trainieren', detail, met: false }
}

/** Heute erledigter Schritt, sonst der nächste offene. */
export function currentStep(steps: MoneyStep[], today: string): MoneyStep | undefined {
  return steps.find((s) => s.doneAt === today) ?? steps.find((s) => !s.doneAt)
}

/** Seit wie vielen Tagen steht dieser Schritt schon an? */
export function daysOpen(step: MoneyStep, steps: MoneyStep[], today: string): number {
  const lastDone = steps.flatMap((s) => (s.doneAt ? [s.doneAt] : [])).sort().at(-1) ?? ''
  const since    = lastDone > step.createdAt ? lastDone : step.createdAt
  return Math.max(0, Math.round((at(today) - at(since)) / DAY))
}

export function moneyTask(steps: MoneyStep[], today: string): TodayTask {
  const step = currentStep(steps, today)
  if (!step) return { area: 'money', text: 'Nächsten Schritt festlegen', detail: 'Was bringt dich heute näher ans Geld?', met: false }
  if (step.doneAt) return { area: 'money', text: step.text, detail: 'Geschafft', met: true }
  const open = daysOpen(step, steps, today)
  return { area: 'money', text: step.text, detail: open >= 3 ? `Seit ${open} Tagen offen. Mach ihn kleiner.` : 'Dein nächster Schritt', met: false }
}

export const doneCount = (checks?: DayChecks) => AREAS.filter((a) => checks?.[a]).length

/** Ab Weihnachten zeigt der Jahresblick schon das neue Jahr. */
export function yearInView(today: string): number {
  const year = Number(today.slice(0, 4))
  return today.slice(5) >= '12-25' ? year + 1 : year
}

export interface WeekReview { counts: Record<Area, number>; days: number; text: string }

export function reviewWeek(checks: Record<string, DayChecks>, today: string): WeekReview {
  const dates = Array.from({ length: 7 }, (_, i) => shiftDate(today, -i)).filter((d) => checks[d])
  const counts = Object.fromEntries(AREAS.map((a) => [a, dates.filter((d) => checks[d]?.[a]).length])) as Record<Area, number>
  const days   = dates.length
  if (days < 3) return { counts, days, text: 'Nach drei Tagen siehst du hier, was läuft und was nicht.' }

  const sorted = [...AREAS].sort((a, b) => counts[b] - counts[a])
  const best = sorted[0], worst = sorted[2]
  const fix: Record<Area, string> = {
    food:  'Plan morgen zuerst ein Frühstück mit viel Protein.',
    sport: 'Leg jetzt zwei feste Trainingstage für nächste Woche fest.',
    money: 'Mach den nächsten Schritt so klein, dass er in 20 Minuten passt.',
  }
  if (counts[worst] >= days * 0.8) return { counts, days, text: 'Starke Woche in allen drei Bereichen. Genau so weiter.' }
  if (counts[best] === counts[worst]) return { counts, days, text: `Alle drei Bereiche laufen gleich, aber da geht mehr. ${fix.money}` }
  return { counts, days, text: `${AREA_LABEL[best]} läuft am besten. ${AREA_LABEL[worst]} bleibt liegen: ${counts[worst]} von ${days} Tagen. ${fix[worst]}` }
}
