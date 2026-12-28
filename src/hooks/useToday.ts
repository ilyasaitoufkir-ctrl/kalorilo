import { useEffect, useMemo } from 'react'
import { useStore } from '../store/useStore'
import { foodTask, moneyTask, sportTask } from '../lib/partner'
import { formatDate } from '../utils/calculations'
import type { Area } from '../types'

const today = formatDate()

/** Die drei Dinge für heute. Was die Daten belegen, wird von selbst abgehakt. */
export function useToday() {
  const foodLogs      = useStore((s) => s.foodLogs)
  const activityLogs  = useStore((s) => s.activityLogs)
  const whoopData     = useStore((s) => s.whoopData)
  const perWeek       = useStore((s) => s.trainingsPerWeek)
  const proteinGoal   = useStore((s) => s.getProteinTarget())
  const moneySteps    = useStore((s) => s.moneySteps)
  const setMoneySteps = useStore((s) => s.setMoneySteps)
  const checks        = useStore((s) => s.dayChecks[today])
  const setDayCheck   = useStore((s) => s.setDayCheck)

  const tasks = useMemo(() => [
    foodTask(foodLogs, today, proteinGoal),
    sportTask(activityLogs, today, perWeek, whoopData),
    moneyTask(moneySteps, today),
  ], [foodLogs, proteinGoal, activityLogs, perWeek, whoopData, moneySteps])

  useEffect(() => {
    // Nur ergänzen: ein von Hand entfernter Haken bleibt entfernt
    tasks.forEach((t) => { if (t.met && checks?.[t.area] === undefined) setDayCheck(today, t.area, true) })
  }, [tasks, checks, setDayCheck])

  const toggle = (area: Area) => {
    const done = !checks?.[area]
    if (area === 'money') {
      const step = moneySteps.find((s) => (done ? !s.doneAt : s.doneAt === today))
      if (!step) return
      setMoneySteps(moneySteps.map((s) => (s.id === step.id ? { ...s, doneAt: done ? today : undefined } : s)))
    }
    setDayCheck(today, area, done)
  }

  return { today, tasks: tasks.map((t) => ({ ...t, done: !!checks?.[t.area] })), toggle }
}
