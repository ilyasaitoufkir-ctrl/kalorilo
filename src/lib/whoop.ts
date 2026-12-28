import type { ActivityLog, WhoopData, WhoopDayHistory } from '../types'
import { formatDate } from '../utils/calculations'

export const WHOOP_AUTH    = 'https://api.prod.whoop.com/oauth/oauth2/auth'
export const REDIRECT_URI  = 'https://kalorilo.vercel.app/whoop-callback'

export interface WhoopTokens {
  accessToken:  string
  refreshToken: string
  expiresAt:    number   // unix ms
}

export class WhoopError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// ── Build OAuth2 Authorization URL ────────────────────────────────────────
export function buildAuthUrl(clientId: string, state: string): string {
  return WHOOP_AUTH + '?' + new URLSearchParams({
    response_type: 'code',
    client_id:      clientId,
    redirect_uri:   REDIRECT_URI,
    scope:          'read:recovery read:sleep read:workout read:cycles read:body_measurement offline',
    state,
  })
}

// ── Token Exchange (via Vercel proxy to avoid CORS) ───────────────────────
export async function exchangeCode(
  code: string,
  clientId: string,
  clientSecret: string,
): Promise<WhoopTokens> {
  const res = await fetch('/api/whoop-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type:    'authorization_code',
      code,
      client_id:     clientId,
      client_secret: clientSecret,
      redirect_uri:  REDIRECT_URI,
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error_description ?? err.error ?? `HTTP ${res.status}`)
  }
  const data = await res.json()
  return {
    accessToken:  data.access_token,
    refreshToken: data.refresh_token,
    expiresAt:    Date.now() + (data.expires_in ?? 3600) * 1000,
  }
}

// ── Refresh Access Token ───────────────────────────────────────────────────
export async function refreshAccessToken(
  tokens: WhoopTokens,
  clientId: string,
  clientSecret: string,
): Promise<WhoopTokens> {
  const res = await fetch('/api/whoop-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type:     'refresh_token',
      refresh_token:  tokens.refreshToken,
      client_id:      clientId,
      client_secret:  clientSecret,
    }),
  })
  if (!res.ok) {
    throw new WhoopError(res.status, `Token Refresh: HTTP ${res.status}`)
  }
  const data = await res.json()
  return {
    accessToken:  data.access_token,
    refreshToken: data.refresh_token ?? tokens.refreshToken,
    expiresAt:    Date.now() + (data.expires_in ?? 3600) * 1000,
  }
}

// ── API v2 Antworten (nur genutzte Felder) ────────────────────────────────
interface ApiCycle {
  id: number
  start: string
  end?: string | null
  score_state: string
  score?: { strain?: number; kilojoule?: number; average_heart_rate?: number; max_heart_rate?: number } | null
  step_count?: number | null
}
interface ApiRecovery {
  cycle_id: number
  score_state: string
  score?: {
    recovery_score?: number; resting_heart_rate?: number; hrv_rmssd_milli?: number
    spo2_percentage?: number; skin_temp_celsius?: number
  } | null
}
interface ApiSleep {
  id: string
  start: string
  end: string
  nap: boolean
  score_state: string
  score?: {
    stage_summary?: {
      total_in_bed_time_milli?: number; total_awake_time_milli?: number
      total_slow_wave_sleep_time_milli?: number; total_rem_sleep_time_milli?: number
    }
    respiratory_rate?: number
    sleep_performance_percentage?: number
  } | null
}
interface ApiWorkout {
  id: string
  start: string
  end: string
  sport_name?: string
  score_state: string
  score?: { strain?: number; kilojoule?: number } | null
}

export interface WhoopSnapshot {
  today: WhoopData
  history: WhoopDayHistory[]
  workouts: ActivityLog[]
}

