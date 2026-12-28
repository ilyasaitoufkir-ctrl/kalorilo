import { useEffect, useMemo } from 'react'
import { useStore } from '../store/useStore'
import { foodTask, sportTask } from '../lib/partner'
import { formatDate } from '../utils/calculations'
import type { Area } from '../types'

const today = formatDate()

/** Was heute zählt. Was die Daten belegen, wird von selbst abgehakt. */
export function useToday() {
  const foodLogs      = useStore((s) => s.foodLogs)
  const activityLogs  = useStore((s) => s.activityLogs)
  const whoopData     = useStore((s) => s.whoopData)
  const perWeek       = useStore((s) => s.trainingsPerWeek)
  const proteinGoal   = useStore((s) => s.getProteinTarget())
  const checks        = useStore((s) => s.dayChecks[today])
  const setDayCheck   = useStore((s) => s.setDayCheck)

  const tasks = useMemo(() => [
    foodTask(foodLogs, today, proteinGoal),
    sportTask(activityLogs, today, perWeek, whoopData),
  ], [foodLogs, proteinGoal, activityLogs, perWeek, whoopData])

  useEffect(() => {
    // Nur ergänzen: ein von Hand entfernter Haken bleibt entfernt
    tasks.forEach((t) => { if (t.met && checks?.[t.area] === undefined) setDayCheck(today, t.area, true) })
  }, [tasks, checks, setDayCheck])

  const toggle = (area: Area) => setDayCheck(today, area, !checks?.[area])

  return { today, tasks: tasks.map((t) => ({ ...t, done: !!checks?.[t.area] })), toggle }
}