async function fetchRecords<T>(path: string, accessToken: string, start: string, limit: number): Promise<T[]> {
  const qs = new URLSearchParams({ path, start, limit: String(limit) })
  const res = await fetch(`/api/whoop-data?${qs}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) throw new WhoopError(res.status, `${path}: HTTP ${res.status}`)
  return (await res.json()).records ?? []
}

const round1 = (n: number) => Math.round(n * 10) / 10
const kcal   = (kj = 0) => Math.round(kj / 4.184)
const hours  = (ms = 0) => round1(ms / 3_600_000)

// Ein Zyklus beginnt mit dem Einschlafen, also oft am Vorabend.
// 12 Stunden nach dem Start liegt sicher in dem Tag, zu dem er gehört.
function cycleDate(c: ApiCycle): string {
  return formatDate(new Date(new Date(c.start).getTime() + 12 * 3_600_000))
}

function sleepStats(s?: ApiSleep) {
  const st = s?.score?.stage_summary
  return {
    sleepQuality:    Math.round(s?.score?.sleep_performance_percentage ?? 0),
    sleepDuration:   hours((st?.total_in_bed_time_milli ?? 0) - (st?.total_awake_time_milli ?? 0)),
    deepSleep:       hours(st?.total_slow_wave_sleep_time_milli),
    remSleep:        hours(st?.total_rem_sleep_time_milli),
    respiratoryRate: round1(s?.score?.respiratory_rate ?? 0),
  }
}

const SPORTS: Record<string, { id: string; name: string }> = {
  running:              { id: 'sp1',  name: 'Laufen' },
  walking:              { id: 'sp1',  name: 'Spazierengehen' },
  weightlifting:        { id: 'sp2',  name: 'Krafttraining' },
  cycling:              { id: 'sp3',  name: 'Radfahren' },
  swimming:             { id: 'sp4',  name: 'Schwimmen' },
  yoga:                 { id: 'sp10', name: 'Yoga' },
  hiit:                 { id: 'sp12', name: 'HIIT' },
  'functional fitness': { id: 'sp13', name: 'Functional Fitness' },
  spin:                 { id: 'sp24', name: 'Spinning' },
}

function toActivityLog(w: ApiWorkout): ActivityLog {
  const key    = (w.sport_name ?? '').toLowerCase().replace(/[_-]/g, ' ')
  const known  = SPORTS[key]
  const strain = w.score?.strain ?? 0
  const start  = new Date(w.start)
  return {
    id: `whoop-${w.id}`,
    date: formatDate(start),
    sport: {
      id:   known?.id ?? 'sp2',
      name: known?.name ?? (key ? key[0].toUpperCase() + key.slice(1) : 'Whoop Workout'),
      icon: '⌚',
      metLight: 5, metMedium: 8, metIntense: 11,
      category: 'Whoop',
    },
    duration: Math.round((new Date(w.end).getTime() - start.getTime()) / 60000),
    intensity: strain > 14 ? 'intense' : strain > 8 ? 'medium' : 'light',
    caloriesBurned: kcal(w.score?.kilojoule),
    timestamp: start.getTime(),
  }
}

// ── Alle Daten in einem Rutsch laden (4 Anfragen) ─────────────────────────
export async function fetchWhoopSnapshot(accessToken: string): Promise<WhoopSnapshot> {
  const start = new Date(Date.now() - 9 * 24 * 3_600_000).toISOString()
  const [cycles, recoveries, sleeps, workouts] = await Promise.all([
    fetchRecords<ApiCycle>('/cycle', accessToken, start, 10),
    fetchRecords<ApiRecovery>('/recovery', accessToken, start, 10),
    fetchRecords<ApiSleep>('/activity/sleep', accessToken, start, 25),
    fetchRecords<ApiWorkout>('/activity/workout', accessToken, start, 25),
  ])
  return buildSnapshot(cycles, recoveries, sleeps, workouts)
}

export function buildSnapshot(
  cycles: ApiCycle[], recoveries: ApiRecovery[], sleeps: ApiSleep[], workouts: ApiWorkout[],
): WhoopSnapshot {
  const byStartDesc = <T extends { start: string }>(a: T, b: T) => Date.parse(b.start) - Date.parse(a.start)
  const sorted      = [...cycles].sort(byStartDesc)
  const current     = sorted[0]
  if (!current) throw new Error('Whoop hat noch keine Daten geliefert. Öffne kurz die Whoop App.')

  const nights     = sleeps.filter((s) => !s.nap && s.score_state === 'SCORED').sort(byStartDesc)
  const recoveryOf = (c: ApiCycle) => recoveries.find((r) => r.cycle_id === c.id && r.score_state === 'SCORED')
  const inCycle    = (c: ApiCycle) => (x: { start: string }) => {
    const t = Date.parse(x.start)
    // Schlafbeginn und Zyklusbeginn können um Sekunden abweichen
    return t >= Date.parse(c.start) - 60_000 && t < (c.end ? Date.parse(c.end) - 60_000 : Infinity)
  }
  const workoutKcal = (c: ApiCycle) =>
    workouts.filter(inCycle(c)).reduce((sum, w) => sum + kcal(w.score?.kilojoule), 0)

  // Direkt nach dem Aufwachen fehlt die Recovery noch kurz, dann gilt die letzte bekannte
  const recovery = sorted.map(recoveryOf).find(Boolean)?.score

  const today: WhoopData = {
    date:           cycleDate(current),
    recovery:       Math.round(recovery?.recovery_score ?? 0),
    hrv:            Math.round(recovery?.hrv_rmssd_milli ?? 0),
    restingHR:      Math.round(recovery?.resting_heart_rate ?? 0),
    spo2:           round1(recovery?.spo2_percentage ?? 0),
    skinTemp:       round1(recovery?.skin_temp_celsius ?? 0),
    ...sleepStats(nights[0]),
    strain:         round1(current.score?.strain ?? 0),
    dailyBurn:      kcal(current.score?.kilojoule),
    avgHR:          Math.round(current.score?.average_heart_rate ?? 0),
    maxHR:          Math.round(current.score?.max_heart_rate ?? 0),
    steps:          current.step_count ?? null,
    caloriesBurned: workoutKcal(current),
  }

  const history = sorted.map((c): WhoopDayHistory => {
    const r     = recoveryOf(c)?.score
    const sleep = sleepStats(nights.find(inCycle(c)))
    return {
      date:           cycleDate(c),
      recovery:       Math.round(r?.recovery_score ?? 0),
      hrv:            Math.round(r?.hrv_rmssd_milli ?? 0),
      sleepQuality:   sleep.sleepQuality,
      sleepDuration:  sleep.sleepDuration,
      strain:         round1(c.score?.strain ?? 0),
      caloriesBurned: workoutKcal(c),
      // Der laufende Zyklus ist nur ein Zwischenstand und taugt nicht als Tagesverbrauch
      dailyBurn:      c.end && c.score_state === 'SCORED' ? kcal(c.score?.kilojoule) : undefined,
      steps:          c.step_count ?? null,
    }
  }).reverse().slice(-8)

  const dayAgo = Date.now() - 24 * 3_600_000
  return {
    today,
    history,
    workouts: workouts
      .filter((w) => w.score_state === 'SCORED' && Date.parse(w.start) > dayAgo)
      .map(toActivityLog)
      .filter((l) => l.caloriesBurned > 0),
  }
}
